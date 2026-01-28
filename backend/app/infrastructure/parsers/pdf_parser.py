"""PDF document parser with visual grounding support."""
import asyncio
import logging
from dataclasses import dataclass
from functools import partial
from io import BytesIO
from typing import Optional

from app.infrastructure.parsers.factory import ParsedContent

logger = logging.getLogger(__name__)


@dataclass
class WordWithPosition:
    """A word with its bounding box position."""
    text: str
    x0: float  # Left
    y0: float  # Top
    x1: float  # Right
    y1: float  # Bottom
    page: int
    page_width: float
    page_height: float

    def to_normalized_box(self) -> dict:
        """Convert to normalized bounding box (0-1 range)."""
        return {
            "x": self.x0 / self.page_width if self.page_width else 0,
            "y": self.y0 / self.page_height if self.page_height else 0,
            "width": (self.x1 - self.x0) / self.page_width if self.page_width else 0,
            "height": (self.y1 - self.y0) / self.page_height if self.page_height else 0,
            "page": self.page,
            "text": self.text,
        }


@dataclass
class PageWithLayout:
    """Page content with layout information."""
    text: str
    page_number: int
    width: float
    height: float
    words: list[WordWithPosition]


class PDFParser:
    """Parser for PDF documents with optional visual grounding."""

    def __init__(self, extract_layout: bool = False):
        """Initialize PDF parser.

        Args:
            extract_layout: If True, extract word positions for visual grounding
        """
        self.extract_layout = extract_layout

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse PDF content and extract text."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            partial(self._parse_sync, content),
        )

    async def parse_with_layout(self, content: bytes) -> tuple[ParsedContent, list[PageWithLayout]]:
        """Parse PDF with layout information for visual grounding.

        Returns:
            Tuple of (ParsedContent, list of PageWithLayout)
        """
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            partial(self._parse_with_layout_sync, content),
        )

    def _parse_sync(self, content: bytes) -> ParsedContent:
        """Synchronous PDF parsing using pypdf."""
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(content))

        pages = []
        full_text_parts = []
        metadata = {}

        # Extract document metadata
        if reader.metadata:
            metadata = {
                "title": reader.metadata.title,
                "author": reader.metadata.author,
                "subject": reader.metadata.subject,
                "creator": reader.metadata.creator,
            }
            # Filter out None values
            metadata = {k: v for k, v in metadata.items() if v}

        metadata["page_count"] = len(reader.pages)

        # Extract text from each page
        for i, page in enumerate(reader.pages):
            page_text = page.extract_text() or ""
            pages.append(page_text)
            full_text_parts.append(f"[Page {i + 1}]\n{page_text}")

        full_text = "\n\n".join(full_text_parts)

        return ParsedContent(
            text=full_text,
            metadata=metadata,
            pages=pages,
        )

    def _parse_with_layout_sync(
        self, content: bytes
    ) -> tuple[ParsedContent, list[PageWithLayout]]:
        """Parse PDF with layout using pdfplumber for word positions."""
        try:
            import pdfplumber
        except ImportError:
            logger.warning("pdfplumber not installed, falling back to basic parsing")
            parsed = self._parse_sync(content)
            return parsed, []

        pages_text = []
        full_text_parts = []
        pages_with_layout = []
        metadata = {}

        try:
            with pdfplumber.open(BytesIO(content)) as pdf:
                metadata["page_count"] = len(pdf.pages)

                # Extract metadata
                if pdf.metadata:
                    if pdf.metadata.get("Title"):
                        metadata["title"] = pdf.metadata["Title"]
                    if pdf.metadata.get("Author"):
                        metadata["author"] = pdf.metadata["Author"]

                for i, page in enumerate(pdf.pages):
                    page_width = float(page.width)
                    page_height = float(page.height)

                    # Extract text
                    page_text = page.extract_text() or ""
                    pages_text.append(page_text)
                    full_text_parts.append(f"[Page {i + 1}]\n{page_text}")

                    # Extract words with positions
                    words = []
                    try:
                        for word in page.extract_words():
                            words.append(
                                WordWithPosition(
                                    text=word.get("text", ""),
                                    x0=float(word.get("x0", 0)),
                                    y0=float(word.get("top", 0)),
                                    x1=float(word.get("x1", 0)),
                                    y1=float(word.get("bottom", 0)),
                                    page=i + 1,
                                    page_width=page_width,
                                    page_height=page_height,
                                )
                            )
                    except Exception as e:
                        logger.warning(f"Failed to extract words from page {i + 1}: {e}")

                    pages_with_layout.append(
                        PageWithLayout(
                            text=page_text,
                            page_number=i + 1,
                            width=page_width,
                            height=page_height,
                            words=words,
                        )
                    )

        except Exception as e:
            logger.error(f"Error parsing PDF with layout: {e}")
            # Fall back to basic parsing
            return self._parse_sync(content), []

        full_text = "\n\n".join(full_text_parts)

        parsed = ParsedContent(
            text=full_text,
            metadata=metadata,
            pages=pages_text,
        )

        return parsed, pages_with_layout

    @staticmethod
    def find_text_bounding_boxes(
        text_snippet: str,
        pages_with_layout: list[PageWithLayout],
        page_number: Optional[int] = None,
    ) -> list[dict]:
        """Find bounding boxes for a text snippet in the document.

        Args:
            text_snippet: Text to find
            pages_with_layout: Layout information from parse_with_layout
            page_number: Optional page number to limit search

        Returns:
            List of normalized bounding boxes
        """
        if not text_snippet or not pages_with_layout:
            return []

        # Normalize text for matching
        search_words = text_snippet.lower().split()
        if not search_words:
            return []

        bounding_boxes = []

        # Search in relevant pages
        for page in pages_with_layout:
            if page_number and page.page_number != page_number:
                continue

            # Find matching word sequences
            page_words = [w for w in page.words if w.text]

            for i in range(len(page_words)):
                # Check if this could be the start of a match
                if page_words[i].text.lower().startswith(search_words[0][:3]):
                    # Try to match the sequence
                    matched_words = []
                    word_idx = 0

                    for j in range(i, min(i + len(search_words) * 2, len(page_words))):
                        page_word = page_words[j].text.lower()
                        if word_idx < len(search_words):
                            if search_words[word_idx] in page_word or page_word in search_words[word_idx]:
                                matched_words.append(page_words[j])
                                word_idx += 1

                    # If we matched enough words, create a bounding box
                    if len(matched_words) >= min(3, len(search_words)):
                        # Merge matched word boxes
                        x0 = min(w.x0 for w in matched_words)
                        y0 = min(w.y0 for w in matched_words)
                        x1 = max(w.x1 for w in matched_words)
                        y1 = max(w.y1 for w in matched_words)

                        box = {
                            "x": x0 / page.width if page.width else 0,
                            "y": y0 / page.height if page.height else 0,
                            "width": (x1 - x0) / page.width if page.width else 0,
                            "height": (y1 - y0) / page.height if page.height else 0,
                            "page": page.page_number,
                            "text": " ".join(w.text for w in matched_words),
                        }
                        bounding_boxes.append(box)

                        # Only find first match per page
                        break

        return bounding_boxes
