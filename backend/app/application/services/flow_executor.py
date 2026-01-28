"""Flow executor for visual workflow execution."""
import asyncio
import logging
import operator
import re
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Callable, Optional
from uuid import UUID

from app.domain.entities.automation import ActionType, Automation, AutomationRun

logger = logging.getLogger(__name__)


@dataclass
class FlowNode:
    """Represents a node in the flow execution graph."""
    id: str
    node_type: str
    config: dict = field(default_factory=dict)
    label: str = ""


@dataclass
class FlowEdge:
    """Represents an edge in the flow execution graph."""
    id: str
    source: str
    target: str
    source_handle: Optional[str] = None
    condition: Optional[str] = None


@dataclass
class FlowExecutionContext:
    """Context passed through flow execution."""
    trigger_data: dict = field(default_factory=dict)
    node_results: dict = field(default_factory=dict)  # node_id -> result
    variables: dict = field(default_factory=dict)  # shared variables
    errors: list = field(default_factory=list)


class SafeExpressionEvaluator:
    """
    Safe expression evaluator that only supports a limited set of operations.
    This avoids security risks from arbitrary code execution.
    """

    # Supported comparison operators
    OPERATORS = {
        '==': operator.eq,
        '!=': operator.ne,
        '<': operator.lt,
        '<=': operator.le,
        '>': operator.gt,
        '>=': operator.ge,
        'and': lambda a, b: a and b,
        'or': lambda a, b: a or b,
        'not': lambda a: not a,
        'in': lambda a, b: a in b,
        'contains': lambda a, b: b in a,
    }

    def evaluate(self, expression: str, context: dict) -> bool:
        """
        Evaluate a simple expression safely.

        Supported patterns:
        - trigger.field == "value"
        - results.node_id.field > 10
        - vars.name contains "text"
        - trigger.status in ["active", "pending"]
        """
        expression = expression.strip()

        # Handle simple boolean values
        if expression.lower() == 'true':
            return True
        if expression.lower() == 'false':
            return False

        # Handle 'not' prefix
        if expression.lower().startswith('not '):
            inner = expression[4:].strip()
            return not self.evaluate(inner, context)

        # Handle 'and' / 'or'
        for op in ['and', 'or']:
            parts = self._split_by_operator(expression, f' {op} ')
            if len(parts) == 2:
                left = self.evaluate(parts[0], context)
                right = self.evaluate(parts[1], context)
                return self.OPERATORS[op](left, right)

        # Handle comparison operators
        for op_str, op_func in [
            ('==', operator.eq),
            ('!=', operator.ne),
            ('<=', operator.le),
            ('>=', operator.ge),
            ('<', operator.lt),
            ('>', operator.gt),
            (' in ', lambda a, b: a in b),
            (' contains ', lambda a, b: b in str(a)),
        ]:
            if op_str in expression:
                parts = expression.split(op_str, 1)
                if len(parts) == 2:
                    left = self._get_value(parts[0].strip(), context)
                    right = self._get_value(parts[1].strip(), context)
                    try:
                        return op_func(left, right)
                    except (TypeError, ValueError):
                        return False

        # Handle single value (truthiness check)
        value = self._get_value(expression, context)
        return bool(value)

    def _split_by_operator(self, expr: str, op: str) -> list:
        """Split expression by operator, respecting parentheses."""
        # Simple split for now - could be enhanced for nested expressions
        if op in expr:
            return expr.split(op, 1)
        return [expr]

    def _get_value(self, expr: str, context: dict) -> Any:
        """Get a value from the expression - either a literal or path reference."""
        expr = expr.strip()

        # Handle string literals
        if (expr.startswith('"') and expr.endswith('"')) or \
           (expr.startswith("'") and expr.endswith("'")):
            return expr[1:-1]

        # Handle numeric literals
        try:
            if '.' in expr and expr.replace('.', '').replace('-', '').isdigit():
                return float(expr)
            if expr.replace('-', '').isdigit():
                return int(expr)
        except ValueError:
            pass

        # Handle boolean literals
        if expr.lower() == 'true':
            return True
        if expr.lower() == 'false':
            return False
        if expr.lower() == 'none' or expr.lower() == 'null':
            return None

        # Handle list literals [a, b, c]
        if expr.startswith('[') and expr.endswith(']'):
            inner = expr[1:-1]
            items = [self._get_value(item.strip(), context) for item in inner.split(',')]
            return items

        # Handle path reference (e.g., trigger.field.subfield)
        return self._resolve_path(expr, context)

    def _resolve_path(self, path: str, context: dict) -> Any:
        """Resolve a dot-notation path in the context."""
        parts = path.split('.')
        current = context

        for part in parts:
            if isinstance(current, dict):
                current = current.get(part)
            elif isinstance(current, list) and part.isdigit():
                idx = int(part)
                current = current[idx] if idx < len(current) else None
            elif hasattr(current, part):
                current = getattr(current, part)
            else:
                return None

            if current is None:
                return None

        return current


class FlowExecutor:
    """Executes visual workflow flows using topological sorting."""

    def __init__(self):
        self._action_handlers: dict[str, Callable] = {}
        self._expression_evaluator = SafeExpressionEvaluator()

    def register_handler(self, action_type: str, handler: Callable) -> None:
        """Register an async handler for an action type."""
        self._action_handlers[action_type] = handler

    async def execute(
        self,
        automation: Automation,
        trigger_data: dict,
    ) -> list[dict]:
        """Execute a flow-based automation.

        Args:
            automation: Automation with flow_definition
            trigger_data: Data from the trigger event

        Returns:
            List of action results
        """
        flow_def = automation.flow_definition
        if not flow_def:
            # Fall back to linear execution for legacy automations
            return await self._execute_linear(automation, trigger_data)

        # Parse flow definition
        nodes = self._parse_nodes(flow_def.get("nodes", []))
        edges = self._parse_edges(flow_def.get("edges", []))

        # Build execution graph
        execution_order = self._topological_sort(nodes, edges)

        # Create execution context
        context = FlowExecutionContext(trigger_data=trigger_data)

        # Execute nodes in order
        results = []
        for node_id in execution_order:
            node = nodes.get(node_id)
            if not node:
                continue

            # Skip trigger nodes (they don't execute)
            if node.node_type.startswith("trigger_"):
                context.node_results[node_id] = trigger_data
                continue

            # Check if node should execute (condition evaluation)
            if not self._should_execute(node, edges, context):
                logger.debug(f"Skipping node {node_id} due to condition")
                continue

            # Execute the node
            try:
                result = await self._execute_node(node, context)
                context.node_results[node_id] = result
                results.append({
                    "node_id": node_id,
                    "node_type": node.node_type,
                    "label": node.label,
                    "result": result,
                    "status": "success",
                })
            except Exception as e:
                logger.error(f"Node {node_id} execution failed: {e}")
                context.errors.append({
                    "node_id": node_id,
                    "error": str(e),
                })
                results.append({
                    "node_id": node_id,
                    "node_type": node.node_type,
                    "label": node.label,
                    "error": str(e),
                    "status": "error",
                })

        return results

    async def _execute_linear(
        self,
        automation: Automation,
        trigger_data: dict,
    ) -> list[dict]:
        """Execute automation actions linearly (legacy mode)."""
        results = []
        for action in automation.actions:
            handler = self._action_handlers.get(action.type.value)
            if handler:
                try:
                    result = await handler(action.config, trigger_data)
                    results.append({
                        "action": action.type.value,
                        "result": result,
                        "status": "success",
                    })
                except Exception as e:
                    results.append({
                        "action": action.type.value,
                        "error": str(e),
                        "status": "error",
                    })
            else:
                results.append({
                    "action": action.type.value,
                    "error": "No handler registered",
                    "status": "skipped",
                })
        return results

    def _parse_nodes(self, nodes_data: list) -> dict[str, FlowNode]:
        """Parse node data into FlowNode objects."""
        nodes = {}
        for node in nodes_data:
            node_id = node.get("id")
            if not node_id:
                continue

            data = node.get("data", {})
            nodes[node_id] = FlowNode(
                id=node_id,
                node_type=data.get("nodeType") or node.get("type", ""),
                config=data.get("config", {}),
                label=data.get("label", ""),
            )
        return nodes

    def _parse_edges(self, edges_data: list) -> list[FlowEdge]:
        """Parse edge data into FlowEdge objects."""
        edges = []
        for edge in edges_data:
            edge_id = edge.get("id")
            source = edge.get("source")
            target = edge.get("target")
            if not (edge_id and source and target):
                continue

            edges.append(FlowEdge(
                id=edge_id,
                source=source,
                target=target,
                source_handle=edge.get("sourceHandle"),
                condition=edge.get("data", {}).get("condition"),
            ))
        return edges

    def _topological_sort(
        self,
        nodes: dict[str, FlowNode],
        edges: list[FlowEdge],
    ) -> list[str]:
        """Sort nodes topologically for execution order."""
        graph = defaultdict(list)
        in_degree = defaultdict(int)

        for node_id in nodes:
            in_degree[node_id] = 0

        for edge in edges:
            graph[edge.source].append(edge.target)
            in_degree[edge.target] += 1

        queue = [node_id for node_id in nodes if in_degree[node_id] == 0]
        result = []

        while queue:
            node_id = queue.pop(0)
            result.append(node_id)

            for neighbor in graph[node_id]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        if len(result) != len(nodes):
            logger.warning("Flow contains a cycle, some nodes may not execute")

        return result

    def _should_execute(
        self,
        node: FlowNode,
        edges: list[FlowEdge],
        context: FlowExecutionContext,
    ) -> bool:
        """Check if a node should execute based on incoming edge conditions."""
        incoming = [e for e in edges if e.target == node.id]

        if not incoming:
            return True

        for edge in incoming:
            if edge.source_handle:
                source_result = context.node_results.get(edge.source)
                if isinstance(source_result, dict):
                    condition_result = source_result.get("condition_result")
                    if edge.source_handle == "true" and condition_result:
                        return True
                    if edge.source_handle == "false" and not condition_result:
                        return True
                else:
                    return True
            else:
                if edge.source in context.node_results:
                    return True

        return False

    async def _execute_node(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute a single node."""
        node_type = node.node_type

        # Handle control flow nodes
        if node_type == "condition":
            return await self._execute_condition(node, context)
        elif node_type == "delay":
            return await self._execute_delay(node, context)
        elif node_type == "loop":
            return await self._execute_loop(node, context)
        elif node_type == "transform":
            return await self._execute_transform(node, context)

        # Handle MCP tool
        if node_type == "mcp_tool":
            return await self._execute_mcp_tool(node, context)

        # Handle action nodes
        handler = self._action_handlers.get(node_type)
        if handler:
            exec_data = {
                **context.trigger_data,
                "node_results": context.node_results,
                "variables": context.variables,
            }
            return await handler(node.config, exec_data)

        logger.warning(f"No handler for node type: {node_type}")
        return {"status": "skipped", "reason": "No handler registered"}

    async def _execute_condition(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute a condition node using safe expression evaluation."""
        expression = node.config.get("expression", "")

        if not expression:
            return {"condition_result": False, "error": "No expression"}

        try:
            eval_context = {
                "trigger": context.trigger_data,
                "results": context.node_results,
                "vars": context.variables,
            }
            result = self._expression_evaluator.evaluate(expression, eval_context)
            return {"condition_result": result, "expression": expression}
        except Exception as e:
            logger.error(f"Condition evaluation failed: {e}")
            return {"condition_result": False, "error": str(e)}

    async def _execute_delay(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute a delay node."""
        duration = node.config.get("duration_seconds", 0)
        await asyncio.sleep(duration)
        return {"delayed_seconds": duration}

    async def _execute_loop(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute a loop node."""
        collection_path = node.config.get("collection_path", "")
        item_var = node.config.get("item_variable", "item")
        max_iterations = node.config.get("max_iterations", 100)

        collection = self._expression_evaluator._resolve_path(
            collection_path,
            {
                "trigger": context.trigger_data,
                "results": context.node_results,
            },
        )

        if not isinstance(collection, (list, tuple)):
            return {"error": f"Collection not found at {collection_path}"}

        results = []
        for i, item in enumerate(collection[:max_iterations]):
            context.variables[item_var] = item
            context.variables["loop_index"] = i
            results.append({"index": i, "item": item})

        return {"iterations": len(results), "results": results}

    async def _execute_transform(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute a transform/map node."""
        mappings = node.config.get("mappings", [])
        result = {}

        eval_context = {
            "trigger": context.trigger_data,
            "results": context.node_results,
            "vars": context.variables,
        }

        for mapping in mappings:
            source = mapping.get("source", "")
            target = mapping.get("target", "")

            value = self._expression_evaluator._resolve_path(source, eval_context)
            result[target] = value
            context.variables[target] = value

        return result

    async def _execute_mcp_tool(
        self,
        node: FlowNode,
        context: FlowExecutionContext,
    ) -> dict:
        """Execute an MCP tool node."""
        from app.application.services.workflow_actions import mcp_tool_handler

        server_id = node.config.get("server_id")
        tool_name = node.config.get("tool_name")
        arguments = node.config.get("arguments", {})

        if not server_id or not tool_name:
            return {"error": "MCP server_id and tool_name required", "success": False}

        # Execute the MCP tool using the workflow action handler
        exec_context = {
            **context.trigger_data,
            "node_results": context.node_results,
            "variables": context.variables,
        }

        result = await mcp_tool_handler(
            config={
                "server_id": server_id,
                "tool_name": tool_name,
                "arguments": arguments,
            },
            trigger_data=context.trigger_data,
            context=exec_context,
        )

        return result


_flow_executor: Optional[FlowExecutor] = None


def get_flow_executor() -> FlowExecutor:
    """Get or create the flow executor singleton."""
    global _flow_executor
    if _flow_executor is None:
        _flow_executor = FlowExecutor()
    return _flow_executor
