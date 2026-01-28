"""Add document content field for editor support.

Revision ID: 004
Revises: 003
Create Date: 2026-01-24

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = '004'
down_revision = '003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add content column for storing document text content
    op.add_column(
        'documents',
        sa.Column('content', sa.Text(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column('documents', 'content')
