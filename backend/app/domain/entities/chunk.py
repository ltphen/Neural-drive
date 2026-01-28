"""Chunk domain entity for document fragments with embeddings."""
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional
from uuid import UUID, uuid4


@dataclass
class BoundingBox:
    """Bounding box for visual grounding of text in documents."""
    x: float  # Left position (0-1 normalized)
    y: float  # Top position (0-1 normalized)
    width: float  # Width (0-1 normalized)
    height: float  # Height (0-1 normalized)
    page: int  # Page number (1-indexed)
    text: Optional[str] = None  # Associated text snippet

    def to_dict(self) -> dict:
        """Convert to dictionary."""
        return {
            "x": self.x,
            "y": self.y,
            "width": self.width,
            "height": self.height,
            "page": self.page,
            "text": self.text,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "BoundingBox":
        """Create from dictionary."""
        return cls(
            x=data["x"],
            y=data["y"],
            width=data["width"],
            height=data["height"],
            page=data["page"],
            text=data.get("text"),
        )


@dataclass
class Chunk:
    """Document chunk with text and embedding."""

    document_id: UUID
    content: str
    chunk_index: int
    id: UUID = field(default_factory=uuid4)
    embedding: Optional[list[float]] = None
    token_count: int = 0
    char_count: int = 0
    page_number: Optional[int] = None  # For PDFs
    section_title: Optional[str] = None  # Detected heading
    metadata: dict = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    # Visual grounding for citations
    bounding_boxes: Optional[list[BoundingBox]] = None
    page_width: Optional[float] = None  # Original page width in points
    page_height: Optional[float] = None  # Original page height in points

    def __post_init__(self):
        """Calculate counts after initialization."""
        self.char_count = len(self.content)
        # Rough token estimate (average 4 chars per token)
        self.token_count = len(self.content) // 4

    def to_context_string(self, include_metadata: bool = True) -> str:
        """Format chunk for use as LLM context."""
        parts = [self.content]

        if include_metadata:
            meta_parts = []
            if self.page_number:
                meta_parts.append(f"Page {self.page_number}")
            if self.section_title:
                meta_parts.append(f"Section: {self.section_title}")
            if meta_parts:
                parts.insert(0, f"[{', '.join(meta_parts)}]")

        return "\n".join(parts)


@dataclass
class ChunkWithScore:
    """Chunk with similarity score from search."""

    chunk: Chunk
    score: float
    document_name: Optional[str] = None
    document_path: Optional[str] = None

    def to_citation(self) -> dict:
        """Generate citation information."""
        citation = {
            "document_name": self.document_name,
            "document_path": self.document_path,
            "page_number": self.chunk.page_number,
            "section_title": self.chunk.section_title,
            "score": self.score,
        }

        # Include visual grounding if available
        if self.chunk.bounding_boxes:
            citation["bounding_boxes"] = [
                bb.to_dict() for bb in self.chunk.bounding_boxes
            ]
            citation["page_width"] = self.chunk.page_width
            citation["page_height"] = self.chunk.page_height

        return citation
