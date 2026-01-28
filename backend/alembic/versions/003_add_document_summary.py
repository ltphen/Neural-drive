"""Add document summary fields for two-stage retrieval.

Revision ID: 003
Revises: 002
Create Date: 2026-01-24

"""
from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector

from app.config import settings

# revision identifiers, used by Alembic.
revision = '003'
down_revision = '002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add summary column for document-level search
    op.add_column(
        'documents',
        sa.Column('summary', sa.Text(), nullable=True)
    )
    
    # Add summary_embedding column for semantic search on summaries
    op.add_column(
        'documents',
        sa.Column('summary_embedding', Vector(settings.embedding_dimension), nullable=True)
    )
    
    # Create index for summary embedding vector search
    # Note: IVFFlat index requires some data, so we use a simple btree initially
    # and can upgrade to IVFFlat later if needed
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_documents_summary_embedding 
        ON documents 
        USING ivfflat (summary_embedding vector_cosine_ops)
        WITH (lists = 100)
    """)


def downgrade() -> None:
    op.drop_index('ix_documents_summary_embedding', table_name='documents')
    op.drop_column('documents', 'summary_embedding')
    op.drop_column('documents', 'summary')
