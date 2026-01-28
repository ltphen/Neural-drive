"""Tool domain entity for unified agent architecture."""
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable, Optional
from uuid import UUID


class ToolSource(str, Enum):
    """Source of a tool."""
    BUILTIN = "builtin"
    MCP = "mcp"


class ToolCategory(str, Enum):
    """Category of a tool for filtering."""
    DOCUMENT_SEARCH = "document_search"
    DOCUMENT_RETRIEVAL = "document_retrieval"
    WEB_SEARCH = "web_search"
    EXTERNAL_API = "external_api"
    FILE_OPERATIONS = "file_operations"
    GENERAL = "general"


@dataclass
class Tool:
    """Unified tool representation for agents.

    Supports both built-in tools with handlers and MCP tools
    that delegate to external servers.
    """
    name: str
    description: str
    input_schema: dict[str, Any]
    source: ToolSource
    category: ToolCategory

    # For MCP tools
    mcp_server_id: Optional[UUID] = None
    mcp_tool_name: Optional[str] = None  # Original tool name on MCP server

    # For builtin tools
    handler: Optional[Callable[..., Any]] = None

    # Metadata for filtering
    tags: list[str] = field(default_factory=list)
    contexts: list[str] = field(default_factory=lambda: ["copilot"])  # copilot, automation, editor

    def to_openai_format(self) -> dict[str, Any]:
        """Convert tool to OpenAI function calling format."""
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.input_schema,
            }
        }

    def is_available_in_context(self, context: str) -> bool:
        """Check if tool is available in a given context."""
        return context in self.contexts or "all" in self.contexts

    def has_category(self, category: ToolCategory) -> bool:
        """Check if tool belongs to a category."""
        return self.category == category


@dataclass
class ToolExecutionResult:
    """Result of executing a tool."""
    success: bool
    result: Any = None
    error: Optional[str] = None
    execution_time_ms: Optional[float] = None
