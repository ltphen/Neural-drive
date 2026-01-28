"""Document repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.entities.document import Document, DocumentStatus, DocumentType
from app.infrastructure.database.models import DocumentModel


class DocumentRepository:
    """Repository for document CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, document: Document) -> Document:
        """Create a new document."""
        db_document = DocumentModel(
            id=document.id,
            name=document.name,
            mime_type=document.mime_type,
            size=document.size,
            folder_id=document.folder_id,
            status=document.status,
            document_type=document.document_type,
            storage_path=document.storage_path,
            content_hash=document.content_hash,
            extra_data=document.metadata,
            content=document.content,
        )
        self.session.add(db_document)
        await self.session.flush()
        return self._to_entity(db_document)

    async def get_by_id(self, document_id: UUID) -> Optional[Document]:
        """Get a document by ID."""
        result = await self.session.execute(
            select(DocumentModel).where(DocumentModel.id == document_id)
        )
        db_document = result.scalar_one_or_none()
        return self._to_entity(db_document) if db_document else None

    async def get_all(
        self,
        folder_id: Optional[UUID] = None,
        status: Optional[DocumentStatus] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Document]:
        """Get all documents with optional filtering.
        
        Args:
            folder_id: Optional folder filter
            status: Optional status filter
            limit: Maximum results (default 100)
            offset: Pagination offset (default 0)
            
        Returns:
            List of matching documents
        """
        query = select(DocumentModel)
        
        if folder_id:
            query = query.where(DocumentModel.folder_id == folder_id)
            
        if status:
            query = query.where(DocumentModel.status == status)
            
        # Default sort by created_at desc
        query = query.order_by(DocumentModel.created_at.desc())
        query = query.limit(limit).offset(offset)
        
        result = await self.session.execute(query)
        return [self._to_entity(d) for d in result.scalars().all()]

    async def get_by_folder(
        self,
        folder_id: Optional[UUID],
        limit: int = 100,
        offset: int = 0,
    ) -> list[Document]:
        """Get documents in a folder."""
        query = select(DocumentModel)
        if folder_id is None:
            query = query.where(DocumentModel.folder_id.is_(None))
        else:
            query = query.where(DocumentModel.folder_id == folder_id)

        query = query.order_by(DocumentModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._to_entity(d) for d in result.scalars().all()]

    async def get_by_status(
        self,
        status: DocumentStatus,
        limit: int = 100,
    ) -> list[Document]:
        """Get documents by status."""
        result = await self.session.execute(
            select(DocumentModel)
            .where(DocumentModel.status == status)
            .order_by(DocumentModel.created_at.asc())
            .limit(limit)
        )
        return [self._to_entity(d) for d in result.scalars().all()]

    async def update(self, document: Document) -> Document:
        """Update a document."""
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document.id)
            .values(
                name=document.name,
                status=document.status,
                storage_path=document.storage_path,
                content_hash=document.content_hash,
                chunk_count=document.chunk_count,
                processed_at=document.processed_at,
                error_message=document.error_message,
                extra_data=document.metadata,
                content=document.content,
            )
        )
        await self.session.flush()
        return document

    async def update_content(
        self,
        document_id: UUID,
        content: str,
        name: Optional[str] = None,
    ) -> Optional[Document]:
        """Update document content and optionally its name.

        Args:
            document_id: ID of the document to update
            content: New content text
            name: Optional new name for the document

        Returns:
            Updated document or None if not found
        """
        from datetime import datetime

        values = {
            "content": content,
            "size": len(content.encode("utf-8")),
            "updated_at": datetime.utcnow(),
        }
        if name is not None:
            values["name"] = name

        result = await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(**values)
            .returning(DocumentModel)
        )
        await self.session.flush()

        row = result.scalar_one_or_none()
        return self._to_entity(row) if row else None

    async def delete(self, document_id: UUID) -> bool:
        """Delete a document."""
        result = await self.session.execute(
            delete(DocumentModel).where(DocumentModel.id == document_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def count_by_folder(self, folder_id: Optional[UUID]) -> int:
        """Count documents in a folder."""
        from sqlalchemy import func

        query = select(func.count(DocumentModel.id))
        if folder_id is None:
            query = query.where(DocumentModel.folder_id.is_(None))
        else:
            query = query.where(DocumentModel.folder_id == folder_id)

        result = await self.session.execute(query)
        return result.scalar() or 0

    def _to_entity(self, model: DocumentModel) -> Document:
        """Convert database model to domain entity."""
        return Document(
            id=model.id,
            name=model.name,
            mime_type=model.mime_type,
            size=model.size,
            folder_id=model.folder_id,
            status=model.status,
            document_type=model.document_type,
            storage_path=model.storage_path,
            content_hash=model.content_hash,
            chunk_count=model.chunk_count,
            metadata=model.extra_data or {},
            created_at=model.created_at,
            updated_at=model.updated_at,
            processed_at=model.processed_at,
            error_message=model.error_message,
            summary=model.summary,
            summary_embedding=list(model.summary_embedding) if model.summary_embedding is not None else None,
            content=model.content,
        )

    async def search_by_summary(
        self,
        query_embedding: list[float],
        limit: int = 50,
        folder_ids: Optional[list[UUID]] = None,
        min_score: float = 0.0,
    ) -> list[tuple[Document, float]]:
        """Search documents by summary embedding similarity.
        
        Args:
            query_embedding: Query vector
            limit: Maximum results to return
            folder_ids: Optional filter by folders
            min_score: Minimum similarity score (0-1)
            
        Returns:
            List of (Document, score) tuples ordered by similarity
        """
        # Cosine distance (1 - similarity)
        distance = DocumentModel.summary_embedding.cosine_distance(query_embedding)
        score = (1 - distance).label("score")
        
        query = (
            select(DocumentModel, score)
            .where(DocumentModel.summary_embedding.isnot(None))
        )
        
        if folder_ids:
            query = query.where(DocumentModel.folder_id.in_(folder_ids))
        
        query = (
            query.where((1 - distance) >= min_score)
            .order_by(distance)
            .limit(limit)
        )
        
        result = await self.session.execute(query)
        rows = result.all()
        
        return [(self._to_entity(row.DocumentModel), row.score) for row in rows]

    async def update_summary(
        self,
        document_id: UUID,
        summary: str,
        summary_embedding: list[float],
    ) -> None:
        """Update document summary and its embedding.
        
        Args:
            document_id: ID of the document to update
            summary: Generated summary text
            summary_embedding: Embedding vector for the summary
        """
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                summary=summary,
                summary_embedding=summary_embedding,
            )
        )
        await self.session.flush()

    async def search_by_name(
        self,
        name_pattern: str,
        folder_ids: Optional[list[UUID]] = None,
        limit: int = 50,
    ) -> list[Document]:
        """Search documents by filename pattern (case-insensitive).
        
        Args:
            name_pattern: Pattern to search for in document names
            folder_ids: Optional filter by folders
            limit: Maximum results to return
            
        Returns:
            List of matching documents
        """
        query = (
            select(DocumentModel)
            .where(DocumentModel.name.ilike(f"%{name_pattern}%"))
        )
        
        if folder_ids:
            query = query.where(DocumentModel.folder_id.in_(folder_ids))
        
        query = query.order_by(DocumentModel.created_at.desc()).limit(limit)
        
        result = await self.session.execute(query)
        return [self._to_entity(d) for d in result.scalars().all()]
    async def update_status(
        self,
        document_id: UUID,
        status: DocumentStatus,
        error_message: Optional[str] = None,
    ) -> None:
        """Update document status only.
        
        Args:
            document_id: Document ID
            status: New status
            error_message: Optional error message
        """
        values = {"status": status, "error_message": error_message}
        
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(**values)
        )
        await self.session.flush()

    async def mark_processing(
        self,
        document_id: UUID,
    ) -> None:
        """Mark document as processing."""
        from datetime import datetime
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                status=DocumentStatus.PROCESSING,
                processed_at=datetime.utcnow(),
                error_message=None
            )
        )
        await self.session.flush()

    async def mark_completed(
        self,
        document_id: UUID,
        chunk_count: int,
        metadata: dict,
    ) -> None:
        """Mark document as completed with updated metadata.
        
        Args:
            document_id: Document ID
            chunk_count: Number of chunks
            metadata: Updated metadata from parsing
        """
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                status=DocumentStatus.COMPLETED,
                chunk_count=chunk_count,
                # Use jsonb_merge or just update if we trust the parser
                extra_data=metadata, 
                error_message=None
            )
        )
        await self.session.flush()

    async def mark_failed(
        self,
        document_id: UUID,
        error_message: str,
    ) -> None:
        """Mark document as failed."""
        await self.session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                status=DocumentStatus.FAILED,
                error_message=error_message
            )
        )
        await self.session.flush()

