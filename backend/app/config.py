"""Configuration management using Pydantic Settings."""
from functools import lru_cache
from typing import List, Literal, Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_name: str = "NeuralDrive"
    debug: bool = False
    environment: Literal["development", "staging", "production"] = "development"

    # Database
    database_url: str = Field(
        default="postgresql://postgres:postgres@localhost:5432/neuraldrive",
        description="PostgreSQL connection string",
    )

    # Redis
    redis_url: str = Field(
        default="redis://localhost:6379/0",
        description="Redis connection string for Celery",
    )

    # Storage
    storage_backend: Literal["local", "s3"] = "local"
    storage_path: str = Field(
        default="./storage",
        description="Local storage path for files",
    )
    s3_bucket: Optional[str] = None
    s3_region: Optional[str] = None
    s3_access_key: Optional[str] = None
    s3_secret_key: Optional[str] = None

    # LLM Configuration
    default_llm_provider: Literal["openai", "anthropic", "ollama"] = "openai"
    openai_api_key: Optional[str] = None
    openai_model: str = "gpt-4-turbo-preview"
    anthropic_api_key: Optional[str] = None
    anthropic_model: str = "claude-3-opus-20240229"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama2"

    # Embedding Configuration
    default_embedding_provider: Literal["openai", "local"] = "openai"
    openai_embedding_model: str = "text-embedding-3-small"
    local_embedding_model: str = "all-MiniLM-L6-v2"
    embedding_dimension: int = 1536

    # Chunking Configuration
    chunk_size: int = 1000
    chunk_overlap: int = 200

    # API Configuration
    api_v1_prefix: str = "/api/v1"
    cors_origins: List[str] = ["http://localhost:3000"]

    # Authentication
    secret_key: str = Field(
        default="change-this-secret-key-in-production",
        description="Secret key for JWT token signing",
    )
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    # Web Search Configuration
    enable_web_search: bool = False
    web_search_provider: Literal["tavily"] = "tavily"
    tavily_api_key: Optional[str] = None


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()


settings = get_settings()
