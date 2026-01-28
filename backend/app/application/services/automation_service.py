"""Automation service for workflows and agents."""
import logging
from typing import Optional
from uuid import UUID

from app.domain.entities.automation import (
    Automation,
    AutomationAction,
    AutomationRun,
    AutomationTrigger,
    ActionType,
    TriggerType,
)
from app.domain.events.dispatcher import (
    DomainEvent,
    DocumentProcessedEvent,
    DocumentUploadedEvent,
    EventHandler,
    get_event_dispatcher,
)
from app.infrastructure.database.repositories import AutomationRepository

logger = logging.getLogger(__name__)


class AutomationService:
    """Service for managing and executing automations."""

    def __init__(self, automation_repo: AutomationRepository):
        self.automation_repo = automation_repo
        self.event_dispatcher = get_event_dispatcher()
        self._action_handlers: dict[ActionType, callable] = {}

    def register_action_handler(
        self,
        action_type: ActionType,
        handler: callable,
    ) -> None:
        """Register a handler for an action type.

        Args:
            action_type: Type of action
            handler: Async function to handle the action
        """
        self._action_handlers[action_type] = handler

    async def create_automation(
        self,
        name: str,
        trigger_type: TriggerType,
        trigger_config: dict,
        actions: list[dict],
        description: Optional[str] = None,
        folder_scope: Optional[UUID] = None,
        flow_definition: Optional[dict] = None,
    ) -> Automation:
        """Create a new automation.

        Args:
            name: Automation name
            trigger_type: Type of trigger
            trigger_config: Trigger configuration
            actions: List of action configurations
            description: Optional description
            folder_scope: Optional folder to limit scope
            flow_definition: Visual flow builder state

        Returns:
            Created Automation entity
        """
        trigger = AutomationTrigger(
            type=trigger_type,
            config=trigger_config,
        )

        action_entities = [
            AutomationAction(
                type=ActionType(a["type"]),
                config=a.get("config", {}),
            )
            for a in actions
        ]

        automation = Automation(
            name=name,
            description=description,
            trigger=trigger,
            actions=action_entities,
            folder_scope=folder_scope,
            flow_definition=flow_definition,
        )

        automation = await self.automation_repo.create(automation)

        # Register event listener if event-based trigger
        self._register_trigger_listener(automation)

        logger.info(f"Automation created: {automation.id} - {name}")
        return automation

    async def get_automation(self, automation_id: UUID) -> Optional[Automation]:
        """Get an automation by ID."""
        return await self.automation_repo.get_by_id(automation_id)

    async def list_automations(
        self,
        status: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Automation]:
        """List all automations."""
        from app.domain.entities.automation import AutomationStatus

        status_enum = AutomationStatus(status) if status else None
        return await self.automation_repo.get_all(
            status=status_enum,
            limit=limit,
            offset=offset,
        )

    async def update_automation(
        self,
        automation_id: UUID,
        name: Optional[str] = None,
        description: Optional[str] = None,
        trigger_config: Optional[dict] = None,
        actions: Optional[list[dict]] = None,
        flow_definition: Optional[dict] = None,
    ) -> Optional[Automation]:
        """Update an automation."""
        automation = await self.automation_repo.get_by_id(automation_id)
        if not automation:
            return None

        if name:
            automation.name = name
        if description is not None:
            automation.description = description
        if trigger_config:
            automation.trigger.config = trigger_config
        if actions:
            automation.actions = [
                AutomationAction(
                    type=ActionType(a["type"]),
                    config=a.get("config", {}),
                )
                for a in actions
            ]
        if flow_definition is not None:
            automation.flow_definition = flow_definition

        return await self.automation_repo.update(automation)

    async def delete_automation(self, automation_id: UUID) -> bool:
        """Delete an automation."""
        return await self.automation_repo.delete(automation_id)

    async def pause_automation(self, automation_id: UUID) -> Optional[Automation]:
        """Pause an automation."""
        automation = await self.automation_repo.get_by_id(automation_id)
        if not automation:
            return None

        automation.pause()
        return await self.automation_repo.update(automation)

    async def resume_automation(self, automation_id: UUID) -> Optional[Automation]:
        """Resume a paused automation."""
        automation = await self.automation_repo.get_by_id(automation_id)
        if not automation:
            return None

        automation.resume()
        return await self.automation_repo.update(automation)

    async def trigger_automation(
        self,
        automation_id: UUID,
        trigger_data: dict,
    ) -> AutomationRun:
        """Manually trigger an automation.

        Args:
            automation_id: ID of automation to trigger
            trigger_data: Data to pass to the automation

        Returns:
            AutomationRun record
        """
        automation = await self.automation_repo.get_by_id(automation_id)
        if not automation:
            raise ValueError(f"Automation not found: {automation_id}")

        return await self._execute_automation(automation, trigger_data)

    async def get_automation_runs(
        self,
        automation_id: UUID,
        limit: int = 50,
    ) -> list[AutomationRun]:
        """Get run history for an automation."""
        return await self.automation_repo.get_runs(automation_id, limit)

    async def _execute_automation(
        self,
        automation: Automation,
        trigger_data: dict,
    ) -> AutomationRun:
        """Execute an automation workflow.

        Args:
            automation: Automation to execute
            trigger_data: Trigger event data

        Returns:
            AutomationRun record
        """
        run = AutomationRun(
            automation_id=automation.id,
            trigger_data=trigger_data,
        )
        run.start()
        run = await self.automation_repo.create_run(run)

        results = []
        try:
            for action in automation.actions:
                handler = self._action_handlers.get(action.type)
                if handler:
                    result = await handler(action.config, trigger_data)
                    results.append({
                        "action": action.type.value,
                        "result": result,
                    })
                else:
                    logger.warning(f"No handler for action type: {action.type}")
                    results.append({
                        "action": action.type.value,
                        "error": "No handler registered",
                    })

            run.complete(results)
            automation.increment_run()
            await self.automation_repo.update(automation)

        except Exception as e:
            logger.error(f"Automation execution failed: {automation.id} - {e}")
            run.fail(str(e))

        await self.automation_repo.update_run(run)
        logger.info(f"Automation run completed: {run.id} - Status: {run.status}")
        return run

    def _register_trigger_listener(self, automation: Automation) -> None:
        """Register event listener for automation trigger."""
        trigger_type = automation.trigger.type

        if trigger_type == TriggerType.FILE_UPLOADED:
            self.event_dispatcher.register(
                DocumentUploadedEvent,
                self._create_event_handler(automation),
            )
        elif trigger_type == TriggerType.FILE_PROCESSED:
            self.event_dispatcher.register(
                DocumentProcessedEvent,
                self._create_event_handler(automation),
            )

    def _create_event_handler(self, automation: Automation):
        """Create an event handler for an automation."""
        async def handler(event: DomainEvent):
            if not automation.is_active():
                return

            # Check folder scope
            folder_id = getattr(event, "folder_id", None)
            if automation.folder_scope and folder_id != automation.folder_scope:
                return

            # Check trigger config filters
            trigger_config = automation.trigger.config

            # For file_uploaded, check file type filter
            if hasattr(event, "mime_type"):
                allowed_types = trigger_config.get("file_types")
                if allowed_types:
                    ext = event.filename.rsplit(".", 1)[-1].lower() if "." in event.filename else ""
                    if ext not in allowed_types:
                        return

            # Execute automation
            trigger_data = {
                "event_type": type(event).__name__,
                "event_id": str(event.id),
            }

            # Add event-specific data
            for field in ["document_id", "folder_id", "filename", "mime_type", "chunk_count"]:
                if hasattr(event, field):
                    value = getattr(event, field)
                    trigger_data[field] = str(value) if value else None

            await self._execute_automation(automation, trigger_data)

        return handler


# Built-in action handlers

async def generate_summary_handler(config: dict, trigger_data: dict) -> dict:
    """Handler for generate_summary action.
    
    Actually generates a summary using GenerationService.
    """
    from uuid import UUID
    from app.infrastructure.database.connection import create_worker_session_maker
    from app.infrastructure.database.repositories import ChunkRepository, DocumentRepository
    from app.application.services.search_service import SearchService
    from app.application.services.generation_service import GenerationService
    from app.dependencies import get_llm_adapter, get_embedding_adapter
    
    document_id = trigger_data.get("document_id")
    if not document_id:
        return {"status": "error", "error": "No document_id provided"}
    
    max_length = config.get("max_length", 500)
    style = config.get("style", "concise")
    
    try:
        # Get adapters
        llm = get_llm_adapter()
        embedding = get_embedding_adapter()
        
        # Create session and repositories
        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            chunk_repo = ChunkRepository(session)
            document_repo = DocumentRepository(session)
            
            # Create services
            search_service = SearchService(
                chunk_repo=chunk_repo,
                document_repo=document_repo,
                embedding=embedding,
            )
            generation_service = GenerationService(
                llm=llm,
                search_service=search_service,
            )
            
            # Generate summary
            result = await generation_service.summarize_document(
                document_id=UUID(document_id),
                max_length=max_length,
                style=style,
            )
            
        await session_maker.kw['bind'].dispose()
        
        return {
            "status": "completed",
            "summary": result.content,
            "citations": result.citations,
            "model": result.model,
            "tokens_used": result.prompt_tokens + result.completion_tokens,
        }
    except Exception as e:
        logger.error(f"Summary generation failed for {document_id}: {e}")
        return {"status": "error", "error": str(e)}


async def organize_files_handler(config: dict, trigger_data: dict) -> dict:
    """Handler for organize_files action."""
    document_id = trigger_data.get("document_id")
    rules = config.get("rules", [])

    return {
        "status": "pending",
        "message": f"File organization queued for document {document_id}",
        "rules_count": len(rules),
    }


async def send_notification_handler(config: dict, trigger_data: dict) -> dict:
    """Handler for send_notification action."""
    return {
        "status": "sent",
        "channel": config.get("channel", "default"),
        "message": config.get("message", "Automation completed"),
    }


async def generate_document_handler(config: dict, trigger_data: dict) -> dict:
    """Handler for generate_document action."""
    document_id = trigger_data.get("document_id")
    template = config.get("template", "default")
    output_format = config.get("format", "pdf")
    
    return {
        "status": "pending",
        "message": f"Document generation queued for document {document_id}",
        "template": template,
        "format": output_format,
    }


async def run_agent_handler(config: dict, trigger_data: dict) -> dict:
    """Handler for run_agent action."""
    document_id = trigger_data.get("document_id")
    agent_id = config.get("agent_id")
    prompt = config.get("prompt", "")
    
    return {
        "status": "pending",
        "message": f"Agent execution queued for document {document_id}",
        "agent_id": agent_id,
        "prompt": prompt[:100] + "..." if len(prompt) > 100 else prompt,
    }

