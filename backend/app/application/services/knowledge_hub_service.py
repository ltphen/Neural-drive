"""Knowledge Hub service for intelligent document collections."""
import logging
from datetime import datetime
from typing import Optional
from uuid import UUID

from app.domain.entities.knowledge_hub import (
    InclusionRule,
    InclusionRuleType,
    KnowledgeHub,
    RAGConfig,
)
from app.domain.entities.document import Document
from app.infrastructure.database.repositories import (
    KnowledgeHubRepository,
    DocumentRepository,
    FolderRepository,
    ChunkRepository,
)

logger = logging.getLogger(__name__)


class KnowledgeHubService:
    """Service for managing Knowledge Hubs and their document collections."""

    def __init__(
        self,
        hub_repo: KnowledgeHubRepository,
        document_repo: DocumentRepository,
        folder_repo: FolderRepository,
        chunk_repo: ChunkRepository,
    ):
        self.hub_repo = hub_repo
        self.document_repo = document_repo
        self.folder_repo = folder_repo
        self.chunk_repo = chunk_repo

    async def create_hub(
        self,
        name: str,
        description: Optional[str] = None,
        icon: Optional[str] = None,
        color: Optional[str] = None,
        document_ids: Optional[list[UUID]] = None,
        folder_ids: Optional[list[UUID]] = None,
        is_public: bool = False,
        rag_config: Optional[dict] = None,
    ) -> KnowledgeHub:
        """Create a new knowledge hub.

        Args:
            name: Hub name
            description: Optional description
            icon: Optional icon name
            color: Optional color code
            document_ids: Initial document IDs to include
            folder_ids: Initial folder IDs to include
            is_public: Whether the hub is public
            rag_config: Optional RAG configuration

        Returns:
            Created KnowledgeHub entity
        """
        hub = KnowledgeHub(
            name=name,
            description=description,
            icon=icon,
            color=color,
            document_ids=document_ids or [],
            folder_ids=folder_ids or [],
            is_public=is_public,
        )

        if rag_config:
            hub.rag_config = RAGConfig.from_dict(rag_config)

        # Calculate initial stats
        await self._update_hub_stats(hub)

        created = await self.hub_repo.create(hub)
        logger.info(f"Created Knowledge Hub: {created.id} - {created.name}")
        return created

    async def get_hub(self, hub_id: UUID) -> Optional[KnowledgeHub]:
        """Get a knowledge hub by ID."""
        return await self.hub_repo.get_by_id(hub_id)

    async def list_hubs(
        self,
        is_public: Optional[bool] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[KnowledgeHub]:
        """List knowledge hubs with optional filters."""
        return await self.hub_repo.get_all(
            is_public=is_public,
            limit=limit,
            offset=offset,
        )

    async def update_hub(
        self,
        hub_id: UUID,
        name: Optional[str] = None,
        description: Optional[str] = None,
        icon: Optional[str] = None,
        color: Optional[str] = None,
        is_public: Optional[bool] = None,
        rag_config: Optional[dict] = None,
    ) -> Optional[KnowledgeHub]:
        """Update a knowledge hub's properties."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        if name:
            hub.name = name
        if description is not None:
            hub.description = description
        if icon is not None:
            hub.icon = icon
        if color is not None:
            hub.color = color
        if is_public is not None:
            hub.is_public = is_public
        if rag_config is not None:
            hub.rag_config = RAGConfig.from_dict(rag_config)

        hub.updated_at = datetime.utcnow()
        return await self.hub_repo.update(hub)

    async def delete_hub(self, hub_id: UUID) -> bool:
        """Delete a knowledge hub."""
        return await self.hub_repo.delete(hub_id)

    async def add_documents(
        self,
        hub_id: UUID,
        document_ids: list[UUID],
    ) -> Optional[KnowledgeHub]:
        """Add documents to a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        added = 0
        for doc_id in document_ids:
            # Verify document exists
            doc = await self.document_repo.get_by_id(doc_id)
            if doc and hub.add_document(doc_id):
                added += 1

        if added > 0:
            await self._update_hub_stats(hub)
            return await self.hub_repo.update(hub)
        return hub

    async def remove_documents(
        self,
        hub_id: UUID,
        document_ids: list[UUID],
    ) -> Optional[KnowledgeHub]:
        """Remove documents from a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        removed = 0
        for doc_id in document_ids:
            if hub.remove_document(doc_id):
                removed += 1

        if removed > 0:
            await self._update_hub_stats(hub)
            return await self.hub_repo.update(hub)
        return hub

    async def add_folders(
        self,
        hub_id: UUID,
        folder_ids: list[UUID],
    ) -> Optional[KnowledgeHub]:
        """Add folders to a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        added = 0
        for folder_id in folder_ids:
            # Verify folder exists
            folder = await self.folder_repo.get_by_id(folder_id)
            if folder and hub.add_folder(folder_id):
                added += 1

        if added > 0:
            await self._update_hub_stats(hub)
            return await self.hub_repo.update(hub)
        return hub

    async def remove_folders(
        self,
        hub_id: UUID,
        folder_ids: list[UUID],
    ) -> Optional[KnowledgeHub]:
        """Remove folders from a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        removed = 0
        for folder_id in folder_ids:
            if hub.remove_folder(folder_id):
                removed += 1

        if removed > 0:
            await self._update_hub_stats(hub)
            return await self.hub_repo.update(hub)
        return hub

    async def add_inclusion_rule(
        self,
        hub_id: UUID,
        rule_type: str,
        value: str,
        operator: str = "equals",
    ) -> Optional[KnowledgeHub]:
        """Add an auto-inclusion rule to a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        rule = InclusionRule(
            type=InclusionRuleType(rule_type),
            value=value,
            operator=operator,
        )
        hub.add_inclusion_rule(rule)
        return await self.hub_repo.update(hub)

    async def remove_inclusion_rule(
        self,
        hub_id: UUID,
        rule_index: int,
    ) -> Optional[KnowledgeHub]:
        """Remove an auto-inclusion rule from a hub."""
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        if hub.remove_inclusion_rule(rule_index):
            return await self.hub_repo.update(hub)
        return hub

    async def get_hub_documents(
        self,
        hub_id: UUID,
    ) -> list[UUID]:
        """Get all document IDs for a hub (explicit + from folders).

        This resolves folder_ids to actual document IDs.
        """
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return []

        all_doc_ids = set(hub.document_ids)

        # Get documents from included folders
        for folder_id in hub.folder_ids:
            folder_docs = await self.document_repo.get_by_folder(folder_id)
            for doc in folder_docs:
                all_doc_ids.add(doc.id)

        # TODO: Apply auto-inclusion rules

        return list(all_doc_ids)

    async def get_hub_context_sources(
        self,
        hub_id: UUID,
    ) -> tuple[list[UUID], list[UUID]]:
        """Get document and folder IDs for search context.

        Returns:
            Tuple of (document_ids, folder_ids) for search service
        """
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return [], []

        return hub.get_all_document_sources()

    async def refresh_hub_index(
        self,
        hub_id: UUID,
    ) -> Optional[KnowledgeHub]:
        """Refresh hub statistics and index.

        Called when documents are added/removed or periodically.
        """
        hub = await self.hub_repo.get_by_id(hub_id)
        if not hub:
            return None

        await self._update_hub_stats(hub)
        return await self.hub_repo.update(hub)

    async def _update_hub_stats(self, hub: KnowledgeHub) -> None:
        """Update hub statistics (document count, chunk count)."""
        all_doc_ids = set(hub.document_ids)

        # Get documents from folders
        for folder_id in hub.folder_ids:
            folder_docs = await self.document_repo.get_by_folder(folder_id)
            for doc in folder_docs:
                all_doc_ids.add(doc.id)

        # Count total chunks
        total_chunks = 0
        for doc_id in all_doc_ids:
            chunks = await self.chunk_repo.get_by_document(doc_id)
            total_chunks += len(chunks)

        hub.update_stats(
            document_count=len(all_doc_ids),
            total_chunks=total_chunks,
        )

    async def get_hubs_for_document(
        self,
        document_id: UUID,
    ) -> list[KnowledgeHub]:
        """Get all hubs that contain a specific document."""
        return await self.hub_repo.get_hubs_containing_document(document_id)

    async def check_document_matches_rules(
        self,
        document: Document,
        hub: KnowledgeHub,
    ) -> bool:
        """Check if a document matches a hub's auto-inclusion rules."""
        if not hub.auto_include_rules:
            return False

        for rule in hub.auto_include_rules:
            if not rule.enabled:
                continue

            if self._document_matches_rule(document, rule):
                return True

        return False

    def _document_matches_rule(
        self,
        document: Document,
        rule: InclusionRule,
    ) -> bool:
        """Check if a document matches a single rule."""
        if rule.type == InclusionRuleType.FILE_TYPE:
            # Match by file extension
            ext = document.name.rsplit(".", 1)[-1].lower() if "." in document.name else ""
            return self._match_value(ext, rule.value, rule.operator)

        elif rule.type == InclusionRuleType.NAME_PATTERN:
            return self._match_value(document.name, rule.value, rule.operator)

        elif rule.type == InclusionRuleType.TAG:
            tags = document.metadata.get("tags", [])
            return any(
                self._match_value(tag, rule.value, rule.operator)
                for tag in tags
            )

        elif rule.type == InclusionRuleType.METADATA_FIELD:
            # Format: "field_name:expected_value"
            if ":" in rule.value:
                field, expected = rule.value.split(":", 1)
                actual = document.metadata.get(field, "")
                return self._match_value(str(actual), expected, rule.operator)

        return False

    def _match_value(
        self,
        actual: str,
        expected: str,
        operator: str,
    ) -> bool:
        """Match a value using the specified operator."""
        actual_lower = actual.lower()
        expected_lower = expected.lower()

        if operator == "equals":
            return actual_lower == expected_lower
        elif operator == "contains":
            return expected_lower in actual_lower
        elif operator == "starts_with":
            return actual_lower.startswith(expected_lower)
        elif operator == "ends_with":
            return actual_lower.endswith(expected_lower)
        elif operator == "regex":
            import re
            try:
                return bool(re.match(expected, actual, re.IGNORECASE))
            except re.error:
                return False
        return False
