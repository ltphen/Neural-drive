"""Unified agent service with dynamic tool registry.

Provides a single agent implementation that can use tools from
multiple sources (builtin and MCP) based on context.
"""
import json
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Optional
from uuid import UUID

from app.domain.entities.tool import Tool, ToolCategory, ToolSource, ToolExecutionResult
from app.domain.ports.llm_port import LLMPort
from app.application.services.tool_registry import ToolRegistry
from app.application.services.mcp_service import MCPService

logger = logging.getLogger(__name__)


@dataclass
class AgentResult:
    """Result from agent execution."""
    content: str
    tool_calls: list[dict] = field(default_factory=list)
    tool_results: list[dict] = field(default_factory=list)
    citations: list[dict] = field(default_factory=list)
    model: str = ""
    total_tokens: int = 0
    iterations: int = 0


class AgentService:
    """Unified agent service with dynamic tool support.

    Executes agent loops with tools from the registry,
    supporting both builtin and MCP tools.
    """

    MAX_ITERATIONS = 10

    DEFAULT_SYSTEM_PROMPT = """You are a helpful AI assistant with access to various tools.
Use the available tools to help answer the user's questions and complete tasks.
When you have enough information to answer, provide a clear and helpful response.
If you cannot find relevant information, acknowledge this clearly."""

    def __init__(
        self,
        llm: LLMPort,
        tool_registry: ToolRegistry,
        mcp_service: Optional[MCPService] = None,
    ):
        self.llm = llm
        self.tool_registry = tool_registry
        self.mcp_service = mcp_service

    async def execute(
        self,
        prompt: str,
        context: str = "copilot",
        system_prompt: Optional[str] = None,
        categories: Optional[list[ToolCategory]] = None,
        include_mcp: bool = True,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        max_iterations: Optional[int] = None,
    ) -> AgentResult:
        """Execute agent with available tools.

        Args:
            prompt: User's input/question
            context: Tool context (copilot, automation, editor)
            system_prompt: Custom system prompt
            categories: Optional filter by tool categories
            include_mcp: Whether to include MCP tools
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate
            max_iterations: Override default max iterations

        Returns:
            AgentResult with response and execution metadata
        """
        # Get available tools for this context
        tools = self.tool_registry.get_tools_for_context(
            context=context,
            categories=categories,
            include_mcp=include_mcp,
        )

        if not tools:
            logger.warning(f"AgentService: No tools found for context={context}, categories={categories}, include_mcp={include_mcp}")
        else:
            logger.info(f"AgentService: Found {len(tools)} tools: {[t.name for t in tools]}")

        # Convert to OpenAI format
        tool_specs = [tool.to_openai_format() for tool in tools]
        tool_map = {tool.name: tool for tool in tools}

        # Initialize conversation
        messages = [
            {"role": "system", "content": system_prompt or self.DEFAULT_SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]

        all_tool_calls: list[dict] = []
        all_tool_results: list[dict] = []
        all_citations: list[dict] = []
        total_tokens = 0
        model = ""
        max_iter = max_iterations or self.MAX_ITERATIONS

        for iteration in range(max_iter):
            try:
                response = await self.llm.generate_with_tools(
                    messages=messages,
                    tools=tool_specs if tool_specs else None,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
            except NotImplementedError:
                # Fall back to direct generation without tools
                logger.warning("Tool calling not supported, generating direct response")
                response = await self.llm.generate(
                    prompt=prompt,
                    system_prompt=system_prompt or self.DEFAULT_SYSTEM_PROMPT,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                return AgentResult(
                    content=response.content,
                    model=response.model,
                    total_tokens=response.total_tokens,
                    iterations=1,
                )

            total_tokens += response.get("total_tokens", 0)
            model = response.get("model", model)

            tool_calls = response.get("tool_calls", [])

            if not tool_calls:
                # No more tool calls - return final answer
                return AgentResult(
                    content=response.get("content", ""),
                    tool_calls=all_tool_calls,
                    tool_results=all_tool_results,
                    citations=all_citations,
                    model=model,
                    total_tokens=total_tokens,
                    iterations=iteration + 1,
                )

            # Process tool calls
            for tool_call in tool_calls:
                tool_name = tool_call["function"]["name"]
                tool_call_id = tool_call.get("id", f"call_{len(all_tool_calls)}")

                # Parse arguments
                try:
                    args = json.loads(tool_call["function"]["arguments"])
                except json.JSONDecodeError:
                    args = {"query": tool_call["function"]["arguments"]}

                # Execute tool
                tool = tool_map.get(tool_name)
                if not tool:
                    tool_result = f"Error: Unknown tool '{tool_name}'"
                    logger.warning(f"Unknown tool requested: {tool_name}")
                else:
                    execution_result = await self._execute_tool(tool, args)

                    if execution_result.success:
                        # Handle dict results (with citations)
                        if isinstance(execution_result.result, dict):
                            tool_result = execution_result.result.get("text", str(execution_result.result))
                            if "citations" in execution_result.result:
                                all_citations.extend(execution_result.result["citations"])
                        else:
                            tool_result = str(execution_result.result)
                    else:
                        tool_result = f"Error: {execution_result.error}"

                logger.info(f"Agent tool '{tool_name}': {args} -> {len(tool_result)} chars")

                all_tool_calls.append({
                    "tool": tool_name,
                    "arguments": args,
                    "iteration": iteration,
                })
                all_tool_results.append({
                    "tool": tool_name,
                    "result": tool_result[:500] if len(tool_result) > 500 else tool_result,
                    "success": tool is not None,
                })

                # Add to conversation
                messages.append({
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [tool_call],
                })
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call_id,
                    "content": tool_result,
                })

        # Max iterations reached - get final answer
        final_response = await self.llm.generate_with_tools(
            messages=messages,
            tools=[],  # No more tools
            temperature=temperature,
            max_tokens=max_tokens,
        )
        total_tokens += final_response.get("total_tokens", 0)

        return AgentResult(
            content=final_response.get("content", ""),
            tool_calls=all_tool_calls,
            tool_results=all_tool_results,
            citations=all_citations,
            model=model or final_response.get("model", ""),
            total_tokens=total_tokens,
            iterations=max_iter,
        )

    async def _execute_tool(self, tool: Tool, args: dict[str, Any]) -> ToolExecutionResult:
        """Execute a tool and return the result.

        Args:
            tool: Tool to execute
            args: Arguments for the tool

        Returns:
            ToolExecutionResult with success status and result/error
        """
        start_time = time.time()

        try:
            if tool.source == ToolSource.BUILTIN:
                # Execute builtin tool handler
                if tool.handler is None:
                    return ToolExecutionResult(
                        success=False,
                        error=f"Builtin tool '{tool.name}' has no handler",
                    )

                result = await tool.handler(**args)
                execution_time = (time.time() - start_time) * 1000

                return ToolExecutionResult(
                    success=True,
                    result=result,
                    execution_time_ms=execution_time,
                )

            elif tool.source == ToolSource.MCP:
                # Execute via MCP service
                if self.mcp_service is None:
                    return ToolExecutionResult(
                        success=False,
                        error="MCP service not available",
                    )

                if tool.mcp_server_id is None:
                    return ToolExecutionResult(
                        success=False,
                        error=f"MCP tool '{tool.name}' has no server ID",
                    )

                # Use original tool name on MCP server
                mcp_tool_name = tool.mcp_tool_name or tool.name
                mcp_result = await self.mcp_service.execute_tool(
                    server_id=tool.mcp_server_id,
                    tool_name=mcp_tool_name,
                    arguments=args,
                )

                execution_time = mcp_result.execution_time_ms or (time.time() - start_time) * 1000

                if mcp_result.success:
                    # Format MCP content for LLM
                    text_parts = []
                    for content in mcp_result.content:
                        if content.get("type") == "text":
                            text_parts.append(content.get("text", ""))
                        elif content.get("type") == "resource":
                            text_parts.append(f"[Resource: {content.get('uri', 'unknown')}]")

                    return ToolExecutionResult(
                        success=True,
                        result="\n".join(text_parts) if text_parts else "Success (no output)",
                        execution_time_ms=execution_time,
                    )
                else:
                    return ToolExecutionResult(
                        success=False,
                        error=mcp_result.error or "Unknown MCP error",
                        execution_time_ms=execution_time,
                    )

            else:
                return ToolExecutionResult(
                    success=False,
                    error=f"Unknown tool source: {tool.source}",
                )

        except Exception as e:
            execution_time = (time.time() - start_time) * 1000
            logger.error(f"Error executing tool {tool.name}: {e}")
            return ToolExecutionResult(
                success=False,
                error=str(e),
                execution_time_ms=execution_time,
            )
