"""Chat repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.chat import (
    ChatSession,
    ChatMessage,
    Citation,
    MessageRole,
)
from app.infrastructure.database.models import ChatSessionModel, ChatMessageModel


class ChatRepository:
    """Repository for chat session and message CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    # ==================== Session Operations ====================

    async def create_session(self, chat_session: ChatSession) -> ChatSession:
        """Create a new chat session."""
        db_session = ChatSessionModel(
            id=chat_session.id,
            knowledge_hub_id=chat_session.knowledge_hub_id,
            title=chat_session.title,
            system_prompt=chat_session.system_prompt,
            is_archived=chat_session.is_archived,
            message_count=chat_session.message_count,
        )
        self.session.add(db_session)
        await self.session.flush()
        return self._session_to_entity(db_session)

    async def get_session(self, session_id: UUID) -> Optional[ChatSession]:
        """Get a chat session by ID."""
        result = await self.session.execute(
            select(ChatSessionModel).where(ChatSessionModel.id == session_id)
        )
        db_session = result.scalar_one_or_none()
        return self._session_to_entity(db_session) if db_session else None

    async def list_sessions(
        self,
        knowledge_hub_id: UUID,
        include_archived: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> list[ChatSession]:
        """List all chat sessions for a knowledge hub."""
        query = select(ChatSessionModel).where(
            ChatSessionModel.knowledge_hub_id == knowledge_hub_id
        )

        if not include_archived:
            query = query.where(ChatSessionModel.is_archived == False)

        query = query.order_by(ChatSessionModel.updated_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._session_to_entity(s) for s in result.scalars().all()]

    async def update_session(self, chat_session: ChatSession) -> ChatSession:
        """Update a chat session."""
        await self.session.execute(
            update(ChatSessionModel)
            .where(ChatSessionModel.id == chat_session.id)
            .values(
                title=chat_session.title,
                system_prompt=chat_session.system_prompt,
                is_archived=chat_session.is_archived,
                message_count=chat_session.message_count,
            )
        )
        await self.session.flush()
        return chat_session

    async def delete_session(self, session_id: UUID) -> bool:
        """Delete a chat session and all its messages."""
        result = await self.session.execute(
            delete(ChatSessionModel).where(ChatSessionModel.id == session_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def archive_session(self, session_id: UUID) -> bool:
        """Archive a chat session."""
        result = await self.session.execute(
            update(ChatSessionModel)
            .where(ChatSessionModel.id == session_id)
            .values(is_archived=True)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def count_sessions(self, knowledge_hub_id: UUID) -> int:
        """Count sessions for a knowledge hub."""
        result = await self.session.execute(
            select(func.count(ChatSessionModel.id)).where(
                ChatSessionModel.knowledge_hub_id == knowledge_hub_id
            )
        )
        return result.scalar() or 0

    # ==================== Message Operations ====================

    async def add_message(self, message: ChatMessage) -> ChatMessage:
        """Add a new message to a session."""
        db_message = ChatMessageModel(
            id=message.id,
            session_id=message.session_id,
            role=message.role.value,
            content=message.content,
            citations=[c.to_dict() for c in message.citations],
            token_count=message.token_count,
        )
        self.session.add(db_message)
        await self.session.flush()

        # Increment message count on session
        await self.session.execute(
            update(ChatSessionModel)
            .where(ChatSessionModel.id == message.session_id)
            .values(message_count=ChatSessionModel.message_count + 1)
        )
        await self.session.flush()

        return self._message_to_entity(db_message)

    async def get_message(self, message_id: UUID) -> Optional[ChatMessage]:
        """Get a message by ID."""
        result = await self.session.execute(
            select(ChatMessageModel).where(ChatMessageModel.id == message_id)
        )
        db_message = result.scalar_one_or_none()
        return self._message_to_entity(db_message) if db_message else None

    async def get_messages(
        self,
        session_id: UUID,
        limit: int = 50,
        offset: int = 0,
        order_asc: bool = True,
    ) -> list[ChatMessage]:
        """Get all messages in a session."""
        query = select(ChatMessageModel).where(
            ChatMessageModel.session_id == session_id
        )

        if order_asc:
            query = query.order_by(ChatMessageModel.created_at.asc())
        else:
            query = query.order_by(ChatMessageModel.created_at.desc())

        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._message_to_entity(m) for m in result.scalars().all()]

    async def get_recent_messages(
        self,
        session_id: UUID,
        limit: int = 10,
    ) -> list[ChatMessage]:
        """Get the most recent messages for context building."""
        # Get in descending order to get most recent
        query = (
            select(ChatMessageModel)
            .where(ChatMessageModel.session_id == session_id)
            .order_by(ChatMessageModel.created_at.desc())
            .limit(limit)
        )

        result = await self.session.execute(query)
        messages = [self._message_to_entity(m) for m in result.scalars().all()]
        # Reverse to get chronological order
        return list(reversed(messages))

    async def count_messages(self, session_id: UUID) -> int:
        """Count messages in a session."""
        result = await self.session.execute(
            select(func.count(ChatMessageModel.id)).where(
                ChatMessageModel.session_id == session_id
            )
        )
        return result.scalar() or 0

    async def delete_message(self, message_id: UUID) -> bool:
        """Delete a message."""
        # Get the message first to get session_id
        message = await self.get_message(message_id)
        if not message:
            return False

        result = await self.session.execute(
            delete(ChatMessageModel).where(ChatMessageModel.id == message_id)
        )
        await self.session.flush()

        if result.rowcount > 0:
            # Decrement message count on session
            await self.session.execute(
                update(ChatSessionModel)
                .where(ChatSessionModel.id == message.session_id)
                .values(message_count=ChatSessionModel.message_count - 1)
            )
            await self.session.flush()
            return True

        return False

    # ==================== Entity Conversion ====================

    def _session_to_entity(self, model: ChatSessionModel) -> ChatSession:
        """Convert database model to domain entity."""
        return ChatSession(
            id=model.id,
            knowledge_hub_id=model.knowledge_hub_id,
            title=model.title,
            system_prompt=model.system_prompt,
            is_archived=model.is_archived or False,
            message_count=model.message_count or 0,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    def _message_to_entity(self, model: ChatMessageModel) -> ChatMessage:
        """Convert database model to domain entity."""
        citations = [
            Citation.from_dict(c) for c in (model.citations or [])
        ]

        return ChatMessage(
            id=model.id,
            session_id=model.session_id,
            role=MessageRole(model.role),
            content=model.content,
            citations=citations,
            token_count=model.token_count or 0,
            created_at=model.created_at,
        )
