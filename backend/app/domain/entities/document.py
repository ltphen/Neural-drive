"""Document domain entity."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Optional
from uuid import UUID, uuid4


class DocumentStatus(str, Enum):
    """Document processing status."""
    DRAFT = "draft"  # Unsaved document created from editor
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class DocumentType(str, Enum):
    """Supported document types."""
    PDF = "pdf"
    DOCX = "docx"
    DOC = "doc"
    TXT = "txt"
    MD = "md"
    CSV = "csv"
    XLSX = "xlsx"
    XLS = "xls"
    JSON = "json"
    UNKNOWN = "unknown"


@dataclass
class Document:
    """Document domain entity."""

    name: str
    mime_type: str
    size: int
    folder_id: Optional[UUID] = None
    id: UUID = field(default_factory=uuid4)
    status: DocumentStatus = DocumentStatus.PENDING
    document_type: DocumentType = DocumentType.UNKNOWN
    storage_path: Optional[str] = None
    content_hash: Optional[str] = None
    chunk_count: int = 0
    metadata: dict = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    processed_at: Optional[datetime] = None
    error_message: Optional[str] = None
    
    # Document summary for two-stage retrieval
    summary: Optional[str] = None
    summary_embedding: Optional[list[float]] = None

    # Document content (for text documents created/edited in the editor)
    content: Optional[str] = None

    def mark_processing(self) -> None:
        """Mark document as processing."""
        self.status = DocumentStatus.PROCESSING
        self.updated_at = datetime.utcnow()

    def mark_completed(self, chunk_count: int) -> None:
        """Mark document as successfully processed."""
        self.status = DocumentStatus.COMPLETED
        self.chunk_count = chunk_count
        self.processed_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

    def mark_failed(self, error: str) -> None:
        """Mark document as failed."""
        self.status = DocumentStatus.FAILED
        self.error_message = error
        self.updated_at = datetime.utcnow()

    @classmethod
    def detect_type(cls, mime_type: str, filename: str) -> "DocumentType":
        """Detect document type from MIME type or filename."""
        mime_map = {
            "application/pdf": DocumentType.PDF,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": DocumentType.DOCX,
            "application/msword": DocumentType.DOC,
            "text/plain": DocumentType.TXT,
            "text/markdown": DocumentType.MD,
            "text/csv": DocumentType.CSV,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": DocumentType.XLSX,
            "application/vnd.ms-excel": DocumentType.XLS,
            "application/json": DocumentType.JSON,
        }

        if mime_type in mime_map:
            return mime_map[mime_type]

        # Fallback to extension
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        ext_map = {
            "pdf": DocumentType.PDF,
            "docx": DocumentType.DOCX,
            "doc": DocumentType.DOC,
            "txt": DocumentType.TXT,
            "md": DocumentType.MD,
            "csv": DocumentType.CSV,
            "xlsx": DocumentType.XLSX,
            "xls": DocumentType.XLS,
            "json": DocumentType.JSON,
        }

        return ext_map.get(ext, DocumentType.UNKNOWN)
