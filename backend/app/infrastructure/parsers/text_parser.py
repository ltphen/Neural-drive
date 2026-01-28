"""Text, Markdown, and JSON document parsers."""
import json
from typing import Any

from app.infrastructure.parsers.factory import ParsedContent


class TextParser:
    """Parser for plain text documents."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse text content."""
        # Try to detect encoding
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1")

        # Basic metadata
        lines = text.split("\n")
        metadata = {
            "line_count": len(lines),
            "char_count": len(text),
            "word_count": len(text.split()),
        }

        return ParsedContent(
            text=text,
            metadata=metadata,
        )


class MarkdownParser:
    """Parser for Markdown documents."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse Markdown content."""
        # Try to detect encoding
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1")

        lines = text.split("\n")

        # Extract headings for metadata
        headings = []
        for line in lines:
            if line.startswith("#"):
                level = len(line.split()[0]) if line.split() else 0
                heading_text = line.lstrip("#").strip()
                if heading_text:
                    headings.append({"level": level, "text": heading_text})

        metadata = {
            "line_count": len(lines),
            "char_count": len(text),
            "word_count": len(text.split()),
            "headings": headings,
            "heading_count": len(headings),
        }

        return ParsedContent(
            text=text,
            metadata=metadata,
        )


class JSONParser:
    """Parser for JSON documents."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse JSON content and convert to readable text."""
        # Try to detect encoding
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1")

        try:
            data = json.loads(text)
        except json.JSONDecodeError as e:
            return ParsedContent(
                text=text,
                metadata={"error": str(e), "valid_json": False},
            )

        # Convert JSON to readable text
        readable_text = self._json_to_text(data)

        metadata = {
            "valid_json": True,
            "type": type(data).__name__,
        }

        if isinstance(data, list):
            metadata["item_count"] = len(data)
        elif isinstance(data, dict):
            metadata["key_count"] = len(data)
            metadata["keys"] = list(data.keys())[:20]  # First 20 keys

        return ParsedContent(
            text=readable_text,
            metadata=metadata,
        )

    def _json_to_text(self, data: Any, prefix: str = "") -> str:
        """Convert JSON data to readable text format."""
        if isinstance(data, dict):
            parts = []
            for key, value in data.items():
                if isinstance(value, (dict, list)):
                    parts.append(f"{prefix}{key}:")
                    parts.append(self._json_to_text(value, prefix + "  "))
                else:
                    parts.append(f"{prefix}{key}: {value}")
            return "\n".join(parts)

        elif isinstance(data, list):
            parts = []
            for i, item in enumerate(data):
                if isinstance(item, (dict, list)):
                    parts.append(f"{prefix}Item {i + 1}:")
                    parts.append(self._json_to_text(item, prefix + "  "))
                else:
                    parts.append(f"{prefix}- {item}")
            return "\n".join(parts)

        else:
            return str(data)
