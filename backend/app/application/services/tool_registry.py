"""Tool registry for unified agent architecture.

Manages registration and discovery of tools from multiple sources
(builtin and MCP servers).
"""
import logging
from typing import Optional
from uuid import UUID

from app.domain.entities.tool import Tool, ToolCategory, ToolSource

logger = logging.getLogger(__name__)


class ToolRegistry:
    """Central registry for all available tools.

    Provides a unified interface for tool discovery and filtering
    across builtin tools and MCP server tools.
    """

    def __init__(self):
        self._builtin_tools: dict[str, Tool] = {}
        self._mcp_tools: dict[str, dict[str, Tool]] = {}  # server_id -> tool_name -> Tool

    def register_builtin(self, tool: Tool) -> None:
        """Register a builtin tool.

        Args:
            tool: Tool to register
        """
        if tool.source != ToolSource.BUILTIN:
            raise ValueError(f"Cannot register {tool.source} tool as builtin")

        if tool.name in self._builtin_tools:
            logger.warning(f"Overwriting existing builtin tool: {tool.name}")

        self._builtin_tools[tool.name] = tool
        logger.debug(f"Registered builtin tool: {tool.name}")

    def unregister_builtin(self, tool_name: str) -> bool:
        """Unregister a builtin tool.

        Args:
            tool_name: Name of the tool to unregister

        Returns:
            True if tool was removed, False if not found
        """
        if tool_name in self._builtin_tools:
            del self._builtin_tools[tool_name]
            logger.debug(f"Unregistered builtin tool: {tool_name}")
            return True
        return False

    def register_mcp_tools(self, server_id: UUID, tools: list[Tool]) -> None:
        """Register tools from an MCP server.

        Args:
            server_id: UUID of the MCP server
            tools: List of tools discovered from the server
        """
        server_id_str = str(server_id)

        if server_id_str in self._mcp_tools:
            logger.info(f"Updating MCP tools for server {server_id}")
        else:
            self._mcp_tools[server_id_str] = {}

        for tool in tools:
            if tool.source != ToolSource.MCP:
                logger.warning(f"Skipping non-MCP tool {tool.name} for server {server_id}")
                continue

            self._mcp_tools[server_id_str][tool.name] = tool

        logger.info(f"Registered {len(tools)} MCP tools from server {server_id}")

    def unregister_mcp_tools(self, server_id: UUID) -> bool:
        """Unregister all tools from an MCP server.

        Args:
            server_id: UUID of the MCP server

        Returns:
            True if server tools were removed, False if not found
        """
        server_id_str = str(server_id)

        if server_id_str in self._mcp_tools:
            tool_count = len(self._mcp_tools[server_id_str])
            del self._mcp_tools[server_id_str]
            logger.info(f"Unregistered {tool_count} MCP tools from server {server_id}")
            return True
        return False

    def get_tool(self, name: str) -> Optional[Tool]:
        """Get a tool by name.

        First checks builtin tools, then MCP tools.

        Args:
            name: Tool name to look up

        Returns:
            Tool if found, None otherwise
        """
        # Check builtin first
        if name in self._builtin_tools:
            return self._builtin_tools[name]

        # Check MCP tools
        for server_tools in self._mcp_tools.values():
            if name in server_tools:
                return server_tools[name]

        return None

    def get_tools_for_context(
        self,
        context: str = "copilot",
        categories: Optional[list[ToolCategory]] = None,
        include_mcp: bool = True,
        tags: Optional[list[str]] = None,
    ) -> list[Tool]:
        """Get tools available for a given context.

        Args:
            context: Context name (copilot, automation, editor)
            categories: Optional filter by categories
            include_mcp: Whether to include MCP tools
            tags: Optional filter by tags

        Returns:
            List of available tools
        """
        tools: list[Tool] = []

        # Add builtin tools
        for tool in self._builtin_tools.values():
            if self._matches_filters(tool, context, categories, tags):
                tools.append(tool)

        # Add MCP tools if requested
        if include_mcp:
            for server_tools in self._mcp_tools.values():
                for tool in server_tools.values():
                    if self._matches_filters(tool, context, categories, tags):
                        tools.append(tool)

        return tools

    def get_all_tools(self) -> list[Tool]:
        """Get all registered tools."""
        tools: list[Tool] = []
        tools.extend(self._builtin_tools.values())
        for server_tools in self._mcp_tools.values():
            tools.extend(server_tools.values())
        return tools

    def get_builtin_tools(self) -> list[Tool]:
        """Get all builtin tools."""
        return list(self._builtin_tools.values())

    def get_mcp_tools(self, server_id: Optional[UUID] = None) -> list[Tool]:
        """Get MCP tools, optionally filtered by server.

        Args:
            server_id: Optional server UUID to filter by

        Returns:
            List of MCP tools
        """
        if server_id:
            server_id_str = str(server_id)
            if server_id_str in self._mcp_tools:
                return list(self._mcp_tools[server_id_str].values())
            return []

        tools: list[Tool] = []
        for server_tools in self._mcp_tools.values():
            tools.extend(server_tools.values())
        return tools

    def _matches_filters(
        self,
        tool: Tool,
        context: str,
        categories: Optional[list[ToolCategory]],
        tags: Optional[list[str]],
    ) -> bool:
        """Check if a tool matches the given filters."""
        # Check context
        if not tool.is_available_in_context(context):
            return False

        # Check categories
        if categories and tool.category not in categories:
            return False

        # Check tags
        if tags and not any(tag in tool.tags for tag in tags):
            return False

        return True


# Global singleton instance
_registry: Optional[ToolRegistry] = None


def get_tool_registry() -> ToolRegistry:
    """Get the global tool registry instance."""
    global _registry
    if _registry is None:
        _registry = ToolRegistry()
    return _registry
