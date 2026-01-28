"""Knowledge Hubs API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.dependencies import SessionDep
from app.infrastructure.database.repositories import (
    KnowledgeHubRepository,
    DocumentRepository,
    FolderRepository,
    ChunkRepository,
)
from app.application.services.knowledge_hub_service import KnowledgeHubService

router = APIRouter()


# Request/Response Models
class RAGConfigRequest(BaseModel):
    """RAG configuration request."""
    chunk_size: Optional[int] = None
    chunk_overlap: Optional[int] = None
    max_context_chunks: Optional[int] = None
    max_context_tokens: Optional[int] = None
    min_similarity_score: Optional[float] = None
    use_reranking: Optional[bool] = None
    include_document_summaries: Optional[bool] = None
    context_window_strategy: Optional[str] = None


class CreateHubRequest(BaseModel):
    """Request to create a knowledge hub."""
    name: str
    description: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    document_ids: Optional[list[str]] = None
    folder_ids: Optional[list[str]] = None
    is_public: bool = False
    rag_config: Optional[RAGConfigRequest] = None


class UpdateHubRequest(BaseModel):
    """Request to update a knowledge hub."""
    name: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    is_public: Optional[bool] = None
    rag_config: Optional[RAGConfigRequest] = None


class AddDocumentsRequest(BaseModel):
    """Request to add documents to a hub."""
    document_ids: list[str]


class AddFoldersRequest(BaseModel):
    """Request to add folders to a hub."""
    folder_ids: list[str]


class RemoveDocumentsRequest(BaseModel):
    """Request to remove documents from a hub."""
    document_ids: list[str]


class RemoveFoldersRequest(BaseModel):
    """Request to remove folders from a hub."""
    folder_ids: list[str]


class AddRuleRequest(BaseModel):
    """Request to add an inclusion rule."""
    rule_type: str
    value: str
    operator: str = "equals"


class HubDocumentResponse(BaseModel):
    """Document in a hub."""
    id: str
    name: str
    chunk_count: int
    added_at: str


class RAGConfigResponse(BaseModel):
    """RAG configuration response."""
    chunk_size: int
    chunk_overlap: int
    max_context_chunks: int
    max_context_tokens: int
    min_similarity_score: float
    use_reranking: bool
    include_document_summaries: bool
    context_window_strategy: str


class InclusionRuleResponse(BaseModel):
    """Inclusion rule response."""
    type: str
    value: str
    operator: str
    enabled: bool


class HubResponse(BaseModel):
    """Knowledge hub response model."""
    id: str
    name: str
    description: Optional[str]
    icon: Optional[str]
    color: Optional[str]
    document_ids: list[str]
    folder_ids: list[str]
    auto_include_rules: list[InclusionRuleResponse]
    rag_config: RAGConfigResponse
    is_public: bool
    document_count: int
    total_chunks: int
    created_at: str
    updated_at: str
    last_indexed_at: Optional[str]


def get_service(session: SessionDep) -> KnowledgeHubService:
    """Get Knowledge Hub service instance."""
    return KnowledgeHubService(
        hub_repo=KnowledgeHubRepository(session),
        document_repo=DocumentRepository(session),
        folder_repo=FolderRepository(session),
        chunk_repo=ChunkRepository(session),
    )


def hub_to_response(hub) -> HubResponse:
    """Convert hub entity to response."""
    return HubResponse(
        id=str(hub.id),
        name=hub.name,
        description=hub.description,
        icon=hub.icon,
        color=hub.color,
        document_ids=[str(d) for d in hub.document_ids],
        folder_ids=[str(f) for f in hub.folder_ids],
        auto_include_rules=[
            InclusionRuleResponse(
                type=r.type.value,
                value=r.value,
                operator=r.operator,
                enabled=r.enabled,
            )
            for r in hub.auto_include_rules
        ],
        rag_config=RAGConfigResponse(
            chunk_size=hub.rag_config.chunk_size,
            chunk_overlap=hub.rag_config.chunk_overlap,
            max_context_chunks=hub.rag_config.max_context_chunks,
            max_context_tokens=hub.rag_config.max_context_tokens,
            min_similarity_score=hub.rag_config.min_similarity_score,
            use_reranking=hub.rag_config.use_reranking,
            include_document_summaries=hub.rag_config.include_document_summaries,
            context_window_strategy=hub.rag_config.context_window_strategy,
        ),
        is_public=hub.is_public,
        document_count=hub.document_count,
        total_chunks=hub.total_chunks,
        created_at=hub.created_at.isoformat(),
        updated_at=hub.updated_at.isoformat(),
        last_indexed_at=hub.last_indexed_at.isoformat() if hub.last_indexed_at else None,
    )


# Hub CRUD endpoints
@router.post("/", response_model=HubResponse)
async def create_hub(
    request: CreateHubRequest,
    session: SessionDep,
):
    """Create a new knowledge hub."""
    service = get_service(session)

    document_ids = [UUID(d) for d in request.document_ids] if request.document_ids else None
    folder_ids = [UUID(f) for f in request.folder_ids] if request.folder_ids else None
    rag_config = request.rag_config.model_dump(exclude_unset=True) if request.rag_config else None

    hub = await service.create_hub(
        name=request.name,
        description=request.description,
        icon=request.icon,
        color=request.color,
        document_ids=document_ids,
        folder_ids=folder_ids,
        is_public=request.is_public,
        rag_config=rag_config,
    )

    await session.commit()
    return hub_to_response(hub)


@router.get("/", response_model=list[HubResponse])
async def list_hubs(
    session: SessionDep,
    is_public: Optional[bool] = None,
    limit: int = 100,
    offset: int = 0,
):
    """List all knowledge hubs."""
    service = get_service(session)

    hubs = await service.list_hubs(
        is_public=is_public,
        limit=limit,
        offset=offset,
    )

    return [hub_to_response(h) for h in hubs]


@router.get("/{hub_id}", response_model=HubResponse)
async def get_hub(
    hub_id: str,
    session: SessionDep,
):
    """Get a knowledge hub by ID."""
    service = get_service(session)
    hub = await service.get_hub(UUID(hub_id))

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    return hub_to_response(hub)


@router.put("/{hub_id}", response_model=HubResponse)
async def update_hub(
    hub_id: str,
    request: UpdateHubRequest,
    session: SessionDep,
):
    """Update a knowledge hub."""
    service = get_service(session)

    rag_config = request.rag_config.model_dump(exclude_unset=True) if request.rag_config else None

    hub = await service.update_hub(
        hub_id=UUID(hub_id),
        name=request.name,
        description=request.description,
        icon=request.icon,
        color=request.color,
        is_public=request.is_public,
        rag_config=rag_config,
    )

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


@router.delete("/{hub_id}")
async def delete_hub(
    hub_id: str,
    session: SessionDep,
):
    """Delete a knowledge hub."""
    service = get_service(session)
    deleted = await service.delete_hub(UUID(hub_id))

    if not deleted:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return {"status": "deleted", "id": hub_id}


# Document management endpoints
@router.post("/{hub_id}/documents", response_model=HubResponse)
async def add_documents(
    hub_id: str,
    request: AddDocumentsRequest,
    session: SessionDep,
):
    """Add documents to a hub."""
    try:
        service = get_service(session)

        document_ids = [UUID(d) for d in request.document_ids]
        hub = await service.add_documents(UUID(hub_id), document_ids)

        if not hub:
            raise HTTPException(status_code=404, detail="Hub not found")

        await session.commit()
        return hub_to_response(hub)
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Internal Server Error: {str(e)}")


@router.delete("/{hub_id}/documents", response_model=HubResponse)
async def remove_documents(
    hub_id: str,
    request: RemoveDocumentsRequest,
    session: SessionDep,
):
    """Remove documents from a hub."""
    service = get_service(session)

    document_ids = [UUID(d) for d in request.document_ids]
    hub = await service.remove_documents(UUID(hub_id), document_ids)

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


# Folder management endpoints
@router.post("/{hub_id}/folders", response_model=HubResponse)
async def add_folders(
    hub_id: str,
    request: AddFoldersRequest,
    session: SessionDep,
):
    """Add folders to a hub."""
    service = get_service(session)

    folder_ids = [UUID(f) for f in request.folder_ids]
    hub = await service.add_folders(UUID(hub_id), folder_ids)

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


@router.delete("/{hub_id}/folders", response_model=HubResponse)
async def remove_folders(
    hub_id: str,
    request: RemoveFoldersRequest,
    session: SessionDep,
):
    """Remove folders from a hub."""
    service = get_service(session)

    folder_ids = [UUID(f) for f in request.folder_ids]
    hub = await service.remove_folders(UUID(hub_id), folder_ids)

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


# Inclusion rules endpoints
@router.post("/{hub_id}/rules", response_model=HubResponse)
async def add_inclusion_rule(
    hub_id: str,
    request: AddRuleRequest,
    session: SessionDep,
):
    """Add an auto-inclusion rule to a hub."""
    service = get_service(session)

    hub = await service.add_inclusion_rule(
        hub_id=UUID(hub_id),
        rule_type=request.rule_type,
        value=request.value,
        operator=request.operator,
    )

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


@router.delete("/{hub_id}/rules/{rule_index}", response_model=HubResponse)
async def remove_inclusion_rule(
    hub_id: str,
    rule_index: int,
    session: SessionDep,
):
    """Remove an auto-inclusion rule from a hub."""
    service = get_service(session)

    hub = await service.remove_inclusion_rule(
        hub_id=UUID(hub_id),
        rule_index=rule_index,
    )

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)


# Query endpoint
@router.get("/{hub_id}/documents", response_model=list[HubDocumentResponse])
async def get_hub_documents(
    hub_id: str,
    session: SessionDep,
):
    """Get all documents in a hub with details."""
    service = get_service(session)

    hub = await service.get_hub(UUID(hub_id))
    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    # Get document IDs from hub
    document_ids = await service.get_hub_documents(UUID(hub_id))

    # Fetch document details
    doc_repo = DocumentRepository(session)
    chunk_repo = ChunkRepository(session)

    documents = []
    for doc_id in document_ids:
        doc = await doc_repo.get_by_id(doc_id)
        if doc:
            chunk_count = await chunk_repo.count_by_document(doc_id)
            documents.append(
                HubDocumentResponse(
                    id=str(doc.id),
                    name=doc.name,
                    chunk_count=chunk_count,
                    added_at=hub.created_at.isoformat(),  # Use hub creation as fallback
                )
            )

    return documents


# Refresh endpoint
@router.post("/{hub_id}/refresh", response_model=HubResponse)
async def refresh_hub(
    hub_id: str,
    session: SessionDep,
):
    """Refresh hub statistics and index."""
    service = get_service(session)

    hub = await service.refresh_hub_index(UUID(hub_id))

    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")

    await session.commit()
    return hub_to_response(hub)
