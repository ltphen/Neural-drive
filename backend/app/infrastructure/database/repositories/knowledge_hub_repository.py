"""Knowledge Hub repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.knowledge_hub import (
    KnowledgeHub,
    InclusionRule,
    RAGConfig,
)
from app.infrastructure.database.models import KnowledgeHubModel


class KnowledgeHubRepository:
    """Repository for Knowledge Hub CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, hub: KnowledgeHub) -> KnowledgeHub:
        """Create a new knowledge hub."""
        db_hub = KnowledgeHubModel(
            id=hub.id,
            name=hub.name,
            description=hub.description,
            icon=hub.icon,
            color=hub.color,
            document_ids=[str(d) for d in hub.document_ids],
            folder_ids=[str(f) for f in hub.folder_ids],
            auto_include_rules=[r.to_dict() for r in hub.auto_include_rules],
            rag_config=hub.rag_config.to_dict(),
            is_public=hub.is_public,
            extra_data=hub.metadata,
            document_count=hub.document_count,
            total_chunks=hub.total_chunks,
        )
        self.session.add(db_hub)
        await self.session.flush()
        return self._to_entity(db_hub)

    async def get_by_id(self, hub_id: UUID) -> Optional[KnowledgeHub]:
        """Get a knowledge hub by ID."""
        result = await self.session.execute(
            select(KnowledgeHubModel).where(KnowledgeHubModel.id == hub_id)
        )
        db_hub = result.scalar_one_or_none()
        return self._to_entity(db_hub) if db_hub else None

    async def get_all(
        self,
        is_public: Optional[bool] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[KnowledgeHub]:
        """Get all knowledge hubs with optional filters."""
        query = select(KnowledgeHubModel)

        if is_public is not None:
            query = query.where(KnowledgeHubModel.is_public == is_public)

        query = query.order_by(KnowledgeHubModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._to_entity(h) for h in result.scalars().all()]

    async def update(self, hub: KnowledgeHub) -> KnowledgeHub:
        """Update a knowledge hub."""
        await self.session.execute(
            update(KnowledgeHubModel)
            .where(KnowledgeHubModel.id == hub.id)
            .values(
                name=hub.name,
                description=hub.description,
                icon=hub.icon,
                color=hub.color,
                document_ids=[str(d) for d in hub.document_ids],
                folder_ids=[str(f) for f in hub.folder_ids],
                auto_include_rules=[r.to_dict() for r in hub.auto_include_rules],
                rag_config=hub.rag_config.to_dict(),
                is_public=hub.is_public,
                extra_data=hub.metadata,
                last_indexed_at=hub.last_indexed_at,
                document_count=hub.document_count,
                total_chunks=hub.total_chunks,
            )
        )
        await self.session.flush()
        return hub

    async def delete(self, hub_id: UUID) -> bool:
        """Delete a knowledge hub."""
        result = await self.session.execute(
            delete(KnowledgeHubModel).where(KnowledgeHubModel.id == hub_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def count(self) -> int:
        """Count all knowledge hubs."""
        result = await self.session.execute(
            select(func.count(KnowledgeHubModel.id))
        )
        return result.scalar() or 0

    async def add_document(self, hub_id: UUID, document_id: UUID) -> bool:
        """Add a document to a hub."""
        hub = await self.get_by_id(hub_id)
        if not hub:
            return False

        if hub.add_document(document_id):
            await self.update(hub)
            return True
        return False

    async def remove_document(self, hub_id: UUID, document_id: UUID) -> bool:
        """Remove a document from a hub."""
        hub = await self.get_by_id(hub_id)
        if not hub:
            return False

        if hub.remove_document(document_id):
            await self.update(hub)
            return True
        return False

    async def add_folder(self, hub_id: UUID, folder_id: UUID) -> bool:
        """Add a folder to a hub."""
        hub = await self.get_by_id(hub_id)
        if not hub:
            return False

        if hub.add_folder(folder_id):
            await self.update(hub)
            return True
        return False

    async def remove_folder(self, hub_id: UUID, folder_id: UUID) -> bool:
        """Remove a folder from a hub."""
        hub = await self.get_by_id(hub_id)
        if not hub:
            return False

        if hub.remove_folder(folder_id):
            await self.update(hub)
            return True
        return False

    async def get_hubs_containing_document(
        self, document_id: UUID
    ) -> list[KnowledgeHub]:
        """Get all hubs that contain a specific document."""
        # This query checks if the document_id is in the JSONB array
        query = select(KnowledgeHubModel).where(
            KnowledgeHubModel.document_ids.contains([str(document_id)])
        )
        result = await self.session.execute(query)
        return [self._to_entity(h) for h in result.scalars().all()]

    async def get_hubs_containing_folder(
        self, folder_id: UUID
    ) -> list[KnowledgeHub]:
        """Get all hubs that include a specific folder."""
        query = select(KnowledgeHubModel).where(
            KnowledgeHubModel.folder_ids.contains([str(folder_id)])
        )
        result = await self.session.execute(query)
        return [self._to_entity(h) for h in result.scalars().all()]

    def _to_entity(self, model: KnowledgeHubModel) -> KnowledgeHub:
        """Convert database model to domain entity."""
        document_ids = [
            UUID(d) for d in (model.document_ids or [])
            if d and isinstance(d, str)
        ]
        folder_ids = [
            UUID(f) for f in (model.folder_ids or [])
            if f and isinstance(f, str)
        ]
        auto_include_rules = [
            InclusionRule.from_dict(r)
            for r in (model.auto_include_rules or [])
        ]
        rag_config = RAGConfig.from_dict(model.rag_config or {})

        return KnowledgeHub(
            id=model.id,
            name=model.name,
            description=model.description,
            icon=model.icon,
            color=model.color,
            document_ids=document_ids,
            folder_ids=folder_ids,
            auto_include_rules=auto_include_rules,
            rag_config=rag_config,
            is_public=model.is_public or False,
            metadata=model.extra_data or {},
            created_at=model.created_at,
            updated_at=model.updated_at,
            last_indexed_at=model.last_indexed_at,
            document_count=model.document_count or 0,
            total_chunks=model.total_chunks or 0,
        )
