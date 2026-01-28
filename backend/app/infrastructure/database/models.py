"""SQLAlchemy database models."""
from datetime import datetime
from typing import Optional
from uuid import uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.config import settings
from app.domain.entities.automation import (
    ActionType,
    AutomationStatus,
    RunStatus,
    TriggerType,
)
from app.domain.entities.mcp import MCPTransport, MCPServerStatus
from app.domain.entities.document import DocumentStatus, DocumentType
from app.infrastructure.database.connection import Base


class FolderModel(Base):
    """SQLAlchemy model for folders."""

    __tablename__ = "folders"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    parent_id = Column(UUID(as_uuid=True), ForeignKey("folders.id"), nullable=True)
    description = Column(Text, nullable=True)
    icon = Column(String(50), nullable=True)
    color = Column(String(20), nullable=True)
    is_smart_folder = Column(Boolean, default=False)
    smart_query = Column(Text, nullable=True)
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    parent = relationship("FolderModel", remote_side=[id], backref="children")
    documents = relationship("DocumentModel", back_populates="folder")

    __table_args__ = (
        Index("ix_folders_parent_id", "parent_id"),
        Index("ix_folders_name", "name"),
    )


class DocumentModel(Base):
    """SQLAlchemy model for documents."""

    __tablename__ = "documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    size = Column(Integer, nullable=False)
    folder_id = Column(UUID(as_uuid=True), ForeignKey("folders.id"), nullable=True)
    status = Column(
        Enum(DocumentStatus),
        default=DocumentStatus.PENDING,
        nullable=False,
    )
    document_type = Column(
        Enum(DocumentType),
        default=DocumentType.UNKNOWN,
        nullable=False,
    )
    storage_path = Column(String(500), nullable=True)
    content_hash = Column(String(64), nullable=True)
    chunk_count = Column(Integer, default=0)
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    processed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)
    
    # Document summary for two-stage retrieval
    summary = Column(Text, nullable=True)
    summary_embedding = Column(Vector(settings.embedding_dimension), nullable=True)

    # Document content (for text documents created/edited in the editor)
    content = Column(Text, nullable=True)

    # Relationships
    folder = relationship("FolderModel", back_populates="documents")
    chunks = relationship(
        "ChunkModel",
        back_populates="document",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_documents_folder_id", "folder_id"),
        Index("ix_documents_status", "status"),
        Index("ix_documents_created_at", "created_at"),
        Index(
            "ix_documents_summary_embedding",
            "summary_embedding",
            postgresql_using="ivfflat",
            postgresql_with={"lists": 100},
            postgresql_ops={"summary_embedding": "vector_cosine_ops"},
        ),
    )


class ChunkModel(Base):
    """SQLAlchemy model for document chunks with embeddings."""

    __tablename__ = "document_chunks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    document_id = Column(
        UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
    )
    content = Column(Text, nullable=False)
    chunk_index = Column(Integer, nullable=False)
    embedding = Column(Vector(settings.embedding_dimension), nullable=True)
    token_count = Column(Integer, default=0)
    char_count = Column(Integer, default=0)
    page_number = Column(Integer, nullable=True)
    section_title = Column(String(255), nullable=True)
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Visual grounding for citations
    bounding_boxes = Column(JSONB, nullable=True)  # List of {x, y, width, height, page}
    page_width = Column(Float, nullable=True)
    page_height = Column(Float, nullable=True)

    # Relationships
    document = relationship("DocumentModel", back_populates="chunks")

    __table_args__ = (
        Index("ix_chunks_document_id", "document_id"),
        Index(
            "ix_chunks_embedding",
            "embedding",
            postgresql_using="ivfflat",
            postgresql_with={"lists": 100},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class AutomationModel(Base):
    """SQLAlchemy model for automations."""

    __tablename__ = "automations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(
        Enum(AutomationStatus),
        default=AutomationStatus.ACTIVE,
        nullable=False,
    )
    trigger_type = Column(Enum(TriggerType), nullable=False)
    trigger_config = Column(JSONB, default=dict)
    actions = Column(JSONB, default=list)  # List of action configs
    folder_scope = Column(UUID(as_uuid=True), ForeignKey("folders.id"), nullable=True)
    flow_definition = Column(JSONB, nullable=True)  # Visual flow builder state
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_run_at = Column(DateTime, nullable=True)
    run_count = Column(Integer, default=0)

    # Relationships
    runs = relationship(
        "AutomationRunModel",
        back_populates="automation",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_automations_status", "status"),
        Index("ix_automations_trigger_type", "trigger_type"),
    )


class AutomationRunModel(Base):
    """SQLAlchemy model for automation run history."""

    __tablename__ = "automation_runs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    automation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("automations.id", ondelete="CASCADE"),
        nullable=False,
    )
    status = Column(Enum(RunStatus), default=RunStatus.PENDING, nullable=False)
    trigger_data = Column(JSONB, default=dict)
    results = Column(JSONB, default=list)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    duration_seconds = Column(Float, nullable=True)

    # Relationships
    automation = relationship("AutomationModel", back_populates="runs")

    __table_args__ = (
        Index("ix_automation_runs_automation_id", "automation_id"),
        Index("ix_automation_runs_status", "status"),
        Index("ix_automation_runs_started_at", "started_at"),
    )


class TemplateModel(Base):
    """SQLAlchemy model for document templates."""

    __tablename__ = "templates"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    content = Column(Text, nullable=False)  # Template content with placeholders
    category = Column(String(100), nullable=True)
    variables = Column(JSONB, default=list)  # List of variable definitions
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (Index("ix_templates_category", "category"),)


class UserModel(Base):
    """SQLAlchemy model for users."""

    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class MCPServerModel(Base):
    """SQLAlchemy model for MCP servers."""

    __tablename__ = "mcp_servers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    transport = Column(Enum(MCPTransport), nullable=False)

    # Connection configuration
    command = Column(String(500), nullable=True)  # For stdio transport
    args = Column(JSONB, default=list)
    url = Column(String(500), nullable=True)  # For HTTP transport
    env = Column(JSONB, default=dict)

    # Runtime state (cached)
    status = Column(
        Enum(MCPServerStatus),
        default=MCPServerStatus.DISCONNECTED,
        nullable=False,
    )
    error_message = Column(Text, nullable=True)
    tools = Column(JSONB, default=list)  # Cached tool definitions
    resources = Column(JSONB, default=list)  # Cached resource definitions

    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_connected_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_mcp_servers_name", "name"),
        Index("ix_mcp_servers_status", "status"),
    )


class AITableModel(Base):
    """SQLAlchemy model for AI Tables."""

    __tablename__ = "ai_tables"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    folder_scope = Column(UUID(as_uuid=True), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True)
    schema = Column(JSONB, nullable=False, default=dict)
    status = Column(String(50), default="draft", nullable=False)
    extraction_model = Column(String(100), default="default")
    confidence_threshold = Column(Float, default=0.7)
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_processed_at = Column(DateTime, nullable=True)
    row_count = Column(Integer, default=0)

    # Relationships
    rows = relationship(
        "TableRowModel",
        back_populates="table",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_ai_tables_name", "name"),
        Index("ix_ai_tables_status", "status"),
        Index("ix_ai_tables_folder_scope", "folder_scope"),
        Index("ix_ai_tables_created_at", "created_at"),
    )


class TableRowModel(Base):
    """SQLAlchemy model for AI Table rows."""

    __tablename__ = "table_rows"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    table_id = Column(
        UUID(as_uuid=True),
        ForeignKey("ai_tables.id", ondelete="CASCADE"),
        nullable=False,
    )
    document_id = Column(
        UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
    )
    status = Column(String(50), default="pending", nullable=False)
    extracted_values = Column(JSONB, default=dict)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    extracted_at = Column(DateTime, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    reviewed_by = Column(String(255), nullable=True)

    # Relationships
    table = relationship("AITableModel", back_populates="rows")
    document = relationship("DocumentModel")

    __table_args__ = (
        Index("ix_table_rows_table_id", "table_id"),
        Index("ix_table_rows_document_id", "document_id"),
        Index("ix_table_rows_status", "status"),
        Index("ix_table_rows_table_document", "table_id", "document_id", unique=True),
    )


class KnowledgeHubModel(Base):
    """SQLAlchemy model for Knowledge Hubs."""

    __tablename__ = "knowledge_hubs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    icon = Column(String(50), nullable=True)
    color = Column(String(20), nullable=True)
    document_ids = Column(JSONB, default=list)  # Store as JSONB array
    folder_ids = Column(JSONB, default=list)  # Store as JSONB array
    auto_include_rules = Column(JSONB, default=list)
    rag_config = Column(JSONB, default=dict)
    is_public = Column(Boolean, default=False)
    extra_data = Column("metadata", JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_indexed_at = Column(DateTime, nullable=True)
    document_count = Column(Integer, default=0)
    total_chunks = Column(Integer, default=0)

    __table_args__ = (
        Index("ix_knowledge_hubs_name", "name"),
        Index("ix_knowledge_hubs_created_at", "created_at"),
    )


class ChatSessionModel(Base):
    """SQLAlchemy model for chat sessions."""

    __tablename__ = "chat_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    knowledge_hub_id = Column(
        UUID(as_uuid=True),
        ForeignKey("knowledge_hubs.id", ondelete="CASCADE"),
        nullable=False,
    )
    title = Column(String(255), nullable=True)
    system_prompt = Column(Text, nullable=True)
    is_archived = Column(Boolean, default=False)
    message_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    knowledge_hub = relationship("KnowledgeHubModel")
    messages = relationship(
        "ChatMessageModel",
        back_populates="session",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_chat_sessions_knowledge_hub_id", "knowledge_hub_id"),
        Index("ix_chat_sessions_created_at", "created_at"),
        Index("ix_chat_sessions_is_archived", "is_archived"),
    )


class ChatMessageModel(Base):
    """SQLAlchemy model for chat messages."""

    __tablename__ = "chat_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("chat_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    role = Column(String(20), nullable=False)  # user, assistant, system
    content = Column(Text, nullable=False)
    citations = Column(JSONB, default=list)
    token_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    session = relationship("ChatSessionModel", back_populates="messages")

    __table_args__ = (
        Index("ix_chat_messages_session_id", "session_id"),
        Index("ix_chat_messages_created_at", "created_at"),
    )
