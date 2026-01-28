"""Document ingestion service."""
import hashlib
import logging
from typing import Optional
from uuid import UUID

from app.config import settings
from app.domain.entities.document import Document, DocumentStatus, DocumentType
from app.domain.entities.chunk import Chunk
from app.domain.events.dispatcher import (
    DocumentUploadedEvent,
    DocumentProcessedEvent,
    get_event_dispatcher,
)
from app.domain.ports.embedding_port import EmbeddingPort
from app.domain.ports.llm_port import LLMPort
from app.domain.ports.storage_port import StoragePort
from app.infrastructure.database.repositories import DocumentRepository, ChunkRepository
from app.infrastructure.parsers.factory import get_parser

logger = logging.getLogger(__name__)


class IngestionService:
    """Service for document ingestion and processing."""

    def __init__(
        self,
        document_repo: DocumentRepository,
        chunk_repo: ChunkRepository,
        storage: StoragePort,
        embedding: EmbeddingPort,
        llm: Optional[LLMPort] = None,
    ):
        self.document_repo = document_repo
        self.chunk_repo = chunk_repo
        self.storage = storage
        self.embedding = embedding
        self.llm = llm
        self.event_dispatcher = get_event_dispatcher()

    async def upload_document(
        self,
        filename: str,
        content: bytes,
        mime_type: str,
        folder_id: Optional[UUID] = None,
    ) -> Document:
        """Upload a new document.

        Args:
            filename: Original filename
            content: File content as bytes
            mime_type: MIME type of the file
            folder_id: Optional parent folder ID

        Returns:
            Created Document entity
        """
        # Detect document type
        doc_type = Document.detect_type(mime_type, filename)

        # Calculate content hash
        content_hash = hashlib.sha256(content).hexdigest()

        # Create document entity
        document = Document(
            name=filename,
            mime_type=mime_type,
            size=len(content),
            folder_id=folder_id,
            document_type=doc_type,
            content_hash=content_hash,
        )

        # Store file
        storage_info = await self.storage.save(
            file_id=str(document.id),
            content=content,
            content_type=mime_type,
        )
        document.storage_path = storage_info.path

        # Save to database
        document = await self.document_repo.create(document)

        # Dispatch upload event
        await self.event_dispatcher.dispatch(
            DocumentUploadedEvent(
                document_id=document.id,
                folder_id=folder_id,
                filename=filename,
                mime_type=mime_type,
            )
        )

        logger.info(f"Document uploaded: {document.id} - {filename}")
        return document

    async def process_document(self, document_id: UUID) -> Document:
        """Process an uploaded document.

        Args:
            document_id: ID of the document to process

        Returns:
            Processed Document entity
        """
        # Get document
        document = await self.document_repo.get_by_id(document_id)
        if not document:
            raise ValueError(f"Document not found: {document_id}")

        # Mark as processing and COMMIT to release lock
        # This allows other transactions (like saving content) to proceed while we do heavy processing
        await self.document_repo.mark_processing(document.id)
        await self.document_repo.session.commit()

        try:
            # Retrieve file content
            content = await self.storage.retrieve(str(document.id))

            # Parse document
            parser = get_parser(document.document_type)
            parsed = await parser.parse(content)

            # Update metadata
            document.metadata.update(parsed.metadata)

            # Chunk the text
            chunks = self._chunk_text(
                text=parsed.text,
                document_id=document.id,
                pages=parsed.pages,
            )

            # Generate embeddings in batches
            chunk_texts = [c.content for c in chunks]
            if chunk_texts:
                embeddings = await self.embedding.embed_texts(chunk_texts)
                for chunk, emb_result in zip(chunks, embeddings):
                    chunk.embedding = emb_result.embedding

            # Delete existing chunks (for re-processing)
            await self.chunk_repo.delete_by_document(document.id)

            # Save chunks
            if chunks:
                await self.chunk_repo.create_batch(chunks)

            # Mark as completed (partial update so we don't overwrite user content changes)
            await self.document_repo.mark_completed(
                document_id=document.id, 
                chunk_count=len(chunks),
                metadata=document.metadata
            )
            # Commit handled by caller or next step, but good to be explicit if we want to release lock
            # The caller (process_document_background) commits at the end anyway.
            
            # Generate and store document summary for two-stage retrieval
            await self._generate_and_store_summary(document.id, chunks)

            # Dispatch processed event
            await self.event_dispatcher.dispatch(
                DocumentProcessedEvent(
                    document_id=document.id,
                    chunk_count=len(chunks),
                    success=True,
                )
            )

            logger.info(f"Document processed: {document.id} - {len(chunks)} chunks")
            return document

        except Exception as e:
            # Mark as failed
            await self.document_repo.mark_failed(document.id, str(e))
            await self.document_repo.session.commit()

            # Dispatch failed event
            await self.event_dispatcher.dispatch(
                DocumentProcessedEvent(
                    document_id=document.id,
                    chunk_count=0,
                    success=False,
                    error_message=str(e),
                )
            )

            logger.error(f"Document processing failed: {document.id} - {e}")
            raise

    def _chunk_text(
        self,
        text: str,
        document_id: UUID,
        pages: Optional[list[str]] = None,
        chunk_size: Optional[int] = None,
        chunk_overlap: Optional[int] = None,
    ) -> list[Chunk]:
        """Split text into chunks with optional page awareness.

        Args:
            text: Full document text
            document_id: Document ID for the chunks
            pages: Optional list of page texts (for PDFs)
            chunk_size: Size of each chunk in characters
            chunk_overlap: Overlap between chunks in characters

        Returns:
            List of Chunk entities
        """
        chunk_size = chunk_size or settings.chunk_size
        chunk_overlap = chunk_overlap or settings.chunk_overlap

        chunks = []
        chunk_index = 0

        if pages:
            # Page-aware chunking
            for page_num, page_text in enumerate(pages, 1):
                page_chunks = self._recursive_split(
                    page_text, chunk_size, chunk_overlap
                )
                for chunk_text in page_chunks:
                    if chunk_text.strip():
                        chunk = Chunk(
                            document_id=document_id,
                            content=chunk_text.strip(),
                            chunk_index=chunk_index,
                            page_number=page_num,
                        )
                        chunks.append(chunk)
                        chunk_index += 1
        else:
            # Simple recursive chunking
            text_chunks = self._recursive_split(text, chunk_size, chunk_overlap)
            for chunk_text in text_chunks:
                if chunk_text.strip():
                    chunk = Chunk(
                        document_id=document_id,
                        content=chunk_text.strip(),
                        chunk_index=chunk_index,
                    )
                    chunks.append(chunk)
                    chunk_index += 1

        return chunks

    def _recursive_split(
        self,
        text: str,
        chunk_size: int,
        chunk_overlap: int,
    ) -> list[str]:
        """Recursively split text into chunks.

        Tries to split on paragraph boundaries, then sentences, then words.
        """
        if len(text) <= chunk_size:
            return [text] if text.strip() else []

        # Try splitting on double newlines (paragraphs)
        parts = text.split("\n\n")
        if len(parts) > 1:
            return self._merge_splits(parts, chunk_size, chunk_overlap)

        # Try splitting on single newlines
        parts = text.split("\n")
        if len(parts) > 1:
            return self._merge_splits(parts, chunk_size, chunk_overlap)

        # Try splitting on sentences (simple heuristic)
        import re
        parts = re.split(r'(?<=[.!?])\s+', text)
        if len(parts) > 1:
            return self._merge_splits(parts, chunk_size, chunk_overlap)

        # Last resort: split on spaces
        parts = text.split(" ")
        return self._merge_splits(parts, chunk_size, chunk_overlap)

    def _merge_splits(
        self,
        splits: list[str],
        chunk_size: int,
        chunk_overlap: int,
    ) -> list[str]:
        """Merge splits into chunks of appropriate size."""
        chunks = []
        current_chunk = []
        current_length = 0

        for split in splits:
            split_len = len(split)

            if current_length + split_len > chunk_size and current_chunk:
                # Save current chunk
                chunks.append(" ".join(current_chunk))

                # Keep overlap
                overlap_text = " ".join(current_chunk)
                if len(overlap_text) > chunk_overlap:
                    # Take last portion for overlap
                    current_chunk = [overlap_text[-chunk_overlap:]]
                    current_length = len(current_chunk[0])
                else:
                    current_chunk = []
                    current_length = 0

            current_chunk.append(split)
            current_length += split_len + 1  # +1 for space

        if current_chunk:
            chunks.append(" ".join(current_chunk))

        return chunks

    async def delete_document(self, document_id: UUID) -> bool:
        """Delete a document and its chunks.

        Args:
            document_id: ID of the document to delete

        Returns:
            True if deleted, False if not found
        """
        document = await self.document_repo.get_by_id(document_id)
        if not document:
            return False

        # Delete chunks
        await self.chunk_repo.delete_by_document(document_id)

        # Delete file from storage
        await self.storage.delete(str(document_id))

        # Delete document record
        await self.document_repo.delete(document_id)

        logger.info(f"Document deleted: {document_id}")
        return True

    async def _generate_and_store_summary(
        self,
        document_id: UUID,
        chunks: list[Chunk],
    ) -> None:
        """Generate and store a document summary for two-stage retrieval.
        
        Args:
            document_id: ID of the document
            chunks: List of document chunks to summarize
        """
        if not self.llm or not chunks:
            logger.debug(f"Skipping summary generation for {document_id}: no LLM or no chunks")
            return
        
        try:
            # Take first few chunks as context (don't overwhelm the model)
            max_chunks_for_summary = 10
            context_chunks = chunks[:max_chunks_for_summary]
            context_text = "\n\n".join([c.content for c in context_chunks])
            
            # Limit context size
            max_context_chars = 8000
            if len(context_text) > max_context_chars:
                context_text = context_text[:max_context_chars] + "..."
            
            # Generate summary
            summary_prompt = """Based on the following document content, write a concise summary (2-3 sentences) that describes:
1. What this document is about
2. Key topics, entities, or data it contains
3. Its purpose or type (e.g., CV/resume, contract, report, manual)

Be specific and mention names, dates, or key terms that would help identify this document in a search.

Document content:
""" + context_text
            
            response = await self.llm.generate(
                prompt=summary_prompt,
                system_prompt="You are a document summarization assistant. Write concise, searchable summaries.",
                temperature=0.3,
                max_tokens=200,
            )
            
            summary = response.content.strip()
            
            # Generate embedding for the summary
            summary_embedding_result = await self.embedding.embed_query(summary)
            
            # Store summary and embedding
            await self.document_repo.update_summary(
                document_id=document_id,
                summary=summary,
                summary_embedding=summary_embedding_result.embedding,
            )
            
            logger.info(f"Generated summary for document {document_id}: {summary[:100]}...")
            
        except Exception as e:
            # Summary generation failure shouldn't fail the whole ingestion
            logger.warning(f"Failed to generate summary for document {document_id}: {e}")

