"""OpenAI embedding adapter."""
from typing import Optional

from openai import AsyncOpenAI

from app.domain.ports.embedding_port import EmbeddingPort, EmbeddingResult


class OpenAIEmbeddingAdapter(EmbeddingPort):
    """OpenAI API adapter for embeddings."""

    DIMENSION_MAP = {
        "text-embedding-3-small": 1536,
        "text-embedding-3-large": 3072,
        "text-embedding-ada-002": 1536,
    }

    def __init__(
        self,
        api_key: Optional[str],
        model: str = "text-embedding-3-small",
    ):
        self.client = AsyncOpenAI(api_key=api_key)
        self._model = model
        self._dimension = self.DIMENSION_MAP.get(model, 1536)

    @property
    def dimension(self) -> int:
        """Return the embedding dimension."""
        return self._dimension

    @property
    def model_name(self) -> str:
        """Return the model name."""
        return self._model

    async def embed_text(self, text: str) -> EmbeddingResult:
        """Generate embedding for a single text."""
        response = await self.client.embeddings.create(
            model=self._model,
            input=text,
        )

        embedding_data = response.data[0]
        return EmbeddingResult(
            embedding=embedding_data.embedding,
            model=response.model,
            token_count=response.usage.total_tokens,
        )

    async def embed_texts(self, texts: list[str]) -> list[EmbeddingResult]:
        """Generate embeddings for multiple texts in batch."""
        if not texts:
            return []

        BATCH_SIZE = 100
        results = []

        for i in range(0, len(texts), BATCH_SIZE):
            batch = texts[i : i + BATCH_SIZE]
            
            response = await self.client.embeddings.create(
                model=self._model,
                input=batch,
            )

            tokens_per_text = response.usage.total_tokens // len(batch)

            for data in response.data:
                results.append(
                    EmbeddingResult(
                        embedding=data.embedding,
                        model=response.model,
                        token_count=tokens_per_text,
                    )
                )

        return results

    async def embed_query(self, query: str) -> EmbeddingResult:
        """Generate embedding for a search query.

        OpenAI uses the same embedding for documents and queries.
        """
        return await self.embed_text(query)
