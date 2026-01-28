"""Document generation service with RAG."""
import logging
from dataclasses import dataclass
from typing import AsyncGenerator, Optional
from uuid import UUID

from app.domain.ports.llm_port import LLMPort
from app.domain.ports.embedding_port import EmbeddingPort
from app.application.services.search_service import SearchService
from app.infrastructure.database.repositories import DocumentRepository

logger = logging.getLogger(__name__)


@dataclass
class GenerationResult:
    """Result from document generation."""
    content: str
    citations: list[dict]
    prompt_tokens: int
    completion_tokens: int
    model: str


class GenerationService:
    """Service for AI-powered document generation."""

    DEFAULT_SYSTEM_PROMPT = """You are a helpful AI assistant that generates high-quality documents
based on user requests and provided context. When context is available, use it to inform
your response and cite sources appropriately. Be accurate, clear, and well-structured.

When citing sources, reference them using the document name and page number when available.
Format citations like [Source: document_name, Page X] at the end of relevant statements."""

    def __init__(
        self,
        llm: LLMPort,
        search_service: SearchService,
        document_repo: Optional[DocumentRepository] = None,
        embedding: Optional[EmbeddingPort] = None,
        mcp_service=None,  # Optional MCPService for MCP tool integration
    ):
        self.llm = llm
        self.search_service = search_service
        self.document_repo = document_repo
        self.embedding = embedding
        self.mcp_service = mcp_service

    async def generate_with_context(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> GenerationResult:
        """Generate content using RAG with context from documents.

        Args:
            prompt: User prompt/request
            folder_ids: Optional filter for context retrieval by folders
            document_ids: Optional filter for context retrieval by documents
            system_prompt: Optional custom system prompt
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Returns:
            GenerationResult with content and citations
        """
        # Retrieve relevant context
        context_strings, citations = await self.search_service.get_context_for_generation(
            query=prompt,
            folder_ids=folder_ids,
            document_ids=document_ids,
        )

        # Generate with context
        response = await self.llm.generate(
            prompt=prompt,
            context=context_strings if context_strings else None,
            system_prompt=system_prompt or self.DEFAULT_SYSTEM_PROMPT,
            temperature=temperature,
            max_tokens=max_tokens,
        )

        logger.info(
            f"Generated content: {len(response.content)} chars, "
            f"{len(citations)} citations, {response.total_tokens} tokens"
        )

        return GenerationResult(
            content=response.content,
            citations=citations,
            prompt_tokens=response.prompt_tokens,
            completion_tokens=response.completion_tokens,
            model=response.model,
        )

    async def generate_with_agentic_rag(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        mcp_server_ids: Optional[list[UUID]] = None,
    ) -> GenerationResult:
        """Generate content using agentic RAG with autonomous query rewriting.

        The LLM can autonomously decide how to search for context,
        rewrite queries for better results, and make multiple retrievals.
        Can also use MCP tools if mcp_server_ids are provided.

        Args:
            prompt: User prompt/request
            folder_ids: Optional filter for context retrieval by folders
            document_ids: Optional filter for context retrieval by documents
            system_prompt: Optional custom system prompt
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate
            mcp_server_ids: Optional list of MCP server IDs to enable tools from

        Returns:
            GenerationResult with content and citations
        """
        from app.application.services.agentic_rag_service import AgenticRAGService

        # Determine if MCP tools should be included
        include_mcp = bool(mcp_server_ids) and self.mcp_service is not None

        agentic_service = AgenticRAGService(
            llm=self.llm,
            search_service=self.search_service,
            document_repo=self.document_repo,
            embedding=self.embedding,
            mcp_service=self.mcp_service if include_mcp else None,
        )

        result = await agentic_service.generate_with_agentic_rag(
            prompt=prompt,
            folder_ids=folder_ids,
            document_ids=document_ids,
            system_prompt=system_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            include_mcp_tools=include_mcp,
            mcp_server_ids=mcp_server_ids,
        )
        
        logger.info(
            f"Agentic RAG: {len(result.content)} chars, "
            f"{result.retrieval_count} retrievals, queries: {result.retrieval_queries}"
        )
        
        return GenerationResult(
            content=result.content,
            citations=result.citations,
            prompt_tokens=0,  # Not tracked per-request in agentic mode
            completion_tokens=0,
            model=result.model,
        )

    async def stream_generate_with_context(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AsyncGenerator[str, None]:
        """Stream generated content using RAG.

        Args:
            prompt: User prompt/request
            folder_ids: Optional filter for context retrieval by folders
            document_ids: Optional filter for context retrieval by documents
            system_prompt: Optional custom system prompt
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Yields:
            Content chunks as they are generated
        """
        # Retrieve relevant context
        context_strings, _ = await self.search_service.get_context_for_generation(
            query=prompt,
            folder_ids=folder_ids,
            document_ids=document_ids,
        )

        # Stream generation
        async for chunk in self.llm.stream_generate(
            prompt=prompt,
            context=context_strings if context_strings else None,
            system_prompt=system_prompt or self.DEFAULT_SYSTEM_PROMPT,
            temperature=temperature,
            max_tokens=max_tokens,
        ):
            yield chunk

    async def generate_from_template(
        self,
        template: str,
        data: dict,
        context_query: Optional[str] = None,
        folder_ids: Optional[list[UUID]] = None,
        temperature: float = 0.5,
    ) -> GenerationResult:
        """Generate document from template with data and optional context.

        Args:
            template: Template content with placeholders like {{variable}}
            data: Dictionary of variable values to fill in
            context_query: Optional query for retrieving additional context
            folder_ids: Optional filter for context retrieval
            temperature: Sampling temperature (lower for more consistent output)

        Returns:
            GenerationResult with generated document
        """
        # Fill in template variables
        filled_template = template
        for key, value in data.items():
            placeholder = f"{{{{{key}}}}}"
            filled_template = filled_template.replace(placeholder, str(value))

        # Get context if requested
        context_strings = []
        citations = []
        if context_query:
            context_strings, citations = await self.search_service.get_context_for_generation(
                query=context_query,
                folder_ids=folder_ids,
            )

        # Generate with template as the main prompt
        prompt = f"""Fill in and expand the following template based on the provided data and context.
Maintain the structure and formatting of the template.

Template:
{filled_template}

Generate a complete document following this template."""

        response = await self.llm.generate(
            prompt=prompt,
            context=context_strings if context_strings else None,
            system_prompt="You are a document generation assistant. Follow the template structure precisely while making the content natural and well-written.",
            temperature=temperature,
            max_tokens=4096,
        )

        return GenerationResult(
            content=response.content,
            citations=citations,
            prompt_tokens=response.prompt_tokens,
            completion_tokens=response.completion_tokens,
            model=response.model,
        )

    async def summarize_document(
        self,
        document_id: UUID,
        max_length: int = 500,
        style: str = "concise",
    ) -> GenerationResult:
        """Generate a summary of a document.

        Args:
            document_id: ID of the document to summarize
            max_length: Maximum length of summary in words
            style: Summary style ("concise", "detailed", "bullet_points")

        Returns:
            GenerationResult with summary
        """
        # Get all chunks from the document
        context_strings, citations = await self.search_service.get_context_for_generation(
            query="summarize the main points and key information",
            document_ids=[document_id],
            max_chunks=20,
            max_tokens=8000,
        )

        style_instructions = {
            "concise": "Write a brief, focused summary highlighting only the most important points.",
            "detailed": "Write a comprehensive summary covering all major topics and supporting details.",
            "bullet_points": "Write the summary as a bulleted list of key points and takeaways.",
        }

        prompt = f"""Summarize the following document content.
{style_instructions.get(style, style_instructions['concise'])}
Keep the summary under {max_length} words.

Provide a clear, well-structured summary."""

        response = await self.llm.generate(
            prompt=prompt,
            context=context_strings,
            system_prompt="You are an expert at creating clear, accurate summaries that capture the essence of documents.",
            temperature=0.5,
            max_tokens=max_length * 2,  # Rough conversion
        )

        return GenerationResult(
            content=response.content,
            citations=citations,
            prompt_tokens=response.prompt_tokens,
            completion_tokens=response.completion_tokens,
            model=response.model,
        )

    async def answer_question(
        self,
        question: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
    ) -> GenerationResult:
        """Answer a question using document context.

        Args:
            question: User's question
            folder_ids: Optional filter by folders
            document_ids: Optional filter by documents

        Returns:
            GenerationResult with answer and citations
        """
        return await self.generate_with_context(
            prompt=f"Please answer the following question based on the available context:\n\n{question}",
            folder_ids=folder_ids,
            document_ids=document_ids,
            system_prompt="""You are a helpful assistant that answers questions based on the provided context.
If the context contains relevant information, use it to provide an accurate answer and cite your sources.
If the context doesn't contain enough information to answer the question, say so clearly.
Always be truthful and don't make up information.""",
            temperature=0.3,
        )
