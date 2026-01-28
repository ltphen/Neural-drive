"""Initial schema migration.

Revision ID: 001
Revises:
Create Date: 2025-01-23

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from pgvector.sqlalchemy import Vector

# revision identifiers, used by Alembic.
revision = '001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enable pgvector extension
    op.execute('CREATE EXTENSION IF NOT EXISTS vector')

    # Create DocumentStatus enum
    document_status = postgresql.ENUM(
        'pending', 'processing', 'completed', 'failed',
        name='documentstatus',
        create_type=False
    )
    document_status.create(op.get_bind(), checkfirst=True)

    # Create DocumentType enum
    document_type = postgresql.ENUM(
        'pdf', 'docx', 'xlsx', 'csv', 'text', 'markdown', 'image', 'unknown',
        name='documenttype',
        create_type=False
    )
    document_type.create(op.get_bind(), checkfirst=True)

    # Create AutomationStatus enum
    automation_status = postgresql.ENUM(
        'active', 'paused', 'disabled',
        name='automationstatus',
        create_type=False
    )
    automation_status.create(op.get_bind(), checkfirst=True)

    # Create TriggerType enum
    trigger_type = postgresql.ENUM(
        'file_upload', 'file_update', 'folder_change', 'schedule', 'manual', 'webhook',
        name='triggertype',
        create_type=False
    )
    trigger_type.create(op.get_bind(), checkfirst=True)

    # Create RunStatus enum
    run_status = postgresql.ENUM(
        'pending', 'running', 'completed', 'failed', 'cancelled',
        name='runstatus',
        create_type=False
    )
    run_status.create(op.get_bind(), checkfirst=True)

    # Create folders table
    op.create_table(
        'folders',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('parent_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('folders.id'), nullable=True),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('icon', sa.String(50), nullable=True),
        sa.Column('color', sa.String(20), nullable=True),
        sa.Column('is_smart_folder', sa.Boolean, default=False),
        sa.Column('smart_query', sa.Text, nullable=True),
        sa.Column('metadata', postgresql.JSONB, default=dict),
        sa.Column('created_at', sa.DateTime, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, server_default=sa.func.now(), onupdate=sa.func.now()),
    )
    op.create_index('ix_folders_parent_id', 'folders', ['parent_id'])
    op.create_index('ix_folders_name', 'folders', ['name'])

    # Create documents table
    op.create_table(
        'documents',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('mime_type', sa.String(100), nullable=False),
        sa.Column('size', sa.Integer, nullable=False),
        sa.Column('folder_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('folders.id'), nullable=True),
        sa.Column('status', sa.Enum('pending', 'processing', 'completed', 'failed', name='documentstatus'), nullable=False, server_default='pending'),
        sa.Column('document_type', sa.Enum('pdf', 'docx', 'xlsx', 'csv', 'text', 'markdown', 'image', 'unknown', name='documenttype'), nullable=False, server_default='unknown'),
        sa.Column('storage_path', sa.String(500), nullable=True),
        sa.Column('content_hash', sa.String(64), nullable=True),
        sa.Column('chunk_count', sa.Integer, default=0),
        sa.Column('metadata', postgresql.JSONB, default=dict),
        sa.Column('created_at', sa.DateTime, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, server_default=sa.func.now(), onupdate=sa.func.now()),
        sa.Column('processed_at', sa.DateTime, nullable=True),
        sa.Column('error_message', sa.Text, nullable=True),
    )
    op.create_index('ix_documents_folder_id', 'documents', ['folder_id'])
    op.create_index('ix_documents_status', 'documents', ['status'])
    op.create_index('ix_documents_created_at', 'documents', ['created_at'])

    # Create document_chunks table
    op.create_table(
        'document_chunks',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('document_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('content', sa.Text, nullable=False),
        sa.Column('chunk_index', sa.Integer, nullable=False),
        sa.Column('embedding', Vector(1536), nullable=True),
        sa.Column('token_count', sa.Integer, default=0),
        sa.Column('char_count', sa.Integer, default=0),
        sa.Column('page_number', sa.Integer, nullable=True),
        sa.Column('section_title', sa.String(255), nullable=True),
        sa.Column('metadata', postgresql.JSONB, default=dict),
        sa.Column('created_at', sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index('ix_chunks_document_id', 'document_chunks', ['document_id'])
    # Create vector index for similarity search
    op.execute('''
        CREATE INDEX ix_chunks_embedding ON document_chunks
        USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100)
    ''')

    # Create automations table
    op.create_table(
        'automations',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('status', sa.Enum('active', 'paused', 'disabled', name='automationstatus'), nullable=False, server_default='active'),
        sa.Column('trigger_type', sa.Enum('file_upload', 'file_update', 'folder_change', 'schedule', 'manual', 'webhook', name='triggertype'), nullable=False),
        sa.Column('trigger_config', postgresql.JSONB, default=dict),
        sa.Column('actions', postgresql.JSONB, default=list),
        sa.Column('folder_scope', postgresql.UUID(as_uuid=True), sa.ForeignKey('folders.id'), nullable=True),
        sa.Column('metadata', postgresql.JSONB, default=dict),
        sa.Column('created_at', sa.DateTime, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, server_default=sa.func.now(), onupdate=sa.func.now()),
        sa.Column('last_run_at', sa.DateTime, nullable=True),
        sa.Column('run_count', sa.Integer, default=0),
    )
    op.create_index('ix_automations_status', 'automations', ['status'])
    op.create_index('ix_automations_trigger_type', 'automations', ['trigger_type'])

    # Create automation_runs table
    op.create_table(
        'automation_runs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('automation_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('automations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('status', sa.Enum('pending', 'running', 'completed', 'failed', 'cancelled', name='runstatus'), nullable=False, server_default='pending'),
        sa.Column('trigger_data', postgresql.JSONB, default=dict),
        sa.Column('results', postgresql.JSONB, default=list),
        sa.Column('error_message', sa.Text, nullable=True),
        sa.Column('started_at', sa.DateTime, server_default=sa.func.now()),
        sa.Column('completed_at', sa.DateTime, nullable=True),
        sa.Column('duration_seconds', sa.Float, nullable=True),
    )
    op.create_index('ix_automation_runs_automation_id', 'automation_runs', ['automation_id'])
    op.create_index('ix_automation_runs_status', 'automation_runs', ['status'])
    op.create_index('ix_automation_runs_started_at', 'automation_runs', ['started_at'])

    # Create templates table
    op.create_table(
        'templates',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('content', sa.Text, nullable=False),
        sa.Column('category', sa.String(100), nullable=True),
        sa.Column('variables', postgresql.JSONB, default=list),
        sa.Column('metadata', postgresql.JSONB, default=dict),
        sa.Column('created_at', sa.DateTime, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, server_default=sa.func.now(), onupdate=sa.func.now()),
    )
    op.create_index('ix_templates_category', 'templates', ['category'])


def downgrade() -> None:
    # Drop tables in reverse order
    op.drop_table('automation_runs')
    op.drop_table('automations')
    op.drop_table('templates')
    op.drop_table('document_chunks')
    op.drop_table('documents')
    op.drop_table('folders')

    # Drop enums
    op.execute('DROP TYPE IF EXISTS runstatus')
    op.execute('DROP TYPE IF EXISTS triggertype')
    op.execute('DROP TYPE IF EXISTS automationstatus')
    op.execute('DROP TYPE IF EXISTS documenttype')
    op.execute('DROP TYPE IF EXISTS documentstatus')

    # Drop pgvector extension (optional - may want to keep it)
    # op.execute('DROP EXTENSION IF EXISTS vector')
