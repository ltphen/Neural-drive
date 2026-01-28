"""AI Tables API routes."""
from typing import Any, Optional
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from app.dependencies import (
    SessionDep,
    LLMDep,
)
from app.infrastructure.database.repositories import (
    AITableRepository,
    DocumentRepository,
    ChunkRepository,
)
from app.application.services.ai_table_service import AITableService
from app.domain.entities.ai_table import TableStatus, RowStatus

router = APIRouter()


# Request/Response Models
class ColumnDefinitionRequest(BaseModel):
    """Column definition for table creation/update."""
    id: Optional[str] = None
    name: str
    data_type: str = "text"
    extraction_prompt: str
    required: bool = False
    description: Optional[str] = None
    enum_options: Optional[list[str]] = None


class CreateTableRequest(BaseModel):
    """Request to create an AI table."""
    name: str
    description: Optional[str] = None
    folder_scope: Optional[str] = None
    columns: Optional[list[ColumnDefinitionRequest]] = None
    confidence_threshold: float = 0.7


class UpdateTableRequest(BaseModel):
    """Request to update an AI table."""
    name: Optional[str] = None
    description: Optional[str] = None
    folder_scope: Optional[str] = None
    confidence_threshold: Optional[float] = None


class AddColumnRequest(BaseModel):
    """Request to add a column."""
    name: str
    data_type: str = "text"
    extraction_prompt: str
    required: bool = False
    description: Optional[str] = None
    enum_options: Optional[list[str]] = None


class UpdateColumnRequest(BaseModel):
    """Request to update a column."""
    name: Optional[str] = None
    data_type: Optional[str] = None
    extraction_prompt: Optional[str] = None
    required: Optional[bool] = None
    description: Optional[str] = None
    enum_options: Optional[list[str]] = None


class ProcessDocumentsRequest(BaseModel):
    """Request to process documents."""
    document_ids: list[str]


class UpdateRowValueRequest(BaseModel):
    """Request to update a row value."""
    column_id: str
    value: Any


class MarkReviewedRequest(BaseModel):
    """Request to mark a row as reviewed."""
    reviewer: str


class AddRowRequest(BaseModel):
    """Request to add a row manually."""
    data: dict[str, Any]
    external_id: Optional[str] = None



class ColumnResponse(BaseModel):
    """Column response model."""
    id: str
    name: str
    data_type: str
    extraction_prompt: str
    required: bool
    description: Optional[str]
    enum_options: Optional[list[str]]
    order: int


class TableResponse(BaseModel):
    """Table response model."""
    id: str
    name: str
    description: Optional[str]
    folder_scope: Optional[str]
    status: str
    extraction_model: str
    confidence_threshold: float
    columns: list[ColumnResponse]
    row_count: int
    created_at: str
    updated_at: str
    last_processed_at: Optional[str]


class ExtractedValueResponse(BaseModel):
    """Extracted value response model."""
    value: Any
    confidence: float
    is_manually_edited: bool
    extracted_at: Optional[str]


class RowResponse(BaseModel):
    """Row response model."""
    id: str
    document_id: str
    document_name: Optional[str]
    status: str
    extracted_values: dict[str, ExtractedValueResponse]
    error_message: Optional[str]
    created_at: str
    extracted_at: Optional[str]
    reviewed_at: Optional[str]
    reviewed_by: Optional[str]


def get_service(
    session: SessionDep,
    llm: LLMDep,
) -> AITableService:
    """Get AI Table service instance."""
    from app.infrastructure.database.repositories import AutomationRepository
    from app.application.services.automation_service import AutomationService
    
    return AITableService(
        table_repo=AITableRepository(session),
        document_repo=DocumentRepository(session),
        chunk_repo=ChunkRepository(session),
        llm=llm,
        automation_service=AutomationService(AutomationRepository(session)),
    )


def table_to_response(table) -> TableResponse:
    """Convert table entity to response."""
    columns = [
        ColumnResponse(
            id=col.id or str(uuid4())[:8],
            name=col.name,
            data_type=col.data_type.value,
            extraction_prompt=col.extraction_prompt,
            required=col.required,
            description=col.description,
            enum_options=col.enum_options,
            order=col.order,
        )
        for col in table.schema.columns
    ]

    return TableResponse(
        id=str(table.id),
        name=table.name,
        description=table.description,
        folder_scope=str(table.folder_scope) if table.folder_scope else None,
        status=table.status.value,
        extraction_model=table.extraction_model,
        confidence_threshold=table.confidence_threshold,
        columns=columns,
        row_count=table.row_count,
        created_at=table.created_at.isoformat(),
        updated_at=table.updated_at.isoformat(),
        last_processed_at=table.last_processed_at.isoformat() if table.last_processed_at else None,
    )


def row_to_response(row_data: dict) -> RowResponse:
    """Convert row entity to response."""
    row = row_data["row"]
    doc_name = row_data.get("document_name")

    extracted_values = {}
    for col_id, ev in row.extracted_values.items():
        extracted_values[col_id] = ExtractedValueResponse(
            value=ev.value,
            confidence=ev.confidence,
            is_manually_edited=ev.is_manually_edited,
            extracted_at=ev.extracted_at.isoformat() if ev.extracted_at else None,
        )

    return RowResponse(
        id=str(row.id),
        document_id=str(row.document_id) if row.document_id else "",
        document_name=doc_name,
        status=row.status.value,
        extracted_values=extracted_values,
        error_message=row.error_message,
        created_at=row.created_at.isoformat(),
        extracted_at=row.extracted_at.isoformat() if row.extracted_at else None,
        reviewed_at=row.reviewed_at.isoformat() if row.reviewed_at else None,
        reviewed_by=row.reviewed_by,
    )


# Table endpoints
@router.post("/", response_model=TableResponse)
async def create_table(
    request: CreateTableRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Create a new AI table."""
    service = get_service(session, llm)

    folder_uuid = UUID(request.folder_scope) if request.folder_scope else None
    columns = [col.model_dump() for col in request.columns] if request.columns else None

    table = await service.create_table(
        name=request.name,
        description=request.description,
        folder_scope=folder_uuid,
        columns=columns,
        confidence_threshold=request.confidence_threshold,
    )

    await session.commit()
    return table_to_response(table)


@router.get("/", response_model=list[TableResponse])
async def list_tables(
    session: SessionDep,
    llm: LLMDep,
    status: Optional[str] = None,
    folder_scope: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
):
    """List all AI tables."""
    service = get_service(session, llm)

    table_status = TableStatus(status) if status else None
    folder_uuid = UUID(folder_scope) if folder_scope else None

    tables = await service.list_tables(
        status=table_status,
        folder_scope=folder_uuid,
        limit=limit,
        offset=offset,
    )

    return [table_to_response(t) for t in tables]


@router.get("/{table_id}", response_model=TableResponse)
async def get_table(
    table_id: str,
    session: SessionDep,
    llm: LLMDep,
):
    """Get an AI table by ID."""
    service = get_service(session, llm)
    table = await service.get_table(UUID(table_id))

    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    return table_to_response(table)


@router.put("/{table_id}", response_model=TableResponse)
async def update_table(
    table_id: str,
    request: UpdateTableRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Update an AI table."""
    service = get_service(session, llm)

    folder_uuid = UUID(request.folder_scope) if request.folder_scope else None

    table = await service.update_table(
        table_id=UUID(table_id),
        name=request.name,
        description=request.description,
        folder_scope=folder_uuid,
        confidence_threshold=request.confidence_threshold,
    )

    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    await session.commit()
    return table_to_response(table)


@router.delete("/{table_id}")
async def delete_table(
    table_id: str,
    session: SessionDep,
    llm: LLMDep,
):
    """Delete an AI table."""
    service = get_service(session, llm)
    deleted = await service.delete_table(UUID(table_id))

    if not deleted:
        raise HTTPException(status_code=404, detail="Table not found")

    await session.commit()
    return {"status": "deleted", "id": table_id}


# Column endpoints
@router.post("/{table_id}/columns", response_model=TableResponse)
async def add_column(
    table_id: str,
    request: AddColumnRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Add a column to an AI table."""
    service = get_service(session, llm)

    table = await service.add_column(
        table_id=UUID(table_id),
        name=request.name,
        data_type=request.data_type,
        extraction_prompt=request.extraction_prompt,
        required=request.required,
        description=request.description,
        enum_options=request.enum_options,
    )

    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    await session.commit()
    return table_to_response(table)


@router.put("/{table_id}/columns/{column_id}", response_model=TableResponse)
async def update_column(
    table_id: str,
    column_id: str,
    request: UpdateColumnRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Update a column in an AI table."""
    service = get_service(session, llm)

    updates = request.model_dump(exclude_unset=True)
    table = await service.update_column(
        table_id=UUID(table_id),
        column_id=column_id,
        updates=updates,
    )

    if not table:
        raise HTTPException(status_code=404, detail="Table or column not found")

    await session.commit()
    return table_to_response(table)


@router.delete("/{table_id}/columns/{column_id}", response_model=TableResponse)
async def delete_column(
    table_id: str,
    column_id: str,
    session: SessionDep,
    llm: LLMDep,
):
    """Delete a column from an AI table."""
    service = get_service(session, llm)

    table = await service.delete_column(
        table_id=UUID(table_id),
        column_id=column_id,
    )

    if not table:
        raise HTTPException(status_code=404, detail="Table or column not found")

    await session.commit()
    return table_to_response(table)


# Row endpoints
@router.get("/{table_id}/rows", response_model=list[RowResponse])
async def list_rows(
    table_id: str,
    session: SessionDep,
    llm: LLMDep,
    status: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
):
    """List rows in an AI table."""
    service = get_service(session, llm)

    row_status = RowStatus(status) if status else None
    rows_data = await service.get_rows(
        table_id=UUID(table_id),
        status=row_status,
        limit=limit,
        offset=offset,
    )

    return [row_to_response(r) for r in rows_data]


@router.post("/{table_id}/rows", response_model=RowResponse)
async def add_row(
    table_id: str,
    request: AddRowRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Add a row to an AI table manually."""
    service = get_service(session, llm)

    try:
        row = await service.add_row(
            table_id=UUID(table_id),
            data=request.data,
            external_id=request.external_id,
        )
        
        if not row:
            raise HTTPException(status_code=404, detail="Table not found")
            
        await session.commit()
        return row_to_response({"row": row, "document_name": None})
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{table_id}/rows/process")
async def process_documents(
    table_id: str,
    request: ProcessDocumentsRequest,
    background_tasks: BackgroundTasks,
    session: SessionDep,
    llm: LLMDep,
):
    """Process documents for extraction."""
    service = get_service(session, llm)

    try:
        document_ids = [UUID(d) for d in request.document_ids]
        result = await service.process_documents(
            table_id=UUID(table_id),
            document_ids=document_ids,
        )
        await session.commit()
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid value: {str(e)}")
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")


@router.put("/{table_id}/rows/{row_id}", response_model=RowResponse)
async def update_row_value(
    table_id: str,
    row_id: str,
    request: UpdateRowValueRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Update a value in a row."""
    service = get_service(session, llm)

    row = await service.update_row_value(
        row_id=UUID(row_id),
        column_id=request.column_id,
        value=request.value,
    )

    if not row:
        raise HTTPException(status_code=404, detail="Row not found")

    await session.commit()
    return row_to_response({"row": row, "document_name": None})


@router.post("/{table_id}/rows/{row_id}/review", response_model=RowResponse)
async def mark_row_reviewed(
    table_id: str,
    row_id: str,
    request: MarkReviewedRequest,
    session: SessionDep,
    llm: LLMDep,
):
    """Mark a row as reviewed."""
    service = get_service(session, llm)

    row = await service.mark_row_reviewed(
        row_id=UUID(row_id),
        reviewer=request.reviewer,
    )

    if not row:
        raise HTTPException(status_code=404, detail="Row not found")

    await session.commit()
    return row_to_response({"row": row, "document_name": None})


# Export endpoints
@router.get("/{table_id}/export")
async def export_table(
    table_id: str,
    session: SessionDep,
    llm: LLMDep,
    format: str = "csv",
):
    """Export table data to CSV or JSON."""
    service = get_service(session, llm)

    try:
        if format == "json":
            content = await service.export_to_json(UUID(table_id))
            return Response(
                content=content,
                media_type="application/json",
                headers={
                    "Content-Disposition": f'attachment; filename="table_{table_id}.json"'
                },
            )
        else:
            content = await service.export_to_csv(UUID(table_id))
            return Response(
                content=content,
                media_type="text/csv",
                headers={
                    "Content-Disposition": f'attachment; filename="table_{table_id}.csv"'
                },
            )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

