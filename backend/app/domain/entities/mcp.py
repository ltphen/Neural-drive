"""MCP (Model Context Protocol) domain entity."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4


class MCPTransport(str, Enum):
    """MCP server transport types."""
    STDIO = "stdio"
    HTTP = "http"


class MCPServerStatus(str, Enum):
    """MCP server connection status."""
    DISCONNECTED = "disconnected"
    CONNECTING = "connecting"
    CONNECTED = "connected"
    ERROR = "error"


@dataclass
class MCPTool:
    """MCP tool definition."""
    name: str
    description: str
    input_schema: dict = field(default_factory=dict)


@dataclass
class MCPResource:
    """MCP resource definition."""
    uri: str
    name: str
    description: Optional[str] = None
    mime_type: Optional[str] = None


@dataclass
class MCPServer:
    """MCP server configuration and state."""

    name: str
    transport: MCPTransport
    id: UUID = field(default_factory=uuid4)

    # Connection configuration
    command: Optional[str] = None  # For stdio transport
    args: list[str] = field(default_factory=list)
    url: Optional[str] = None  # For HTTP transport
    env: dict[str, str] = field(default_factory=dict)

    # Runtime state
    status: MCPServerStatus = MCPServerStatus.DISCONNECTED
    error_message: Optional[str] = None
    tools: list[MCPTool] = field(default_factory=list)
    resources: list[MCPResource] = field(default_factory=list)

    # Timestamps
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    last_connected_at: Optional[datetime] = None

    def is_connected(self) -> bool:
        """Check if server is connected."""
        return self.status == MCPServerStatus.CONNECTED

    def mark_connected(self, tools: list[MCPTool], resources: list[MCPResource]) -> None:
        """Mark server as connected with discovered capabilities."""
        self.status = MCPServerStatus.CONNECTED
        self.error_message = None
        self.tools = tools
        self.resources = resources
        self.last_connected_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

    def mark_disconnected(self) -> None:
        """Mark server as disconnected."""
        self.status = MCPServerStatus.DISCONNECTED
        self.tools = []
        self.resources = []
        self.updated_at = datetime.utcnow()

    def mark_error(self, message: str) -> None:
        """Mark server as in error state."""
        self.status = MCPServerStatus.ERROR
        self.error_message = message
        self.tools = []
        self.resources = []
        self.updated_at = datetime.utcnow()


@dataclass
class MCPToolResult:
    """Result from executing an MCP tool."""
    success: bool
    content: list[dict] = field(default_factory=list)
    error: Optional[str] = None
    execution_time_ms: Optional[float] = None
