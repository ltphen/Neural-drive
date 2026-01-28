"""Knowledge Hub domain entity for intelligent document collections."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4


class InclusionRuleType(str, Enum):
    """Types of auto-inclusion rules for knowledge hubs."""
    FILE_TYPE = "file_type"
    NAME_PATTERN = "name_pattern"
    FOLDER_PATH = "folder_path"
    TAG = "tag"
    DATE_RANGE = "date_range"
    METADATA_FIELD = "metadata_field"


@dataclass
class InclusionRule:
    """Auto-inclusion rule for documents in a knowledge hub."""
    type: InclusionRuleType
    value: str
    operator: str = "equals"  # equals, contains, starts_with, ends_with, regex, gt, lt
    enabled: bool = True

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "type": self.type.value,
            "value": self.value,
            "operator": self.operator,
            "enabled": self.enabled,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "InclusionRule":
        """Create from dictionary."""
        return cls(
            type=InclusionRuleType(data["type"]),
            value=data["value"],
            operator=data.get("operator", "equals"),
            enabled=data.get("enabled", True),
        )


@dataclass
class RAGConfig:
    """RAG configuration for a knowledge hub."""
    chunk_size: int = 1000
    chunk_overlap: int = 200
    max_context_chunks: int = 10
    max_context_tokens: int = 4000
    min_similarity_score: float = 0.3
    use_reranking: bool = False
    include_document_summaries: bool = True
    context_window_strategy: str = "sliding"  # sliding, semantic, hybrid

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "chunk_size": self.chunk_size,
            "chunk_overlap": self.chunk_overlap,
            "max_context_chunks": self.max_context_chunks,
            "max_context_tokens": self.max_context_tokens,
            "min_similarity_score": self.min_similarity_score,
            "use_reranking": self.use_reranking,
            "include_document_summaries": self.include_document_summaries,
            "context_window_strategy": self.context_window_strategy,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "RAGConfig":
        """Create from dictionary."""
        return cls(
            chunk_size=data.get("chunk_size", 1000),
            chunk_overlap=data.get("chunk_overlap", 200),
            max_context_chunks=data.get("max_context_chunks", 10),
            max_context_tokens=data.get("max_context_tokens", 4000),
            min_similarity_score=data.get("min_similarity_score", 0.3),
            use_reranking=data.get("use_reranking", False),
            include_document_summaries=data.get("include_document_summaries", True),
            context_window_strategy=data.get("context_window_strategy", "sliding"),
        )


@dataclass
class KnowledgeHub:
    """Knowledge Hub for intelligent document collections as queryable AI context."""
    name: str
    id: UUID = field(default_factory=uuid4)
    description: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    document_ids: list[UUID] = field(default_factory=list)  # Explicit members
    folder_ids: list[UUID] = field(default_factory=list)  # Include entire folders
    auto_include_rules: list[InclusionRule] = field(default_factory=list)
    rag_config: RAGConfig = field(default_factory=RAGConfig)
    is_public: bool = False
    metadata: dict = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    last_indexed_at: Optional[datetime] = None
    document_count: int = 0
    total_chunks: int = 0

    def add_document(self, document_id: UUID) -> bool:
        """Add a document to the hub."""
        if document_id not in self.document_ids:
            self.document_ids.append(document_id)
            self.document_count += 1
            self.updated_at = datetime.utcnow()
            return True
        return False

    def remove_document(self, document_id: UUID) -> bool:
        """Remove a document from the hub."""
        if document_id in self.document_ids:
            self.document_ids.remove(document_id)
            self.document_count = max(0, self.document_count - 1)
            self.updated_at = datetime.utcnow()
            return True
        return False

    def add_folder(self, folder_id: UUID) -> bool:
        """Add a folder to include all its documents."""
        if folder_id not in self.folder_ids:
            self.folder_ids.append(folder_id)
            self.updated_at = datetime.utcnow()
            return True
        return False

    def remove_folder(self, folder_id: UUID) -> bool:
        """Remove a folder from the hub."""
        if folder_id in self.folder_ids:
            self.folder_ids.remove(folder_id)
            self.updated_at = datetime.utcnow()
            return True
        return False

    def add_inclusion_rule(self, rule: InclusionRule) -> None:
        """Add an auto-inclusion rule."""
        self.auto_include_rules.append(rule)
        self.updated_at = datetime.utcnow()

    def remove_inclusion_rule(self, index: int) -> bool:
        """Remove an auto-inclusion rule by index."""
        if 0 <= index < len(self.auto_include_rules):
            self.auto_include_rules.pop(index)
            self.updated_at = datetime.utcnow()
            return True
        return False

    def update_stats(self, document_count: int, total_chunks: int) -> None:
        """Update hub statistics."""
        self.document_count = document_count
        self.total_chunks = total_chunks
        self.last_indexed_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

    def get_all_document_sources(self) -> tuple[list[UUID], list[UUID]]:
        """Get all document and folder sources.

        Returns:
            Tuple of (explicit document_ids, folder_ids to search)
        """
        return list(self.document_ids), list(self.folder_ids)

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "id": str(self.id),
            "name": self.name,
            "description": self.description,
            "icon": self.icon,
            "color": self.color,
            "document_ids": [str(d) for d in self.document_ids],
            "folder_ids": [str(f) for f in self.folder_ids],
            "auto_include_rules": [r.to_dict() for r in self.auto_include_rules],
            "rag_config": self.rag_config.to_dict(),
            "is_public": self.is_public,
            "metadata": self.metadata,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "last_indexed_at": self.last_indexed_at.isoformat() if self.last_indexed_at else None,
            "document_count": self.document_count,
            "total_chunks": self.total_chunks,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "KnowledgeHub":
        """Create from dictionary."""
        return cls(
            id=UUID(data["id"]),
            name=data["name"],
            description=data.get("description"),
            icon=data.get("icon"),
            color=data.get("color"),
            document_ids=[UUID(d) for d in data.get("document_ids", [])],
            folder_ids=[UUID(f) for f in data.get("folder_ids", [])],
            auto_include_rules=[
                InclusionRule.from_dict(r)
                for r in data.get("auto_include_rules", [])
            ],
            rag_config=RAGConfig.from_dict(data.get("rag_config", {})),
            is_public=data.get("is_public", False),
            metadata=data.get("metadata", {}),
            created_at=datetime.fromisoformat(data["created_at"]) if data.get("created_at") else datetime.utcnow(),
            updated_at=datetime.fromisoformat(data["updated_at"]) if data.get("updated_at") else datetime.utcnow(),
            last_indexed_at=datetime.fromisoformat(data["last_indexed_at"]) if data.get("last_indexed_at") else None,
            document_count=data.get("document_count", 0),
            total_chunks=data.get("total_chunks", 0),
        )
