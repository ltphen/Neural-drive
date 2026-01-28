"""DOCX document parser."""
import asyncio
from functools import partial
from io import BytesIO

from app.infrastructure.parsers.factory import ParsedContent


class DOCXParser:
    """Parser for DOCX documents using python-docx."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse DOCX content and extract text."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            partial(self._parse_sync, content),
        )

    def _parse_sync(self, content: bytes) -> ParsedContent:
        """Synchronous DOCX parsing."""
        from docx import Document

        doc = Document(BytesIO(content))

        text_parts = []
        metadata = {}

        # Extract core properties
        core_props = doc.core_properties
        if core_props:
            metadata = {
                "title": core_props.title,
                "author": core_props.author,
                "subject": core_props.subject,
                "keywords": core_props.keywords,
                "created": str(core_props.created) if core_props.created else None,
                "modified": str(core_props.modified) if core_props.modified else None,
            }
            metadata = {k: v for k, v in metadata.items() if v}

        # Extract text from paragraphs
        for para in doc.paragraphs:
            if para.text.strip():
                # Check if it's a heading
                if para.style and para.style.name.startswith("Heading"):
                    level = para.style.name.replace("Heading ", "")
                    text_parts.append(f"{'#' * int(level) if level.isdigit() else '##'} {para.text}")
                else:
                    text_parts.append(para.text)

        # Extract text from tables
        for table in doc.tables:
            table_text = []
            for row in table.rows:
                row_text = [cell.text.strip() for cell in row.cells]
                table_text.append(" | ".join(row_text))
            if table_text:
                text_parts.append("\n".join(table_text))

        metadata["paragraph_count"] = len(doc.paragraphs)
        metadata["table_count"] = len(doc.tables)

        full_text = "\n\n".join(text_parts)

        return ParsedContent(
            text=full_text,
            metadata=metadata,
        )
