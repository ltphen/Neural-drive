"""Add chat sessions and messages tables

Revision ID: 006_add_chat_tables
Revises: 005_ai_tables_knowledge_hubs
Create Date: 2025-01-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '006_add_chat_tables'
down_revision: Union[str, None] = '005_ai_tables_knowledge_hubs'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create chat_sessions table
    op.create_table(
        'chat_sessions',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('knowledge_hub_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('knowledge_hubs.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(255), nullable=True),
        sa.Column('system_prompt', sa.Text, nullable=True),
        sa.Column('is_archived', sa.Boolean, default=False),
        sa.Column('message_count', sa.Integer, default=0),
        sa.Column('created_at', sa.DateTime, default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, default=sa.func.now(), onupdate=sa.func.now()),
    )

    # Create chat_messages table
    op.create_table(
        'chat_messages',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('session_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('chat_sessions.id', ondelete='CASCADE'), nullable=False),
        sa.Column('role', sa.String(20), nullable=False),
        sa.Column('content', sa.Text, nullable=False),
        sa.Column('citations', postgresql.JSONB, default=[]),
        sa.Column('token_count', sa.Integer, default=0),
        sa.Column('created_at', sa.DateTime, default=sa.func.now()),
    )

    # Create indexes for chat_sessions
    op.create_index('ix_chat_sessions_knowledge_hub_id', 'chat_sessions', ['knowledge_hub_id'])
    op.create_index('ix_chat_sessions_created_at', 'chat_sessions', ['created_at'])
    op.create_index('ix_chat_sessions_is_archived', 'chat_sessions', ['is_archived'])

    # Create indexes for chat_messages
    op.create_index('ix_chat_messages_session_id', 'chat_messages', ['session_id'])
    op.create_index('ix_chat_messages_created_at', 'chat_messages', ['created_at'])


def downgrade() -> None:
    # Drop indexes for chat_messages
    op.drop_index('ix_chat_messages_created_at')
    op.drop_index('ix_chat_messages_session_id')

    # Drop indexes for chat_sessions
    op.drop_index('ix_chat_sessions_is_archived')
    op.drop_index('ix_chat_sessions_created_at')
    op.drop_index('ix_chat_sessions_knowledge_hub_id')

    # Drop tables
    op.drop_table('chat_messages')
    op.drop_table('chat_sessions')
