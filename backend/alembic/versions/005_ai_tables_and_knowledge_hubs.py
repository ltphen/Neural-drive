"""Add AI Tables and Knowledge Hubs

Revision ID: 005_ai_tables_knowledge_hubs
Revises: 004_add_document_content
Create Date: 2025-01-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '005_ai_tables_knowledge_hubs'
down_revision: Union[str, None] = '004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create enum types
    op.execute("""
        CREATE TYPE tablestatus AS ENUM ('draft', 'active', 'processing', 'archived');
    """)
    op.execute("""
        CREATE TYPE rowstatus AS ENUM ('pending', 'processing', 'completed', 'failed', 'review_needed');
    """)

    # Create ai_tables table
    op.create_table(
        'ai_tables',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('folder_scope', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('folders.id', ondelete='SET NULL'), nullable=True),
        sa.Column('schema', postgresql.JSONB, nullable=False, default={}),
        sa.Column('status', sa.Enum('draft', 'active', 'processing', 'archived',
                                    name='tablestatus', create_type=False),
                  default='draft', nullable=False),
        sa.Column('extraction_model', sa.String(100), default='default'),
        sa.Column('confidence_threshold', sa.Float, default=0.7),
        sa.Column('metadata', postgresql.JSONB, default={}),
        sa.Column('created_at', sa.DateTime, default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, default=sa.func.now(), onupdate=sa.func.now()),
        sa.Column('last_processed_at', sa.DateTime, nullable=True),
        sa.Column('row_count', sa.Integer, default=0),
    )

    # Create table_rows table
    op.create_table(
        'table_rows',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('table_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('ai_tables.id', ondelete='CASCADE'), nullable=False),
        sa.Column('document_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('status', sa.Enum('pending', 'processing', 'completed', 'failed', 'review_needed',
                                    name='rowstatus', create_type=False),
                  default='pending', nullable=False),
        sa.Column('extracted_values', postgresql.JSONB, default={}),
        sa.Column('error_message', sa.Text, nullable=True),
        sa.Column('created_at', sa.DateTime, default=sa.func.now()),
        sa.Column('extracted_at', sa.DateTime, nullable=True),
        sa.Column('reviewed_at', sa.DateTime, nullable=True),
        sa.Column('reviewed_by', sa.String(255), nullable=True),
    )

    # Create knowledge_hubs table
    op.create_table(
        'knowledge_hubs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('icon', sa.String(50), nullable=True),
        sa.Column('color', sa.String(20), nullable=True),
        sa.Column('document_ids', postgresql.ARRAY(postgresql.UUID(as_uuid=True)), default=[]),
        sa.Column('folder_ids', postgresql.ARRAY(postgresql.UUID(as_uuid=True)), default=[]),
        sa.Column('auto_include_rules', postgresql.JSONB, default=[]),
        sa.Column('rag_config', postgresql.JSONB, default={}),
        sa.Column('is_public', sa.Boolean, default=False),
        sa.Column('metadata', postgresql.JSONB, default={}),
        sa.Column('created_at', sa.DateTime, default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, default=sa.func.now(), onupdate=sa.func.now()),
        sa.Column('last_indexed_at', sa.DateTime, nullable=True),
        sa.Column('document_count', sa.Integer, default=0),
        sa.Column('total_chunks', sa.Integer, default=0),
    )

    # Create indexes for ai_tables
    op.create_index('ix_ai_tables_name', 'ai_tables', ['name'])
    op.create_index('ix_ai_tables_status', 'ai_tables', ['status'])
    op.create_index('ix_ai_tables_folder_scope', 'ai_tables', ['folder_scope'])
    op.create_index('ix_ai_tables_created_at', 'ai_tables', ['created_at'])

    # Create indexes for table_rows
    op.create_index('ix_table_rows_table_id', 'table_rows', ['table_id'])
    op.create_index('ix_table_rows_document_id', 'table_rows', ['document_id'])
    op.create_index('ix_table_rows_status', 'table_rows', ['status'])
    op.create_index('ix_table_rows_table_document', 'table_rows', ['table_id', 'document_id'], unique=True)

    # Create indexes for knowledge_hubs
    op.create_index('ix_knowledge_hubs_name', 'knowledge_hubs', ['name'])
    op.create_index('ix_knowledge_hubs_created_at', 'knowledge_hubs', ['created_at'])

    # Add bounding_boxes column to document_chunks for visual grounding
    op.add_column('document_chunks',
                  sa.Column('bounding_boxes', postgresql.JSONB, nullable=True))
    op.add_column('document_chunks',
                  sa.Column('page_width', sa.Float, nullable=True))
    op.add_column('document_chunks',
                  sa.Column('page_height', sa.Float, nullable=True))


def downgrade() -> None:
    # Drop bounding boxes columns from document_chunks
    op.drop_column('document_chunks', 'page_height')
    op.drop_column('document_chunks', 'page_width')
    op.drop_column('document_chunks', 'bounding_boxes')

    # Drop indexes for knowledge_hubs
    op.drop_index('ix_knowledge_hubs_created_at')
    op.drop_index('ix_knowledge_hubs_name')

    # Drop indexes for table_rows
    op.drop_index('ix_table_rows_table_document')
    op.drop_index('ix_table_rows_status')
    op.drop_index('ix_table_rows_document_id')
    op.drop_index('ix_table_rows_table_id')

    # Drop indexes for ai_tables
    op.drop_index('ix_ai_tables_created_at')
    op.drop_index('ix_ai_tables_folder_scope')
    op.drop_index('ix_ai_tables_status')
    op.drop_index('ix_ai_tables_name')

    # Drop tables
    op.drop_table('knowledge_hubs')
    op.drop_table('table_rows')
    op.drop_table('ai_tables')

    # Drop enum types
    op.execute("DROP TYPE rowstatus;")
    op.execute("DROP TYPE tablestatus;")
