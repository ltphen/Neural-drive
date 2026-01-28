"""FastAPI application entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api.v1 import auth, documents, folders, search, generation, automations, mcp, ai_tables, knowledge_hubs, hub_chat
from app.infrastructure.database.connection import init_db, close_db

logger = logging.getLogger(__name__)


def initialize_tool_registry():
    """Initialize the global tool registry with available builtin tools."""
    from app.application.services.tool_registry import get_tool_registry
    from app.application.services.builtin_tools import create_web_search_tool
    from app.dependencies import get_web_search_adapter

    registry = get_tool_registry()

    # Register web search tool if enabled
    web_search_adapter = get_web_search_adapter()
    if web_search_adapter:
        web_search_tool = create_web_search_tool(web_search_adapter)
        registry.register_builtin(web_search_tool)
        logger.info("Registered web search tool")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler."""
    # Startup
    await init_db()
    initialize_tool_registry()
    yield
    # Shutdown
    await close_db()


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title=settings.app_name,
        description="AI-native workspace with vector-indexed storage and agentic workflows",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
        redirect_slashes=False,  # Prevent 307 redirects that break proxy
    )

    # Configure CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register routes
    app.include_router(
        auth.router,
        prefix=f"{settings.api_v1_prefix}/auth",
        tags=["Authentication"],
    )
    app.include_router(
        documents.router,
        prefix=f"{settings.api_v1_prefix}/documents",
        tags=["Documents"],
    )
    app.include_router(
        folders.router,
        prefix=f"{settings.api_v1_prefix}/folders",
        tags=["Folders"],
    )
    app.include_router(
        search.router,
        prefix=f"{settings.api_v1_prefix}/search",
        tags=["Search"],
    )
    app.include_router(
        generation.router,
        prefix=f"{settings.api_v1_prefix}/generation",
        tags=["Generation"],
    )
    app.include_router(
        automations.router,
        prefix=f"{settings.api_v1_prefix}/automations",
        tags=["Automations"],
    )
    app.include_router(
        mcp.router,
        prefix=settings.api_v1_prefix,
        tags=["MCP"],
    )
    app.include_router(
        ai_tables.router,
        prefix=f"{settings.api_v1_prefix}/ai-tables",
        tags=["AI Tables"],
    )
    app.include_router(
        knowledge_hubs.router,
        prefix=f"{settings.api_v1_prefix}/knowledge-hubs",
        tags=["Knowledge Hubs"],
    )
    app.include_router(
        hub_chat.router,
        prefix=f"{settings.api_v1_prefix}/knowledge-hubs",
        tags=["Knowledge Hub Chat"],
    )

    @app.get("/health")
    async def health_check():
        """Health check endpoint."""
        return {"status": "healthy", "app": settings.app_name}

    return app


app = create_app()
