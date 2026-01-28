"""AI Table repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.domain.entities.ai_table import (
    AITable,
    TableRow,
    TableSchema,
    TableStatus,
    RowStatus,
    ExtractedValue,
    SourceCitation,
)
from app.infrastructure.database.models import AITableModel, TableRowModel


class AITableRepository:
    """Repository for AI Table CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, table: AITable) -> AITable:
        """Create a new AI table."""
        db_table = AITableModel(
            id=table.id,
            name=table.name,
            description=table.description,
            folder_scope=table.folder_scope,
            schema=table.schema.to_dict(),
            status=table.status.value,
            extraction_model=table.extraction_model,
            confidence_threshold=table.confidence_threshold,
            extra_data=table.metadata,
            row_count=table.row_count,
        )
        self.session.add(db_table)
        await self.session.flush()
        return self._to_entity(db_table)

    async def get_by_id(self, table_id: UUID) -> Optional[AITable]:
        """Get an AI table by ID."""
        result = await self.session.execute(
            select(AITableModel).where(AITableModel.id == table_id)
        )
        db_table = result.scalar_one_or_none()
        return self._to_entity(db_table) if db_table else None

    async def get_all(
        self,
        status: Optional[TableStatus] = None,
        folder_scope: Optional[UUID] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[AITable]:
        """Get all AI tables with optional filters."""
        query = select(AITableModel)

        if status:
            query = query.where(AITableModel.status == status.value)
        if folder_scope:
            query = query.where(AITableModel.folder_scope == folder_scope)

        query = query.order_by(AITableModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._to_entity(t) for t in result.scalars().all()]

    async def update(self, table: AITable) -> AITable:
        """Update an AI table."""
        await self.session.execute(
            update(AITableModel)
            .where(AITableModel.id == table.id)
            .values(
                name=table.name,
                description=table.description,
                folder_scope=table.folder_scope,
                schema=table.schema.to_dict(),
                status=table.status.value,
                extraction_model=table.extraction_model,
                confidence_threshold=table.confidence_threshold,
                extra_data=table.metadata,
                last_processed_at=table.last_processed_at,
                row_count=table.row_count,
            )
        )
        await self.session.flush()
        return table

    async def delete(self, table_id: UUID) -> bool:
        """Delete an AI table."""
        result = await self.session.execute(
            delete(AITableModel).where(AITableModel.id == table_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def count(
        self,
        status: Optional[TableStatus] = None,
    ) -> int:
        """Count AI tables with optional status filter."""
        query = select(func.count(AITableModel.id))
        if status:
            query = query.where(AITableModel.status == status.value)
        result = await self.session.execute(query)
        return result.scalar() or 0

    # Row operations
    async def create_row(self, row: TableRow) -> TableRow:
        """Create a new table row."""
        db_row = TableRowModel(
            id=row.id,
            table_id=row.table_id,
            document_id=row.document_id,
            status=row.status.value,
            extracted_values={
                col_id: ev.to_dict()
                for col_id, ev in row.extracted_values.items()
            },
            error_message=row.error_message,
            extracted_at=row.extracted_at,
            reviewed_at=row.reviewed_at,
            reviewed_by=row.reviewed_by,
        )
        self.session.add(db_row)
        await self.session.flush()
        return self._row_to_entity(db_row)

    async def get_row_by_id(self, row_id: UUID) -> Optional[TableRow]:
        """Get a row by ID."""
        result = await self.session.execute(
            select(TableRowModel).where(TableRowModel.id == row_id)
        )
        db_row = result.scalar_one_or_none()
        return self._row_to_entity(db_row) if db_row else None

    async def get_row_by_document(
        self, table_id: UUID, document_id: UUID
    ) -> Optional[TableRow]:
        """Get a row by table and document ID."""
        result = await self.session.execute(
            select(TableRowModel)
            .where(TableRowModel.table_id == table_id)
            .where(TableRowModel.document_id == document_id)
        )
        db_row = result.scalar_one_or_none()
        return self._row_to_entity(db_row) if db_row else None

    async def get_rows(
        self,
        table_id: UUID,
        status: Optional[RowStatus] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[TableRow]:
        """Get rows for a table."""
        query = select(TableRowModel).where(TableRowModel.table_id == table_id)

        if status:
            query = query.where(TableRowModel.status == status.value)

        query = query.order_by(TableRowModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._row_to_entity(r) for r in result.scalars().all()]

    async def get_rows_with_documents(
        self,
        table_id: UUID,
        status: Optional[RowStatus] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        """Get rows with document info for display."""
        query = (
            select(TableRowModel)
            .where(TableRowModel.table_id == table_id)
            .options(joinedload(TableRowModel.document))
        )

        if status:
            query = query.where(TableRowModel.status == status.value)

        query = query.order_by(TableRowModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        rows = []
        for db_row in result.unique().scalars().all():
            row_data = self._row_to_entity(db_row)
            rows.append({
                "row": row_data,
                "document_name": db_row.document.name if db_row.document else None,
            })
        return rows

    async def update_row(self, row: TableRow) -> TableRow:
        """Update a table row."""
        await self.session.execute(
            update(TableRowModel)
            .where(TableRowModel.id == row.id)
            .values(
                status=row.status.value,
                extracted_values={
                    col_id: ev.to_dict()
                    for col_id, ev in row.extracted_values.items()
                },
                error_message=row.error_message,
                extracted_at=row.extracted_at,
                reviewed_at=row.reviewed_at,
                reviewed_by=row.reviewed_by,
            )
        )
        await self.session.flush()
        return row

    async def delete_row(self, row_id: UUID) -> bool:
        """Delete a table row."""
        result = await self.session.execute(
            delete(TableRowModel).where(TableRowModel.id == row_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def delete_rows_by_table(self, table_id: UUID) -> int:
        """Delete all rows for a table."""
        result = await self.session.execute(
            delete(TableRowModel).where(TableRowModel.table_id == table_id)
        )
        await self.session.flush()
        return result.rowcount

    async def count_rows(
        self,
        table_id: UUID,
        status: Optional[RowStatus] = None,
    ) -> int:
        """Count rows for a table."""
        query = select(func.count(TableRowModel.id)).where(
            TableRowModel.table_id == table_id
        )
        if status:
            query = query.where(TableRowModel.status == status.value)
        result = await self.session.execute(query)
        return result.scalar() or 0

    async def get_pending_rows(
        self, table_id: UUID, limit: int = 50
    ) -> list[TableRow]:
        """Get pending rows for processing."""
        return await self.get_rows(
            table_id=table_id,
            status=RowStatus.PENDING,
            limit=limit,
        )

    def _to_entity(self, model: AITableModel) -> AITable:
        """Convert database model to domain entity."""
        schema = TableSchema.from_dict(model.schema) if model.schema else TableSchema()

        return AITable(
            id=model.id,
            name=model.name,
            description=model.description,
            folder_scope=model.folder_scope,
            schema=schema,
            status=TableStatus(model.status),
            extraction_model=model.extraction_model or "default",
            confidence_threshold=model.confidence_threshold or 0.7,
            metadata=model.extra_data or {},
            created_at=model.created_at,
            updated_at=model.updated_at,
            last_processed_at=model.last_processed_at,
            row_count=model.row_count or 0,
        )

    def _row_to_entity(self, model: TableRowModel) -> TableRow:
        """Convert row model to entity."""
        extracted_values = {}
        for col_id, ev_data in (model.extracted_values or {}).items():
            extracted_values[col_id] = ExtractedValue.from_dict(ev_data)

        return TableRow(
            id=model.id,
            table_id=model.table_id,
            document_id=model.document_id,
            status=RowStatus(model.status),
            extracted_values=extracted_values,
            error_message=model.error_message,
            created_at=model.created_at,
            extracted_at=model.extracted_at,
            reviewed_at=model.reviewed_at,
            reviewed_by=model.reviewed_by,
        )
