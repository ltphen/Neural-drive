"""Celery tasks for AI Table operations."""
import logging
from uuid import UUID

from app.worker.celery_app import celery_app
from app.worker.utils import run_async

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def process_document_for_table_task(self, table_id: str, document_id: str):
    """Process a single document for a specific AI Table.
    
    Args:
        table_id: UUID string of the AI Table
        document_id: UUID string of the document
    """
    logger.info(f"Processing document {document_id} for table {table_id}")

    async def _execute():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import (
            AITableRepository,
            DocumentRepository,
            ChunkRepository,
        )
        from app.application.services.ai_table_service import AITableService
        from app.dependencies import get_llm_adapter

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            # Initialize repositories and services
            table_repo = AITableRepository(session)
            document_repo = DocumentRepository(session)
            chunk_repo = ChunkRepository(session)
            llm = get_llm_adapter()

            service = AITableService(
                table_repo=table_repo,
                document_repo=document_repo,
                chunk_repo=chunk_repo,
                llm=llm,
            )

            # Process the document
            await service.process_documents(
                table_id=UUID(table_id),
                document_ids=[document_id],
            )
            
            await session.commit()
            
        await session_maker.kw['bind'].dispose()

    try:
        run_async(_execute())
        logger.info(f"Successfully processed document {document_id} for table {table_id}")
    except Exception as e:
        logger.error(f"Failed to process document {document_id} for table {table_id}: {e}")
        # Retry only on system errors, not processing errors which are handled by service
        raise self.retry(exc=e)
