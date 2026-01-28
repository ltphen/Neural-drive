"""AI Table service for structured data extraction from documents."""
import csv
import io
import json
import logging
from datetime import datetime
from typing import Any, Optional
from uuid import UUID, uuid4

from app.domain.entities.ai_table import (
    AITable,
    ColumnDataType,
    ColumnDefinition,
    ExtractedValue,
    RowStatus,
    TableRow,
    TableSchema,
    TableStatus,
)
from app.domain.entities.chunk import Chunk
from app.domain.ports.llm_port import LLMPort
from app.infrastructure.database.repositories import (
    AITableRepository,
    ChunkRepository,
    DocumentRepository,
)
from app.domain.entities.document import DocumentStatus
from app.application.services.extraction_engine import ExtractionEngine

logger = logging.getLogger(__name__)


from app.application.services.automation_service import AutomationService
from app.domain.entities.automation import TriggerType

class AITableService:
    """Service for managing AI Tables and extracting structured data."""

    def __init__(
        self,
        table_repo: AITableRepository,
        document_repo: DocumentRepository,
        chunk_repo: ChunkRepository,
        llm: LLMPort,
        automation_service: Optional[AutomationService] = None,
    ):
        self.table_repo = table_repo
        self.document_repo = document_repo
        self.chunk_repo = chunk_repo
        self.llm = llm
        self.automation_service = automation_service
        self.extraction_engine = ExtractionEngine(llm)

    async def create_table(
        self,
        name: str,
        description: Optional[str] = None,
        folder_scope: Optional[UUID] = None,
        columns: Optional[list[dict]] = None,
        confidence_threshold: float = 0.7,
    ) -> AITable:
        """Create a new AI table.

        Args:
            name: Table name
            description: Optional description
            folder_scope: Optional folder to scope documents
            columns: Optional initial column definitions
            confidence_threshold: Threshold below which to flag for review

        Returns:
            Created AITable entity
        """
        table = AITable(
            name=name,
            description=description,
            folder_scope=folder_scope,
            confidence_threshold=confidence_threshold,
        )

        # Add initial columns if provided
        if columns:
            for col_data in columns:
                column = ColumnDefinition(
                    id=col_data.get("id") or str(uuid4())[:8],
                    name=col_data["name"],
                    data_type=ColumnDataType(col_data.get("data_type", "text")),
                    extraction_prompt=col_data.get("extraction_prompt", ""),
                    required=col_data.get("required", False),
                    description=col_data.get("description"),
                    enum_options=col_data.get("enum_options"),
                )
                table.add_column(column)

        created = await self.table_repo.create(table)
        logger.info(f"Created AI Table: {created.id} - {created.name}")
        return created

    async def get_table(self, table_id: UUID) -> Optional[AITable]:
        """Get an AI table by ID."""
        return await self.table_repo.get_by_id(table_id)

    async def list_tables(
        self,
        status: Optional[TableStatus] = None,
        folder_scope: Optional[UUID] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[AITable]:
        """List AI tables with optional filters."""
        return await self.table_repo.get_all(
            status=status,
            folder_scope=folder_scope,
            limit=limit,
            offset=offset,
        )

    async def update_table(
        self,
        table_id: UUID,
        name: Optional[str] = None,
        description: Optional[str] = None,
        folder_scope: Optional[UUID] = None,
        confidence_threshold: Optional[float] = None,
    ) -> Optional[AITable]:
        """Update an AI table's properties."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            return None

        if name:
            table.name = name
        if description is not None:
            table.description = description
        if folder_scope is not None:
            table.folder_scope = folder_scope
        if confidence_threshold is not None:
            table.confidence_threshold = confidence_threshold

        table.updated_at = datetime.utcnow()
        return await self.table_repo.update(table)

    async def delete_table(self, table_id: UUID) -> bool:
        """Delete an AI table and all its rows."""
        return await self.table_repo.delete(table_id)

    async def add_column(
        self,
        table_id: UUID,
        name: str,
        data_type: str,
        extraction_prompt: str,
        required: bool = False,
        description: Optional[str] = None,
        enum_options: Optional[list[str]] = None,
    ) -> Optional[AITable]:
        """Add a column to an AI table."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            return None

        column = ColumnDefinition(
            id=str(uuid4())[:8],
            name=name,
            data_type=ColumnDataType(data_type),
            extraction_prompt=extraction_prompt,
            required=required,
            description=description,
            enum_options=enum_options,
        )

        table.add_column(column)
        return await self.table_repo.update(table)

    async def update_column(
        self,
        table_id: UUID,
        column_id: str,
        updates: dict,
    ) -> Optional[AITable]:
        """Update a column's properties."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            return None

        if table.update_column(column_id, updates):
            return await self.table_repo.update(table)
        return None

    async def delete_column(
        self,
        table_id: UUID,
        column_id: str,
    ) -> Optional[AITable]:
        """Delete a column from an AI table."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            return None

        if table.remove_column(column_id):
            return await self.table_repo.update(table)
        return None

    async def process_documents(
        self,
        table_id: UUID,
        document_ids: list[UUID],
    ) -> dict:
        """Process multiple documents for extraction.

        Args:
            table_id: The AI table ID
            document_ids: List of document IDs to process. If empty, auto-fetches
                         documents based on folder_scope or all processed documents.

        Returns:
            Processing result with stats
        """
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            raise ValueError(f"Table not found: {table_id}")

        if not table.schema.columns:
            raise ValueError("Table has no columns defined")

        # If no document IDs provided, auto-fetch documents
        if not document_ids:
            # Get documents from folder_scope if set, otherwise all processed documents
            documents = await self.document_repo.get_all(
                folder_id=table.folder_scope,
                status=DocumentStatus.COMPLETED,
                limit=1000,  # Process up to 1000 documents at a time
            )
            document_ids = [doc.id for doc in documents]
            logger.info(f"Auto-fetched {len(document_ids)} documents for processing")

        if not document_ids:
            return {
                "processed": 0,
                "failed": 0,
                "skipped": 0,
                "total_rows": 0,
                "message": "No documents found to process. Upload documents or set a folder scope.",
            }

        table.mark_processing()
        await self.table_repo.update(table)

        processed = 0
        failed = 0
        skipped = 0

        for doc_id in document_ids:
            # Check if row already exists
            existing_row = await self.table_repo.get_row_by_document(table_id, doc_id)
            if existing_row and existing_row.status == RowStatus.COMPLETED:
                skipped += 1
                continue

            try:
                await self._process_single_document(table, doc_id, existing_row)
                processed += 1
            except Exception as e:
                logger.error(f"Failed to process document {doc_id}: {e}")
                failed += 1

        # Update table stats
        row_count = await self.table_repo.count_rows(table_id)
        table.mark_processed(row_count)
        await self.table_repo.update(table)

        return {
            "processed": processed,
            "failed": failed,
            "skipped": skipped,
            "total_rows": row_count,
        }

    async def _process_single_document(
        self,
        table: AITable,
        document_id: UUID,
        existing_row: Optional[TableRow] = None,
    ) -> TableRow:
        """Process a single document for extraction."""
        # Get document and chunks
        document = await self.document_repo.get_by_id(document_id)
        if not document:
            raise ValueError(f"Document not found: {document_id}")

        chunks = await self.chunk_repo.get_by_document(document_id)
        if not chunks:
            raise ValueError(f"No chunks found for document: {document_id}")

        # Create or update row
        if existing_row:
            row = existing_row
        else:
            row = TableRow(
                table_id=table.id,
                document_id=document_id,
            )

        row.mark_processing()

        # Use batch extraction for efficiency
        result = await self.extraction_engine.batch_extract(
            chunks=chunks,
            columns=table.schema.columns,
            document_name=document.name,
        )

        if result.errors:
            row.mark_failed("; ".join(result.errors))
        else:
            row.extracted_values = result.extracted_values

            # Check if review is needed
            if result.overall_confidence < table.confidence_threshold:
                row.mark_review_needed()
            else:
                row.mark_completed()

        # Save row
        if existing_row:
            saved_row = await self.table_repo.update_row(row)
        else:
            saved_row = await self.table_repo.create_row(row)
            
        # Trigger automation if row is completed
        if saved_row.status == RowStatus.COMPLETED or saved_row.status == RowStatus.REVIEW_NEEDED:
            await self._trigger_table_automation(table, saved_row)
            
        return saved_row

    async def extract_single_field(
        self,
        document_id: UUID,
        column: ColumnDefinition,
    ) -> ExtractedValue:
        """Extract a single field from a document.

        Useful for testing extraction prompts or re-extracting specific fields.
        """
        document = await self.document_repo.get_by_id(document_id)
        if not document:
            raise ValueError(f"Document not found: {document_id}")

        chunks = await self.chunk_repo.get_by_document(document_id)
        if not chunks:
            raise ValueError(f"No chunks found for document: {document_id}")

        result = await self.extraction_engine.extract_field_value(
            chunks=chunks,
            column=column,
            document_name=document.name,
        )

        return ExtractedValue(
            value=result.value,
            confidence=result.confidence,
            citations=result.citations,
            extracted_at=datetime.utcnow(),
        )

    async def get_rows(
        self,
        table_id: UUID,
        status: Optional[RowStatus] = None,
        limit: int = 100,
        offset: int = 0,
        include_document_info: bool = True,
    ) -> list[dict]:
        """Get rows for a table."""
        if include_document_info:
            return await self.table_repo.get_rows_with_documents(
                table_id=table_id,
                status=status,
                limit=limit,
                offset=offset,
            )
        else:
            rows = await self.table_repo.get_rows(
                table_id=table_id,
                status=status,
                limit=limit,
                offset=offset,
            )
            return [{"row": r, "document_name": None} for r in rows]

    async def update_row_value(
        self,
        row_id: UUID,
        column_id: str,
        value: Any,
    ) -> Optional[TableRow]:
        """Manually update a row value."""
        row = await self.table_repo.get_row_by_id(row_id)
        if not row:
            return None

        if column_id in row.extracted_values:
            row.extracted_values[column_id].value = value
            row.extracted_values[column_id].is_manually_edited = True
        else:
            row.extracted_values[column_id] = ExtractedValue(
                value=value,
                confidence=1.0,  # Manual edits have full confidence
                is_manually_edited=True,
                extracted_at=datetime.utcnow(),
            )

        return await self.table_repo.update_row(row)

    async def mark_row_reviewed(
        self,
        row_id: UUID,
        reviewer: str,
    ) -> Optional[TableRow]:
        """Mark a row as reviewed."""
        row = await self.table_repo.get_row_by_id(row_id)
        if not row:
            return None

        row.reviewed_at = datetime.utcnow()
        row.reviewed_by = reviewer
        row.status = RowStatus.COMPLETED

        return await self.table_repo.update_row(row)

    async def add_row(
        self,
        table_id: UUID,
        data: dict[str, Any],
        source: str = "api",
        external_id: Optional[str] = None,
    ) -> Optional[TableRow]:
        """Add a row to the table manually (e.g., from external system)."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            return None

        # Create row
        row = TableRow(
            table_id=table_id,
            source=source,
            external_id=external_id,
            status=RowStatus.COMPLETED,  # Manually added rows are assumed complete
            extracted_at=datetime.utcnow(),
        )

        # Populate values
        for col_id, value in data.items():
            # Validate column exists
            if not table.schema.get_column(col_id):
                continue
                
            row.set_value(
                column_id=col_id,
                value=value,
                confidence=1.0,
                citations=[],
            )

        row = await self.table_repo.create_row(row)
        
        # Trigger automation
        await self._trigger_table_automation(table, row)
        
        # Update table stats
        row_count = await self.table_repo.count_rows(table_id)
        table.row_count = row_count
        table.updated_at = datetime.utcnow()
        await self.table_repo.update(table)
        
        return row

    async def _trigger_table_automation(self, table: AITable, row: TableRow) -> None:
        """Trigger automation for a new table row."""
        if not self.automation_service:
            return

        # List active automations
        automations = await self.automation_service.list_automations(status="active")
        
        for automation in automations:
            if automation.trigger.type != TriggerType.TABLE_ROW_ADDED:
                continue
                
            # Check if this automation is relevant for this table
            config_table_id = automation.trigger.config.get("table_id")
            if not config_table_id or str(config_table_id) != str(table.id):
                continue
                
            # Prepare trigger data
            trigger_data = {
                "event_type": "table_row_added",
                "table_id": str(table.id),
                "table_name": table.name,
                "row_id": str(row.id),
                "data": row.to_flat_dict(),
                "source": row.source,
                "external_id": row.external_id,
            }
            
            # Execute automation
            await self.automation_service.trigger_automation(
                automation_id=automation.id,
                trigger_data=trigger_data,
            )

    async def export_to_csv(self, table_id: UUID) -> str:
        """Export table data to CSV format."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            raise ValueError(f"Table not found: {table_id}")

        rows_data = await self.get_rows(table_id, limit=10000)

        output = io.StringIO()
        writer = csv.writer(output)

        # Header row
        headers = ["document_id", "document_name", "status", "source", "external_id"]
        for col in table.schema.columns:
            headers.append(col.name)
            headers.append(f"{col.name}_confidence")
        writer.writerow(headers)

        # Data rows
        for item in rows_data:
            row = item["row"]
            doc_name = item["document_name"] or ""

            row_data = [
                str(row.document_id) if row.document_id else "", 
                doc_name, 
                row.status.value,
                row.source,
                row.external_id or ""
            ]
            for col in table.schema.columns:
                ev = row.extracted_values.get(col.id)
                if ev:
                    row_data.append(self._format_value_for_csv(ev.value))
                    row_data.append(f"{ev.confidence:.2f}")
                else:
                    row_data.extend(["", ""])
            writer.writerow(row_data)

        return output.getvalue()

    async def export_to_json(self, table_id: UUID) -> str:
        """Export table data to JSON format."""
        table = await self.table_repo.get_by_id(table_id)
        if not table:
            raise ValueError(f"Table not found: {table_id}")

        rows_data = await self.get_rows(table_id, limit=10000)

        export_data = {
            "table": {
                "id": str(table.id),
                "name": table.name,
                "description": table.description,
                "columns": [col.to_dict() for col in table.schema.columns],
            },
            "rows": [],
        }

        for item in rows_data:
            row = item["row"]
            row_export = {
                "document_id": str(row.document_id) if row.document_id else None,
                "document_name": item["document_name"],
                "status": row.status.value,
                "source": row.source,
                "external_id": row.external_id,
                "extracted_at": row.extracted_at.isoformat() if row.extracted_at else None,
                "values": {},
            }

            for col in table.schema.columns:
                ev = row.extracted_values.get(col.id)
                if ev:
                    row_export["values"][col.id] = {
                        "value": ev.value,
                        "confidence": ev.confidence,
                        "is_manually_edited": ev.is_manually_edited,
                    }

            export_data["rows"].append(row_export)

        return json.dumps(export_data, indent=2, default=str)

    def _format_value_for_csv(self, value: Any) -> str:
        """Format a value for CSV export."""
        if value is None:
            return ""
        if isinstance(value, list):
            return "; ".join(str(v) for v in value)
        return str(value)
