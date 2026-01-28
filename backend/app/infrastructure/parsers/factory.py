"""Parser factory for different file types."""
from typing import Protocol, Optional
from dataclasses import dataclass

from app.domain.entities.document import DocumentType


@dataclass
class ParsedContent:
    """Result from parsing a document."""
    text: str
    metadata: dict
    pages: Optional[list[str]] = None  # For PDFs, content per page
    tables: Optional[list[dict]] = None  # For CSV/Excel


class DocumentParser(Protocol):
    """Protocol for document parsers."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse document content and extract text."""
        ...


class ParserFactory:
    """Factory for creating document parsers."""

    @staticmethod
    def get_parser(document_type: DocumentType) -> DocumentParser:
        """Get the appropriate parser for a document type."""
        parsers = {
            DocumentType.PDF: "app.infrastructure.parsers.pdf_parser.PDFParser",
            DocumentType.DOCX: "app.infrastructure.parsers.docx_parser.DOCXParser",
            DocumentType.DOC: "app.infrastructure.parsers.docx_parser.DOCXParser",
            DocumentType.TXT: "app.infrastructure.parsers.text_parser.TextParser",
            DocumentType.MD: "app.infrastructure.parsers.text_parser.MarkdownParser",
            DocumentType.CSV: "app.infrastructure.parsers.csv_parser.CSVParser",
            DocumentType.XLSX: "app.infrastructure.parsers.csv_parser.ExcelParser",
            DocumentType.XLS: "app.infrastructure.parsers.csv_parser.ExcelParser",
            DocumentType.JSON: "app.infrastructure.parsers.text_parser.JSONParser",
        }

        parser_path = parsers.get(document_type)
        if not parser_path:
            # Default to text parser
            from app.infrastructure.parsers.text_parser import TextParser
            return TextParser()

        # Dynamic import
        module_path, class_name = parser_path.rsplit(".", 1)
        import importlib
        module = importlib.import_module(module_path)
        parser_class = getattr(module, class_name)
        return parser_class()


def get_parser(document_type: DocumentType) -> DocumentParser:
    """Convenience function to get a parser."""
    return ParserFactory.get_parser(document_type)
