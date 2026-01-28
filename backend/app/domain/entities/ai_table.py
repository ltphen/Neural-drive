"""AI Table domain entity for structured data extraction from documents."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4


class TableStatus(str, Enum):
    """Status of an AI table."""
    DRAFT = "draft"
    ACTIVE = "active"
    PROCESSING = "processing"
    ARCHIVED = "archived"


class RowStatus(str, Enum):
    """Status of a table row extraction."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    REVIEW_NEEDED = "review_needed"


class ColumnDataType(str, Enum):
    """Data types for table columns."""
    TEXT = "text"
    NUMBER = "number"
    DATE = "date"
    BOOLEAN = "boolean"
    LIST = "list"
    ENUM = "enum"
    CURRENCY = "currency"
    EMAIL = "email"
    URL = "url"


@dataclass
class ColumnDefinition:
    """Definition of a column in an AI table."""
    id: str
    name: str
    data_type: ColumnDataType
    extraction_prompt: str  # AI prompt for extracting this field
    required: bool = False
    description: Optional[str] = None
    default_value: Optional[Any] = None
    enum_options: Optional[list[str]] = None  # For ENUM type
    validation_regex: Optional[str] = None
    order: int = 0

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "id": self.id,
            "name": self.name,
            "data_type": self.data_type.value,
            "extraction_prompt": self.extraction_prompt,
            "required": self.required,
            "description": self.description,
            "default_value": self.default_value,
            "enum_options": self.enum_options,
            "validation_regex": self.validation_regex,
            "order": self.order,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ColumnDefinition":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            name=data["name"],
            data_type=ColumnDataType(data["data_type"]),
            extraction_prompt=data["extraction_prompt"],
            required=data.get("required", False),
            description=data.get("description"),
            default_value=data.get("default_value"),
            enum_options=data.get("enum_options"),
            validation_regex=data.get("validation_regex"),
            order=data.get("order", 0),
        )


@dataclass
class TableSchema:
    """Schema definition for an AI table."""
    columns: list[ColumnDefinition] = field(default_factory=list)

    def add_column(self, column: ColumnDefinition) -> None:
        """Add a column to the schema."""
        column.order = len(self.columns)
        self.columns.append(column)

    def remove_column(self, column_id: str) -> bool:
        """Remove a column from the schema."""
        for i, col in enumerate(self.columns):
            if col.id == column_id:
                self.columns.pop(i)
                # Reorder remaining columns
                for j, remaining_col in enumerate(self.columns):
                    remaining_col.order = j
                return True
        return False

    def get_column(self, column_id: str) -> Optional[ColumnDefinition]:
        """Get a column by ID."""
        for col in self.columns:
            if col.id == column_id:
                return col
        return None

    def update_column(self, column_id: str, updates: dict) -> bool:
        """Update a column's properties."""
        col = self.get_column(column_id)
        if not col:
            return False
        for key, value in updates.items():
            if hasattr(col, key):
                if key == "data_type" and isinstance(value, str):
                    value = ColumnDataType(value)
                setattr(col, key, value)
        return True

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "columns": [col.to_dict() for col in self.columns],
        }

    @classmethod
    def from_dict(cls, data: dict) -> "TableSchema":
        """Create from dictionary."""
        columns = [
            ColumnDefinition.from_dict(col_data)
            for col_data in data.get("columns", [])
        ]
        return cls(columns=columns)


@dataclass
class SourceCitation:
    """Citation for extracted data pointing to source location."""
    chunk_index: int
    page_number: Optional[int] = None
    section_title: Optional[str] = None
    text_snippet: Optional[str] = None
    bounding_boxes: Optional[list[dict]] = None  # Visual grounding coordinates
    confidence: float = 0.0

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "chunk_index": self.chunk_index,
            "page_number": self.page_number,
            "section_title": self.section_title,
            "text_snippet": self.text_snippet,
            "bounding_boxes": self.bounding_boxes,
            "confidence": self.confidence,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "SourceCitation":
        """Create from dictionary."""
        return cls(
            chunk_index=data.get("chunk_index", 0),
            page_number=data.get("page_number"),
            section_title=data.get("section_title"),
            text_snippet=data.get("text_snippet"),
            bounding_boxes=data.get("bounding_boxes"),
            confidence=data.get("confidence", 0.0),
        )


@dataclass
class ExtractedValue:
    """An extracted field value with metadata."""
    value: Any
    confidence: float = 0.0
    citations: list[SourceCitation] = field(default_factory=list)
    is_manually_edited: bool = False
    extracted_at: Optional[datetime] = None

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "value": self.value,
            "confidence": self.confidence,
            "citations": [c.to_dict() for c in self.citations],
            "is_manually_edited": self.is_manually_edited,
            "extracted_at": self.extracted_at.isoformat() if self.extracted_at else None,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ExtractedValue":
        """Create from dictionary."""
        return cls(
            value=data.get("value"),
            confidence=data.get("confidence", 0.0),
            citations=[
                SourceCitation.from_dict(c) for c in data.get("citations", [])
            ],
            is_manually_edited=data.get("is_manually_edited", False),
            extracted_at=datetime.fromisoformat(data["extracted_at"])
            if data.get("extracted_at")
            else None,
        )


@dataclass
class TableRow:
    """A row in an AI table representing extracted data from a document."""
    table_id: UUID
    document_id: Optional[UUID] = None
    id: UUID = field(default_factory=uuid4)
    status: RowStatus = RowStatus.PENDING
    extracted_values: dict[str, ExtractedValue] = field(default_factory=dict)
    error_message: Optional[str] = None
    source: str = "document"  # document, api, salesforce, etc.
    external_id: Optional[str] = None  # ID in external system
    created_at: datetime = field(default_factory=datetime.utcnow)
    extracted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[str] = None

    def set_value(
        self,
        column_id: str,
        value: Any,
        confidence: float = 0.0,
        citations: Optional[list[SourceCitation]] = None,
    ) -> None:
        """Set an extracted value for a column."""
        self.extracted_values[column_id] = ExtractedValue(
            value=value,
            confidence=confidence,
            citations=citations or [],
            extracted_at=datetime.utcnow(),
        )

    def get_value(self, column_id: str) -> Optional[Any]:
        """Get the value for a column."""
        ev = self.extracted_values.get(column_id)
        return ev.value if ev else None

    def get_confidence(self, column_id: str) -> float:
        """Get the confidence score for a column."""
        ev = self.extracted_values.get(column_id)
        return ev.confidence if ev else 0.0

    def get_average_confidence(self) -> float:
        """Get the average confidence across all extracted values."""
        if not self.extracted_values:
            return 0.0
        total = sum(ev.confidence for ev in self.extracted_values.values())
        return total / len(self.extracted_values)

    def mark_processing(self) -> None:
        """Mark row as processing."""
        self.status = RowStatus.PROCESSING

    def mark_completed(self) -> None:
        """Mark row as completed."""
        self.status = RowStatus.COMPLETED
        self.extracted_at = datetime.utcnow()

    def mark_failed(self, error: str) -> None:
        """Mark row as failed."""
        self.status = RowStatus.FAILED
        self.error_message = error

    def mark_review_needed(self) -> None:
        """Mark row as needing review (low confidence)."""
        self.status = RowStatus.REVIEW_NEEDED

    def to_flat_dict(self) -> dict:
        """Convert to flat dictionary for export."""
        result = {
            "id": str(self.id),
            "document_id": str(self.document_id),
            "status": self.status.value,
        }
        for col_id, ev in self.extracted_values.items():
            result[col_id] = ev.value
            result[f"{col_id}_confidence"] = ev.confidence
        return result


@dataclass
class AITable:
    """AI Table for structured data extraction from documents."""
    name: str
    id: UUID = field(default_factory=uuid4)
    description: Optional[str] = None
    folder_scope: Optional[UUID] = None  # Source folder for documents
    schema: TableSchema = field(default_factory=TableSchema)
    status: TableStatus = TableStatus.DRAFT
    extraction_model: str = "default"  # LLM model to use for extraction
    confidence_threshold: float = 0.7  # Below this, flag for review
    metadata: dict = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    last_processed_at: Optional[datetime] = None
    row_count: int = 0

    def add_column(self, column: ColumnDefinition) -> None:
        """Add a column to the table schema."""
        self.schema.add_column(column)
        self.updated_at = datetime.utcnow()

    def remove_column(self, column_id: str) -> bool:
        """Remove a column from the table schema."""
        result = self.schema.remove_column(column_id)
        if result:
            self.updated_at = datetime.utcnow()
        return result

    def update_column(self, column_id: str, updates: dict) -> bool:
        """Update a column's properties."""
        result = self.schema.update_column(column_id, updates)
        if result:
            self.updated_at = datetime.utcnow()
        return result

    def activate(self) -> None:
        """Activate the table for processing."""
        self.status = TableStatus.ACTIVE
        self.updated_at = datetime.utcnow()

    def archive(self) -> None:
        """Archive the table."""
        self.status = TableStatus.ARCHIVED
        self.updated_at = datetime.utcnow()

    def mark_processing(self) -> None:
        """Mark table as currently processing documents."""
        self.status = TableStatus.PROCESSING
        self.updated_at = datetime.utcnow()

    def mark_processed(self, new_row_count: int) -> None:
        """Mark table as finished processing."""
        self.status = TableStatus.ACTIVE
        self.row_count = new_row_count
        self.last_processed_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "id": str(self.id),
            "name": self.name,
            "description": self.description,
            "folder_scope": str(self.folder_scope) if self.folder_scope else None,
            "schema": self.schema.to_dict(),
            "status": self.status.value,
            "extraction_model": self.extraction_model,
            "confidence_threshold": self.confidence_threshold,
            "metadata": self.metadata,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "last_processed_at": self.last_processed_at.isoformat()
            if self.last_processed_at
            else None,
            "row_count": self.row_count,
        }
