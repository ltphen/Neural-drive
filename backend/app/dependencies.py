"""Dependency injection for FastAPI."""
from functools import lru_cache
from typing import Annotated, AsyncGenerator

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, settings
from app.domain.ports.llm_port import LLMPort
from app.domain.ports.embedding_port import EmbeddingPort
from app.domain.ports.storage_port import StoragePort
from app.infrastructure.database.connection import get_session
from app.infrastructure.database.repositories import (
    DocumentRepository,
    FolderRepository,
    ChunkRepository,
    AutomationRepository,
    AITableRepository,
    KnowledgeHubRepository,
    ChatRepository,
    MCPRepository,
)
from app.application.services.mcp_service import MCPService


# Session dependency
async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Get database session."""
    async for session in get_session():
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_db)]


# Repository dependencies
async def get_document_repository(
    session: SessionDep,
) -> DocumentRepository:
    """Get document repository."""
    return DocumentRepository(session)


async def get_folder_repository(
    session: SessionDep,
) -> FolderRepository:
    """Get folder repository."""
    return FolderRepository(session)


async def get_chunk_repository(
    session: SessionDep,
) -> ChunkRepository:
    """Get chunk repository."""
    return ChunkRepository(session)


async def get_automation_repository(
    session: SessionDep,
) -> AutomationRepository:
    """Get automation repository."""
    return AutomationRepository(session)


DocumentRepoDep = Annotated[DocumentRepository, Depends(get_document_repository)]
FolderRepoDep = Annotated[FolderRepository, Depends(get_folder_repository)]
ChunkRepoDep = Annotated[ChunkRepository, Depends(get_chunk_repository)]
AutomationRepoDep = Annotated[AutomationRepository, Depends(get_automation_repository)]


async def get_ai_table_repository(
    session: SessionDep,
) -> AITableRepository:
    """Get AI table repository."""
    return AITableRepository(session)


async def get_knowledge_hub_repository(
    session: SessionDep,
) -> KnowledgeHubRepository:
    """Get knowledge hub repository."""
    return KnowledgeHubRepository(session)


AITableRepoDep = Annotated[AITableRepository, Depends(get_ai_table_repository)]
KnowledgeHubRepoDep = Annotated[KnowledgeHubRepository, Depends(get_knowledge_hub_repository)]


async def get_chat_repository(
    session: SessionDep,
) -> ChatRepository:
    """Get chat repository."""
    return ChatRepository(session)


ChatRepoDep = Annotated[ChatRepository, Depends(get_chat_repository)]


# LLM adapter dependency
@lru_cache
def get_llm_adapter() -> LLMPort:
    """Get LLM adapter based on configuration."""
    provider = settings.default_llm_provider

    if provider == "openai":
        from app.infrastructure.adapters.llm.openai_adapter import OpenAIAdapter
        return OpenAIAdapter(
            api_key=settings.openai_api_key,
            model=settings.openai_model,
        )
    elif provider == "anthropic":
        from app.infrastructure.adapters.llm.anthropic_adapter import AnthropicAdapter
        return AnthropicAdapter(
            api_key=settings.anthropic_api_key,
            model=settings.anthropic_model,
        )
    elif provider == "ollama":
        from app.infrastructure.adapters.llm.ollama_adapter import OllamaAdapter
        return OllamaAdapter(
            base_url=settings.ollama_base_url,
            model=settings.ollama_model,
        )
    else:
        raise ValueError(f"Unknown LLM provider: {provider}")


LLMDep = Annotated[LLMPort, Depends(get_llm_adapter)]


# Embedding adapter dependency
@lru_cache
def get_embedding_adapter() -> EmbeddingPort:
    """Get embedding adapter based on configuration."""
    provider = settings.default_embedding_provider

    if provider == "openai":
        from app.infrastructure.adapters.embedding.openai_embedding import (
            OpenAIEmbeddingAdapter,
        )
        return OpenAIEmbeddingAdapter(
            api_key=settings.openai_api_key,
            model=settings.openai_embedding_model,
        )
    elif provider == "local":
        from app.infrastructure.adapters.embedding.local_embedding import (
            LocalEmbeddingAdapter,
        )
        return LocalEmbeddingAdapter(
            model_name=settings.local_embedding_model,
        )
    else:
        raise ValueError(f"Unknown embedding provider: {provider}")


EmbeddingDep = Annotated[EmbeddingPort, Depends(get_embedding_adapter)]


# Storage adapter dependency
@lru_cache
def get_storage_adapter() -> StoragePort:
    """Get storage adapter based on configuration."""
    backend = settings.storage_backend

    if backend == "local":
        from app.infrastructure.adapters.storage.local_storage import (
            LocalStorageAdapter,
        )
        return LocalStorageAdapter(base_path=settings.storage_path)
    elif backend == "s3":
        from app.infrastructure.adapters.storage.s3_storage import S3StorageAdapter
        return S3StorageAdapter(
            bucket=settings.s3_bucket,
            region=settings.s3_region,
            access_key=settings.s3_access_key,
            secret_key=settings.s3_secret_key,
        )
    else:
        raise ValueError(f"Unknown storage backend: {backend}")


StorageDep = Annotated[StoragePort, Depends(get_storage_adapter)]


# Web Search adapter dependency
@lru_cache
def get_web_search_adapter():
    """Get web search adapter based on configuration."""
    from app.domain.ports.web_search_port import WebSearchPort

    if not settings.enable_web_search:
        return None

    if settings.web_search_provider == "tavily":
        from app.infrastructure.adapters.web_search.tavily_adapter import TavilyAdapter
        return TavilyAdapter(api_key=settings.tavily_api_key)

    return None


# MCP Service dependency
async def get_mcp_service(session: SessionDep) -> MCPService:
    """Get MCP service instance."""
    return MCPService(MCPRepository(session))


MCPServiceDep = Annotated[MCPService, Depends(get_mcp_service)]
