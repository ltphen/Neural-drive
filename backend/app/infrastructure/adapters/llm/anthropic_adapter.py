"""Anthropic Claude LLM adapter."""
from typing import AsyncGenerator, Optional

from anthropic import AsyncAnthropic

from app.domain.ports.llm_port import LLMPort, LLMResponse, Message


class AnthropicAdapter(LLMPort):
    """Anthropic API adapter for LLM operations."""

    def __init__(self, api_key: Optional[str], model: str = "claude-3-opus-20240229"):
        self.client = AsyncAnthropic(api_key=api_key)
        self.model = model

    async def generate(
        self,
        prompt: str,
        context: Optional[list[str]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> LLMResponse:
        """Generate a completion from Anthropic Claude."""
        sys_prompt, user_prompt = self._build_context_prompt(
            prompt, context, system_prompt
        )

        response = await self.client.messages.create(
            model=self.model,
            max_tokens=max_tokens,
            system=sys_prompt,
            messages=[{"role": "user", "content": user_prompt}],
            temperature=temperature,
            **kwargs,
        )

        content = ""
        for block in response.content:
            if block.type == "text":
                content += block.text

        return LLMResponse(
            content=content,
            model=response.model,
            prompt_tokens=response.usage.input_tokens,
            completion_tokens=response.usage.output_tokens,
            total_tokens=response.usage.input_tokens + response.usage.output_tokens,
            finish_reason=response.stop_reason,
        )

    async def stream_generate(
        self,
        prompt: str,
        context: Optional[list[str]] = None,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        """Stream a completion from Anthropic Claude."""
        sys_prompt, user_prompt = self._build_context_prompt(
            prompt, context, system_prompt
        )

        async with self.client.messages.stream(
            model=self.model,
            max_tokens=max_tokens,
            system=sys_prompt,
            messages=[{"role": "user", "content": user_prompt}],
            temperature=temperature,
            **kwargs,
        ) as stream:
            async for text in stream.text_stream:
                yield text

    async def chat(
        self,
        messages: list[Message],
        temperature: float = 0.7,
        max_tokens: int = 2048,
        **kwargs,
    ) -> LLMResponse:
        """Multi-turn chat completion with Anthropic Claude."""
        # Extract system message if present
        system = None
        anthropic_messages = []

        for msg in messages:
            if msg.role == "system":
                system = msg.content
            else:
                anthropic_messages.append({
                    "role": msg.role,
                    "content": msg.content,
                })

        create_kwargs = {
            "model": self.model,
            "max_tokens": max_tokens,
            "messages": anthropic_messages,
            "temperature": temperature,
            **kwargs,
        }

        if system:
            create_kwargs["system"] = system

        response = await self.client.messages.create(**create_kwargs)

        content = ""
        for block in response.content:
            if block.type == "text":
                content += block.text

        return LLMResponse(
            content=content,
            model=response.model,
            prompt_tokens=response.usage.input_tokens,
            completion_tokens=response.usage.output_tokens,
            total_tokens=response.usage.input_tokens + response.usage.output_tokens,
            finish_reason=response.stop_reason,
        )
