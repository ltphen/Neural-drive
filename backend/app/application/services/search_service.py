"""Search service for semantic and hybrid search."""
import logging
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from app.domain.entities.chunk import ChunkWithScore
from app.domain.ports.embedding_port import EmbeddingPort
from app.infrastructure.database.repositories import ChunkRepository, DocumentRepository

logger = logging.getLogger(__name__)


@dataclass
class SearchResult:
    """Search result with source information."""
    content: str
    score: float
    document_id: UUID
    document_name: str
    page_number: Optional[int]
    section_title: Optional[str]
    chunk_index: int
    bounding_boxes: Optional[list[dict]] = None  # Visual grounding

    def to_context_string(self) -> str:
        """Format for LLM context."""
        parts = [self.content]
        meta = []
        if self.page_number:
            meta.append(f"Page {self.page_number}")
        if self.section_title:
            meta.append(self.section_title)
        meta.append(f"Source: {self.document_name}")

        return f"[{', '.join(meta)}]\n{self.content}"

    def to_citation(self) -> dict:
        """Generate citation information."""
        return {
            "document_id": str(self.document_id),
            "document_name": self.document_name,
            "page_number": self.page_number,
            "section_title": self.section_title,
            "score": self.score,
            "bounding_boxes": self.bounding_boxes,  # Visual grounding
        }


class SearchService:
    """Service for semantic and hybrid document search."""

    def __init__(
        self,
        chunk_repo: ChunkRepository,
        document_repo: DocumentRepository,
        embedding: EmbeddingPort,
    ):
        self.chunk_repo = chunk_repo
        self.document_repo = document_repo
        self.embedding = embedding

    async def semantic_search(
        self,
        query: str,
        limit: int = 10,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        knowledge_hub_id: Optional[UUID] = None,
        min_score: float = 0.0,
    ) -> list[SearchResult]:
        """Perform semantic search using vector similarity.

        Args:
            query: Search query text
            limit: Maximum number of results
            folder_ids: Optional filter by folders
            document_ids: Optional filter by documents
            knowledge_hub_id: Optional knowledge hub to scope search
            min_score: Minimum similarity score (0-1)

        Returns:
            List of SearchResult objects
        """
        # Resolve knowledge hub to document/folder IDs
        if knowledge_hub_id:
            hub_doc_ids, hub_folder_ids = await self._get_hub_documents(knowledge_hub_id)
            # Merge with any explicitly passed IDs
            if document_ids:
                document_ids = list(set(document_ids) | set(hub_doc_ids))
            else:
                document_ids = hub_doc_ids
            if folder_ids:
                folder_ids = list(set(folder_ids) | set(hub_folder_ids))
            else:
                folder_ids = hub_folder_ids if hub_folder_ids else None

        # Generate query embedding
        query_embedding = await self.embedding.embed_query(query)

        # Search similar chunks
        chunks_with_scores = await self.chunk_repo.search_similar(
            query_embedding=query_embedding.embedding,
            limit=limit,
            folder_ids=folder_ids,
            document_ids=document_ids,
            min_score=min_score,
        )

        # Convert to SearchResult
        results = []
        for cws in chunks_with_scores:
            results.append(
                SearchResult(
                    content=cws.chunk.content,
                    score=cws.score,
                    document_id=cws.chunk.document_id,
                    document_name=cws.document_name or "Unknown",
                    page_number=cws.chunk.page_number,
                    section_title=cws.chunk.section_title,
                    chunk_index=cws.chunk.chunk_index,
                    bounding_boxes=getattr(cws.chunk, 'bounding_boxes', None),
                )
            )

        logger.info(f"Semantic search: '{query[:50]}...' - {len(results)} results")
        return results

    async def _get_hub_documents(
        self, hub_id: UUID
    ) -> tuple[list[UUID], list[UUID]]:
        """Get document and folder IDs from a knowledge hub."""
        from app.infrastructure.database.repositories import KnowledgeHubRepository

        # Create a hub repository using the same session
        hub_repo = KnowledgeHubRepository(self.chunk_repo.session)
        hub = await hub_repo.get_by_id(hub_id)

        if not hub:
            return [], []

        return list(hub.document_ids), list(hub.folder_ids)

    async def hybrid_search(
        self,
        query: str,
        limit: int = 10,
        folder_ids: Optional[list[UUID]] = None,
        vector_weight: float = 0.7,
    ) -> list[SearchResult]:
        """Perform hybrid search combining semantic and keyword search.

        Args:
            query: Search query text
            limit: Maximum number of results
            folder_ids: Optional filter by folders
            vector_weight: Weight for vector similarity (0-1)

        Returns:
            List of SearchResult objects
        """
        # Generate query embedding
        query_embedding = await self.embedding.embed_query(query)

        # Hybrid search
        chunks_with_scores = await self.chunk_repo.hybrid_search(
            query_embedding=query_embedding.embedding,
            keyword_query=query,
            limit=limit,
            vector_weight=vector_weight,
            folder_ids=folder_ids,
        )

        # Convert to SearchResult
        results = []
        for cws in chunks_with_scores:
            results.append(
                SearchResult(
                    content=cws.chunk.content,
                    score=cws.score,
                    document_id=cws.chunk.document_id,
                    document_name=cws.document_name or "Unknown",
                    page_number=cws.chunk.page_number,
                    section_title=cws.chunk.section_title,
                    chunk_index=cws.chunk.chunk_index,
                )
            )

        logger.info(f"Hybrid search: '{query[:50]}...' - {len(results)} results")
        return results

    async def get_context_for_generation(
        self,
        query: str,
        folder_ids: Optional[list[UUID]] = None,
        document_ids: Optional[list[UUID]] = None,
        max_chunks: int = 5,
        max_tokens: int = 4000,
    ) -> tuple[list[str], list[dict]]:
        """Get relevant context for document generation.

        Args:
            query: User query/prompt
            folder_ids: Optional filter by folders
            document_ids: Optional filter by documents
            max_chunks: Maximum number of chunks to retrieve
            max_tokens: Approximate maximum tokens for context

        Returns:
            Tuple of (context strings, citations)
        """
        results: list[SearchResult] = []
        seen_chunk_ids: set[tuple] = set()

        # When specific documents are selected, ALWAYS include their content first
        # This ensures the user's selected documents are always in context
        if document_ids:
            direct_chunks = await self._get_direct_chunks(
                document_ids,
                max_chunks=max_chunks * 2,  # Fetch more, will be filtered by token limit
            )
            for chunk in direct_chunks:
                chunk_id = (chunk.document_id, chunk.chunk_index)
                if chunk_id not in seen_chunk_ids:
                    results.append(chunk)
                    seen_chunk_ids.add(chunk_id)
            logger.info(f"Loaded {len(results)} direct chunks from {len(document_ids)} selected documents")

        # Supplement with semantic search results for better relevance ranking
        # Use lower threshold when documents are specified since we already have context
        semantic_results = await self.semantic_search(
            query=query,
            limit=max_chunks,
            folder_ids=folder_ids,
            document_ids=document_ids,
            min_score=0.2 if document_ids else 0.3,  # Lower threshold for selected docs
        )

        for result in semantic_results:
            chunk_id = (result.document_id, result.chunk_index)
            if chunk_id not in seen_chunk_ids:
                results.append(result)
                seen_chunk_ids.add(chunk_id)

        # Sort results: prioritize semantic matches (higher scores first), then direct chunks
        results.sort(key=lambda x: x.score, reverse=True)

        context_strings = []
        citations = []
        total_chars = 0
        char_limit = max_tokens * 4  # Rough token to char conversion

        for result in results:
            if total_chars + len(result.content) > char_limit:
                break

            context_strings.append(result.to_context_string())
            citations.append(result.to_citation())
            total_chars += len(result.content)

        logger.info(f"Context for generation: {len(context_strings)} chunks, {total_chars} chars")
        return context_strings, citations

    async def _get_direct_chunks(
        self,
        document_ids: list[UUID],
        max_chunks: int = 5,
    ) -> list[SearchResult]:
        """Get chunks directly from documents without semantic search.

        Fallback for when documents don't have embeddings yet.
        """
        results = []
        for doc_id in document_ids:
            chunks = await self.chunk_repo.get_by_document(doc_id)
            document = await self.document_repo.get_by_id(doc_id)
            doc_name = document.name if document else "Unknown"

            for chunk in chunks[:max_chunks]:  # Limit chunks per document
                results.append(
                    SearchResult(
                        content=chunk.content,
                        score=1.0,  # No semantic score available
                        document_id=chunk.document_id,
                        document_name=doc_name,
                        page_number=chunk.page_number,
                        section_title=chunk.section_title,
                        chunk_index=chunk.chunk_index,
                    )
                )
                if len(results) >= max_chunks:
                    break

            if len(results) >= max_chunks:
                break

        logger.info(f"Direct chunk fetch: {len(results)} chunks from {len(document_ids)} documents")
        return results
