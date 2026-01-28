"""Extraction Engine for AI-powered structured data extraction from documents."""
import json
import logging
import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from app.domain.entities.ai_table import (
    ColumnDataType,
    ColumnDefinition,
    ExtractedValue,
    SourceCitation,
)
from app.domain.entities.chunk import Chunk
from app.domain.ports.llm_port import LLMPort

logger = logging.getLogger(__name__)


@dataclass
class ExtractionResult:
    """Result of extracting a single field."""
    value: Any
    confidence: float
    citations: list[SourceCitation]
    raw_response: Optional[str] = None
    error: Optional[str] = None


@dataclass
class BatchExtractionResult:
    """Result of extracting multiple fields from a document."""
    extracted_values: dict[str, ExtractedValue]
    overall_confidence: float
    processing_time_ms: float
    errors: list[str]


class ExtractionEngine:
    """Engine for extracting structured data from document chunks using LLM."""

    def __init__(self, llm: LLMPort):
        self.llm = llm

    async def extract_field_value(
        self,
        chunks: list[Chunk],
        column: ColumnDefinition,
        document_name: str = "",
    ) -> ExtractionResult:
        """Extract a single field value from document chunks.

        Args:
            chunks: List of document chunks to search
            column: Column definition with extraction prompt
            document_name: Name of the source document

        Returns:
            ExtractionResult with value, confidence, and citations
        """
        if not chunks:
            return ExtractionResult(
                value=None,
                confidence=0.0,
                citations=[],
                error="No document content available",
            )

        # Build context from chunks
        context = self._build_context(chunks)

        # Build extraction prompt
        prompt = self._build_extraction_prompt(column, context, document_name)

        try:
            # Call LLM for extraction
            response = await self.llm.generate(
                prompt=prompt,
                system_prompt=self._get_system_prompt(),
                temperature=0.1,  # Low temperature for consistent extraction
                max_tokens=500,
            )

            # Parse the response
            return self._parse_extraction_response(response.content, column, chunks)

        except Exception as e:
            logger.error(f"Extraction failed for column {column.name}: {e}")
            return ExtractionResult(
                value=None,
                confidence=0.0,
                citations=[],
                error=str(e),
            )

    async def batch_extract(
        self,
        chunks: list[Chunk],
        columns: list[ColumnDefinition],
        document_name: str = "",
    ) -> BatchExtractionResult:
        """Extract all fields in a single LLM call for efficiency.

        Args:
            chunks: List of document chunks
            columns: List of column definitions
            document_name: Name of the source document

        Returns:
            BatchExtractionResult with all extracted values
        """
        import time

        start_time = time.time()
        errors: list[str] = []

        if not chunks:
            return BatchExtractionResult(
                extracted_values={},
                overall_confidence=0.0,
                processing_time_ms=0.0,
                errors=["No document content available"],
            )

        if not columns:
            return BatchExtractionResult(
                extracted_values={},
                overall_confidence=0.0,
                processing_time_ms=0.0,
                errors=["No columns to extract"],
            )

        # Build context from chunks
        context = self._build_context(chunks)

        # Build batch extraction prompt
        prompt = self._build_batch_extraction_prompt(columns, context, document_name)

        try:
            # Call LLM for batch extraction
            response = await self.llm.generate(
                prompt=prompt,
                system_prompt=self._get_batch_system_prompt(),
                temperature=0.1,
                max_tokens=2000,
            )

            # Parse batch response
            extracted_values = self._parse_batch_response(
                response.content, columns, chunks
            )

            # Calculate overall confidence
            if extracted_values:
                overall_confidence = sum(
                    ev.confidence for ev in extracted_values.values()
                ) / len(extracted_values)
            else:
                overall_confidence = 0.0

            processing_time_ms = (time.time() - start_time) * 1000

            return BatchExtractionResult(
                extracted_values=extracted_values,
                overall_confidence=overall_confidence,
                processing_time_ms=processing_time_ms,
                errors=errors,
            )

        except Exception as e:
            logger.error(f"Batch extraction failed: {e}")
            processing_time_ms = (time.time() - start_time) * 1000
            return BatchExtractionResult(
                extracted_values={},
                overall_confidence=0.0,
                processing_time_ms=processing_time_ms,
                errors=[str(e)],
            )

    def _build_context(self, chunks: list[Chunk], max_chars: int = 15000) -> str:
        """Build context string from chunks."""
        context_parts = []
        total_chars = 0

        for i, chunk in enumerate(chunks):
            if total_chars + len(chunk.content) > max_chars:
                break

            meta_parts = []
            if chunk.page_number:
                meta_parts.append(f"Page {chunk.page_number}")
            if chunk.section_title:
                meta_parts.append(chunk.section_title)

            prefix = f"[Chunk {i + 1}"
            if meta_parts:
                prefix += f", {', '.join(meta_parts)}"
            prefix += "]"

            context_parts.append(f"{prefix}\n{chunk.content}")
            total_chars += len(chunk.content)

        return "\n\n".join(context_parts)

    def _get_system_prompt(self) -> str:
        """Get system prompt for single field extraction."""
        return """You are a precise data extraction assistant. Your task is to extract specific
information from document content. Follow these rules:

1. Extract ONLY the requested information
2. If the information is not found, respond with {"value": null, "confidence": 0}
3. Always respond in valid JSON format
4. Include the chunk index where the information was found
5. Provide a confidence score between 0 and 1

Response format:
{
    "value": <extracted value>,
    "confidence": <0.0 to 1.0>,
    "chunk_index": <index of source chunk>,
    "text_snippet": "<brief quote from source>"
}"""

    def _get_batch_system_prompt(self) -> str:
        """Get system prompt for batch extraction."""
        return """You are a precise data extraction assistant. Your task is to extract multiple
pieces of information from document content. Follow these rules:

1. Extract ONLY the requested information for each field
2. If information for a field is not found, use null for the value and 0 for confidence
3. Always respond in valid JSON format
4. For each field, include the chunk index and a brief text snippet as citation
5. Provide confidence scores between 0 and 1 for each field

Response format:
{
    "fields": {
        "<field_id>": {
            "value": <extracted value>,
            "confidence": <0.0 to 1.0>,
            "chunk_index": <index of source chunk>,
            "text_snippet": "<brief quote from source>"
        },
        ...
    }
}"""

    def _build_extraction_prompt(
        self,
        column: ColumnDefinition,
        context: str,
        document_name: str,
    ) -> str:
        """Build prompt for single field extraction."""
        type_hint = self._get_type_hint(column.data_type, column.enum_options)

        prompt = f"""Document: {document_name}

CONTENT:
{context}

EXTRACTION TASK:
Field Name: {column.name}
Description: {column.description or column.extraction_prompt}
Expected Type: {type_hint}
Required: {column.required}

Instructions: {column.extraction_prompt}

Extract the value for this field from the document content above.
Respond with valid JSON only."""

        return prompt

    def _build_batch_extraction_prompt(
        self,
        columns: list[ColumnDefinition],
        context: str,
        document_name: str,
    ) -> str:
        """Build prompt for batch extraction."""
        fields_description = []
        for col in columns:
            type_hint = self._get_type_hint(col.data_type, col.enum_options)
            fields_description.append(
                f"""- {col.id} ({col.name}):
  Type: {type_hint}
  Instructions: {col.extraction_prompt}
  Required: {col.required}"""
            )

        fields_text = "\n".join(fields_description)

        prompt = f"""Document: {document_name}

CONTENT:
{context}

EXTRACTION TASK:
Extract the following fields from the document:

{fields_text}

Extract all field values from the document content above.
Respond with valid JSON only, using the field IDs as keys."""

        return prompt

    def _get_type_hint(
        self, data_type: ColumnDataType, enum_options: Optional[list[str]]
    ) -> str:
        """Get a type hint description for the LLM."""
        type_hints = {
            ColumnDataType.TEXT: "string (free text)",
            ColumnDataType.NUMBER: "number (integer or decimal)",
            ColumnDataType.DATE: "date (ISO format: YYYY-MM-DD)",
            ColumnDataType.BOOLEAN: "boolean (true or false)",
            ColumnDataType.LIST: "array of strings",
            ColumnDataType.CURRENCY: "currency amount (number with optional currency code)",
            ColumnDataType.EMAIL: "email address",
            ColumnDataType.URL: "URL",
        }

        if data_type == ColumnDataType.ENUM and enum_options:
            return f"one of: {', '.join(enum_options)}"

        return type_hints.get(data_type, "string")

    def _parse_extraction_response(
        self,
        response: str,
        column: ColumnDefinition,
        chunks: list[Chunk],
    ) -> ExtractionResult:
        """Parse LLM response for single field extraction."""
        try:
            # Extract JSON from response
            json_match = re.search(r"\{[\s\S]*\}", response)
            if not json_match:
                return ExtractionResult(
                    value=None,
                    confidence=0.0,
                    citations=[],
                    raw_response=response,
                    error="No valid JSON found in response",
                )

            data = json.loads(json_match.group())

            value = data.get("value")
            confidence = float(data.get("confidence", 0.0))
            chunk_index = data.get("chunk_index", 0)
            text_snippet = data.get("text_snippet", "")

            # Validate and convert value based on type
            value = self._convert_value(value, column.data_type)

            # Build citation
            citations = []
            if value is not None and 0 <= chunk_index < len(chunks):
                chunk = chunks[chunk_index]
                citations.append(
                    SourceCitation(
                        chunk_index=chunk_index,
                        page_number=chunk.page_number,
                        section_title=chunk.section_title,
                        text_snippet=text_snippet[:200] if text_snippet else None,
                        confidence=confidence,
                    )
                )

            return ExtractionResult(
                value=value,
                confidence=confidence,
                citations=citations,
                raw_response=response,
            )

        except json.JSONDecodeError as e:
            return ExtractionResult(
                value=None,
                confidence=0.0,
                citations=[],
                raw_response=response,
                error=f"JSON parse error: {e}",
            )

    def _parse_batch_response(
        self,
        response: str,
        columns: list[ColumnDefinition],
        chunks: list[Chunk],
    ) -> dict[str, ExtractedValue]:
        """Parse LLM response for batch extraction."""
        extracted_values: dict[str, ExtractedValue] = {}

        try:
            # Extract JSON from response
            json_match = re.search(r"\{[\s\S]*\}", response)
            if not json_match:
                logger.error("No valid JSON found in batch response")
                return extracted_values

            data = json.loads(json_match.group())

            # Handle both flat format and nested "fields" format
            fields = data.get("fields", data)

            column_map = {col.id: col for col in columns}

            for col_id, field_data in fields.items():
                if col_id not in column_map:
                    continue

                column = column_map[col_id]

                if isinstance(field_data, dict):
                    value = field_data.get("value")
                    confidence = float(field_data.get("confidence", 0.0))
                    chunk_index = field_data.get("chunk_index", 0)
                    text_snippet = field_data.get("text_snippet", "")
                else:
                    # Simple value without metadata
                    value = field_data
                    confidence = 0.5
                    chunk_index = 0
                    text_snippet = ""

                # Convert value based on type
                value = self._convert_value(value, column.data_type)

                # Build citation
                citations = []
                if value is not None and 0 <= chunk_index < len(chunks):
                    chunk = chunks[chunk_index]
                    citations.append(
                        SourceCitation(
                            chunk_index=chunk_index,
                            page_number=chunk.page_number,
                            section_title=chunk.section_title,
                            text_snippet=text_snippet[:200] if text_snippet else None,
                            confidence=confidence,
                        )
                    )

                extracted_values[col_id] = ExtractedValue(
                    value=value,
                    confidence=confidence,
                    citations=citations,
                    extracted_at=datetime.utcnow(),
                )

        except json.JSONDecodeError as e:
            logger.error(f"JSON parse error in batch response: {e}")

        return extracted_values

    def _convert_value(self, value: Any, data_type: ColumnDataType) -> Any:
        """Convert extracted value to the expected type."""
        if value is None:
            return None

        try:
            if data_type == ColumnDataType.NUMBER:
                if isinstance(value, str):
                    # Remove currency symbols and commas
                    cleaned = re.sub(r"[^\d.-]", "", value)
                    return float(cleaned) if "." in cleaned else int(cleaned)
                return float(value)

            elif data_type == ColumnDataType.BOOLEAN:
                if isinstance(value, bool):
                    return value
                if isinstance(value, str):
                    return value.lower() in ("true", "yes", "1", "y")
                return bool(value)

            elif data_type == ColumnDataType.DATE:
                if isinstance(value, str):
                    # Try to parse common date formats
                    for fmt in ["%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%Y/%m/%d"]:
                        try:
                            return datetime.strptime(value, fmt).strftime("%Y-%m-%d")
                        except ValueError:
                            continue
                return str(value)

            elif data_type == ColumnDataType.LIST:
                if isinstance(value, list):
                    return value
                if isinstance(value, str):
                    # Try to parse comma-separated values
                    return [v.strip() for v in value.split(",")]
                return [value]

            elif data_type == ColumnDataType.CURRENCY:
                if isinstance(value, str):
                    cleaned = re.sub(r"[^\d.-]", "", value)
                    return float(cleaned)
                return float(value)

            else:
                # TEXT, EMAIL, URL, ENUM
                return str(value) if value else None

        except (ValueError, TypeError) as e:
            logger.warning(f"Value conversion failed for {data_type}: {e}")
            return str(value) if value else None
