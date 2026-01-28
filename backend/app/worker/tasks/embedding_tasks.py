"""Celery tasks for embedding operations."""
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


@celery_app.task(bind=True, max_retries=3, default_retry_delay=30)
def generate_embeddings_task(self, chunk_ids: list[str]):
    """Generate embeddings for specific chunks.

    Args:
        chunk_ids: List of chunk UUID strings
    """
    logger.info(f"Generating embeddings for {len(chunk_ids)} chunks")

    async def _generate():
        from app.infrastructure.database.connection import AsyncSessionLocal
        from app.infrastructure.database.repositories import ChunkRepository
        from app.dependencies import get_embedding_adapter
        from sqlalchemy import select, update
        from app.infrastructure.database.models import ChunkModel

        embedding = get_embedding_adapter()

        async with AsyncSessionLocal() as session:
            # Get chunks
            chunk_uuids = [UUID(cid) for cid in chunk_ids]
            result = await session.execute(
                select(ChunkModel).where(ChunkModel.id.in_(chunk_uuids))
            )
            chunks = result.scalars().all()

            if not chunks:
                return {"status": "no_chunks", "count": 0}

            # Generate embeddings in batch
            texts = [c.content for c in chunks]
            embeddings = await embedding.embed_texts(texts)

            # Update chunks
            for chunk, emb_result in zip(chunks, embeddings):
                await session.execute(
                    update(ChunkModel)
                    .where(ChunkModel.id == chunk.id)
                    .values(embedding=emb_result.embedding)
                )

            await session.commit()

            return {
                "status": "completed",
                "count": len(chunks),
            }

    try:
        return run_async(_generate())
    except Exception as e:
        logger.error(f"Embedding generation failed: {e}")
        raise self.retry(exc=e)


@celery_app.task
def reindex_all_documents():
    """Reindex all documents (regenerate all embeddings).

    This is useful when changing embedding models.
    """
    logger.info("Starting full reindex")

    async def _reindex_all():
        from app.infrastructure.database.connection import AsyncSessionLocal
        from app.infrastructure.database.repositories import DocumentRepository
        from app.domain.entities.document import DocumentStatus

        async with AsyncSessionLocal() as session:
            document_repo = DocumentRepository(session)

            # Get all completed documents
            documents = await document_repo.get_by_status(
                DocumentStatus.COMPLETED,
                limit=1000,
            )

            return [str(doc.id) for doc in documents]

    document_ids = run_async(_reindex_all())

    # Queue each for reindexing
    from app.worker.tasks.ingestion_tasks import reindex_document_task

    for doc_id in document_ids:
        reindex_document_task.delay(doc_id)

    logger.info(f"Queued {len(document_ids)} documents for reindexing")
    return {"queued": len(document_ids)}


@celery_app.task
def cleanup_orphaned_embeddings():
    """Clean up embeddings for deleted documents."""
    logger.info("Cleaning up orphaned embeddings")

    async def _cleanup():
        from app.infrastructure.database.connection import AsyncSessionLocal
        from sqlalchemy import text

        async with AsyncSessionLocal() as session:
            # Delete chunks without valid documents
            result = await session.execute(
                text("""
                    DELETE FROM document_chunks
                    WHERE document_id NOT IN (SELECT id FROM documents)
                """)
            )
            await session.commit()
            return result.rowcount

    deleted = run_async(_cleanup())
    logger.info(f"Deleted {deleted} orphaned chunks")
    return {"deleted": deleted}
