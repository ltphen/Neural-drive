"""Celery tasks for automation execution."""
import asyncio
import logging
from datetime import datetime
from uuid import UUID

from app.worker.celery_app import celery_app
from app.config import settings

logger = logging.getLogger(__name__)


def run_async(coro):
    """Run an async function in a sync context."""
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def execute_automation_task(self, automation_id: str, trigger_data: dict):
    """Execute an automation workflow.

    Args:
        automation_id: UUID string of the automation
        trigger_data: Data from the trigger event
    """
    logger.info(f"Executing automation: {automation_id}")

    async def _execute():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import AutomationRepository
        from app.application.services.automation_service import (
            AutomationService,
            generate_summary_handler,
            organize_files_handler,
            send_notification_handler,
            generate_document_handler,
            run_agent_handler,
        )
        from app.domain.entities.automation import ActionType

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            automation_repo = AutomationRepository(session)
            automation_service = AutomationService(automation_repo)

            # Register built-in handlers for original action types
            automation_service.register_action_handler(
                ActionType.GENERATE_SUMMARY,
                generate_summary_handler,
            )
            automation_service.register_action_handler(
                ActionType.ORGANIZE_FILES,
                organize_files_handler,
            )
            automation_service.register_action_handler(
                ActionType.SEND_NOTIFICATION,
                send_notification_handler,
            )
            
            # Register handlers for visual flow builder action types (ACTION_ prefixed)
            automation_service.register_action_handler(
                ActionType.ACTION_GENERATE_SUMMARY,
                generate_summary_handler,
            )
            automation_service.register_action_handler(
                ActionType.ACTION_ORGANIZE_FILES,
                organize_files_handler,
            )
            automation_service.register_action_handler(
                ActionType.ACTION_SEND_NOTIFICATION,
                send_notification_handler,
            )
            automation_service.register_action_handler(
                ActionType.ACTION_GENERATE_DOCUMENT,
                generate_document_handler,
            )
            automation_service.register_action_handler(
                ActionType.ACTION_RUN_AGENT,
                run_agent_handler,
            )

            run = await automation_service.trigger_automation(
                automation_id=UUID(automation_id),
                trigger_data=trigger_data,
            )
            await session.commit()

            return {
                "run_id": str(run.id),
                "status": run.status.value,
                "results": run.results,
            }
            
        await session_maker.kw['bind'].dispose()

    try:
        return run_async(_execute())
    except Exception as e:
        logger.error(f"Automation execution failed: {automation_id}: {e}")
        raise self.retry(exc=e)


@celery_app.task
def run_scheduled_automations():
    """Check and run scheduled automations.

    This is a periodic task that checks for automations
    with scheduled triggers and executes them if due.
    """
    logger.info("Checking scheduled automations")

    async def _check_scheduled():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import AutomationRepository
        from app.domain.entities.automation import TriggerType, AutomationStatus
        from croniter import croniter

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            automation_repo = AutomationRepository(session)

            # Get active scheduled automations
            automations = await automation_repo.get_by_trigger(
                TriggerType.SCHEDULED,
            )

            due_automations = []
            now = datetime.utcnow()

            for automation in automations:
                if automation.status != AutomationStatus.ACTIVE:
                    continue

                config = automation.trigger.config
                last_run = automation.last_run_at or datetime.min

                # Check cron schedule
                if "cron" in config:
                    cron = croniter(config["cron"], last_run)
                    next_run = cron.get_next(datetime)
                    if next_run <= now:
                        due_automations.append(automation)

                # Check interval schedule
                elif "interval_minutes" in config:
                    interval = config["interval_minutes"]
                    if (now - last_run).total_seconds() >= interval * 60:
                        due_automations.append(automation)

            result = [str(a.id) for a in due_automations]
        
        await session_maker.kw['bind'].dispose()
        return result

    due_ids = run_async(_check_scheduled())

    # Queue executions
    for automation_id in due_ids:
        execute_automation_task.delay(
            automation_id,
            {"trigger": "scheduled", "timestamp": datetime.utcnow().isoformat()},
        )

    logger.info(f"Queued {len(due_ids)} scheduled automations")
    return {"queued": len(due_ids)}


@celery_app.task
def on_document_uploaded(document_id: str, folder_id: str = None, filename: str = ""):
    """Handle document uploaded event.

    Triggers automations with file_uploaded triggers.

    Args:
        document_id: UUID string of the uploaded document
        folder_id: UUID string of the folder (if any)
        filename: Original filename
    """
    logger.info(f"Document uploaded event: {document_id}")

    async def _get_automations():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import AutomationRepository
        from app.domain.entities.automation import TriggerType

        session_maker = create_worker_session_maker()

        async with session_maker() as session:
            automation_repo = AutomationRepository(session)

            folder_uuid = UUID(folder_id) if folder_id else None
            automations = await automation_repo.get_by_trigger(
                TriggerType.FILE_UPLOADED,
                folder_id=folder_uuid,
            )

            # Filter by file type if configured
            matching = []
            ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

            for automation in automations:
                config = automation.trigger.config
                allowed_types = config.get("file_types")

                if allowed_types and ext not in allowed_types:
                    continue

                matching.append(str(automation.id))

            result = matching
            
        await session_maker.kw['bind'].dispose()
        return result

    automation_ids = run_async(_get_automations())

    trigger_data = {
        "event": "file_uploaded",
        "document_id": document_id,
        "folder_id": folder_id,
        "filename": filename,
        "timestamp": datetime.utcnow().isoformat(),
    }

    for automation_id in automation_ids:
        execute_automation_task.delay(automation_id, trigger_data)

    logger.info(f"Triggered {len(automation_ids)} automations for document upload")

    # Also check for AI Tables monitoring this folder
    async def _get_ai_tables():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import AITableRepository

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            table_repo = AITableRepository(session)
            folder_uuid = UUID(folder_id) if folder_id else None
            
            # Simple check: get all active tables and filter by folder
            # Ideally we would have a get_by_folder method in AITableRepository
            # For now, we'll fetch active ones and filter in python if needed, 
            # or rely on list_tables filtering
            tables = await table_repo.list_tables(limit=100)
            
            matching_ids = []
            for table in tables:
                if table.folder_scope and str(table.folder_scope) == folder_id:
                    matching_ids.append(str(table.id))
            
            result = matching_ids
        
        await session_maker.kw['bind'].dispose()
        return result

    try:
        from app.worker.tasks.ai_table_tasks import process_document_for_table_task
        
        table_ids = run_async(_get_ai_tables())
        
        for table_id in table_ids:
            process_document_for_table_task.delay(table_id, document_id)
            
        if table_ids:
            logger.info(f"Triggered {len(table_ids)} AI Tables for document upload")
            
        return {"triggered_automations": len(automation_ids), "triggered_tables": len(table_ids)}
    except Exception as e:
        logger.error(f"Failed to trigger AI tables: {e}")
        # Don't fail the whole task if AI table triggering fails
        return {"triggered_automations": len(automation_ids), "triggered_tables": 0, "error": str(e)}


@celery_app.task
def on_document_processed(document_id: str, chunk_count: int, success: bool):
    """Handle document processed event.

    Triggers automations with file_processed triggers.

    Args:
        document_id: UUID string of the processed document
        chunk_count: Number of chunks created
        success: Whether processing succeeded
    """
    logger.info(f"Document processed event: {document_id}, success={success}")

    if not success:
        return {"triggered": 0, "reason": "processing_failed"}

    async def _get_automations():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import AutomationRepository
        from app.domain.entities.automation import TriggerType

        session_maker = create_worker_session_maker()

        async with session_maker() as session:
            automation_repo = AutomationRepository(session)

            automations = await automation_repo.get_by_trigger(
                TriggerType.FILE_PROCESSED,
            )

            result = [str(a.id) for a in automations]

        await session_maker.kw['bind'].dispose()
        return result

    automation_ids = run_async(_get_automations())

    trigger_data = {
        "event": "file_processed",
        "document_id": document_id,
        "chunk_count": chunk_count,
        "timestamp": datetime.utcnow().isoformat(),
    }

    for automation_id in automation_ids:
        execute_automation_task.delay(automation_id, trigger_data)

    logger.info(f"Triggered {len(automation_ids)} automations for document processing")
    return {"triggered": len(automation_ids)}
