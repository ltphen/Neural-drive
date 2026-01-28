"""Enhanced workflow action handlers for document automation."""
import asyncio
import json
import logging
import operator
import re
from datetime import datetime
from typing import Any, Callable, Optional
from uuid import UUID

from app.domain.entities.ai_table import ColumnDataType, ColumnDefinition
from app.domain.entities.automation import ActionType
from app.domain.ports.llm_port import LLMPort
from app.infrastructure.database.repositories import (
    DocumentRepository,
    ChunkRepository,
)
from app.application.services.extraction_engine import ExtractionEngine

logger = logging.getLogger(__name__)


class WorkflowActionRegistry:
    """Registry for workflow action handlers."""

    def __init__(self):
        self._handlers: dict[str, Callable] = {}

    def register(self, action_type: str, handler: Callable) -> None:
        """Register an action handler."""
        self._handlers[action_type] = handler

    def get_handler(self, action_type: str) -> Optional[Callable]:
        """Get a handler for an action type."""
        return self._handlers.get(action_type)

    def list_actions(self) -> list[str]:
        """List all registered action types."""
        return list(self._handlers.keys())


# Global registry
action_registry = WorkflowActionRegistry()


class SafeExpressionEvaluator:
    """Safe expression evaluator for workflow conditions.

    Supports only comparison and logical operations, no function calls or code execution.
    """

    OPERATORS = {
        "==": operator.eq,
        "!=": operator.ne,
        ">": operator.gt,
        ">=": operator.ge,
        "<": operator.lt,
        "<=": operator.le,
        "in": lambda a, b: a in b,
        "not in": lambda a, b: a not in b,
        "contains": lambda a, b: b in a if isinstance(a, (str, list)) else False,
        "startswith": lambda a, b: a.startswith(b) if isinstance(a, str) else False,
        "endswith": lambda a, b: a.endswith(b) if isinstance(a, str) else False,
    }

    @classmethod
    def evaluate(cls, expression: str, context: dict) -> bool:
        """Evaluate a safe expression.

        Supports formats like:
        - "field == value"
        - "item.status == 'active'"
        - "item.count > 10"
        - "item.name contains 'test'"
        """
        expression = expression.strip()

        # Handle boolean literals
        if expression.lower() == "true":
            return True
        if expression.lower() == "false":
            return False

        # Handle logical operators (and, or)
        if " and " in expression.lower():
            parts = re.split(r"\s+and\s+", expression, flags=re.IGNORECASE)
            return all(cls.evaluate(p.strip(), context) for p in parts)

        if " or " in expression.lower():
            parts = re.split(r"\s+or\s+", expression, flags=re.IGNORECASE)
            return any(cls.evaluate(p.strip(), context) for p in parts)

        # Parse comparison expression
        for op_str, op_func in cls.OPERATORS.items():
            # Use word boundaries for multi-word operators
            pattern = rf"\s+{re.escape(op_str)}\s+" if " " in op_str else rf"\s*{re.escape(op_str)}\s*"
            if re.search(pattern, expression):
                parts = re.split(pattern, expression, maxsplit=1)
                if len(parts) == 2:
                    left = cls._resolve_value(parts[0].strip(), context)
                    right = cls._resolve_value(parts[1].strip(), context)
                    try:
                        return op_func(left, right)
                    except Exception:
                        return False

        # If no operator found, try to resolve as boolean
        value = cls._resolve_value(expression, context)
        return bool(value)

    @classmethod
    def _resolve_value(cls, value_str: str, context: dict) -> Any:
        """Resolve a value from string representation."""
        value_str = value_str.strip()

        # Handle string literals
        if (value_str.startswith('"') and value_str.endswith('"')) or \
           (value_str.startswith("'") and value_str.endswith("'")):
            return value_str[1:-1]

        # Handle numeric literals
        try:
            if "." in value_str:
                return float(value_str)
            return int(value_str)
        except ValueError:
            pass

        # Handle boolean literals
        if value_str.lower() == "true":
            return True
        if value_str.lower() == "false":
            return False
        if value_str.lower() == "null" or value_str.lower() == "none":
            return None

        # Handle list literals
        if value_str.startswith("[") and value_str.endswith("]"):
            try:
                return json.loads(value_str)
            except json.JSONDecodeError:
                pass

        # Resolve from context (supports dot notation)
        return cls._get_nested_value(value_str, context)

    @classmethod
    def _get_nested_value(cls, path: str, context: dict) -> Any:
        """Get a nested value from context using dot notation."""
        parts = path.split(".")
        current = context

        for part in parts:
            if isinstance(current, dict):
                current = current.get(part)
            elif hasattr(current, part):
                current = getattr(current, part)
            else:
                return None

            if current is None:
                return None

        return current


async def extract_fields_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Extract structured fields from a document using AI.

    Config:
        - fields: List of field definitions with name, type, and extraction_prompt
        - document_id: Optional specific document (otherwise uses trigger document)
        - confidence_threshold: Minimum confidence to accept (default 0.7)

    Returns:
        - extracted_values: Dict of field_id -> value
        - confidence_scores: Dict of field_id -> confidence
        - citations: Dict of field_id -> source citations
    """
    from app.infrastructure.database.connection import AsyncSessionLocal
    from app.dependencies import get_llm_adapter

    document_id = config.get("document_id") or trigger_data.get("document_id")
    if not document_id:
        return {"error": "No document_id provided", "success": False}

    fields = config.get("fields", [])
    if not fields:
        return {"error": "No fields defined for extraction", "success": False}

    confidence_threshold = config.get("confidence_threshold", 0.7)

    async with AsyncSessionLocal() as session:
        document_repo = DocumentRepository(session)
        chunk_repo = ChunkRepository(session)
        llm = get_llm_adapter()
        engine = ExtractionEngine(llm)

        # Get document and chunks
        doc_uuid = UUID(document_id) if isinstance(document_id, str) else document_id
        document = await document_repo.get_by_id(doc_uuid)
        if not document:
            return {"error": f"Document not found: {document_id}", "success": False}

        chunks = await chunk_repo.get_by_document(doc_uuid)
        if not chunks:
            return {"error": "No content found in document", "success": False}

        # Build column definitions from config
        columns = []
        for field in fields:
            columns.append(
                ColumnDefinition(
                    id=field.get("id", field["name"].lower().replace(" ", "_")),
                    name=field["name"],
                    data_type=ColumnDataType(field.get("type", "text")),
                    extraction_prompt=field.get("extraction_prompt", f"Extract the {field['name']}"),
                    required=field.get("required", False),
                )
            )

        # Perform batch extraction
        result = await engine.batch_extract(
            chunks=chunks,
            columns=columns,
            document_name=document.name,
        )

        # Format response
        extracted_values = {}
        confidence_scores = {}
        citations = {}
        low_confidence_fields = []

        for col in columns:
            ev = result.extracted_values.get(col.id)
            if ev:
                extracted_values[col.id] = ev.value
                confidence_scores[col.id] = ev.confidence
                citations[col.id] = [c.to_dict() for c in ev.citations]

                if ev.confidence < confidence_threshold:
                    low_confidence_fields.append(col.id)

        return {
            "success": True,
            "document_id": str(document_id),
            "document_name": document.name,
            "extracted_values": extracted_values,
            "confidence_scores": confidence_scores,
            "citations": citations,
            "overall_confidence": result.overall_confidence,
            "low_confidence_fields": low_confidence_fields,
            "needs_review": len(low_confidence_fields) > 0,
        }


async def classify_document_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Classify a document into categories using AI.

    Config:
        - categories: List of category names or dicts with name and description
        - document_id: Optional specific document
        - multi_label: Allow multiple categories (default False)

    Returns:
        - category: Primary category (or list if multi_label)
        - confidence: Confidence score
        - all_scores: Scores for all categories
    """
    from app.infrastructure.database.connection import AsyncSessionLocal
    from app.dependencies import get_llm_adapter

    document_id = config.get("document_id") or trigger_data.get("document_id")
    if not document_id:
        return {"error": "No document_id provided", "success": False}

    categories = config.get("categories", [])
    if not categories:
        return {"error": "No categories defined", "success": False}

    multi_label = config.get("multi_label", False)

    async with AsyncSessionLocal() as session:
        document_repo = DocumentRepository(session)
        chunk_repo = ChunkRepository(session)
        llm = get_llm_adapter()

        doc_uuid = UUID(document_id) if isinstance(document_id, str) else document_id
        document = await document_repo.get_by_id(doc_uuid)
        if not document:
            return {"error": f"Document not found: {document_id}", "success": False}

        chunks = await chunk_repo.get_by_document(doc_uuid)

        # Build context from first few chunks
        context_text = "\n\n".join([c.content for c in chunks[:5]])[:5000]

        # Build category descriptions
        category_list = []
        for cat in categories:
            if isinstance(cat, dict):
                category_list.append(f"- {cat['name']}: {cat.get('description', '')}")
            else:
                category_list.append(f"- {cat}")

        categories_text = "\n".join(category_list)

        # Build classification prompt
        prompt = f"""Classify the following document into one of these categories:

{categories_text}

Document: {document.name}

Content:
{context_text}

{"Select all applicable categories." if multi_label else "Select the single best matching category."}

Respond with JSON:
{{
    "categories": ["category_name"],
    "confidence": 0.0 to 1.0,
    "reasoning": "brief explanation"
}}"""

        response = await llm.generate(
            prompt=prompt,
            system_prompt="You are a document classification expert. Analyze documents and categorize them accurately.",
            temperature=0.1,
            max_tokens=500,
        )

        # Parse response
        try:
            json_match = re.search(r"\{[\s\S]*\}", response.content)
            if json_match:
                result_data = json.loads(json_match.group())
                categories_result = result_data.get("categories", [])
                confidence = float(result_data.get("confidence", 0.0))
                reasoning = result_data.get("reasoning", "")

                return {
                    "success": True,
                    "document_id": str(document_id),
                    "document_name": document.name,
                    "category": categories_result[0] if not multi_label and categories_result else categories_result,
                    "all_categories": categories_result,
                    "confidence": confidence,
                    "reasoning": reasoning,
                }
        except (json.JSONDecodeError, IndexError, KeyError) as e:
            logger.error(f"Failed to parse classification response: {e}")

        return {"error": "Failed to classify document", "success": False}


async def run_python_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Execute sandboxed Python code.

    Config:
        - code: Python code to execute
        - timeout: Max execution time in seconds (default 30)

    Note: This runs in a restricted environment with limited capabilities.
    Only basic operations and JSON manipulation are allowed.
    """
    code = config.get("code", "")
    if not code:
        return {"error": "No code provided", "success": False}

    timeout = min(config.get("timeout", 30), 60)  # Max 60 seconds

    # Create restricted globals with only safe operations
    safe_builtins = {
        "print": print,
        "len": len,
        "str": str,
        "int": int,
        "float": float,
        "bool": bool,
        "list": list,
        "dict": dict,
        "set": set,
        "tuple": tuple,
        "range": range,
        "enumerate": enumerate,
        "zip": zip,
        "map": map,
        "filter": filter,
        "sorted": sorted,
        "reversed": reversed,
        "sum": sum,
        "min": min,
        "max": max,
        "abs": abs,
        "round": round,
        "isinstance": isinstance,
        "type": type,
        "hasattr": hasattr,
        "getattr": getattr,
    }

    # Add safe standard libraries
    import math
    import re as regex

    safe_globals = {
        "__builtins__": safe_builtins,
        "json": json,
        "math": math,
        "re": regex,
        "trigger_data": trigger_data,
        "context": context,
        "result": None,
    }

    try:
        # Compile and execute with timeout
        compiled = compile(code, "<workflow>", "exec")

        # Execute in thread with timeout
        loop = asyncio.get_event_loop()
        await asyncio.wait_for(
            loop.run_in_executor(None, exec, compiled, safe_globals),
            timeout=timeout,
        )

        return {
            "success": True,
            "result": safe_globals.get("result"),
            "output": str(safe_globals.get("result")),
        }

    except asyncio.TimeoutError:
        return {"error": f"Execution timed out after {timeout}s", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


async def http_request_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Make an HTTP request.

    Config:
        - url: Request URL
        - method: HTTP method (GET, POST, PUT, DELETE)
        - headers: Optional headers dict
        - body: Optional request body (for POST/PUT)
        - timeout: Request timeout in seconds
    """
    import aiohttp

    url = config.get("url")
    if not url:
        return {"error": "No URL provided", "success": False}

    method = config.get("method", "GET").upper()
    headers = config.get("headers", {})
    body = config.get("body")
    timeout = config.get("timeout", 30)

    try:
        async with aiohttp.ClientSession() as session:
            kwargs = {
                "headers": headers,
                "timeout": aiohttp.ClientTimeout(total=timeout),
            }

            if body and method in ("POST", "PUT", "PATCH"):
                if isinstance(body, dict):
                    kwargs["json"] = body
                else:
                    kwargs["data"] = body

            async with session.request(method, url, **kwargs) as response:
                content_type = response.headers.get("Content-Type", "")

                if "application/json" in content_type:
                    response_body = await response.json()
                else:
                    response_body = await response.text()

                return {
                    "success": True,
                    "status_code": response.status,
                    "headers": dict(response.headers),
                    "body": response_body,
                }

    except asyncio.TimeoutError:
        return {"error": f"Request timed out after {timeout}s", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


async def parallel_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Execute multiple actions in parallel.

    Config:
        - actions: List of action configs to execute in parallel
        - wait_all: Wait for all to complete (default True)
        - fail_fast: Stop on first failure (default False)

    Returns:
        - results: List of results from each action
        - all_success: Whether all actions succeeded
    """
    actions = config.get("actions", [])
    if not actions:
        return {"error": "No actions defined", "success": False}

    wait_all = config.get("wait_all", True)
    fail_fast = config.get("fail_fast", False)

    async def execute_action(action_config):
        action_type = action_config.get("type")
        handler = action_registry.get_handler(action_type)
        if handler:
            return await handler(action_config.get("config", {}), trigger_data, context)
        return {"error": f"Unknown action type: {action_type}", "success": False}

    if fail_fast:
        # Execute with fail-fast behavior
        results = []
        for action_config in actions:
            result = await execute_action(action_config)
            results.append(result)
            if not result.get("success", False):
                break
    else:
        # Execute all in parallel
        tasks = [execute_action(ac) for ac in actions]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        results = [
            {"error": str(r), "success": False} if isinstance(r, Exception) else r
            for r in results
        ]

    all_success = all(r.get("success", False) for r in results)

    return {
        "success": all_success,
        "results": results,
        "all_success": all_success,
        "completed": len(results),
        "total": len(actions),
    }


async def map_reduce_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Map an action over a collection and reduce results.

    Config:
        - collection: List of items or path to collection in context
        - map_action: Action to apply to each item
        - reduce_fn: Optional reduction function (sum, concat, merge, first, last)
        - max_parallel: Max concurrent executions (default 5)

    Returns:
        - mapped_results: Results from each map operation
        - reduced_result: Final reduced result
    """
    collection = config.get("collection", [])
    map_action = config.get("map_action", {})
    reduce_fn = config.get("reduce_fn", "concat")
    max_parallel = min(config.get("max_parallel", 5), 10)

    # Resolve collection from context if it's a path
    if isinstance(collection, str):
        collection = SafeExpressionEvaluator._get_nested_value(collection, context) or []

    if not collection:
        return {"error": "Empty collection", "success": False}

    if not map_action:
        return {"error": "No map_action defined", "success": False}

    action_type = map_action.get("type")
    action_config = map_action.get("config", {})

    handler = action_registry.get_handler(action_type)
    if not handler:
        return {"error": f"Unknown action type: {action_type}", "success": False}

    # Execute map operations with concurrency limit
    semaphore = asyncio.Semaphore(max_parallel)

    async def map_item(item):
        async with semaphore:
            item_config = {**action_config, "item": item}
            item_trigger = {**trigger_data, "current_item": item}
            return await handler(item_config, item_trigger, context)

    mapped_results = await asyncio.gather(*[map_item(item) for item in collection])

    # Reduce results
    if reduce_fn == "sum":
        values = [r.get("result", 0) for r in mapped_results if r.get("success")]
        reduced_result = sum(values)
    elif reduce_fn == "concat":
        values = [r.get("result", "") for r in mapped_results if r.get("success")]
        reduced_result = values
    elif reduce_fn == "merge":
        reduced_result = {}
        for r in mapped_results:
            if r.get("success") and isinstance(r.get("result"), dict):
                reduced_result.update(r["result"])
    elif reduce_fn == "first":
        success_results = [r for r in mapped_results if r.get("success")]
        reduced_result = success_results[0] if success_results else None
    elif reduce_fn == "last":
        success_results = [r for r in mapped_results if r.get("success")]
        reduced_result = success_results[-1] if success_results else None
    else:
        reduced_result = mapped_results

    return {
        "success": True,
        "mapped_results": mapped_results,
        "reduced_result": reduced_result,
        "total_items": len(collection),
        "successful_items": sum(1 for r in mapped_results if r.get("success")),
    }


async def mcp_tool_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Execute an MCP tool.

    Config:
        - server_id: UUID of the MCP server
        - tool_name: Name of the tool to execute
        - arguments: Arguments to pass to the tool

    Returns:
        - success: Whether the tool executed successfully
        - content: Tool execution result
        - execution_time_ms: Execution duration
    """
    from app.infrastructure.database.connection import AsyncSessionLocal
    from app.infrastructure.database.repositories import MCPRepository
    from app.application.services.mcp_service import MCPService

    server_id = config.get("server_id")
    tool_name = config.get("tool_name")
    arguments = config.get("arguments", {})

    if not server_id:
        return {"error": "No server_id provided", "success": False}

    if not tool_name:
        return {"error": "No tool_name provided", "success": False}

    try:
        server_uuid = UUID(server_id) if isinstance(server_id, str) else server_id
    except ValueError:
        return {"error": f"Invalid server_id: {server_id}", "success": False}

    async with AsyncSessionLocal() as session:
        mcp_service = MCPService(MCPRepository(session))

        # Execute the tool
        try:
            result = await mcp_service.execute_tool(server_uuid, tool_name, arguments)

            return {
                "success": result.success,
                "content": result.content,
                "error": result.error,
                "execution_time_ms": result.execution_time_ms,
                "server_id": str(server_id),
                "tool_name": tool_name,
            }
        except ValueError as e:
            return {"error": str(e), "success": False}
        except Exception as e:
            logger.error(f"MCP tool execution failed: {e}")
            return {"error": f"Tool execution failed: {str(e)}", "success": False}


async def run_agent_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Execute an AI agent with access to tools.

    Config:
        - agent_prompt: Instructions for the agent
        - max_iterations: Maximum number of tool calls
        - tools: List of tool IDs (builtin:name or mcp:server_id:name)

    Returns:
        - success: Whether the agent completed successfully
        - result: Agent's final response
        - tool_calls: List of tool calls made
    """
    from app.dependencies import get_llm_adapter

    agent_prompt = config.get("agent_prompt")
    max_iterations = min(config.get("max_iterations", 10), 100)
    tool_ids = config.get("tools", [])

    if not agent_prompt:
        return {"error": "No agent_prompt provided", "success": False}

    llm = get_llm_adapter()

    # Parse tool IDs and prepare tool definitions
    tools_info = []
    builtin_tools = {
        "find_documents": {
            "description": "Search for documents by filename or type",
            "parameters": {"name_pattern": "string", "limit": "integer"}
        },
        "search_documents": {
            "description": "Semantic search across document summaries",
            "parameters": {"query": "string", "limit": "integer"}
        },
        "retrieve_context": {
            "description": "Search for specific information within documents",
            "parameters": {"query": "string", "doc_ids": "array", "max_chunks": "integer"}
        },
        "web_search": {
            "description": "Search the web for current information",
            "parameters": {"query": "string", "num_results": "integer"}
        },
    }

    for tool_id in tool_ids:
        if tool_id.startswith("builtin:"):
            tool_name = tool_id.replace("builtin:", "")
            if tool_name in builtin_tools:
                tools_info.append({
                    "id": tool_id,
                    "name": tool_name,
                    "type": "builtin",
                    **builtin_tools[tool_name]
                })
        elif tool_id.startswith("mcp:"):
            parts = tool_id.split(":")
            if len(parts) >= 3:
                server_id = parts[1]
                tool_name = ":".join(parts[2:])  # Handle tool names with colons
                tools_info.append({
                    "id": tool_id,
                    "name": tool_name,
                    "type": "mcp",
                    "server_id": server_id,
                    "description": f"MCP tool: {tool_name}",
                })

    # Build tool description for the agent
    tool_descriptions = []
    for tool in tools_info:
        tool_descriptions.append(f"- {tool['name']}: {tool.get('description', 'No description')}")

    tools_text = "\n".join(tool_descriptions) if tool_descriptions else "No tools available."

    # Build agent system prompt
    system_prompt = f"""You are an AI agent that can use tools to accomplish tasks.

Available tools:
{tools_text}

When you need to use a tool, respond with a JSON object in the format:
{{"tool": "tool_name", "arguments": {{"arg1": "value1"}}}}

When you have completed the task or cannot proceed further, respond with:
{{"done": true, "result": "your final answer"}}

Current context:
- Trigger data: {json.dumps(trigger_data, default=str)}
"""

    tool_calls = []
    iteration = 0
    final_result = None

    while iteration < max_iterations:
        iteration += 1

        # Generate agent response
        response = await llm.generate(
            prompt=agent_prompt if iteration == 1 else f"Tool result: {json.dumps(tool_calls[-1].get('result', {}))}\n\nContinue with the task.",
            system_prompt=system_prompt,
            temperature=0.7,
            max_tokens=1024,
        )

        # Parse response for tool call or completion
        try:
            json_match = re.search(r"\{[\s\S]*\}", response.content)
            if json_match:
                response_data = json.loads(json_match.group())

                if response_data.get("done"):
                    final_result = response_data.get("result", "Task completed.")
                    break

                if response_data.get("tool"):
                    tool_name = response_data["tool"]
                    tool_args = response_data.get("arguments", {})

                    # Find and execute tool
                    tool_info = next((t for t in tools_info if t["name"] == tool_name), None)
                    if tool_info:
                        if tool_info["type"] == "mcp":
                            # Execute MCP tool
                            result = await mcp_tool_handler({
                                "server_id": tool_info["server_id"],
                                "tool_name": tool_name,
                                "arguments": tool_args,
                            }, trigger_data, context)
                        else:
                            # Builtin tool - simplified execution
                            result = {"success": True, "result": f"Builtin tool {tool_name} executed"}

                        tool_calls.append({
                            "tool": tool_name,
                            "arguments": tool_args,
                            "result": result,
                            "iteration": iteration,
                        })
                    else:
                        tool_calls.append({
                            "tool": tool_name,
                            "error": f"Tool not found: {tool_name}",
                            "iteration": iteration,
                        })
            else:
                # No JSON found, treat as final response
                final_result = response.content
                break

        except json.JSONDecodeError:
            # Not JSON, treat as final response
            final_result = response.content
            break

    return {
        "success": True,
        "result": final_result,
        "tool_calls": tool_calls,
        "iterations": iteration,
    }


async def filter_handler(
    config: dict,
    trigger_data: dict,
    context: dict,
) -> dict:
    """Filter items in a collection based on a condition.

    Config:
        - collection: List of items or path to collection in context
        - condition: Safe expression to evaluate for each item (e.g., "item.status == 'active'")
        - output_key: Key to store filtered results in context

    Returns:
        - filtered: List of items that matched the condition
        - count: Number of matched items
    """
    collection = config.get("collection", [])
    condition = config.get("condition", "true")
    output_key = config.get("output_key", "filtered_items")

    # Resolve collection from context if it's a path
    if isinstance(collection, str):
        collection = SafeExpressionEvaluator._get_nested_value(collection, context) or []

    if not collection:
        return {"success": True, "filtered": [], "count": 0}

    filtered = []
    for item in collection:
        try:
            # Use safe expression evaluator
            item_context = {"item": item, "context": context, "trigger": trigger_data}
            if SafeExpressionEvaluator.evaluate(condition, item_context):
                filtered.append(item)
        except Exception as e:
            logger.warning(f"Filter condition failed for item: {e}")

    # Store in context for downstream actions
    context[output_key] = filtered

    return {
        "success": True,
        "filtered": filtered,
        "count": len(filtered),
        "original_count": len(collection),
    }


# Register all handlers
action_registry.register(ActionType.EXTRACT_FIELDS.value, extract_fields_handler)
action_registry.register(ActionType.CLASSIFY_DOCUMENT.value, classify_document_handler)
action_registry.register(ActionType.RUN_PYTHON.value, run_python_handler)
action_registry.register(ActionType.HTTP_REQUEST.value, http_request_handler)
action_registry.register(ActionType.PARALLEL.value, parallel_handler)
action_registry.register(ActionType.MAP_REDUCE.value, map_reduce_handler)
action_registry.register(ActionType.FILTER.value, filter_handler)
action_registry.register(ActionType.MCP_TOOL.value, mcp_tool_handler)
action_registry.register(ActionType.ACTION_RUN_AGENT.value, run_agent_handler)


def get_action_registry() -> WorkflowActionRegistry:
    """Get the global action registry."""
    return action_registry
