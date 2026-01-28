"""MCP server repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.mcp import (
    MCPServer,
    MCPServerStatus,
    MCPTool,
    MCPResource,
    MCPTransport,
)
from app.infrastructure.database.models import MCPServerModel


class MCPRepository:
    """Repository for MCP server CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, server: MCPServer) -> MCPServer:
        """Create a new MCP server."""
        db_server = MCPServerModel(
            id=server.id,
            name=server.name,
            transport=server.transport,
            command=server.command,
            args=server.args,
            url=server.url,
            env=server.env,
            status=server.status,
            error_message=server.error_message,
            tools=[self._tool_to_dict(t) for t in server.tools],
            resources=[self._resource_to_dict(r) for r in server.resources],
        )
        self.session.add(db_server)
        await self.session.flush()
        return self._to_entity(db_server)

    async def get_by_id(self, server_id: UUID) -> Optional[MCPServer]:
        """Get an MCP server by ID."""
        result = await self.session.execute(
            select(MCPServerModel).where(MCPServerModel.id == server_id)
        )
        db_server = result.scalar_one_or_none()
        return self._to_entity(db_server) if db_server else None

    async def get_all(
        self,
        status: Optional[MCPServerStatus] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[MCPServer]:
        """Get all MCP servers with optional status filter."""
        query = select(MCPServerModel)
        if status:
            query = query.where(MCPServerModel.status == status)

        query = query.order_by(MCPServerModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._to_entity(s) for s in result.scalars().all()]

    async def update(self, server: MCPServer) -> MCPServer:
        """Update an MCP server."""
        await self.session.execute(
            update(MCPServerModel)
            .where(MCPServerModel.id == server.id)
            .values(
                name=server.name,
                command=server.command,
                args=server.args,
                url=server.url,
                env=server.env,
                status=server.status,
                error_message=server.error_message,
                tools=[self._tool_to_dict(t) for t in server.tools],
                resources=[self._resource_to_dict(r) for r in server.resources],
                last_connected_at=server.last_connected_at,
            )
        )
        await self.session.flush()
        return server

    async def delete(self, server_id: UUID) -> bool:
        """Delete an MCP server."""
        result = await self.session.execute(
            delete(MCPServerModel).where(MCPServerModel.id == server_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    def _to_entity(self, model: MCPServerModel) -> MCPServer:
        """Convert database model to domain entity."""
        tools = [
            MCPTool(
                name=t.get("name", ""),
                description=t.get("description", ""),
                input_schema=t.get("input_schema", {}),
            )
            for t in (model.tools or [])
        ]
        resources = [
            MCPResource(
                uri=r.get("uri", ""),
                name=r.get("name", ""),
                description=r.get("description"),
                mime_type=r.get("mime_type"),
            )
            for r in (model.resources or [])
        ]

        return MCPServer(
            id=model.id,
            name=model.name,
            transport=model.transport,
            command=model.command,
            args=model.args or [],
            url=model.url,
            env=model.env or {},
            status=model.status,
            error_message=model.error_message,
            tools=tools,
            resources=resources,
            created_at=model.created_at,
            updated_at=model.updated_at,
            last_connected_at=model.last_connected_at,
        )

    def _tool_to_dict(self, tool: MCPTool) -> dict:
        """Convert tool entity to dict for storage."""
        return {
            "name": tool.name,
            "description": tool.description,
            "input_schema": tool.input_schema,
        }

    def _resource_to_dict(self, resource: MCPResource) -> dict:
        """Convert resource entity to dict for storage."""
        return {
            "uri": resource.uri,
            "name": resource.name,
            "description": resource.description,
            "mime_type": resource.mime_type,
        }
