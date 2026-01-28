"""MCP server management API endpoints."""
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.dependencies import SessionDep
from app.domain.entities.mcp import MCPServerStatus, MCPTransport
from app.infrastructure.database.repositories import MCPRepository
from app.application.services.mcp_service import MCPService

router = APIRouter(prefix="/mcp", tags=["MCP"])


# Request/Response Models
class MCPServerCreate(BaseModel):
    """Request model for creating an MCP server."""
    name: str
    transport: MCPTransport
    command: Optional[str] = None
    args: Optional[list[str]] = None
    url: Optional[str] = None
    env: Optional[dict[str, str]] = None


class MCPServerUpdate(BaseModel):
    """Request model for updating an MCP server."""
    name: Optional[str] = None
    command: Optional[str] = None
    args: Optional[list[str]] = None
    url: Optional[str] = None
    env: Optional[dict[str, str]] = None


class MCPToolResponse(BaseModel):
    """Response model for an MCP tool."""
    name: str
    description: str
    input_schema: dict


class MCPResourceResponse(BaseModel):
    """Response model for an MCP resource."""
    uri: str
    name: str
    description: Optional[str] = None
    mime_type: Optional[str] = None


class MCPServerResponse(BaseModel):
    """Response model for an MCP server."""
    id: str
    name: str
    transport: str
    command: Optional[str] = None
    args: list[str] = []
    url: Optional[str] = None
    status: str
    error_message: Optional[str] = None
    tools: list[MCPToolResponse] = []
    resources: list[MCPResourceResponse] = []
    created_at: str
    updated_at: str
    last_connected_at: Optional[str] = None


class MCPToolExecuteRequest(BaseModel):
    """Request model for executing an MCP tool."""
    arguments: dict[str, Any] = {}


class MCPToolExecuteResponse(BaseModel):
    """Response model for tool execution."""
    success: bool
    content: list[dict] = []
    error: Optional[str] = None
    execution_time_ms: Optional[float] = None


# Helper functions
def get_mcp_service(session: SessionDep) -> MCPService:
    """Get MCP service instance."""
    return MCPService(MCPRepository(session))


def server_to_response(server) -> MCPServerResponse:
    """Convert server entity to response model."""
    return MCPServerResponse(
        id=str(server.id),
        name=server.name,
        transport=server.transport.value,
        command=server.command,
        args=server.args,
        url=server.url,
        status=server.status.value,
        error_message=server.error_message,
        tools=[
            MCPToolResponse(
                name=t.name,
                description=t.description,
                input_schema=t.input_schema,
            )
            for t in server.tools
        ],
        resources=[
            MCPResourceResponse(
                uri=r.uri,
                name=r.name,
                description=r.description,
                mime_type=r.mime_type,
            )
            for r in server.resources
        ],
        created_at=server.created_at.isoformat(),
        updated_at=server.updated_at.isoformat(),
        last_connected_at=server.last_connected_at.isoformat() if server.last_connected_at else None,
    )


# Endpoints
@router.post("/servers", response_model=MCPServerResponse, status_code=status.HTTP_201_CREATED)
async def create_server(
    data: MCPServerCreate,
    session: SessionDep,
):
    """Register a new MCP server."""
    service = get_mcp_service(session)
    server = await service.create_server(
        name=data.name,
        transport=data.transport,
        command=data.command,
        args=data.args,
        url=data.url,
        env=data.env,
    )
    await session.commit()
    return server_to_response(server)


@router.get("/servers", response_model=list[MCPServerResponse])
async def list_servers(
    session: SessionDep,
    status: Optional[str] = None,
):
    """List all MCP servers."""
    service = get_mcp_service(session)
    status_filter = MCPServerStatus(status) if status else None
    servers = await service.list_servers(status=status_filter)
    return [server_to_response(s) for s in servers]


@router.get("/servers/{server_id}", response_model=MCPServerResponse)
async def get_server(
    server_id: UUID,
    session: SessionDep,
):
    """Get a specific MCP server."""
    service = get_mcp_service(session)
    server = await service.get_server(server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="MCP server not found",
        )
    return server_to_response(server)


@router.patch("/servers/{server_id}", response_model=MCPServerResponse)
async def update_server(
    server_id: UUID,
    data: MCPServerUpdate,
    session: SessionDep,
):
    """Update an MCP server configuration."""
    service = get_mcp_service(session)
    server = await service.update_server(
        server_id,
        name=data.name,
        command=data.command,
        args=data.args,
        url=data.url,
        env=data.env,
    )
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="MCP server not found",
        )
    await session.commit()
    return server_to_response(server)


@router.delete("/servers/{server_id}")
async def delete_server(
    server_id: UUID,
    session: SessionDep,
):
    """Delete an MCP server."""
    service = get_mcp_service(session)
    deleted = await service.delete_server(server_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="MCP server not found",
        )
    await session.commit()
    return {"status": "deleted", "id": str(server_id)}


@router.post("/servers/{server_id}/connect", response_model=MCPServerResponse)
async def connect_server(
    server_id: UUID,
    session: SessionDep,
):
    """Connect to an MCP server and discover capabilities."""
    service = get_mcp_service(session)
    try:
        server = await service.connect_server(server_id)
        await session.commit()
        return server_to_response(server)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to connect: {str(e)}",
        )


@router.post("/servers/{server_id}/disconnect", response_model=MCPServerResponse)
async def disconnect_server(
    server_id: UUID,
    session: SessionDep,
):
    """Disconnect from an MCP server."""
    service = get_mcp_service(session)
    try:
        server = await service.disconnect_server(server_id)
        await session.commit()
        return server_to_response(server)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )


@router.get("/servers/{server_id}/tools", response_model=list[MCPToolResponse])
async def get_server_tools(
    server_id: UUID,
    session: SessionDep,
):
    """Get available tools for an MCP server."""
    service = get_mcp_service(session)
    try:
        tools = await service.get_tools(server_id)
        return [
            MCPToolResponse(
                name=t.name,
                description=t.description,
                input_schema=t.input_schema,
            )
            for t in tools
        ]
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )


@router.post("/servers/{server_id}/tools/{tool_name}", response_model=MCPToolExecuteResponse)
async def execute_tool(
    server_id: UUID,
    tool_name: str,
    data: MCPToolExecuteRequest,
    session: SessionDep,
):
    """Execute a tool on an MCP server."""
    service = get_mcp_service(session)
    try:
        result = await service.execute_tool(server_id, tool_name, data.arguments)
        await session.commit()
        return MCPToolExecuteResponse(
            success=result.success,
            content=result.content,
            error=result.error,
            execution_time_ms=result.execution_time_ms,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )
