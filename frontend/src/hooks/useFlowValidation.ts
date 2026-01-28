/**
 * Hook for validating workflow flows
 */
import { useCallback } from 'react';
import { useFlowStore } from '@/stores/flowStore';
import { nodeDefinitions } from '@/components/workflow/nodes';
import type { ValidationResult, ValidationError, FlowNode, FlowEdge } from '@/types/flow';

export function useFlowValidation() {
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const updateNode = useFlowStore((state) => state.updateNode);

  const validateFlow = useCallback((): ValidationResult => {
    const errors: ValidationError[] = [];

    // 1. Check for at least one trigger
    const triggerNodes = nodes.filter((n) =>
      n.data.nodeType.startsWith('trigger_')
    );

    if (triggerNodes.length === 0) {
      errors.push({
        message: 'Workflow must have at least one trigger node',
        severity: 'error',
      });
    }

    if (triggerNodes.length > 1) {
      errors.push({
        message: 'Workflow can only have one trigger node',
        severity: 'error',
      });
      triggerNodes.slice(1).forEach((node) => {
        errors.push({
          nodeId: node.id,
          message: 'Extra trigger node - remove this or the other trigger',
          severity: 'error',
        });
      });
    }

    // 2. Check for at least one action
    const actionNodes = nodes.filter(
      (n) =>
        n.data.nodeType.startsWith('action_') ||
        n.data.nodeType === 'mcp_tool'
    );

    if (actionNodes.length === 0) {
      errors.push({
        message: 'Workflow must have at least one action node',
        severity: 'error',
      });
    }

    // 3. Validate trigger has outgoing connections
    if (triggerNodes.length === 1) {
      const triggerId = triggerNodes[0].id;
      const hasOutgoing = edges.some((e) => e.source === triggerId);
      if (!hasOutgoing) {
        errors.push({
          nodeId: triggerId,
          message: 'Trigger must be connected to at least one action',
          severity: 'error',
        });
      }
    }

    // 4. Check for orphan nodes (not connected to the flow)
    for (const node of nodes) {
      if (node.data.nodeType.startsWith('trigger_')) continue;

      const hasIncoming = edges.some((e) => e.target === node.id);
      if (!hasIncoming) {
        errors.push({
          nodeId: node.id,
          message: `"${node.data.label}" is not connected to the workflow`,
          severity: 'error',
        });
      }
    }

    // 5. Validate node configurations
    for (const node of nodes) {
      const definition = nodeDefinitions[node.data.nodeType];
      if (!definition?.configSchema) continue;

      const nodeErrors: string[] = [];

      for (const [field, schema] of Object.entries(definition.configSchema)) {
        const value = (node.data.config as Record<string, unknown>)[field];

        // Required field validation
        if (schema.required && (value === undefined || value === null || value === '')) {
          nodeErrors.push(`${schema.label} is required`);
          errors.push({
            nodeId: node.id,
            field,
            message: `${schema.label} is required`,
            severity: 'error',
          });
        }

        // Number range validation
        if (schema.type === 'number' && typeof value === 'number') {
          if (schema.validation?.min !== undefined && value < schema.validation.min) {
            nodeErrors.push(`${schema.label} must be at least ${schema.validation.min}`);
            errors.push({
              nodeId: node.id,
              field,
              message: `${schema.label} must be at least ${schema.validation.min}`,
              severity: 'error',
            });
          }
          if (schema.validation?.max !== undefined && value > schema.validation.max) {
            nodeErrors.push(`${schema.label} must be at most ${schema.validation.max}`);
            errors.push({
              nodeId: node.id,
              field,
              message: `${schema.label} must be at most ${schema.validation.max}`,
              severity: 'error',
            });
          }
        }

        // Pattern validation
        if (
          schema.type === 'string' &&
          schema.validation?.pattern &&
          typeof value === 'string' &&
          value
        ) {
          const regex = new RegExp(schema.validation.pattern);
          if (!regex.test(value)) {
            nodeErrors.push(`${schema.label} format is invalid`);
            errors.push({
              nodeId: node.id,
              field,
              message: `${schema.label} format is invalid`,
              severity: 'error',
            });
          }
        }
      }

      // Update node with validation status
      updateNode(node.id, {
        isValid: nodeErrors.length === 0,
        validationErrors: nodeErrors,
      });
    }

    // 6. Check for cycles
    const visited = new Set<string>();
    const stack = new Set<string>();

    function hasCycle(nodeId: string): boolean {
      if (stack.has(nodeId)) return true;
      if (visited.has(nodeId)) return false;

      visited.add(nodeId);
      stack.add(nodeId);

      const outgoingEdges = edges.filter((e) => e.source === nodeId);
      for (const edge of outgoingEdges) {
        if (hasCycle(edge.target)) return true;
      }

      stack.delete(nodeId);
      return false;
    }

    for (const node of nodes) {
      if (hasCycle(node.id)) {
        errors.push({
          message: 'Workflow contains a cycle, which is not allowed',
          severity: 'error',
        });
        break;
      }
    }

    // 7. Condition node validation
    const conditionNodes = nodes.filter((n) => n.data.nodeType === 'condition');
    for (const condNode of conditionNodes) {
      const outgoingEdges = edges.filter((e) => e.source === condNode.id);
      const hasTrueBranch = outgoingEdges.some(
        (e) => e.sourceHandle === 'true'
      );
      const hasFalseBranch = outgoingEdges.some(
        (e) => e.sourceHandle === 'false'
      );

      if (!hasTrueBranch && !hasFalseBranch) {
        errors.push({
          nodeId: condNode.id,
          message: 'Condition node should have at least one branch connected',
          severity: 'warning',
        });
      }
    }

    return {
      isValid: errors.filter((e) => e.severity === 'error').length === 0,
      errors,
    };
  }, [nodes, edges, updateNode]);

  const validateNode = useCallback(
    (nodeId: string): ValidationError[] => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) return [];

      const errors: ValidationError[] = [];
      const definition = nodeDefinitions[node.data.nodeType];
      if (!definition?.configSchema) return [];

      for (const [field, schema] of Object.entries(definition.configSchema)) {
        const value = (node.data.config as Record<string, unknown>)[field];

        if (schema.required && (value === undefined || value === null || value === '')) {
          errors.push({
            nodeId,
            field,
            message: `${schema.label} is required`,
            severity: 'error',
          });
        }
      }

      return errors;
    },
    [nodes]
  );

  return {
    validateFlow,
    validateNode,
  };
}

export default useFlowValidation;
