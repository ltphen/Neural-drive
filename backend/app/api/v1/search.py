"""Search API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.dependencies import ChunkRepoDep, DocumentRepoDep, EmbeddingDep
from app.application.services.search_service import SearchService

router = APIRouter()


class SearchResultItem(BaseModel):
    """Single search result."""
    content: str
    score: float
    document_id: str
    document_name: str
    page_number: Optional[int]
    section_title: Optional[str]
    chunk_index: int


class SearchResponse(BaseModel):
    """Search response model."""
    query: str
    results: list[SearchResultItem]
    total: int


class ContextResponse(BaseModel):
    """Context for generation response."""
    context: list[str]
    citations: list[dict]


@router.get("/", response_model=SearchResponse)
async def search(
    q: str = Query(..., min_length=1, description="Search query"),
    chunk_repo: ChunkRepoDep = None,
    document_repo: DocumentRepoDep = None,
    embedding: EmbeddingDep = None,
    folder_ids: Optional[str] = Query(
        None,
        description="Comma-separated folder IDs to filter",
    ),
    document_ids: Optional[str] = Query(
        None,
        description="Comma-separated document IDs to filter",
    ),
    limit: int = Query(10, ge=1, le=50),
    min_score: float = Query(0.0, ge=0.0, le=1.0),
):
    """Perform semantic search across documents.

    Returns relevant document chunks ranked by similarity to the query.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    # Parse filter IDs
    folder_uuid_list = None
    if folder_ids:
        folder_uuid_list = [UUID(fid.strip()) for fid in folder_ids.split(",")]

    document_uuid_list = None
    if document_ids:
        document_uuid_list = [UUID(did.strip()) for did in document_ids.split(",")]

    results = await search_service.semantic_search(
        query=q,
        limit=limit,
        folder_ids=folder_uuid_list,
        document_ids=document_uuid_list,
        min_score=min_score,
    )

    return SearchResponse(
        query=q,
        results=[
            SearchResultItem(
                content=r.content,
                score=r.score,
                document_id=str(r.document_id),
                document_name=r.document_name,
                page_number=r.page_number,
                section_title=r.section_title,
                chunk_index=r.chunk_index,
            )
            for r in results
        ],
        total=len(results),
    )


@router.get("/hybrid", response_model=SearchResponse)
async def hybrid_search(
    q: str = Query(..., min_length=1, description="Search query"),
    chunk_repo: ChunkRepoDep = None,
    document_repo: DocumentRepoDep = None,
    embedding: EmbeddingDep = None,
    folder_ids: Optional[str] = Query(
        None,
        description="Comma-separated folder IDs to filter",
    ),
    limit: int = Query(10, ge=1, le=50),
    vector_weight: float = Query(
        0.7,
        ge=0.0,
        le=1.0,
        description="Weight for semantic search (0=keyword only, 1=semantic only)",
    ),
):
    """Perform hybrid search combining semantic and keyword matching.

    Useful when you want both semantic understanding and exact keyword matches.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    folder_uuid_list = None
    if folder_ids:
        folder_uuid_list = [UUID(fid.strip()) for fid in folder_ids.split(",")]

    results = await search_service.hybrid_search(
        query=q,
        limit=limit,
        folder_ids=folder_uuid_list,
        vector_weight=vector_weight,
    )

    return SearchResponse(
        query=q,
        results=[
            SearchResultItem(
                content=r.content,
                score=r.score,
                document_id=str(r.document_id),
                document_name=r.document_name,
                page_number=r.page_number,
                section_title=r.section_title,
                chunk_index=r.chunk_index,
            )
            for r in results
        ],
        total=len(results),
    )


@router.get("/context", response_model=ContextResponse)
async def get_context(
    q: str = Query(..., min_length=1, description="Query for context retrieval"),
    chunk_repo: ChunkRepoDep = None,
    document_repo: DocumentRepoDep = None,
    embedding: EmbeddingDep = None,
    folder_ids: Optional[str] = Query(
        None,
        description="Comma-separated folder IDs to filter",
    ),
    document_ids: Optional[str] = Query(
        None,
        description="Comma-separated document IDs to filter",
    ),
    max_chunks: int = Query(5, ge=1, le=20),
    max_tokens: int = Query(4000, ge=100, le=16000),
):
    """Get relevant context for RAG/generation.

    Returns formatted context strings and citations for use with LLM.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    folder_uuid_list = None
    if folder_ids:
        folder_uuid_list = [UUID(fid.strip()) for fid in folder_ids.split(",")]

    document_uuid_list = None
    if document_ids:
        document_uuid_list = [UUID(did.strip()) for did in document_ids.split(",")]

    context, citations = await search_service.get_context_for_generation(
        query=q,
        folder_ids=folder_uuid_list,
        document_ids=document_uuid_list,
        max_chunks=max_chunks,
        max_tokens=max_tokens,
    )

    return ContextResponse(
        context=context,
        citations=citations,
    )
