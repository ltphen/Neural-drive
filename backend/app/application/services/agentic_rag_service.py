"""Agentic RAG service with two-stage retrieval.

Implements an enhanced agentic RAG pattern with:
1. Document discovery stage (summary/metadata search)
2. Context retrieval stage (chunk search within discovered documents)

This service now uses the unified agent architecture with ToolRegistry
for better extensibility and MCP integration.
"""
import json
import logging
from dataclasses import dataclass, field
from typing import Optional
from uuid import UUID

from app.domain.ports.llm_port import LLMPort
from app.domain.ports.embedding_port import EmbeddingPort
from app.domain.entities.tool import ToolCategory
from app.application.services.search_service import SearchService, SearchResult
from app.application.services.tool_registry import ToolRegistry, get_tool_registry
from app.application.services.agent_service import AgentService
from app.application.services.builtin_tools import (
    create_find_documents_tool,
    create_search_documents_tool,
    create_retrieve_context_tool,
)
from app.infrastructure.database.repositories import DocumentRepository

logger = logging.getLogger(__name__)


# Tool definitions for two-stage retrieval
FIND_DOCUMENTS_TOOL = {
    "type": "function",
    "function": {
        "name": "find_documents",
        "description": (
            "Search for documents by filename or type. Use this to narrow down "
            "which documents to search in when you know the name, file type, or "
            "other metadata about the relevant document."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "name_pattern": {
                    "type": "string",
                    "description": (
                        "Part of the filename to search for (case-insensitive). "
                        "For example: 'cv', 'resume', 'contract', 'report'."
                    )
                },
            },
            "required": ["name_pattern"]
        }
    }
}

SEARCH_DOCUMENTS_TOOL = {
    "type": "function",
    "function": {
        "name": "search_documents",
        "description": (
            "Semantic search across document summaries to find the most relevant documents. "
            "Use this to discover which documents contain information about a topic. "
            "Returns document names and their relevance scores."
        ),
        "parameters": {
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
        }
    }
}

RETRIEVE_CONTEXT_TOOL = {
    "type": "function",
    "function": {
        "name": "retrieve_context",
        "description": (
            "Search for specific information within documents. Use this after "
            "you've identified relevant documents with find_documents or search_documents. "
            "If you have document IDs from a previous search, pass them to narrow the search."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": (
                        "The search query. Be specific and use keywords that are likely "
                        "to appear in relevant documents."
                    )
                },
                "document_ids": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": (
                        "Optional list of document IDs to search within. "
                        "Use IDs from previous find_documents or search_documents calls."
                    )
                }
            },
            "required": ["query"]
        }
    }
}


@dataclass
class AgenticRAGResult:
    """Result from agentic RAG generation."""
    content: str
    citations: list[dict]
    retrieval_queries: list[str]
    retrieval_count: int
    documents_discovered: list[str]  # Document names found in stage 1
    model: str
    total_tokens: int


@dataclass
class DiscoveredDocument:
    """Document discovered during stage 1."""
    id: UUID
    name: str
    score: float
    summary: Optional[str] = None


class AgenticRAGService:
    """Service for agentic RAG with two-stage retrieval.

    Stage 1 (Document Discovery): Find relevant documents via:
      - find_documents: Filename/metadata filtering
      - search_documents: Summary-based semantic search

    Stage 2 (Context Retrieval): Get chunks from discovered documents:
      - retrieve_context: Scoped chunk retrieval

    This service now uses the unified agent architecture with ToolRegistry
    for better extensibility. It can optionally use MCP tools alongside
    builtin document tools.
    """

    MAX_RETRIEVAL_ITERATIONS = 7  # Increased for two-stage flow
    MAX_CHUNKS_PER_QUERY = 8
    MAX_DOCUMENTS_PER_SEARCH = 20

    SYSTEM_PROMPT = """You are a helpful AI assistant with access to document search tools.

You have THREE search tools for a two-stage retrieval process:

**Stage 1 - Document Discovery:**
- `find_documents`: Use when you know the document name or type (e.g., "cv", "resume", "contract")
- `search_documents`: Use for semantic search across all documents when you don't know the exact name

**Stage 2 - Context Retrieval:**
- `retrieve_context`: Use to get specific text/content from documents. Pass document_ids from Stage 1 for better results.

**Strategy:**
1. First, use find_documents or search_documents to discover relevant documents
2. Then, use retrieve_context with the discovered document IDs to get detailed content
3. If initial results aren't sufficient, try different queries or explore other documents

Format citations as [Source: document_name, Page X] when referencing specific documents.
If you cannot find relevant information, acknowledge this clearly."""

    def __init__(
        self,
        llm: LLMPort,
        search_service: SearchService,
        document_repo: Optional[DocumentRepository] = None,
        embedding: Optional[EmbeddingPort] = None,
        tool_registry: Optional[ToolRegistry] = None,
        mcp_service=None,  # Optional MCPService for MCP tool integration
    ):
        self.llm = llm
        self.search_service = search_service
        self.document_repo = document_repo
        self.embedding = embedding
        self.mcp_service = mcp_service

        # Use provided registry or create a dedicated one for this service
        self._tool_registry = tool_registry or ToolRegistry()
        self._agent_service: Optional[AgentService] = None

        # Track discovered documents across iterations
        self._discovered_documents: dict[str, DiscoveredDocument] = {}

    async def _setup_tools(
        self,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        mcp_server_ids: Optional[list[UUID]] = None,
    ) -> None:
        """Set up document tools for this request.

        Creates fresh tools with the specified scope and registers them.
        """
        # Clear previous builtin tools
        for name in ["find_documents", "search_documents", "retrieve_context"]:
            self._tool_registry.unregister_builtin(name)

        # Register find_documents if we have a document repo
        if self.document_repo:
            find_tool = create_find_documents_tool(self.document_repo, folder_ids)
            self._tool_registry.register_builtin(find_tool)

            # Register search_documents if we have embeddings
            if self.embedding:
                search_tool = create_search_documents_tool(
                    self.document_repo, self.embedding, folder_ids
                )
                self._tool_registry.register_builtin(search_tool)

        # Always register retrieve_context
        retrieve_tool = create_retrieve_context_tool(
            self.search_service, folder_ids, document_ids
        )
        self._tool_registry.register_builtin(retrieve_tool)

        # Create agent service
        self._agent_service = AgentService(
            llm=self.llm,
            tool_registry=self._tool_registry,
            mcp_service=self.mcp_service,
        )

        # Bind MCP tools if service and IDs are present
        if self.mcp_service and mcp_server_ids:
            await self.mcp_service.bind_tools_to_registry(self._tool_registry, mcp_server_ids)

    async def generate_with_agentic_rag(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        use_unified_agent: bool = True,
        include_mcp_tools: bool = False,
        mcp_server_ids: Optional[list[UUID]] = None,
    ) -> AgenticRAGResult:
        """Generate response using two-stage agentic RAG.

        Args:
            prompt: User's question or request
            folder_ids: Optional filter by folders
            document_ids: Optional filter by documents (skips discovery if provided)
            system_prompt: Optional custom system prompt
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate
            use_unified_agent: Use unified agent architecture (default: True)
            include_mcp_tools: Include MCP tools in the agent (default: False)

        Returns:
            AgenticRAGResult with response and retrieval metadata
        """
        # Reset discovered documents for this request
        self._discovered_documents = {}

        # Try using unified agent architecture
        if use_unified_agent:
            try:
                return await self._generate_with_unified_agent(
                    prompt=prompt,
                    folder_ids=folder_ids,
                    document_ids=document_ids,
                    system_prompt=system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    include_mcp_tools=include_mcp_tools,
                    mcp_server_ids=mcp_server_ids,
                )
            except Exception as e:
                logger.warning(f"Unified agent failed, falling back to legacy: {e}")

        # Legacy implementation (fallback)
        return await self._generate_legacy(
            prompt=prompt,
            folder_ids=folder_ids,
            document_ids=document_ids,
            system_prompt=system_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    async def _generate_with_unified_agent(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        include_mcp_tools: bool = False,
        mcp_server_ids: Optional[list[UUID]] = None,
    ) -> AgenticRAGResult:
        """Generate using the unified agent architecture."""
        # Set up tools for this request
        await self._setup_tools(folder_ids, document_ids, mcp_server_ids)

        if self._agent_service is None:
            raise RuntimeError("Agent service not initialized")

        # Determine categories based on whether documents are pre-specified
        categories = None
        if document_ids:
            # If documents are pre-specified, only use retrieval
            categories = [ToolCategory.DOCUMENT_RETRIEVAL]

            logger.info(f"AgenticRAGService: document_ids present. include_mcp_tools={include_mcp_tools}")

            # Allow MCP tools if requested
            if include_mcp_tools:
                categories.append(ToolCategory.EXTERNAL_API)
            
            logger.info(f"AgenticRAGService: Final categories: {categories}")

        # Prepare system prompt
        effective_system_prompt = system_prompt or self.SYSTEM_PROMPT
        
        if include_mcp_tools:
            effective_system_prompt += """

**Additional Tools:**
You also have access to external tools provided by MCP servers. 
You can use these tools to perform actions outside of the document system, such as:
- Accessing the filesystem
- Using Git commands
- Fetching URLs
- And more, depending on the available tools.
Use these tools when the user's request falls outside the scope of document retrieval."""

        # Execute agent
        result = await self._agent_service.execute(
            prompt=prompt,
            context="copilot",
            system_prompt=effective_system_prompt,
            categories=categories,
            include_mcp=include_mcp_tools,
            temperature=temperature,
            max_tokens=max_tokens,
            max_iterations=self.MAX_RETRIEVAL_ITERATIONS,
        )

        # Extract retrieval queries from tool calls
        retrieval_queries = []
        for call in result.tool_calls:
            tool = call.get("tool", "")
            args = call.get("arguments", {})
            if tool == "find_documents":
                retrieval_queries.append(f"find:{args.get('name_pattern', '')}")
            elif tool == "search_documents":
                retrieval_queries.append(f"search:{args.get('query', '')}")
            elif tool == "retrieve_context":
                retrieval_queries.append(f"retrieve:{args.get('query', '')}")

        return AgenticRAGResult(
            content=result.content,
            citations=result.citations,
            retrieval_queries=retrieval_queries,
            retrieval_count=len(retrieval_queries),
            documents_discovered=list(self._discovered_documents.keys()),
            model=result.model,
            total_tokens=result.total_tokens,
        )

    async def _generate_legacy(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AgenticRAGResult:
        """Legacy implementation using hardcoded tools."""
        # Determine available tools based on context
        tools = self._get_available_tools(document_ids)

        messages = [
            {"role": "system", "content": system_prompt or self.SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]

        all_citations: list[dict] = []
        retrieval_queries: list[str] = []
        total_tokens = 0
        model = ""

        for iteration in range(self.MAX_RETRIEVAL_ITERATIONS):
            try:
                response = await self.llm.generate_with_tools(
                    messages=messages,
                    tools=tools,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
            except NotImplementedError:
                logger.warning("Tool calling not supported, falling back to direct search")
                return await self._fallback_generate(
                    prompt, folder_ids, document_ids, system_prompt, temperature, max_tokens
                )

            total_tokens += response.get("total_tokens", 0)
            model = response.get("model", "")

            tool_calls = response.get("tool_calls", [])

            if not tool_calls:
                # LLM is done - return the final answer
                return AgenticRAGResult(
                    content=response.get("content", ""),
                    citations=all_citations,
                    retrieval_queries=retrieval_queries,
                    retrieval_count=len(retrieval_queries),
                    documents_discovered=list(self._discovered_documents.keys()),
                    model=model,
                    total_tokens=total_tokens,
                )

            # Process tool calls
            for tool_call in tool_calls:
                tool_name = tool_call["function"]["name"]

                try:
                    args = json.loads(tool_call["function"]["arguments"])
                except json.JSONDecodeError:
                    args = {"query": tool_call["function"]["arguments"]}

                # Execute the appropriate tool
                if tool_name == "find_documents":
                    tool_result = await self._handle_find_documents(
                        args.get("name_pattern", ""),
                        folder_ids,
                    )
                    retrieval_queries.append(f"find:{args.get('name_pattern', '')}")

                elif tool_name == "search_documents":
                    tool_result = await self._handle_search_documents(
                        args.get("query", ""),
                        args.get("limit", 10),
                        folder_ids,
                    )
                    retrieval_queries.append(f"search:{args.get('query', '')}")

                elif tool_name == "retrieve_context":
                    query = args.get("query", "")
                    doc_ids = args.get("document_ids", [])

                    # Merge with pre-specified document_ids and discovered documents
                    effective_doc_ids = self._get_effective_document_ids(
                        doc_ids, document_ids
                    )

                    tool_result, citations = await self._handle_retrieve_context(
                        query,
                        effective_doc_ids,
                        folder_ids,
                    )
                    all_citations.extend(citations)
                    retrieval_queries.append(f"retrieve:{query}")

                else:
                    tool_result = f"Unknown tool: {tool_name}"

                logger.info(f"Agentic RAG tool '{tool_name}': {args}")

                # Add assistant message with tool call
                messages.append({
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [tool_call],
                })

                # Add tool response
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call["id"],
                    "content": tool_result,
                })

        # Max iterations reached - get final answer
        final_response = await self.llm.generate_with_tools(
            messages=messages,
            tools=[],
            temperature=temperature,
            max_tokens=max_tokens,
        )
        total_tokens += final_response.get("total_tokens", 0)

        return AgenticRAGResult(
            content=final_response.get("content", ""),
            citations=all_citations,
            retrieval_queries=retrieval_queries,
            retrieval_count=len(retrieval_queries),
            documents_discovered=list(self._discovered_documents.keys()),
            model=model or final_response.get("model", ""),
            total_tokens=total_tokens,
        )

    def _get_available_tools(self, document_ids: Optional[list[UUID]]) -> list[dict]:
        """Determine which tools to make available based on context."""
        if document_ids:
            # If documents are pre-specified, skip discovery tools
            return [RETRIEVE_CONTEXT_TOOL]
        
        # Full two-stage tools
        tools = [RETRIEVE_CONTEXT_TOOL]
        
        if self.document_repo:
            tools.insert(0, FIND_DOCUMENTS_TOOL)
            
            if self.embedding:
                tools.insert(1, SEARCH_DOCUMENTS_TOOL)
        
        return tools

    async def _handle_find_documents(
        self,
        name_pattern: str,
        folder_ids: Optional[list[UUID]],
    ) -> str:
        """Handle find_documents tool call."""
        if not self.document_repo:
            return "Document search by name is not available."
        
        documents = await self.document_repo.search_by_name(
            name_pattern=name_pattern,
            folder_ids=folder_ids,
            limit=self.MAX_DOCUMENTS_PER_SEARCH,
        )
        
        if not documents:
            return f"No documents found matching '{name_pattern}'."
        
        # Store discovered documents
        for doc in documents:
            self._discovered_documents[str(doc.id)] = DiscoveredDocument(
                id=doc.id,
                name=doc.name,
                score=1.0,  # Exact match gets score 1.0
                summary=doc.summary,
            )
        
        # Format response
        result_lines = [f"Found {len(documents)} document(s) matching '{name_pattern}':\n"]
        for doc in documents:
            summary_preview = ""
            if doc.summary:
                summary_preview = f" - {doc.summary[:100]}..."
            result_lines.append(f"- {doc.name} (ID: {doc.id}){summary_preview}")
        
        return "\n".join(result_lines)

    async def _handle_search_documents(
        self,
        query: str,
        limit: int,
        folder_ids: Optional[list[UUID]],
    ) -> str:
        """Handle search_documents tool call (summary-based semantic search)."""
        if not self.document_repo or not self.embedding:
            return "Document semantic search is not available."
        
        # Get query embedding
        query_result = await self.embedding.embed_query(query)
        
        # Search by summary embeddings
        results = await self.document_repo.search_by_summary(
            query_embedding=query_result.embedding,
            limit=min(limit, self.MAX_DOCUMENTS_PER_SEARCH),
            folder_ids=folder_ids,
            min_score=0.1,
        )
        
        if not results:
            return f"No documents found matching '{query}'. Try a different query or use find_documents for filename search."
        
        # Store discovered documents
        for doc, score in results:
            self._discovered_documents[str(doc.id)] = DiscoveredDocument(
                id=doc.id,
                name=doc.name,
                score=score,
                summary=doc.summary,
            )
        
        # Format response
        result_lines = [f"Found {len(results)} relevant document(s):\n"]
        for doc, score in results:
            summary_info = ""
            if doc.summary:
                summary_info = f"\n  Summary: {doc.summary[:200]}..."
            result_lines.append(
                f"- {doc.name} (ID: {doc.id}, relevance: {score:.2f}){summary_info}"
            )
        
        return "\n".join(result_lines)

    async def _handle_retrieve_context(
        self,
        query: str,
        document_ids: Optional[list[UUID]],
        folder_ids: Optional[list[UUID]],
    ) -> tuple[str, list[dict]]:
        """Handle retrieve_context tool call."""
        results = await self.search_service.semantic_search(
            query=query,
            limit=self.MAX_CHUNKS_PER_QUERY,
            folder_ids=folder_ids,
            document_ids=document_ids,
            min_score=0.1,
        )
        
        if not results:
            return "No relevant content found for this query.", []
        
        # Format results for LLM
        citations = [r.to_citation() for r in results]
        context_text = self._format_results(results)
        
        return context_text, citations

    def _get_effective_document_ids(
        self,
        tool_doc_ids: list[str],
        preset_doc_ids: Optional[list[UUID]],
    ) -> Optional[list[UUID]]:
        """Merge document IDs from tool call, presets, and discovered documents."""
        effective_ids: set[UUID] = set()
        
        # Add preset document IDs
        if preset_doc_ids:
            effective_ids.update(preset_doc_ids)
        
        # Add IDs from tool call
        for doc_id_str in tool_doc_ids:
            try:
                effective_ids.add(UUID(doc_id_str))
            except (ValueError, TypeError):
                pass
        
        # If tool specified IDs, use only those (don't add all discovered)
        if tool_doc_ids:
            return list(effective_ids) if effective_ids else None
        
        # Otherwise, if we have discovered documents, use all of them
        if self._discovered_documents and not effective_ids:
            for doc_id_str in self._discovered_documents:
                try:
                    effective_ids.add(UUID(doc_id_str))
                except (ValueError, TypeError):
                    pass
        
        return list(effective_ids) if effective_ids else None

    async def _fallback_generate(
        self,
        prompt: str,
        folder_ids: Optional[list[UUID]],
        document_ids: Optional[list[UUID]],
        system_prompt: Optional[str],
        temperature: float,
        max_tokens: int,
    ) -> AgenticRAGResult:
        """Fallback when tool calling is not supported."""
        # Direct semantic search
        results = await self.search_service.semantic_search(
            query=prompt,
            limit=8,
            folder_ids=folder_ids,
            document_ids=document_ids,
            min_score=0.1,
        )
        
        context = [r.to_context_string() for r in results]
        citations = [r.to_citation() for r in results]
        
        # Generate with context
        response = await self.llm.generate(
            prompt=prompt,
            context=context if context else None,
            system_prompt=system_prompt or self.SYSTEM_PROMPT,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        
        return AgenticRAGResult(
            content=response.content,
            citations=citations,
            retrieval_queries=[prompt],
            retrieval_count=1,
            documents_discovered=[],
            model=response.model,
            total_tokens=response.total_tokens,
        )

    def _format_results(self, results: list[SearchResult]) -> str:
        """Format search results for the LLM."""
        parts = []
        for i, result in enumerate(results, 1):
            source_info = f"Source: {result.document_name}"
            if result.page_number:
                source_info += f", Page {result.page_number}"
            if result.section_title:
                source_info += f" ({result.section_title})"
            
            parts.append(f"[{source_info}]\n{result.content}")
        
        return "\n\n---\n\n".join(parts)
