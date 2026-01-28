"""Tavily web search adapter.

Tavily is an AI-optimized search API that provides
high-quality search results with context.
"""
import logging
from typing import Optional

import httpx

from app.domain.ports.web_search_port import WebSearchPort, WebSearchResult

logger = logging.getLogger(__name__)


class TavilyAdapter(WebSearchPort):
    """Adapter for Tavily search API.

    Tavily provides AI-optimized search results that are particularly
    good for RAG applications.

    See: https://tavily.com/
    """

    API_URL = "https://api.tavily.com"

    def __init__(self, api_key: str, timeout: float = 30.0):
        """Initialize Tavily adapter.

        Args:
            api_key: Tavily API key
            timeout: Request timeout in seconds
        """
        self.api_key = api_key
        self.timeout = timeout

    async def search(
        self,
        query: str,
        num_results: int = 10,
    ) -> list[WebSearchResult]:
        """Search the web using Tavily API.

        Args:
            query: Search query
            num_results: Maximum number of results

        Returns:
            List of search results
        """
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.API_URL}/search",
                    json={
                        "api_key": self.api_key,
                        "query": query,
                        "max_results": num_results,
                        "search_depth": "basic",
                        "include_answer": False,
                        "include_raw_content": False,
                    },
                )
                response.raise_for_status()
                data = response.json()

            results = []
            for item in data.get("results", []):
                results.append(
                    WebSearchResult(
                        title=item.get("title", ""),
                        url=item.get("url", ""),
                        snippet=item.get("content", ""),
                        score=item.get("score"),
                    )
                )

            logger.info(f"Tavily search for '{query}': {len(results)} results")
            return results

        except httpx.HTTPError as e:
            logger.error(f"Tavily search failed: {e}")
            raise
        except Exception as e:
            logger.error(f"Tavily search error: {e}")
            raise

    async def search_with_context(
        self,
        query: str,
        num_results: int = 5,
        include_raw_content: bool = False,
    ) -> dict:
        """Search with additional context for AI applications.

        Args:
            query: Search query
            num_results: Maximum number of results
            include_raw_content: Whether to include raw page content

        Returns:
            Dict with results, optional answer, and raw content
        """
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.API_URL}/search",
                    json={
                        "api_key": self.api_key,
                        "query": query,
                        "max_results": num_results,
                        "search_depth": "advanced",
                        "include_answer": True,
                        "include_raw_content": include_raw_content,
                    },
                )
                response.raise_for_status()
                data = response.json()

            return {
                "answer": data.get("answer"),
                "results": [
                    WebSearchResult(
                        title=item.get("title", ""),
                        url=item.get("url", ""),
                        snippet=item.get("content", ""),
                        score=item.get("score"),
                    )
                    for item in data.get("results", [])
                ],
                "raw_content": [
                    item.get("raw_content")
                    for item in data.get("results", [])
                    if item.get("raw_content")
                ] if include_raw_content else [],
            }

        except httpx.HTTPError as e:
            logger.error(f"Tavily search_with_context failed: {e}")
            raise
        except Exception as e:
            logger.error(f"Tavily search_with_context error: {e}")
            raise
