"""Folder repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.entities.folder import Folder
from app.infrastructure.database.models import FolderModel


class FolderRepository:
    """Repository for folder CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, folder: Folder) -> Folder:
        """Create a new folder."""
        db_folder = FolderModel(
            id=folder.id,
            name=folder.name,
            parent_id=folder.parent_id,
            description=folder.description,
            icon=folder.icon,
            color=folder.color,
            is_smart_folder=folder.is_smart_folder,
            smart_query=folder.smart_query,
            extra_data=folder.metadata,
        )
        self.session.add(db_folder)
        await self.session.flush()
        return self._to_entity(db_folder)

    async def get_by_id(self, folder_id: UUID) -> Optional[Folder]:
        """Get a folder by ID."""
        result = await self.session.execute(
            select(FolderModel).where(FolderModel.id == folder_id)
        )
        db_folder = result.scalar_one_or_none()
        return self._to_entity(db_folder) if db_folder else None

    async def get_children(self, parent_id: Optional[UUID]) -> list[Folder]:
        """Get child folders of a parent."""
        query = select(FolderModel)
        if parent_id is None:
            query = query.where(FolderModel.parent_id.is_(None))
        else:
            query = query.where(FolderModel.parent_id == parent_id)

        query = query.order_by(FolderModel.name)
        result = await self.session.execute(query)
        return [self._to_entity(f) for f in result.scalars().all()]

    async def get_all(self) -> list[Folder]:
        """Get all folders."""
        result = await self.session.execute(
            select(FolderModel).order_by(FolderModel.name)
        )
        return [self._to_entity(f) for f in result.scalars().all()]

    async def get_ancestors(self, folder_id: UUID) -> list[Folder]:
        """Get all ancestors of a folder (for breadcrumb)."""
        ancestors = []
        current_id = folder_id

        while current_id:
            result = await self.session.execute(
                select(FolderModel).where(FolderModel.id == current_id)
            )
            folder = result.scalar_one_or_none()
            if folder and folder.parent_id:
                parent_result = await self.session.execute(
                    select(FolderModel).where(FolderModel.id == folder.parent_id)
                )
                parent = parent_result.scalar_one_or_none()
                if parent:
                    ancestors.insert(0, self._to_entity(parent))
                    current_id = parent.parent_id
                else:
                    break
            else:
                break

        return ancestors

    async def update(self, folder: Folder) -> Folder:
        """Update a folder."""
        await self.session.execute(
            update(FolderModel)
            .where(FolderModel.id == folder.id)
            .values(
                name=folder.name,
                parent_id=folder.parent_id,
                description=folder.description,
                icon=folder.icon,
                color=folder.color,
                is_smart_folder=folder.is_smart_folder,
                smart_query=folder.smart_query,
                extra_data=folder.metadata,
            )
        )
        await self.session.flush()
        return folder

    async def delete(self, folder_id: UUID) -> bool:
        """Delete a folder (and cascade to children)."""
        result = await self.session.execute(
            delete(FolderModel).where(FolderModel.id == folder_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def move(self, folder_id: UUID, new_parent_id: Optional[UUID]) -> bool:
        """Move a folder to a new parent."""
        # Check for circular reference
        if new_parent_id:
            current = new_parent_id
            while current:
                if current == folder_id:
                    return False  # Would create circular reference
                result = await self.session.execute(
                    select(FolderModel.parent_id).where(FolderModel.id == current)
                )
                parent_id = result.scalar_one_or_none()
                current = parent_id

        await self.session.execute(
            update(FolderModel)
            .where(FolderModel.id == folder_id)
            .values(parent_id=new_parent_id)
        )
        await self.session.flush()
        return True

    def _to_entity(self, model: FolderModel) -> Folder:
        """Convert database model to domain entity."""
        return Folder(
            id=model.id,
            name=model.name,
            parent_id=model.parent_id,
            description=model.description,
            icon=model.icon,
            color=model.color,
            is_smart_folder=model.is_smart_folder,
            smart_query=model.smart_query,
            metadata=model.extra_data or {},
            created_at=model.created_at,
            updated_at=model.updated_at,
        )
