"""Generation API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.dependencies import ChunkRepoDep, DocumentRepoDep, EmbeddingDep, LLMDep, MCPServiceDep
from app.application.services.search_service import SearchService
from app.application.services.generation_service import GenerationService

router = APIRouter()


class GenerateRequest(BaseModel):
    """Request model for generation."""
    prompt: str
    folder_ids: Optional[list[str]] = None
    document_ids: Optional[list[str]] = None
    system_prompt: Optional[str] = None
    temperature: float = 0.7
    max_tokens: int = 2048
    stream: bool = False
    mcp_server_ids: Optional[list[str]] = None  # MCP servers to use for tool calling


class GenerationResponse(BaseModel):
    """Response model for generation."""
    content: str
    citations: list[dict]
    model: str
    prompt_tokens: int
    completion_tokens: int


class TemplateGenerateRequest(BaseModel):
    """Request model for template generation."""
    template: str
    data: dict
    context_query: Optional[str] = None
    folder_ids: Optional[list[str]] = None
    temperature: float = 0.5


class SummarizeRequest(BaseModel):
    """Request model for summarization."""
    document_id: str
    max_length: int = 500
    style: str = "concise"  # "concise", "detailed", "bullet_points"


class QuestionRequest(BaseModel):
    """Request model for Q&A."""
    question: str
    folder_ids: Optional[list[str]] = None
    document_ids: Optional[list[str]] = None


@router.post("/generate", response_model=GenerationResponse)
async def generate(
    request: GenerateRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
):
    """Generate content using RAG with document context.

    Retrieves relevant context from specified documents/folders and
    generates content based on the prompt.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
    )

    # Parse UUIDs
    folder_uuid_list = None
    if request.folder_ids:
        folder_uuid_list = [UUID(fid) for fid in request.folder_ids]

    document_uuid_list = None
    if request.document_ids:
        document_uuid_list = [UUID(did) for did in request.document_ids]

    result = await generation_service.generate_with_context(
        prompt=request.prompt,
        folder_ids=folder_uuid_list,
        document_ids=document_uuid_list,
        system_prompt=request.system_prompt,
        temperature=request.temperature,
        max_tokens=request.max_tokens,
    )

    return GenerationResponse(
        content=result.content,
        citations=result.citations,
        model=result.model,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
    )


@router.post("/generate/agentic", response_model=GenerationResponse)
async def generate_agentic(
    request: GenerateRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
    mcp_service: MCPServiceDep,
):
    """Generate content using agentic RAG with autonomous query rewriting.

    The LLM autonomously decides how to search for context:
    - Rewrites queries for better semantic matching
    - Can make multiple retrieval calls if needed
    - Decides when it has enough context to answer
    - Can use MCP tools if mcp_server_ids are provided

    Use this endpoint when you want the AI to intelligently find context
    without manually selecting documents.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
        document_repo=document_repo,
        embedding=embedding,
        mcp_service=mcp_service,
    )

    # Parse UUIDs
    folder_uuid_list = None
    if request.folder_ids:
        folder_uuid_list = [UUID(fid) for fid in request.folder_ids]

    document_uuid_list = None
    if request.document_ids:
        document_uuid_list = [UUID(did) for did in request.document_ids]

    # Parse MCP server IDs
    mcp_server_uuid_list = None
    if request.mcp_server_ids:
        mcp_server_uuid_list = [UUID(sid) for sid in request.mcp_server_ids]

    result = await generation_service.generate_with_agentic_rag(
        prompt=request.prompt,
        folder_ids=folder_uuid_list,
        document_ids=document_uuid_list,
        system_prompt=request.system_prompt,
        temperature=request.temperature,
        max_tokens=request.max_tokens,
        mcp_server_ids=mcp_server_uuid_list,
    )

    return GenerationResponse(
        content=result.content,
        citations=result.citations,
        model=result.model,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
    )


@router.post("/generate/stream")
async def generate_stream(
    request: GenerateRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
):
    """Stream generated content using RAG.

    Returns a Server-Sent Events stream of generated content chunks.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
    )

    folder_uuid_list = None
    if request.folder_ids:
        folder_uuid_list = [UUID(fid) for fid in request.folder_ids]

    document_uuid_list = None
    if request.document_ids:
        document_uuid_list = [UUID(did) for did in request.document_ids]

    async def event_generator():
        async for chunk in generation_service.stream_generate_with_context(
            prompt=request.prompt,
            folder_ids=folder_uuid_list,
            document_ids=document_uuid_list,
            system_prompt=request.system_prompt,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
        ):
            yield f"data: {chunk}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
    )


@router.post("/template", response_model=GenerationResponse)
async def generate_from_template(
    request: TemplateGenerateRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
):
    """Generate document from a template with data.

    Template placeholders use {{variable}} syntax.
    Can optionally retrieve context to enhance generation.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
    )

    folder_uuid_list = None
    if request.folder_ids:
        folder_uuid_list = [UUID(fid) for fid in request.folder_ids]

    result = await generation_service.generate_from_template(
        template=request.template,
        data=request.data,
        context_query=request.context_query,
        folder_ids=folder_uuid_list,
        temperature=request.temperature,
    )

    return GenerationResponse(
        content=result.content,
        citations=result.citations,
        model=result.model,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
    )


@router.post("/summarize", response_model=GenerationResponse)
async def summarize_document(
    request: SummarizeRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
):
    """Generate a summary of a document.

    Styles:
    - concise: Brief summary with key points
    - detailed: Comprehensive summary
    - bullet_points: Bulleted list format
    """
    # Verify document exists
    document = await document_repo.get_by_id(UUID(request.document_id))
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
    )

    result = await generation_service.summarize_document(
        document_id=UUID(request.document_id),
        max_length=request.max_length,
        style=request.style,
    )

    return GenerationResponse(
        content=result.content,
        citations=result.citations,
        model=result.model,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
    )


@router.post("/ask", response_model=GenerationResponse)
async def answer_question(
    request: QuestionRequest,
    llm: LLMDep,
    chunk_repo: ChunkRepoDep,
    document_repo: DocumentRepoDep,
    embedding: EmbeddingDep,
):
    """Answer a question using document context.

    Retrieves relevant context and generates an answer with citations.
    """
    search_service = SearchService(
        chunk_repo=chunk_repo,
        document_repo=document_repo,
        embedding=embedding,
    )

    generation_service = GenerationService(
        llm=llm,
        search_service=search_service,
    )

    folder_uuid_list = None
    if request.folder_ids:
        folder_uuid_list = [UUID(fid) for fid in request.folder_ids]

    document_uuid_list = None
    if request.document_ids:
        document_uuid_list = [UUID(did) for did in request.document_ids]

    result = await generation_service.answer_question(
        question=request.question,
        folder_ids=folder_uuid_list,
        document_ids=document_uuid_list,
    )

    return GenerationResponse(
        content=result.content,
        citations=result.citations,
        model=result.model,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
    )
