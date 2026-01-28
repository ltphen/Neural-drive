"""Document API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, BackgroundTasks
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import io

from app.dependencies import (
    DocumentRepoDep,
    ChunkRepoDep,
    StorageDep,
    EmbeddingDep,
    LLMDep,
)
from app.application.services.ingestion_service import IngestionService
from app.domain.entities.document import Document, DocumentStatus, DocumentType
from app.infrastructure.database.repositories import DocumentRepository, ChunkRepository
from app.worker.tasks.automation_tasks import on_document_uploaded

router = APIRouter()


class DocumentResponse(BaseModel):
    """Document response model."""
    id: str
    name: str
    mime_type: str
    size: int
    folder_id: Optional[str]
    status: str
    document_type: str
    chunk_count: int
    created_at: str
    updated_at: str
    processed_at: Optional[str]
    error_message: Optional[str]
    content: Optional[str] = None

    class Config:
        from_attributes = True


class CreateDocumentRequest(BaseModel):
    """Request to create a text document (no file upload)."""
    name: str
    content: str
    folder_id: Optional[str] = None


class UpdateContentRequest(BaseModel):
    """Request to update document content."""
    content: str
    name: Optional[str] = None


class DocumentListResponse(BaseModel):
    """Document list response model."""
    items: list[DocumentResponse]
    total: int


async def process_document_background(document_id: UUID):
    """Process document in background with its own session."""
    from app.infrastructure.database.connection import AsyncSessionLocal
    from app.dependencies import get_embedding_adapter, get_storage_adapter, get_llm_adapter

    try:
        async with AsyncSessionLocal() as session:
            try:
                document_repo = DocumentRepository(session)
                chunk_repo = ChunkRepository(session)
                storage = get_storage_adapter()
                embedding = get_embedding_adapter()
                llm = get_llm_adapter()

                ingestion_service = IngestionService(
                    document_repo=document_repo,
                    chunk_repo=chunk_repo,
                    storage=storage,
                    embedding=embedding,
                    llm=llm,
                )

                await ingestion_service.process_document(document_id)
                await session.commit()
            except Exception as e:
                await session.rollback()
                import logging
                logging.error(f"Background processing failed for {document_id}: {e}")
                
                # key-error or configuration error might prevent service creation
                # Try to mark document as failed manually if possible
                try:
                    document = await document_repo.get_by_id(document_id)
                    if document:
                        document.mark_failed(str(e))
                        await session.commit()
                except Exception as inner_e:
                    logging.error(f"Could not update document status for {document_id}: {inner_e}")
    except Exception as outer_e:
        import logging
        logging.error(f"Critical failure in background task setup for {document_id}: {outer_e}")


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    background_tasks: BackgroundTasks,
    document_repo: DocumentRepoDep,
    chunk_repo: ChunkRepoDep,
    storage: StorageDep,
    embedding: EmbeddingDep,
    file: UploadFile = File(...),
    folder_id: Optional[str] = Form(None),
):
    """Upload a new document.

    The document will be processed asynchronously in the background.
    """
    content = await file.read()

    ingestion_service = IngestionService(
        document_repo=document_repo,
        chunk_repo=chunk_repo,
        storage=storage,
        embedding=embedding,
    )

    # Upload document
    folder_uuid = UUID(folder_id) if folder_id else None
    document = await ingestion_service.upload_document(
        filename=file.filename or "untitled",
        content=content,
        mime_type=file.content_type or "application/octet-stream",
        folder_id=folder_uuid,
    )

    # Schedule background processing with its own session
    background_tasks.add_task(process_document_background, document.id)

    # Trigger file_uploaded automations
    on_document_uploaded.delay(
        document_id=str(document.id),
        folder_id=str(document.folder_id) if document.folder_id else None,
        filename=document.name,
    )

    return DocumentResponse(
        id=str(document.id),
        name=document.name,
        mime_type=document.mime_type,
        size=document.size,
        folder_id=str(document.folder_id) if document.folder_id else None,
        status=document.status.value,
        document_type=document.document_type.value,
        chunk_count=document.chunk_count,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
        processed_at=document.processed_at.isoformat() if document.processed_at else None,
        error_message=document.error_message,
    )


@router.post("/create", response_model=DocumentResponse)
async def create_document(
    request: CreateDocumentRequest,
    background_tasks: BackgroundTasks,
    document_repo: DocumentRepoDep,
    chunk_repo: ChunkRepoDep,
    storage: StorageDep,
    embedding: EmbeddingDep,
):
    """Create a text document (no file upload).

    Creates a document from text content, typically from the editor.
    The document will be processed for embedding in the background.
    """
    folder_uuid = UUID(request.folder_id) if request.folder_id else None

    # Create document entity
    document = Document(
        name=request.name,
        mime_type="text/plain",
        size=len(request.content.encode("utf-8")),
        folder_id=folder_uuid,
        status=DocumentStatus.PENDING,
        document_type=DocumentType.TXT,
        content=request.content,
    )

    # Save to database
    created_document = await document_repo.create(document)

    # Schedule background processing
    background_tasks.add_task(process_document_background, created_document.id)

    # Trigger file_uploaded automations
    on_document_uploaded.delay(
        document_id=str(created_document.id),
        folder_id=str(created_document.folder_id) if created_document.folder_id else None,
        filename=created_document.name,
    )

    return DocumentResponse(
        id=str(created_document.id),
        name=created_document.name,
        mime_type=created_document.mime_type,
        size=created_document.size,
        folder_id=str(created_document.folder_id) if created_document.folder_id else None,
        status=created_document.status.value,
        document_type=created_document.document_type.value,
        chunk_count=created_document.chunk_count,
        created_at=created_document.created_at.isoformat(),
        updated_at=created_document.updated_at.isoformat(),
        processed_at=created_document.processed_at.isoformat() if created_document.processed_at else None,
        error_message=created_document.error_message,
        content=created_document.content,
    )


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: str,
    document_repo: DocumentRepoDep,
):
    """Get a document by ID."""
    document = await document_repo.get_by_id(UUID(document_id))
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    return DocumentResponse(
        id=str(document.id),
        name=document.name,
        mime_type=document.mime_type,
        size=document.size,
        folder_id=str(document.folder_id) if document.folder_id else None,
        status=document.status.value,
        document_type=document.document_type.value,
        chunk_count=document.chunk_count,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
        processed_at=document.processed_at.isoformat() if document.processed_at else None,
        error_message=document.error_message,
        content=document.content,
    )


@router.patch("/{document_id}/content", response_model=DocumentResponse)
async def update_document_content(
    document_id: str,
    request: UpdateContentRequest,
    background_tasks: BackgroundTasks,
    document_repo: DocumentRepoDep,
):
    """Update document content.

    Updates the content of a text document (typically from the editor).
    Triggers re-processing for embedding updates.
    """
    document = await document_repo.update_content(
        document_id=UUID(document_id),
        content=request.content,
        name=request.name,
    )

    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    # Schedule background re-processing for embedding updates
    background_tasks.add_task(process_document_background, UUID(document_id))

    return DocumentResponse(
        id=str(document.id),
        name=document.name,
        mime_type=document.mime_type,
        size=document.size,
        folder_id=str(document.folder_id) if document.folder_id else None,
        status=document.status.value,
        document_type=document.document_type.value,
        chunk_count=document.chunk_count,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
        processed_at=document.processed_at.isoformat() if document.processed_at else None,
        error_message=document.error_message,
        content=document.content,
    )


@router.get("/{document_id}/download")
async def download_document(
    document_id: str,
    document_repo: DocumentRepoDep,
    storage: StorageDep,
):
    """Download a document file."""
    document = await document_repo.get_by_id(UUID(document_id))
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        content = await storage.retrieve(str(document.id))
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="File not found in storage")

    return StreamingResponse(
        io.BytesIO(content),
        media_type=document.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{document.name}"',
            "Content-Length": str(len(content)),
        },
    )


@router.get("/", response_model=DocumentListResponse)
async def list_documents(
    document_repo: DocumentRepoDep,
    folder_id: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
):
    """List documents with optional filtering."""
    folder_uuid = UUID(folder_id) if folder_id else None

    if status:
        documents = await document_repo.get_by_status(
            DocumentStatus(status),
            limit=limit,
        )
    else:
        documents = await document_repo.get_by_folder(
            folder_uuid,
            limit=limit,
            offset=offset,
        )

    total = await document_repo.count_by_folder(folder_uuid) if not status else len(documents)

    items = [
        DocumentResponse(
            id=str(doc.id),
            name=doc.name,
            mime_type=doc.mime_type,
            size=doc.size,
            folder_id=str(doc.folder_id) if doc.folder_id else None,
            status=doc.status.value,
            document_type=doc.document_type.value,
            chunk_count=doc.chunk_count,
            created_at=doc.created_at.isoformat(),
            updated_at=doc.updated_at.isoformat(),
            processed_at=doc.processed_at.isoformat() if doc.processed_at else None,
            error_message=doc.error_message,
        )
        for doc in documents
    ]

    return DocumentListResponse(items=items, total=total)


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    document_repo: DocumentRepoDep,
    chunk_repo: ChunkRepoDep,
    storage: StorageDep,
    embedding: EmbeddingDep,
):
    """Delete a document."""
    ingestion_service = IngestionService(
        document_repo=document_repo,
        chunk_repo=chunk_repo,
        storage=storage,
        embedding=embedding,
    )

    deleted = await ingestion_service.delete_document(UUID(document_id))
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found")

    return {"status": "deleted", "id": document_id}


@router.post("/{document_id}/reprocess")
async def reprocess_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    document_repo: DocumentRepoDep,
):
    """Reprocess a document (re-parse and re-embed)."""
    document = await document_repo.get_by_id(UUID(document_id))
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    # Schedule background reprocessing with its own session
    background_tasks.add_task(process_document_background, UUID(document_id))

    return {"status": "processing", "id": document_id}
