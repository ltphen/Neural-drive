"""MCP server management service."""
import asyncio
import json
import logging
import os
from typing import Any, Optional
from uuid import UUID

from app.domain.entities.mcp import (
    MCPServer,
    MCPServerStatus,
    MCPTool,
    MCPToolResult,
    MCPResource,
    MCPTransport,
)
from app.domain.entities.tool import Tool, ToolSource, ToolCategory
from app.infrastructure.database.repositories import MCPRepository

logger = logging.getLogger(__name__)


class StdioMCPClient:
    """Client for communicating with STDIO-based MCP servers."""

    def __init__(self, process: asyncio.subprocess.Process):
        self.process = process
        self._request_id = 0
        self._pending_requests: dict[int, asyncio.Future] = {}
        self._reader_task: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

    async def start(self):
        """Start the response reader task."""
        self._reader_task = asyncio.create_task(self._read_responses())

    async def _read_responses(self):
        """Read and process responses from the MCP server."""
        try:
            while True:
                if self.process.stdout is None:
                    break
                line = await self.process.stdout.readline()
                if not line:
                    break
                try:
                    response = json.loads(line.decode())
                    request_id = response.get("id")
                    if request_id is not None and request_id in self._pending_requests:
                        future = self._pending_requests.pop(request_id)
                        if not future.done():
                            future.set_result(response)
                except json.JSONDecodeError:
                    continue
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error(f"Error reading MCP responses: {e}")

    async def send_request(self, method: str, params: Optional[dict] = None, timeout: float = 30.0) -> dict:
        """Send a JSON-RPC request and wait for response."""
        async with self._lock:
            self._request_id += 1
            request_id = self._request_id

        request = {
            "jsonrpc": "2.0",
            "id": request_id,
            "method": method,
        }
        if params is not None:
            request["params"] = params

        future: asyncio.Future = asyncio.get_running_loop().create_future()
        self._pending_requests[request_id] = future

        try:
            if self.process.stdin is None:
                raise RuntimeError("Process stdin is not available")
            message = json.dumps(request) + "\n"
            self.process.stdin.write(message.encode())
            await self.process.stdin.drain()

            return await asyncio.wait_for(future, timeout=timeout)
        except asyncio.TimeoutError:
            self._pending_requests.pop(request_id, None)
            raise TimeoutError(f"Request {method} timed out after {timeout}s")
        except Exception as e:
            self._pending_requests.pop(request_id, None)
            raise

    async def send_notification(self, method: str, params: Optional[dict] = None):
        """Send a JSON-RPC notification (no response expected)."""
        notification = {
            "jsonrpc": "2.0",
            "method": method,
        }
        if params is not None:
            notification["params"] = params

        if self.process.stdin is None:
            raise RuntimeError("Process stdin is not available")
        message = json.dumps(notification) + "\n"
        self.process.stdin.write(message.encode())
        await self.process.stdin.drain()

    async def close(self):
        """Close the client and terminate the process."""
        if self._reader_task:
            self._reader_task.cancel()
            try:
                await self._reader_task
            except asyncio.CancelledError:
                pass

        # Cancel pending requests
        for future in self._pending_requests.values():
            if not future.done():
                future.cancel()
        self._pending_requests.clear()

        # Terminate process
        if self.process.returncode is None:
            self.process.terminate()
            try:
                await asyncio.wait_for(self.process.wait(), timeout=5.0)
            except asyncio.TimeoutError:
                self.process.kill()
                await self.process.wait()


class MCPService:
    """Service for managing MCP server connections and tool execution."""

    def __init__(self, repository: MCPRepository, tool_registry=None):
        self.repository = repository
        self._clients: dict[UUID, Any] = {}  # Active client connections
        self._tool_registry = tool_registry  # Optional: ToolRegistry for unified tools

    async def list_servers(
        self,
        status: Optional[MCPServerStatus] = None,
    ) -> list[MCPServer]:
        """List all MCP servers."""
        return await self.repository.get_all(status=status)

    async def get_server(self, server_id: UUID) -> Optional[MCPServer]:
        """Get a specific MCP server."""
        return await self.repository.get_by_id(server_id)

    async def create_server(
        self,
        name: str,
        transport: MCPTransport,
        command: Optional[str] = None,
        args: Optional[list[str]] = None,
        url: Optional[str] = None,
        env: Optional[dict[str, str]] = None,
    ) -> MCPServer:
        """Register a new MCP server."""
        server = MCPServer(
            name=name,
            transport=transport,
            command=command,
            args=args or [],
            url=url,
            env=env or {},
        )
        return await self.repository.create(server)

    async def update_server(
        self,
        server_id: UUID,
        name: Optional[str] = None,
        command: Optional[str] = None,
        args: Optional[list[str]] = None,
        url: Optional[str] = None,
        env: Optional[dict[str, str]] = None,
    ) -> Optional[MCPServer]:
        """Update an MCP server configuration."""
        server = await self.repository.get_by_id(server_id)
        if not server:
            return None

        if name is not None:
            server.name = name
        if command is not None:
            server.command = command
        if args is not None:
            server.args = args
        if url is not None:
            server.url = url
        if env is not None:
            server.env = env

        return await self.repository.update(server)

    async def delete_server(self, server_id: UUID) -> bool:
        """Delete an MCP server."""
        # Disconnect if connected
        if server_id in self._clients:
            await self.disconnect_server(server_id)
        return await self.repository.delete(server_id)

    async def connect_server(self, server_id: UUID) -> MCPServer:
        """Connect to an MCP server and discover its capabilities."""
        server = await self.repository.get_by_id(server_id)
        if not server:
            raise ValueError(f"Server {server_id} not found")

        try:
            # Import MCP client based on transport
            if server.transport == MCPTransport.STDIO:
                tools, resources = await self._connect_stdio(server)
            elif server.transport == MCPTransport.HTTP:
                tools, resources = await self._connect_http(server)
            else:
                raise ValueError(f"Unknown transport: {server.transport}")

            server.mark_connected(tools, resources)
            await self.repository.update(server)
            logger.info(f"Connected to MCP server {server.name}: {len(tools)} tools, {len(resources)} resources")

            # Register tools with the registry
            self._register_server_tools(server)

        except Exception as e:
            logger.error(f"Failed to connect to MCP server {server.name}: {e}")
            server.mark_error(str(e))
            await self.repository.update(server)
            raise

        return server

    async def disconnect_server(self, server_id: UUID) -> MCPServer:
        """Disconnect from an MCP server."""
        server = await self.repository.get_by_id(server_id)
        if not server:
            raise ValueError(f"Server {server_id} not found")

        # Close client connection if exists
        if server_id in self._clients:
            try:
                client = self._clients.pop(server_id)
                if hasattr(client, 'close'):
                    await client.close()
            except Exception as e:
                logger.warning(f"Error closing MCP client: {e}")

        server.mark_disconnected()
        await self.repository.update(server)

        # Unregister tools from the registry
        self._unregister_server_tools(server_id)

        return server

    async def bind_tools_to_registry(self, registry: Any, server_ids: list[UUID]) -> None:
        """Bind tools from specified MCP servers to a tool registry.
        
        This is a reusable interface that allows any agent service to 
        dynamically load tools from MCP servers.
        
        Args:
            registry: The ToolRegistry instance to register tools into
            server_ids: List of MCP server IDs to load tools from
        """
        for server_id in server_ids:
            try:
                server = await self.repository.get_by_id(server_id)
                if not server:
                    logger.warning(f"MCP server {server_id} not found, skipping binding")
                    continue
                
                # Ensure server is connected to get latest tools
                if not server.is_connected():
                    try:
                        await self.connect_server(server_id)
                        # Re-fetch to get updated tools
                        server = await self.repository.get_by_id(server_id)
                    except Exception as e:
                        logger.error(f"Failed to connect to MCP server {server.name} during binding: {e}")
                        continue
                
                if not server or not server.tools:
                    continue
                    
                # Convert to registry tools
                registry_tools = self.to_registry_tools(server)
                
                # Register in the provided registry
                registry.register_mcp_tools(server.id, registry_tools)
                logger.info(f"Bound {len(registry_tools)} tools from {server.name} to registry")
                
            except Exception as e:
                logger.error(f"Error binding tools for server {server_id}: {e}")

    async def get_tools(self, server_id: UUID) -> list[MCPTool]:
        """Get available tools for a server."""
        server = await self.repository.get_by_id(server_id)
        if not server:
            raise ValueError(f"Server {server_id} not found")
        return server.tools

    def to_registry_tools(self, server: MCPServer) -> list[Tool]:
        """Convert MCP server tools to unified Tool format for registry.

        Args:
            server: MCP server with discovered tools

        Returns:
            List of Tool instances for the registry
        """
        registry_tools = []

        for mcp_tool in server.tools:
            # Create unique tool name with server prefix
            tool_name = f"{server.name}_{mcp_tool.name}"

            tool = Tool(
                name=tool_name,
                description=mcp_tool.description or f"Tool from {server.name}",
                input_schema=mcp_tool.input_schema or {"type": "object", "properties": {}},
                source=ToolSource.MCP,
                category=ToolCategory.EXTERNAL_API,
                mcp_server_id=server.id,
                mcp_tool_name=mcp_tool.name,  # Original name on server
                tags=["mcp", server.name],
                contexts=["copilot", "automation"],
            )
            registry_tools.append(tool)

        return registry_tools

    def _register_server_tools(self, server: MCPServer) -> None:
        """Register server tools with the tool registry if available."""
        if self._tool_registry is None:
            return

        tools = self.to_registry_tools(server)
        self._tool_registry.register_mcp_tools(server.id, tools)

    def _unregister_server_tools(self, server_id: UUID) -> None:
        """Unregister server tools from the tool registry if available."""
        if self._tool_registry is None:
            return

        self._tool_registry.unregister_mcp_tools(server_id)

    async def execute_tool(
        self,
        server_id: UUID,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> MCPToolResult:
        """Execute a tool on an MCP server."""
        import time

        server = await self.repository.get_by_id(server_id)
        if not server:
            raise ValueError(f"Server {server_id} not found")

        if not server.is_connected():
            # Try to reconnect
            await self.connect_server(server_id)
            server = await self.repository.get_by_id(server_id)

        # Verify tool exists
        tool = next((t for t in server.tools if t.name == tool_name), None)
        if not tool:
            return MCPToolResult(
                success=False,
                error=f"Tool '{tool_name}' not found on server '{server.name}'"
            )

        start_time = time.time()

        try:
            if server.transport == MCPTransport.STDIO:
                result = await self._execute_stdio_tool(server, tool_name, arguments)
            elif server.transport == MCPTransport.HTTP:
                result = await self._execute_http_tool(server, tool_name, arguments)
            else:
                result = MCPToolResult(
                    success=False,
                    error=f"Unknown transport: {server.transport}"
                )

            execution_time = (time.time() - start_time) * 1000
            result.execution_time_ms = execution_time
            return result

        except Exception as e:
            execution_time = (time.time() - start_time) * 1000
            logger.error(f"Error executing tool {tool_name}: {e}")
            return MCPToolResult(
                success=False,
                error=str(e),
                execution_time_ms=execution_time,
            )

    async def _connect_stdio(self, server: MCPServer) -> tuple[list[MCPTool], list[MCPResource]]:
        """Connect to stdio-based MCP server.

        Uses asyncio.create_subprocess_exec for safe subprocess creation
        without shell injection vulnerabilities.
        """
        if not server.command:
            raise ValueError("STDIO transport requires a command")

        logger.info(f"Connecting to stdio MCP server: {server.command} {' '.join(server.args)}")

        # Build environment with server-specific env vars
        env = {**dict(os.environ), **server.env}

        # Spawn the subprocess using create_subprocess_exec (safe, no shell)
        try:
            process = await asyncio.create_subprocess_exec(
                server.command,
                *server.args,
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env=env,
            )
        except FileNotFoundError:
            raise ValueError(f"Command not found: {server.command}")
        except Exception as e:
            raise ValueError(f"Failed to start MCP server: {e}")

        # Create client and start reader
        client = StdioMCPClient(process)
        await client.start()

        try:
            # Send initialize request
            init_response = await client.send_request(
                "initialize",
                {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {
                        "name": "NeuralDrive",
                        "version": "1.0.0",
                    },
                },
                timeout=120.0,
            )

            if "error" in init_response:
                raise ValueError(f"Initialize failed: {init_response['error']}")

            # Send initialized notification
            await client.send_notification("notifications/initialized")

            # Small delay to ensure server is ready
            await asyncio.sleep(0.1)

            # Get tools list
            tools = []
            try:
                tools_response = await client.send_request("tools/list", {}, timeout=10.0)
                if "result" in tools_response:
                    tools_data = tools_response["result"].get("tools", [])
                    tools = [
                        MCPTool(
                            name=t["name"],
                            description=t.get("description", ""),
                            input_schema=t.get("inputSchema", {}),
                        )
                        for t in tools_data
                    ]
            except TimeoutError:
                logger.warning(f"Timeout getting tools from {server.name}")
            except Exception as e:
                logger.warning(f"Error getting tools from {server.name}: {e}")

            # Get resources list
            resources = []
            try:
                resources_response = await client.send_request("resources/list", {}, timeout=10.0)
                if "result" in resources_response:
                    resources_data = resources_response["result"].get("resources", [])
                    resources = [
                        MCPResource(
                            uri=r["uri"],
                            name=r["name"],
                            description=r.get("description"),
                            mime_type=r.get("mimeType"),
                        )
                        for r in resources_data
                    ]
            except TimeoutError:
                logger.warning(f"Timeout getting resources from {server.name}")
            except Exception as e:
                logger.warning(f"Error getting resources from {server.name}: {e}")

            # Store client for later use
            self._clients[server.id] = client

            logger.info(f"Connected to {server.name}: {len(tools)} tools, {len(resources)} resources")
            return tools, resources

        except Exception as e:
            # Clean up on error
            await client.close()
            raise

    async def _connect_http(self, server: MCPServer) -> tuple[list[MCPTool], list[MCPResource]]:
        """Connect to HTTP-based MCP server."""
        import httpx

        if not server.url:
            raise ValueError("HTTP transport requires a URL")

        async with httpx.AsyncClient(timeout=30.0) as client:
            # Send initialize request
            init_response = await client.post(
                f"{server.url}/initialize",
                json={
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {
                        "name": "NeuralDrive",
                        "version": "1.0.0",
                    },
                },
            )
            init_response.raise_for_status()

            # Get tools
            tools_response = await client.post(
                f"{server.url}/tools/list",
                json={},
            )
            tools_data = tools_response.json() if tools_response.status_code == 200 else {"tools": []}
            tools = [
                MCPTool(
                    name=t["name"],
                    description=t.get("description", ""),
                    input_schema=t.get("inputSchema", {}),
                )
                for t in tools_data.get("tools", [])
            ]

            # Get resources
            resources_response = await client.post(
                f"{server.url}/resources/list",
                json={},
            )
            resources_data = resources_response.json() if resources_response.status_code == 200 else {"resources": []}
            resources = [
                MCPResource(
                    uri=r["uri"],
                    name=r["name"],
                    description=r.get("description"),
                    mime_type=r.get("mimeType"),
                )
                for r in resources_data.get("resources", [])
            ]

        return tools, resources

    async def _execute_stdio_tool(
        self,
        server: MCPServer,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> MCPToolResult:
        """Execute a tool via stdio transport."""
        client = self._clients.get(server.id)
        if not client:
            # Try to reconnect
            await self.connect_server(server.id)
            client = self._clients.get(server.id)
            if not client:
                return MCPToolResult(
                    success=False,
                    error="Failed to connect to MCP server",
                )

        try:
            response = await client.send_request(
                "tools/call",
                {
                    "name": tool_name,
                    "arguments": arguments,
                },
                timeout=60.0,
            )

            if "error" in response:
                error_msg = response["error"]
                if isinstance(error_msg, dict):
                    error_msg = error_msg.get("message", str(error_msg))
                return MCPToolResult(
                    success=False,
                    error=str(error_msg),
                )

            result = response.get("result", {})

            # Check for error in result content
            if result.get("isError"):
                content = result.get("content", [])
                error_text = "Unknown error"
                if content and isinstance(content, list):
                    for item in content:
                        if item.get("type") == "text":
                            error_text = item.get("text", error_text)
                            break
                return MCPToolResult(
                    success=False,
                    error=error_text,
                )

            return MCPToolResult(
                success=True,
                content=result.get("content", []),
            )

        except TimeoutError:
            return MCPToolResult(
                success=False,
                error=f"Tool execution timed out after 60s",
            )
        except Exception as e:
            logger.error(f"Error executing tool {tool_name}: {e}")
            return MCPToolResult(
                success=False,
                error=str(e),
            )

    async def _execute_http_tool(
        self,
        server: MCPServer,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> MCPToolResult:
        """Execute a tool via HTTP transport."""
        import httpx

        if not server.url:
            return MCPToolResult(success=False, error="No URL configured")

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                f"{server.url}/tools/call",
                json={
                    "name": tool_name,
                    "arguments": arguments,
                },
            )

            if response.status_code != 200:
                return MCPToolResult(
                    success=False,
                    error=f"HTTP {response.status_code}: {response.text}",
                )

            data = response.json()

            # Check for error in response
            if data.get("isError"):
                return MCPToolResult(
                    success=False,
                    error=data.get("content", [{}])[0].get("text", "Unknown error"),
                )

            return MCPToolResult(
                success=True,
                content=data.get("content", []),
            )
