"""Chat domain entities for knowledge hub conversations."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4


class MessageRole(str, Enum):
    """Role of a message in a chat conversation."""
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


@dataclass
class Citation:
    """A citation reference to a document chunk."""
    document_id: UUID
    document_name: str
    content: str
    page_number: Optional[int] = None
    section_title: Optional[str] = None
    chunk_index: int = 0
    score: float = 0.0
    bounding_boxes: Optional[list[dict]] = None

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "document_id": str(self.document_id),
            "document_name": self.document_name,
            "content": self.content,
            "page_number": self.page_number,
            "section_title": self.section_title,
            "chunk_index": self.chunk_index,
            "score": self.score,
            "bounding_boxes": self.bounding_boxes,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Citation":
        """Create from dictionary."""
        return cls(
            document_id=UUID(data["document_id"]),
            document_name=data["document_name"],
            content=data["content"],
            page_number=data.get("page_number"),
            section_title=data.get("section_title"),
            chunk_index=data.get("chunk_index", 0),
            score=data.get("score", 0.0),
            bounding_boxes=data.get("bounding_boxes"),
        )


@dataclass
class ChatMessage:
    """A single message in a chat session."""
    session_id: UUID
    role: MessageRole
    content: str
    id: UUID = field(default_factory=uuid4)
    citations: list[Citation] = field(default_factory=list)
    token_count: int = 0
    created_at: datetime = field(default_factory=datetime.utcnow)

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "id": str(self.id),
            "session_id": str(self.session_id),
            "role": self.role.value,
            "content": self.content,
            "citations": [c.to_dict() for c in self.citations],
            "token_count": self.token_count,
            "created_at": self.created_at.isoformat(),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ChatMessage":
        """Create from dictionary."""
        return cls(
            id=UUID(data["id"]),
            session_id=UUID(data["session_id"]),
            role=MessageRole(data["role"]),
            content=data["content"],
            citations=[Citation.from_dict(c) for c in data.get("citations", [])],
            token_count=data.get("token_count", 0),
            created_at=datetime.fromisoformat(data["created_at"]) if data.get("created_at") else datetime.utcnow(),
        )


@dataclass
class ChatSession:
    """A chat conversation scoped to a knowledge hub."""
    knowledge_hub_id: UUID
    id: UUID = field(default_factory=uuid4)
    title: Optional[str] = None
    system_prompt: Optional[str] = None
    is_archived: bool = False
    message_count: int = 0
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)

    def update_title(self, title: str) -> None:
        """Update the session title."""
        self.title = title
        self.updated_at = datetime.utcnow()

    def archive(self) -> None:
        """Archive the session."""
        self.is_archived = True
        self.updated_at = datetime.utcnow()

    def unarchive(self) -> None:
        """Unarchive the session."""
        self.is_archived = False
        self.updated_at = datetime.utcnow()

    def increment_message_count(self) -> None:
        """Increment the message count."""
        self.message_count += 1
        self.updated_at = datetime.utcnow()

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "id": str(self.id),
            "knowledge_hub_id": str(self.knowledge_hub_id),
            "title": self.title,
            "system_prompt": self.system_prompt,
            "is_archived": self.is_archived,
            "message_count": self.message_count,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ChatSession":
        """Create from dictionary."""
        return cls(
            id=UUID(data["id"]),
            knowledge_hub_id=UUID(data["knowledge_hub_id"]),
            title=data.get("title"),
            system_prompt=data.get("system_prompt"),
            is_archived=data.get("is_archived", False),
            message_count=data.get("message_count", 0),
            created_at=datetime.fromisoformat(data["created_at"]) if data.get("created_at") else datetime.utcnow(),
            updated_at=datetime.fromisoformat(data["updated_at"]) if data.get("updated_at") else datetime.utcnow(),
        )
