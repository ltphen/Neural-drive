"""Chat API routes for Knowledge Hubs."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.dependencies import SessionDep, EmbeddingDep, LLMDep
from app.infrastructure.database.repositories import (
    KnowledgeHubRepository,
    DocumentRepository,
    ChunkRepository,
    ChatRepository,
)
from app.application.services.chat_service import ChatService
from app.application.services.search_service import SearchService

router = APIRouter()


# Request/Response Models
class CreateSessionRequest(BaseModel):
    """Request to create a chat session."""
    title: Optional[str] = None
    system_prompt: Optional[str] = None


class UpdateSessionRequest(BaseModel):
    """Request to update a chat session."""
    title: Optional[str] = None
    system_prompt: Optional[str] = None
    is_archived: Optional[bool] = None


class SendMessageRequest(BaseModel):
    """Request to send a chat message."""
    content: str


class CitationResponse(BaseModel):
    """Citation in a message."""
    document_id: str
    document_name: str
    content: str
    page_number: Optional[int] = None
    section_title: Optional[str] = None
    chunk_index: int = 0
    score: float = 0.0
    bounding_boxes: Optional[list[dict]] = None


class MessageResponse(BaseModel):
    """Chat message response."""
    id: str
    session_id: str
    role: str
    content: str
    citations: list[CitationResponse]
    token_count: int
    created_at: str


class SessionResponse(BaseModel):
    """Chat session response."""
    id: str
    knowledge_hub_id: str
    title: Optional[str]
    system_prompt: Optional[str]
    is_archived: bool
    message_count: int
    created_at: str
    updated_at: str


class SessionWithMessagesResponse(BaseModel):
    """Session with messages response."""
    session: SessionResponse
    messages: list[MessageResponse]


def get_chat_service(
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
) -> ChatService:
    """Get chat service instance."""
    chunk_repo = ChunkRepository(session)
    document_repo = DocumentRepository(session)
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    return ChatService(
        chat_repo=ChatRepository(session),
        hub_repo=KnowledgeHubRepository(session),
        search_service=search_service,
        llm=llm,
    )


def session_to_response(chat_session) -> SessionResponse:
    """Convert session entity to response."""
    return SessionResponse(
        id=str(chat_session.id),
        knowledge_hub_id=str(chat_session.knowledge_hub_id),
        title=chat_session.title,
        system_prompt=chat_session.system_prompt,
        is_archived=chat_session.is_archived,
        message_count=chat_session.message_count,
        created_at=chat_session.created_at.isoformat(),
        updated_at=chat_session.updated_at.isoformat(),
    )


def message_to_response(message) -> MessageResponse:
    """Convert message entity to response."""
    return MessageResponse(
        id=str(message.id),
        session_id=str(message.session_id),
        role=message.role.value,
        content=message.content,
        citations=[
            CitationResponse(
                document_id=str(c.document_id),
                document_name=c.document_name,
                content=c.content,
                page_number=c.page_number,
                section_title=c.section_title,
                chunk_index=c.chunk_index,
                score=c.score,
                bounding_boxes=c.bounding_boxes,
            )
            for c in message.citations
        ],
        token_count=message.token_count,
        created_at=message.created_at.isoformat(),
    )


# Session Management Endpoints
@router.post("/{hub_id}/chat/sessions", response_model=SessionResponse)
async def create_session(
    hub_id: str,
    request: CreateSessionRequest,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Create a new chat session for a knowledge hub."""
    try:
        service = get_chat_service(session, embedding, llm)
        chat_session = await service.create_session(
            knowledge_hub_id=UUID(hub_id),
            title=request.title,
            system_prompt=request.system_prompt,
        )
        await session.commit()
        return session_to_response(chat_session)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/{hub_id}/chat/sessions", response_model=list[SessionResponse])
async def list_sessions(
    hub_id: str,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
    include_archived: bool = False,
    limit: int = 50,
    offset: int = 0,
):
    """List all chat sessions for a knowledge hub."""
    service = get_chat_service(session, embedding, llm)
    sessions = await service.list_hub_sessions(
        knowledge_hub_id=UUID(hub_id),
        include_archived=include_archived,
        limit=limit,
        offset=offset,
    )
    return [session_to_response(s) for s in sessions]


@router.get("/{hub_id}/chat/sessions/{session_id}", response_model=SessionWithMessagesResponse)
async def get_session(
    hub_id: str,
    session_id: str,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
    message_limit: int = 50,
    message_offset: int = 0,
):
    """Get a chat session with messages."""
    service = get_chat_service(session, embedding, llm)
    chat_session, messages = await service.get_session_with_messages(
        session_id=UUID(session_id),
        message_limit=message_limit,
        message_offset=message_offset,
    )

    if not chat_session:
        raise HTTPException(status_code=404, detail="Session not found")

    # Verify session belongs to hub
    if str(chat_session.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found in this hub")

    return SessionWithMessagesResponse(
        session=session_to_response(chat_session),
        messages=[message_to_response(m) for m in messages],
    )


@router.patch("/{hub_id}/chat/sessions/{session_id}", response_model=SessionResponse)
async def update_session(
    hub_id: str,
    session_id: str,
    request: UpdateSessionRequest,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Update a chat session."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    updated = await service.update_session(
        session_id=UUID(session_id),
        title=request.title,
        system_prompt=request.system_prompt,
        is_archived=request.is_archived,
    )

    await session.commit()
    return session_to_response(updated)


@router.delete("/{hub_id}/chat/sessions/{session_id}")
async def delete_session(
    hub_id: str,
    session_id: str,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Delete a chat session."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    await service.delete_session(UUID(session_id))
    await session.commit()
    return {"status": "deleted", "id": session_id}


@router.post("/{hub_id}/chat/sessions/{session_id}/archive", response_model=SessionResponse)
async def archive_session(
    hub_id: str,
    session_id: str,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Archive a chat session."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    await service.archive_session(UUID(session_id))
    await session.commit()

    # Return updated session
    updated = await service.get_session(UUID(session_id))
    return session_to_response(updated)


# Message Endpoints
@router.post("/{hub_id}/chat/sessions/{session_id}/messages", response_model=MessageResponse)
async def send_message(
    hub_id: str,
    session_id: str,
    request: SendMessageRequest,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Send a message and get AI response."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    try:
        response = await service.send_message(
            session_id=UUID(session_id),
            content=request.content,
        )
        await session.commit()
        return message_to_response(response.message)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{hub_id}/chat/sessions/{session_id}/messages/stream")
async def stream_message(
    hub_id: str,
    session_id: str,
    request: SendMessageRequest,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
):
    """Stream AI response for a message."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    async def generate():
        try:
            async for chunk in service.stream_message(
                session_id=UUID(session_id),
                content=request.content,
            ):
                yield f"data: {chunk}\n\n"
            await session.commit()
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )


@router.get("/{hub_id}/chat/sessions/{session_id}/messages", response_model=list[MessageResponse])
async def get_messages(
    hub_id: str,
    session_id: str,
    session: SessionDep,
    embedding: EmbeddingDep,
    llm: LLMDep,
    limit: int = 50,
    offset: int = 0,
):
    """Get messages in a session."""
    service = get_chat_service(session, embedding, llm)

    # Verify session exists and belongs to hub
    existing = await service.get_session(UUID(session_id))
    if not existing or str(existing.knowledge_hub_id) != hub_id:
        raise HTTPException(status_code=404, detail="Session not found")

    chat_repo = ChatRepository(session)
    messages = await chat_repo.get_messages(
        session_id=UUID(session_id),
        limit=limit,
        offset=offset,
    )

    return [message_to_response(m) for m in messages]
