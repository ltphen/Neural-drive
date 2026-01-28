"""Web search port for external web search providers."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


@dataclass
class WebSearchResult:
    """Result from a web search."""
    title: str
    url: str
    snippet: str
    score: Optional[float] = None


class WebSearchPort(ABC):
    """Abstract port for web search providers.

    Implementations can use various search APIs like Tavily,
    Google Custom Search, Bing, etc.
    """

    @abstractmethod
    async def search(
        self,
        query: str,
        num_results: int = 10,
    ) -> list[WebSearchResult]:
        """Search the web for the given query.

        Args:
            query: Search query
            num_results: Maximum number of results to return

        Returns:
            List of search results
        """
        pass

    @abstractmethod
    async def search_with_context(
        self,
        query: str,
        num_results: int = 5,
        include_raw_content: bool = False,
    ) -> dict:
        """Search the web and return results with additional context.

        Args:
            query: Search query
            num_results: Maximum number of results
            include_raw_content: Whether to include raw page content

        Returns:
            Dict with results and optional raw content
        """
        pass
