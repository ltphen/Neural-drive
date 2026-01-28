"""Chat service for knowledge hub conversations."""
import logging
from dataclasses import dataclass
from typing import AsyncGenerator, Optional
from uuid import UUID

from app.domain.entities.chat import (
    ChatSession,
    ChatMessage,
    Citation,
    MessageRole,
)
from app.domain.ports.llm_port import LLMPort, Message
from app.infrastructure.database.repositories import (
    ChatRepository,
    KnowledgeHubRepository,
)
from app.application.services.search_service import SearchService

logger = logging.getLogger(__name__)

DEFAULT_SYSTEM_PROMPT = """You are a knowledgeable AI assistant helping users understand and explore their document collection.

When answering questions:
- Base your answers on the provided context from the documents
- If information is not in the context, clearly state that
- Be specific and cite relevant parts of the documents
- If asked about something outside the documents, you can provide general knowledge but clarify it's not from the documents

Be helpful, accurate, and conversational."""


@dataclass
class ChatResponse:
    """Response from a chat message."""
    message: ChatMessage
    session: ChatSession


class ChatService:
    """Service for managing chat sessions and generating responses with RAG."""

    def __init__(
        self,
        chat_repo: ChatRepository,
        hub_repo: KnowledgeHubRepository,
        search_service: SearchService,
        llm: LLMPort,
    ):
        self.chat_repo = chat_repo
        self.hub_repo = hub_repo
        self.search_service = search_service
        self.llm = llm

    async def create_session(
        self,
        knowledge_hub_id: UUID,
        title: Optional[str] = None,
        system_prompt: Optional[str] = None,
    ) -> ChatSession:
        """Create a new chat session for a knowledge hub.

        Args:
            knowledge_hub_id: ID of the knowledge hub to chat with
            title: Optional title for the session
            system_prompt: Optional custom system prompt

        Returns:
            Created ChatSession
        """
        # Verify hub exists
        hub = await self.hub_repo.get_by_id(knowledge_hub_id)
        if not hub:
            raise ValueError(f"Knowledge hub not found: {knowledge_hub_id}")

        session = ChatSession(
            knowledge_hub_id=knowledge_hub_id,
            title=title or f"Chat with {hub.name}",
            system_prompt=system_prompt,
        )

        created_session = await self.chat_repo.create_session(session)
        logger.info(f"Created chat session {created_session.id} for hub {knowledge_hub_id}")
        return created_session

    async def send_message(
        self,
        session_id: UUID,
        content: str,
        max_context_chunks: int = 5,
        max_history_messages: int = 10,
    ) -> ChatResponse:
        """Send a user message and get an AI response with RAG.

        Args:
            session_id: Chat session ID
            content: User message content
            max_context_chunks: Maximum document chunks to retrieve
            max_history_messages: Maximum previous messages to include

        Returns:
            ChatResponse with assistant message and updated session
        """
        # Get session
        session = await self.chat_repo.get_session(session_id)
        if not session:
            raise ValueError(f"Chat session not found: {session_id}")

        # Get knowledge hub
        hub = await self.hub_repo.get_by_id(session.knowledge_hub_id)
        if not hub:
            raise ValueError(f"Knowledge hub not found: {session.knowledge_hub_id}")

        # Save user message
        user_message = ChatMessage(
            session_id=session_id,
            role=MessageRole.USER,
            content=content,
        )
        await self.chat_repo.add_message(user_message)

        # Update session title from first user message if not set
        if session.message_count == 0 and (not session.title or session.title.startswith("Chat with ")):
            # Use first ~50 chars of first message as title
            new_title = content[:50] + ("..." if len(content) > 50 else "")
            session.update_title(new_title)
            await self.chat_repo.update_session(session)

        # Get conversation history
        history = await self.chat_repo.get_recent_messages(
            session_id=session_id,
            limit=max_history_messages,
        )

        # Retrieve context from knowledge hub documents
        context_strings, citations_data = await self.search_service.get_context_for_generation(
            query=content,
            document_ids=list(hub.document_ids) if hub.document_ids else None,
            folder_ids=list(hub.folder_ids) if hub.folder_ids else None,
            max_chunks=max_context_chunks,
            max_tokens=hub.rag_config.max_context_tokens,
        )

        # Build messages for LLM
        messages = self._build_chat_messages(
            history=history,
            context=context_strings,
            system_prompt=session.system_prompt or DEFAULT_SYSTEM_PROMPT,
        )

        # Generate response
        response = await self.llm.chat(
            messages=messages,
            temperature=0.7,
            max_tokens=2048,
        )

        # Convert citations
        citations = [
            Citation(
                document_id=UUID(c["document_id"]),
                document_name=c["document_name"],
                content=c.get("content", ""),
                page_number=c.get("page_number"),
                section_title=c.get("section_title"),
                score=c.get("score", 0.0),
                bounding_boxes=c.get("bounding_boxes"),
            )
            for c in citations_data
        ]

        # Save assistant message
        assistant_message = ChatMessage(
            session_id=session_id,
            role=MessageRole.ASSISTANT,
            content=response.content,
            citations=citations,
            token_count=response.completion_tokens,
        )
        saved_message = await self.chat_repo.add_message(assistant_message)

        # Get updated session
        updated_session = await self.chat_repo.get_session(session_id)

        logger.info(
            f"Chat response generated for session {session_id}: "
            f"{response.completion_tokens} tokens, {len(citations)} citations"
        )

        return ChatResponse(message=saved_message, session=updated_session)

    async def stream_message(
        self,
        session_id: UUID,
        content: str,
        max_context_chunks: int = 5,
        max_history_messages: int = 10,
    ) -> AsyncGenerator[str, None]:
        """Stream an AI response for a user message.

        Args:
            session_id: Chat session ID
            content: User message content
            max_context_chunks: Maximum document chunks to retrieve
            max_history_messages: Maximum previous messages to include

        Yields:
            Content chunks as they are generated
        """
        # Get session
        session = await self.chat_repo.get_session(session_id)
        if not session:
            raise ValueError(f"Chat session not found: {session_id}")

        # Get knowledge hub
        hub = await self.hub_repo.get_by_id(session.knowledge_hub_id)
        if not hub:
            raise ValueError(f"Knowledge hub not found: {session.knowledge_hub_id}")

        # Save user message
        user_message = ChatMessage(
            session_id=session_id,
            role=MessageRole.USER,
            content=content,
        )
        await self.chat_repo.add_message(user_message)

        # Update session title from first user message if not set
        if session.message_count == 0 and (not session.title or session.title.startswith("Chat with ")):
            new_title = content[:50] + ("..." if len(content) > 50 else "")
            session.update_title(new_title)
            await self.chat_repo.update_session(session)

        # Get conversation history
        history = await self.chat_repo.get_recent_messages(
            session_id=session_id,
            limit=max_history_messages,
        )

        # Retrieve context from knowledge hub documents
        context_strings, citations_data = await self.search_service.get_context_for_generation(
            query=content,
            document_ids=list(hub.document_ids) if hub.document_ids else None,
            folder_ids=list(hub.folder_ids) if hub.folder_ids else None,
            max_chunks=max_context_chunks,
            max_tokens=hub.rag_config.max_context_tokens,
        )

        # Build the prompt with context
        system_prompt = session.system_prompt or DEFAULT_SYSTEM_PROMPT

        # Add context to system prompt
        if context_strings:
            context_str = "\n\n---\n\n".join(context_strings)
            system_prompt = f"{system_prompt}\n\nContext from documents:\n{context_str}"

        # Build messages for LLM
        messages = self._build_chat_messages(
            history=history,
            context=None,  # Context already in system prompt for streaming
            system_prompt=system_prompt,
        )

        # Stream response
        full_content = ""
        async for chunk in self.llm.stream_generate(
            prompt=content,
            context=context_strings,
            system_prompt=session.system_prompt or DEFAULT_SYSTEM_PROMPT,
            temperature=0.7,
            max_tokens=2048,
        ):
            full_content += chunk
            yield chunk

        # Convert citations
        citations = [
            Citation(
                document_id=UUID(c["document_id"]),
                document_name=c["document_name"],
                content=c.get("content", ""),
                page_number=c.get("page_number"),
                section_title=c.get("section_title"),
                score=c.get("score", 0.0),
                bounding_boxes=c.get("bounding_boxes"),
            )
            for c in citations_data
        ]

        # Save assistant message after streaming completes
        assistant_message = ChatMessage(
            session_id=session_id,
            role=MessageRole.ASSISTANT,
            content=full_content,
            citations=citations,
        )
        await self.chat_repo.add_message(assistant_message)

        # Yield citations as a special event at the end
        import json
        yield f"\n\n__CITATIONS__:{json.dumps([c.to_dict() for c in citations])}"

        logger.info(f"Streamed response for session {session_id}: {len(full_content)} chars")

    async def get_session(self, session_id: UUID) -> Optional[ChatSession]:
        """Get a chat session by ID."""
        return await self.chat_repo.get_session(session_id)

    async def get_session_with_messages(
        self,
        session_id: UUID,
        message_limit: int = 50,
        message_offset: int = 0,
    ) -> tuple[Optional[ChatSession], list[ChatMessage]]:
        """Get a session with its messages.

        Args:
            session_id: Chat session ID
            message_limit: Maximum messages to return
            message_offset: Offset for pagination

        Returns:
            Tuple of (session, messages) or (None, []) if not found
        """
        session = await self.chat_repo.get_session(session_id)
        if not session:
            return None, []

        messages = await self.chat_repo.get_messages(
            session_id=session_id,
            limit=message_limit,
            offset=message_offset,
            order_asc=True,
        )

        return session, messages

    async def list_hub_sessions(
        self,
        knowledge_hub_id: UUID,
        include_archived: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> list[ChatSession]:
        """List all chat sessions for a knowledge hub.

        Args:
            knowledge_hub_id: Knowledge hub ID
            include_archived: Whether to include archived sessions
            limit: Maximum sessions to return
            offset: Offset for pagination

        Returns:
            List of ChatSession objects
        """
        return await self.chat_repo.list_sessions(
            knowledge_hub_id=knowledge_hub_id,
            include_archived=include_archived,
            limit=limit,
            offset=offset,
        )

    async def update_session(
        self,
        session_id: UUID,
        title: Optional[str] = None,
        system_prompt: Optional[str] = None,
        is_archived: Optional[bool] = None,
    ) -> Optional[ChatSession]:
        """Update a chat session.

        Args:
            session_id: Chat session ID
            title: New title (if provided)
            system_prompt: New system prompt (if provided)
            is_archived: Archive status (if provided)

        Returns:
            Updated session or None if not found
        """
        session = await self.chat_repo.get_session(session_id)
        if not session:
            return None

        if title is not None:
            session.title = title
        if system_prompt is not None:
            session.system_prompt = system_prompt
        if is_archived is not None:
            session.is_archived = is_archived

        session.updated_at = session.updated_at  # Trigger update
        return await self.chat_repo.update_session(session)

    async def delete_session(self, session_id: UUID) -> bool:
        """Delete a chat session and all its messages.

        Args:
            session_id: Chat session ID

        Returns:
            True if deleted, False if not found
        """
        return await self.chat_repo.delete_session(session_id)

    async def archive_session(self, session_id: UUID) -> bool:
        """Archive a chat session.

        Args:
            session_id: Chat session ID

        Returns:
            True if archived, False if not found
        """
        return await self.chat_repo.archive_session(session_id)

    def _build_chat_messages(
        self,
        history: list[ChatMessage],
        context: Optional[list[str]],
        system_prompt: str,
    ) -> list[Message]:
        """Build the message list for LLM chat.

        Args:
            history: Conversation history
            context: Optional context strings from RAG
            system_prompt: System prompt

        Returns:
            List of Message objects for LLM
        """
        messages = []

        # Add system prompt with context
        if context:
            context_str = "\n\n---\n\n".join(context)
            full_system = f"{system_prompt}\n\nContext from documents:\n{context_str}"
        else:
            full_system = system_prompt

        messages.append(Message(role="system", content=full_system))

        # Add conversation history
        for msg in history:
            messages.append(Message(role=msg.role.value, content=msg.content))

        return messages
