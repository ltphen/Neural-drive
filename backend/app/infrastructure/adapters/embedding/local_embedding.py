"""Local embedding adapter using sentence-transformers."""
import asyncio
from functools import partial
from typing import Optional

from app.domain.ports.embedding_port import EmbeddingPort, EmbeddingResult


class LocalEmbeddingAdapter(EmbeddingPort):
    """Local embedding adapter using sentence-transformers."""

    DIMENSION_MAP = {
        "all-MiniLM-L6-v2": 384,
        "all-mpnet-base-v2": 768,
        "paraphrase-MiniLM-L6-v2": 384,
        "multi-qa-MiniLM-L6-cos-v1": 384,
    }

    def __init__(self, model_name: str = "all-MiniLM-L6-v2"):
        self._model_name = model_name
        self._dimension = self.DIMENSION_MAP.get(model_name, 384)
        self._model = None

    def _get_model(self):
        """Lazy load the model."""
        if self._model is None:
            from sentence_transformers import SentenceTransformer
            self._model = SentenceTransformer(self._model_name)
        return self._model

    @property
    def dimension(self) -> int:
        """Return the embedding dimension."""
        return self._dimension

    @property
    def model_name(self) -> str:
        """Return the model name."""
        return self._model_name

    async def embed_text(self, text: str) -> EmbeddingResult:
        """Generate embedding for a single text."""
        model = self._get_model()

        # Run in thread pool to avoid blocking
        loop = asyncio.get_event_loop()
        embedding = await loop.run_in_executor(
            None,
            partial(model.encode, text, convert_to_numpy=True),
        )

        return EmbeddingResult(
            embedding=embedding.tolist(),
            model=self._model_name,
            token_count=len(text.split()),  # Rough estimate
        )

    async def embed_texts(self, texts: list[str]) -> list[EmbeddingResult]:
        """Generate embeddings for multiple texts in batch."""
        if not texts:
            return []

        model = self._get_model()

        # Run in thread pool to avoid blocking
        loop = asyncio.get_event_loop()
        embeddings = await loop.run_in_executor(
            None,
            partial(model.encode, texts, convert_to_numpy=True, show_progress_bar=False),
        )

        results = []
        for i, embedding in enumerate(embeddings):
            results.append(
                EmbeddingResult(
                    embedding=embedding.tolist(),
                    model=self._model_name,
                    token_count=len(texts[i].split()),
                )
            )

        return results

    async def embed_query(self, query: str) -> EmbeddingResult:
        """Generate embedding for a search query.

        Some models have different methods for queries vs documents.
        For MiniLM, they're the same.
        """
        return await self.embed_text(query)
