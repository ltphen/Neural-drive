"""Built-in tools for the unified agent architecture.

Contains factory functions for creating document search/retrieval tools
and web search tools.
"""
import logging
from typing import Any, Optional
from uuid import UUID

from app.domain.entities.tool import Tool, ToolCategory, ToolSource
from app.domain.ports.embedding_port import EmbeddingPort
from app.domain.ports.web_search_port import WebSearchPort
from app.application.services.search_service import SearchService, SearchResult
from app.infrastructure.database.repositories import DocumentRepository

logger = logging.getLogger(__name__)


def create_find_documents_tool(
    document_repo: DocumentRepository,
    folder_ids: Optional[list[UUID]] = None,
) -> Tool:
    """Create the find_documents tool for filename/metadata search.

    Args:
        document_repo: Document repository for searching
        folder_ids: Optional folder scope

    Returns:
        Configured Tool instance
    """
    async def handler(name_pattern: str, limit: int = 20) -> str:
        """Search for documents by filename pattern."""
        documents = await document_repo.search_by_name(
            name_pattern=name_pattern,
            folder_ids=folder_ids,
            limit=limit,
        )

        if not documents:
            return f"No documents found matching '{name_pattern}'."

        result_lines = [f"Found {len(documents)} document(s) matching '{name_pattern}':\n"]
        for doc in documents:
            summary_preview = ""
            if doc.summary:
                summary_preview = f" - {doc.summary[:100]}..."
            result_lines.append(f"- {doc.name} (ID: {doc.id}){summary_preview}")

        return "\n".join(result_lines)

    return Tool(
        name="find_documents",
        description=(
            "Search for documents by filename or type. Use this to narrow down "
            "which documents to search in when you know the name, file type, or "
            "other metadata about the relevant document."
        ),
        input_schema={
            "type": "object",
            "properties": {
                "name_pattern": {
                    "type": "string",
                    "description": (
                        "Part of the filename to search for (case-insensitive). "
                        "For example: 'cv', 'resume', 'contract', 'report'."
                    )
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of documents to return (default: 20)",
                    "default": 20
                }
            },
            "required": ["name_pattern"]
        },
        source=ToolSource.BUILTIN,
        category=ToolCategory.DOCUMENT_SEARCH,
        handler=handler,
        tags=["document", "search", "filename"],
        contexts=["copilot", "automation", "editor"],
    )


def create_search_documents_tool(
    document_repo: DocumentRepository,
    embedding: EmbeddingPort,
    folder_ids: Optional[list[UUID]] = None,
) -> Tool:
    """Create the search_documents tool for semantic summary search.

    Args:
        document_repo: Document repository for searching
        embedding: Embedding port for query encoding
        folder_ids: Optional folder scope

    Returns:
        Configured Tool instance
    """
    async def handler(query: str, limit: int = 10) -> str:
        """Semantic search across document summaries."""
        # Get query embedding
        query_result = await embedding.embed_query(query)

        # Search by summary embeddings
        results = await document_repo.search_by_summary(
            query_embedding=query_result.embedding,
            limit=min(limit, 20),
            folder_ids=folder_ids,
            min_score=0.1,
        )

        if not results:
            return (
                f"No documents found matching '{query}'. "
                "Try a different query or use find_documents for filename search."
            )

        result_lines = [f"Found {len(results)} relevant document(s):\n"]
        for doc, score in results:
            summary_info = ""
            if doc.summary:
                summary_info = f"\n  Summary: {doc.summary[:200]}..."
            result_lines.append(
                f"- {doc.name} (ID: {doc.id}, relevance: {score:.2f}){summary_info}"
            )

        return "\n".join(result_lines)

    return Tool(
        name="search_documents",
        description=(
            "Semantic search across document summaries to find the most relevant documents. "
            "Use this to discover which documents contain information about a topic. "
            "Returns document names and their relevance scores."
        ),
        input_schema={
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": (
                        "A description of what you're looking for. Be descriptive. "
                        "For example: 'work experience and employment history', "
                        "'financial analysis reports', 'technical specifications'."
                    )
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of documents to return (default: 10)",
                    "default": 10
                }
            },
            "required": ["query"]
        },
        source=ToolSource.BUILTIN,
        category=ToolCategory.DOCUMENT_SEARCH,
        handler=handler,
        tags=["document", "search", "semantic"],
        contexts=["copilot", "automation", "editor"],
    )


def create_retrieve_context_tool(
    search_service: SearchService,
    folder_ids: Optional[list[UUID]] = None,
    document_ids: Optional[list[UUID]] = None,
) -> Tool:
    """Create the retrieve_context tool for chunk-level search.

    Args:
        search_service: Search service for semantic search
        folder_ids: Optional folder scope
        document_ids: Optional document scope

    Returns:
        Configured Tool instance
    """
    async def handler(
        query: str,
        doc_ids: Optional[list[str]] = None,
        max_chunks: int = 8,
    ) -> dict[str, Any]:
        """Search for specific content within documents."""
        # Parse document IDs if provided
        effective_doc_ids = document_ids.copy() if document_ids else []
        if doc_ids:
            for doc_id_str in doc_ids:
                try:
                    effective_doc_ids.append(UUID(doc_id_str))
                except (ValueError, TypeError):
                    pass

        results = await search_service.semantic_search(
            query=query,
            limit=max_chunks,
            folder_ids=folder_ids,
            document_ids=effective_doc_ids if effective_doc_ids else None,
            min_score=0.1,
        )

        if not results:
            return {
                "text": "No relevant content found for this query.",
                "citations": [],
            }

        # Format results
        citations = [r.to_citation() for r in results]
        text = _format_search_results(results)

        return {
            "text": text,
            "citations": citations,
        }

    return Tool(
        name="retrieve_context",
        description=(
            "Search for specific information within documents. Use this after "
            "you've identified relevant documents with find_documents or search_documents. "
            "If you have document IDs from a previous search, pass them to narrow the search."
        ),
        input_schema={
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": (
                        "The search query. Be specific and use keywords that are likely "
                        "to appear in relevant documents."
                    )
                },
                "doc_ids": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": (
                        "Optional list of document IDs to search within. "
                        "Use IDs from previous find_documents or search_documents calls."
                    )
                },
                "max_chunks": {
                    "type": "integer",
                    "description": "Maximum number of content chunks to return (default: 8)",
                    "default": 8
                }
            },
            "required": ["query"]
        },
        source=ToolSource.BUILTIN,
        category=ToolCategory.DOCUMENT_RETRIEVAL,
        handler=handler,
        tags=["document", "retrieval", "context"],
        contexts=["copilot", "automation", "editor"],
    )


def _format_search_results(results: list[SearchResult]) -> str:
    """Format search results for LLM consumption."""
    parts = []
    for i, result in enumerate(results, 1):
        source_info = f"Source: {result.document_name}"
        if result.page_number:
            source_info += f", Page {result.page_number}"
        if result.section_title:
            source_info += f" ({result.section_title})"

        parts.append(f"[{source_info}]\n{result.content}")

    return "\n\n---\n\n".join(parts)


def create_web_search_tool(web_search_adapter: WebSearchPort) -> Tool:
    """Create a web search tool using the provided adapter.

    Args:
        web_search_adapter: Web search port implementation (e.g., Tavily)

    Returns:
        Configured Tool instance
    """
    async def handler(query: str, num_results: int = 5) -> str:
        """Search the web for current information."""
        try:
            results = await web_search_adapter.search(query, num_results)

            if not results:
                return f"No web results found for '{query}'."

            result_lines = [f"Found {len(results)} web result(s):\n"]
            for i, result in enumerate(results, 1):
                result_lines.append(
                    f"{i}. **{result.title}**\n"
                    f"   URL: {result.url}\n"
                    f"   {result.snippet}\n"
                )

            return "\n".join(result_lines)

        except Exception as e:
            logger.error(f"Web search failed: {e}")
            return f"Web search failed: {str(e)}"

    return Tool(
        name="web_search",
        description=(
            "Search the web for current information. Use this when you need "
            "up-to-date information that might not be in the user's documents, "
            "such as recent news, current events, or live data. Returns titles, "
            "URLs, and snippets from relevant web pages."
        ),
        input_schema={
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": (
                        "The search query. Be specific and use keywords. "
                        "For example: 'latest AI developments 2024', "
                        "'Python 3.12 new features', 'current weather in NYC'."
                    )
                },
                "num_results": {
                    "type": "integer",
                    "description": "Maximum number of results to return (default: 5)",
                    "default": 5
                }
            },
            "required": ["query"]
        },
        source=ToolSource.BUILTIN,
        category=ToolCategory.WEB_SEARCH,
        handler=handler,
        tags=["web", "search", "internet", "current"],
        contexts=["copilot", "automation"],
    )


# Factory for registering all document tools
def register_document_tools(
    registry,  # ToolRegistry
    document_repo: DocumentRepository,
    embedding: EmbeddingPort,
    search_service: SearchService,
    folder_ids: Optional[list[UUID]] = None,
    document_ids: Optional[list[UUID]] = None,
) -> list[Tool]:
    """Register all document-related tools with the registry.

    Args:
        registry: Tool registry to register with
        document_repo: Document repository
        embedding: Embedding port
        search_service: Search service
        folder_ids: Optional folder scope
        document_ids: Optional document scope

    Returns:
        List of registered tools
    """
    tools = []

    # find_documents tool
    find_tool = create_find_documents_tool(document_repo, folder_ids)
    registry.register_builtin(find_tool)
    tools.append(find_tool)

    # search_documents tool
    search_tool = create_search_documents_tool(document_repo, embedding, folder_ids)
    registry.register_builtin(search_tool)
    tools.append(search_tool)

    # retrieve_context tool
    retrieve_tool = create_retrieve_context_tool(search_service, folder_ids, document_ids)
    registry.register_builtin(retrieve_tool)
    tools.append(retrieve_tool)

    logger.info(f"Registered {len(tools)} document tools")
    return tools
