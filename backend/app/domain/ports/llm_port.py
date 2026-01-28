"""Abstract interface for LLM providers."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import AsyncGenerator, Optional


@dataclass
class LLMResponse:
    """Response from LLM generation."""
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    finish_reason: Optional[str] = None


@dataclass
class Message:
    """Chat message."""
    role: str  # "system", "user", "assistant"
    content: str


class LLMPort(ABC):
    """Abstract interface for LLM providers."""

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        context: Optional[list[str]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> LLMResponse:
        """Generate a completion from the LLM.

        Args:
            prompt: User prompt/question
            context: List of context strings (e.g., from RAG)
            system_prompt: System instruction
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Returns:
            LLMResponse with generated content and metadata
        """
        pass

    @abstractmethod
    async def stream_generate(
        self,
        prompt: str,
        context: Optional[list[str]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        """Stream a completion from the LLM.

        Args:
            prompt: User prompt/question
            context: List of context strings (e.g., from RAG)
            system_prompt: System instruction
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Yields:
            Content chunks as they are generated
        """
        pass

    @abstractmethod
    async def chat(
        self,
        messages: list[Message],
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> LLMResponse:
        """Multi-turn chat completion.

        Args:
            messages: List of conversation messages
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Returns:
            LLMResponse with generated content
        """
        pass

    async def generate_with_tools(
        self,
        messages: list[dict],
        tools: list[dict],
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> dict:
        """Generate with tool/function calling support.

        Args:
            messages: List of conversation messages as dicts
            tools: List of tool definitions (OpenAI function calling format)
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate

        Returns:
            Raw response dict including tool_calls if any
        """
        # Default implementation - subclasses should override
        raise NotImplementedError("Tool calling not supported by this provider")

    def _build_context_prompt(
        self,
        prompt: str,
        context: Optional[list[str]],
        system_prompt: Optional[str],
    ) -> tuple[str, str]:
        """Build the system and user prompts with context.

        Returns:
            Tuple of (system_prompt, user_prompt)
        """
        default_system = (
            "You are a helpful AI assistant. Answer questions based on the provided "
            "context when available. If the context doesn't contain relevant information, "
            "say so and provide your best general knowledge answer."
        )

        sys_prompt = system_prompt or default_system

        if context:
            context_str = "\n\n---\n\n".join(context)
            user_prompt = (
                f"Context:\n{context_str}\n\n---\n\nQuestion: {prompt}"
            )
        else:
            user_prompt = prompt

        return sys_prompt, user_prompt
