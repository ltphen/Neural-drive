"""Celery tasks for document ingestion."""
import asyncio
import logging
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
def process_document_task(self, document_id: str):
    """Process a single document asynchronously.

    Args:
        document_id: UUID string of the document to process
    """
    logger.info(f"Processing document: {document_id}")

    async def _process():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import (
            DocumentRepository,
            ChunkRepository,
        )
        from app.infrastructure.adapters.storage.local_storage import LocalStorageAdapter
        from app.dependencies import get_embedding_adapter, get_llm_adapter
        from app.application.services.ingestion_service import IngestionService

        # Create isolate session maker for this task
        session_maker = create_worker_session_maker()
        
        async with session_maker() as session:
            document_repo = DocumentRepository(session)
            chunk_repo = ChunkRepository(session)
            storage = LocalStorageAdapter(settings.storage_path)
            embedding = get_embedding_adapter()
            llm = get_llm_adapter()

            ingestion_service = IngestionService(
                document_repo=document_repo,
                chunk_repo=chunk_repo,
                storage=storage,
                embedding=embedding,
                llm=llm,
            )

            try:
                document = await ingestion_service.process_document(UUID(document_id))
                await session.commit()
                return {
                    "status": "completed",
                    "document_id": document_id,
                    "chunk_count": document.chunk_count,
                }
            except Exception as e:
                await session.rollback()
                logger.error(f"Failed to process document {document_id}: {e}")
                raise
            finally:
                # Ensure engine is disposed
                await session_maker.kw['bind'].dispose()

    try:
        return run_async(_process())
    except Exception as e:
        logger.error(f"Task failed for document {document_id}: {e}")
        raise self.retry(exc=e)


@celery_app.task
def process_pending_documents():
    """Process all pending documents.

    This is a periodic task that checks for pending documents
    and queues them for processing.
    """
    logger.info("Checking for pending documents")

    async def _get_pending():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import DocumentRepository
        from app.domain.entities.document import DocumentStatus

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            document_repo = DocumentRepository(session)
            pending = await document_repo.get_by_status(
                DocumentStatus.PENDING,
                limit=10,
            )
            result = [str(doc.id) for doc in pending]
        
        await session_maker.kw['bind'].dispose()
        return result

    pending_ids = run_async(_get_pending())

    for doc_id in pending_ids:
        process_document_task.delay(doc_id)

    logger.info(f"Queued {len(pending_ids)} documents for processing")
    return {"queued": len(pending_ids)}


@celery_app.task(bind=True, max_retries=3, default_retry_delay=30)
def reindex_document_task(self, document_id: str):
    """Re-index a document (regenerate embeddings).

    Args:
        document_id: UUID string of the document to reindex
    """
    logger.info(f"Reindexing document: {document_id}")

    async def _reindex():
        from app.infrastructure.database.connection import create_worker_session_maker
        from app.infrastructure.database.repositories import ChunkRepository
        from app.dependencies import get_embedding_adapter

        session_maker = create_worker_session_maker()
        async with session_maker() as session:
            chunk_repo = ChunkRepository(session)
            embedding = get_embedding_adapter()

            # Get existing chunks
            chunks = await chunk_repo.get_by_document(UUID(document_id))

            if not chunks:
                return {"status": "no_chunks", "document_id": document_id}

            # Regenerate embeddings
            texts = [c.content for c in chunks]
            embeddings = await embedding.embed_texts(texts)

            # Update chunks with new embeddings
            for chunk, emb_result in zip(chunks, embeddings):
                chunk.embedding = emb_result.embedding

            # Delete and recreate chunks
            await chunk_repo.delete_by_document(UUID(document_id))
            await chunk_repo.create_batch(chunks)
            await session.commit()

            return {
                "status": "completed",
                "document_id": document_id,
                "chunk_count": len(chunks),
            }
        
        await session_maker.kw['bind'].dispose()

    try:
        return run_async(_reindex())
    except Exception as e:
        logger.error(f"Reindex failed for document {document_id}: {e}")
        raise self.retry(exc=e)


@celery_app.task
def bulk_process_documents(document_ids: list[str]):
    """Process multiple documents in sequence.

    Args:
        document_ids: List of document UUID strings
    """
    results = []
    for doc_id in document_ids:
        result = process_document_task.delay(doc_id)
        results.append({"document_id": doc_id, "task_id": result.id})

    return {"queued": len(results), "tasks": results}
