"""Chunk repository for database operations with vector search."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, delete, func, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.chunk import Chunk, ChunkWithScore
from app.infrastructure.database.models import ChunkModel, DocumentModel


class ChunkRepository:
    """Repository for chunk CRUD and vector search operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, chunk: Chunk) -> Chunk:
        """Create a new chunk."""
        db_chunk = ChunkModel(
            id=chunk.id,
            document_id=chunk.document_id,
            content=chunk.content,
            chunk_index=chunk.chunk_index,
            embedding=chunk.embedding,
            token_count=chunk.token_count,
            char_count=chunk.char_count,
            page_number=chunk.page_number,
            section_title=chunk.section_title,
            extra_data=chunk.metadata,
        )
        self.session.add(db_chunk)
        await self.session.flush()
        return self._to_entity(db_chunk)

    async def create_batch(self, chunks: list[Chunk]) -> list[Chunk]:
        """Create multiple chunks in batch."""
        db_chunks = [
            ChunkModel(
                id=chunk.id,
                document_id=chunk.document_id,
                content=chunk.content,
                chunk_index=chunk.chunk_index,
                embedding=chunk.embedding,
                token_count=chunk.token_count,
                char_count=chunk.char_count,
                page_number=chunk.page_number,
                section_title=chunk.section_title,
                extra_data=chunk.metadata,
            )
            for chunk in chunks
        ]
        self.session.add_all(db_chunks)
        await self.session.flush()
        return [self._to_entity(c) for c in db_chunks]

    async def get_by_document(self, document_id: UUID) -> list[Chunk]:
        """Get all chunks for a document."""
        result = await self.session.execute(
            select(ChunkModel)
            .where(ChunkModel.document_id == document_id)
            .order_by(ChunkModel.chunk_index)
        )
        return [self._to_entity(c) for c in result.scalars().all()]

    async def delete_by_document(self, document_id: UUID) -> int:
        """Delete all chunks for a document."""
        result = await self.session.execute(
            delete(ChunkModel).where(ChunkModel.document_id == document_id)
        )
        await self.session.flush()
        return result.rowcount

    async def search_similar(
        self,
        query_embedding: list[float],
        limit: int = 10,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        min_score: float = 0.0,
    ) -> list[ChunkWithScore]:
        """Search for similar chunks using cosine similarity.

        Args:
            query_embedding: Query vector
            limit: Maximum results to return
            folder_ids: Optional filter by folders
            document_ids: Optional filter by documents
            min_score: Minimum similarity score (0-1)

        Returns:
            List of chunks with similarity scores
        """
        # Build the query with cosine distance
        # pgvector uses <=> for cosine distance (1 - similarity)
        distance = ChunkModel.embedding.cosine_distance(query_embedding)
        score = (1 - distance).label("score")

        query = (
            select(ChunkModel, score, DocumentModel.name.label("doc_name"))
            .join(DocumentModel, ChunkModel.document_id == DocumentModel.id)
            .where(ChunkModel.embedding.isnot(None))
        )

        # Apply filters
        if folder_ids:
            query = query.where(DocumentModel.folder_id.in_(folder_ids))
        if document_ids:
            query = query.where(ChunkModel.document_id.in_(document_ids))

        # Filter by minimum score and order by similarity
        query = (
            query.where((1 - distance) >= min_score)
            .order_by(distance)
            .limit(limit)
        )

        result = await self.session.execute(query)
        rows = result.all()

        return [
            ChunkWithScore(
                chunk=self._to_entity(row.ChunkModel),
                score=row.score,
                document_name=row.doc_name,
            )
            for row in rows
        ]

    async def hybrid_search(
        self,
        query_embedding: list[float],
        keyword_query: str,
        limit: int = 10,
        vector_weight: float = 0.7,
        folder_ids: Optional[list[UUID]] = None,
    ) -> list[ChunkWithScore]:
        """Hybrid search combining vector similarity and keyword matching.

        Args:
            query_embedding: Query vector
            keyword_query: Text query for keyword search
            limit: Maximum results to return
            vector_weight: Weight for vector score (0-1), keyword gets 1-weight
            folder_ids: Optional filter by folders

        Returns:
            List of chunks with combined scores
        """
        keyword_weight = 1 - vector_weight

        # Vector similarity score
        distance = ChunkModel.embedding.cosine_distance(query_embedding)
        vector_score = 1 - distance

        # Full-text search with ts_rank
        # Using plainto_tsquery for simple keyword matching
        ts_query = func.plainto_tsquery("english", keyword_query)
        ts_vector = func.to_tsvector("english", ChunkModel.content)
        keyword_score = func.ts_rank(ts_vector, ts_query)

        # Combined score
        combined_score = (
            vector_weight * vector_score + keyword_weight * keyword_score
        ).label("score")

        query = (
            select(ChunkModel, combined_score, DocumentModel.name.label("doc_name"))
            .join(DocumentModel, ChunkModel.document_id == DocumentModel.id)
            .where(ChunkModel.embedding.isnot(None))
        )

        if folder_ids:
            query = query.where(DocumentModel.folder_id.in_(folder_ids))

        query = query.order_by(combined_score.desc()).limit(limit)

        result = await self.session.execute(query)
        rows = result.all()

        return [
            ChunkWithScore(
                chunk=self._to_entity(row.ChunkModel),
                score=row.score,
                document_name=row.doc_name,
            )
            for row in rows
        ]

    async def count_by_document(self, document_id: UUID) -> int:
        """Count chunks for a document."""
        result = await self.session.execute(
            select(func.count(ChunkModel.id)).where(
                ChunkModel.document_id == document_id
            )
        )
        return result.scalar() or 0

    def _to_entity(self, model: ChunkModel) -> Chunk:
        """Convert database model to domain entity."""
        return Chunk(
            id=model.id,
            document_id=model.document_id,
            content=model.content,
            chunk_index=model.chunk_index,
            embedding=list(model.embedding) if model.embedding is not None else None,
            token_count=model.token_count,
            char_count=model.char_count,
            page_number=model.page_number,
            section_title=model.section_title,
            metadata=model.extra_data or {},
            created_at=model.created_at,
        )
