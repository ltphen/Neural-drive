"""Abstract interface for embedding providers."""
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class EmbeddingResult:
    """Result from embedding generation."""
    embedding: list[float]
    model: str
    token_count: int


class EmbeddingPort(ABC):
    """Abstract interface for embedding providers."""

    @property
    @abstractmethod
    def dimension(self) -> int:
        """Return the embedding dimension."""
        pass

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Return the model name."""
        pass

    @abstractmethod
    async def embed_text(self, text: str) -> EmbeddingResult:
        """Generate embedding for a single text.

        Args:
            text: Text to embed

        Returns:
            EmbeddingResult with vector and metadata
        """
        pass

    @abstractmethod
    async def embed_texts(self, texts: list[str]) -> list[EmbeddingResult]:
        """Generate embeddings for multiple texts.

        Args:
            texts: List of texts to embed

        Returns:
            List of EmbeddingResult with vectors and metadata
        """
        pass

    @abstractmethod
    async def embed_query(self, query: str) -> EmbeddingResult:
        """Generate embedding for a search query.

        Some providers have different embeddings for documents vs queries.

        Args:
            query: Search query to embed

        Returns:
            EmbeddingResult with vector and metadata
        """
        pass
