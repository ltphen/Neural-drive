/**
 * Zustand store for visual workflow builder state management
 */
import { create } from 'zustand';
import { produce } from 'immer';
import {
  applyNodeChanges,
  applyEdgeChanges,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type XYPosition,
} from 'reactflow';
import type {
  FlowState,
  FlowNode,
  FlowEdge,
  FlowNodeData,
  FlowNodeType,
  BackendFlowPayload,
  BackendAutomation,
  FlowDefinition,
  NodeConfig,
  NodeDefinition,
} from '@/types/flow';
import { getNodeCategory } from '@/types/flow';

// Lazy import to avoid circular dependency
let _nodeDefinitions: Record<FlowNodeType, NodeDefinition> | null = null;
const getNodeDefinitions = (): Record<FlowNodeType, NodeDefinition> => {
  if (!_nodeDefinitions) {
    // Dynamic import at runtime
    const { nodeDefinitions } = require('@/components/workflow/nodes');
    _nodeDefinitions = nodeDefinitions;
  }
  return _nodeDefinitions!;
};

// Generate unique IDs
const generateId = () => `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
const generateEdgeId = () => `edge_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

// Initial state
const initialState = {
  nodes: [] as FlowNode[],
  edges: [] as FlowEdge[],
  name: 'New Workflow',
  description: '',
  automationId: null as string | null,
  selectedNodeId: null as string | null,
  isPanelOpen: false,
  isDirty: false,
  validationErrors: [] as string[],
};

export const useFlowStore = create<FlowState>((set, get) => ({
  ...initialState,

  setName: (name: string) =>
    set(
      produce((state: FlowState) => {
        state.name = name;
        state.isDirty = true;
      })
    ),

  setDescription: (description: string) =>
    set(
      produce((state: FlowState) => {
        state.description = description;
        state.isDirty = true;
      })
    ),

  addNode: (type: FlowNodeType, position: XYPosition) => {
    const id = generateId();
    const nodeDefinitions = getNodeDefinitions();
    const definition = nodeDefinitions[type];

    if (!definition) {
      console.error(`Unknown node type: ${type}`);
      return id;
    }

    const newNode: FlowNode = {
      id,
      // Use specific node type so ReactFlow uses the specialized component
      // (e.g., 'action_run_agent' -> RunAgentNode, 'mcp_tool' -> MCPToolNode)
      type: type,
      position,
      data: {
        label: definition.label,
        nodeType: type,
        config: { ...definition.defaultConfig },
        description: definition.description,
        isValid: true,
        validationErrors: [],
      },
    };

    set(
      produce((state: FlowState) => {
        state.nodes.push(newNode);
        state.selectedNodeId = id;
        state.isPanelOpen = true;
        state.isDirty = true;
      })
    );

    return id;
  },

  updateNode: (id: string, data: Partial<FlowNodeData>) =>
    set(
      produce((state: FlowState) => {
        const nodeIndex = state.nodes.findIndex((n) => n.id === id);
        if (nodeIndex !== -1) {
          state.nodes[nodeIndex].data = {
            ...state.nodes[nodeIndex].data,
            ...data,
          };
          state.isDirty = true;
        }
      })
    ),

  updateNodePosition: (id: string, position: XYPosition) =>
    set(
      produce((state: FlowState) => {
        const nodeIndex = state.nodes.findIndex((n) => n.id === id);
        if (nodeIndex !== -1) {
          state.nodes[nodeIndex].position = position;
        }
      })
    ),

  deleteNode: (id: string) =>
    set(
      produce((state: FlowState) => {
        state.nodes = state.nodes.filter((n) => n.id !== id);
        state.edges = state.edges.filter(
          (e) => e.source !== id && e.target !== id
        );
        if (state.selectedNodeId === id) {
          state.selectedNodeId = null;
          state.isPanelOpen = false;
        }
        state.isDirty = true;
      })
    ),

  selectNode: (id: string | null) =>
    set(
      produce((state: FlowState) => {
        state.selectedNodeId = id;
        state.isPanelOpen = id !== null;
      })
    ),

  addEdge: (connection: Connection) => {
    if (!connection.source || !connection.target) return;

    const newEdge: FlowEdge = {
      id: generateEdgeId(),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? undefined,
      targetHandle: connection.targetHandle ?? undefined,
    };

    set(
      produce((state: FlowState) => {
        // Check for duplicates
        const exists = state.edges.some(
          (e) =>
            e.source === newEdge.source &&
            e.target === newEdge.target &&
            e.sourceHandle === newEdge.sourceHandle
        );
        if (!exists) {
          state.edges.push(newEdge);
          state.isDirty = true;
        }
      })
    );
  },

  deleteEdge: (id: string) =>
    set(
      produce((state: FlowState) => {
        state.edges = state.edges.filter((e) => e.id !== id);
        state.isDirty = true;
      })
    ),

  onNodesChange: (changes: unknown[]) =>
    set(
      produce((state: FlowState) => {
        state.nodes = applyNodeChanges(
          changes as NodeChange[],
          state.nodes
        );
      })
    ),

  onEdgesChange: (changes: unknown[]) =>
    set(
      produce((state: FlowState) => {
        state.edges = applyEdgeChanges(
          changes as EdgeChange[],
          state.edges
        );
      })
    ),

  onConnect: (connection: Connection) => {
    get().addEdge(connection);
  },

  validate: () => {
    const { nodes, edges } = get();
    const errors: string[] = [];

    // Check for at least one trigger
    const triggerNodes = nodes.filter((n) =>
      n.data.nodeType.startsWith('trigger_')
    );
    if (triggerNodes.length === 0) {
      errors.push('Workflow must have at least one trigger node');
    }
    if (triggerNodes.length > 1) {
      errors.push('Workflow can only have one trigger node');
    }

    // Check for at least one action
    const actionNodes = nodes.filter(
      (n) =>
        n.data.nodeType.startsWith('action_') ||
        n.data.nodeType === 'mcp_tool'
    );
    if (actionNodes.length === 0) {
      errors.push('Workflow must have at least one action node');
    }

    // Check that trigger has outgoing connections
    if (triggerNodes.length === 1) {
      const triggerId = triggerNodes[0].id;
      const hasOutgoing = edges.some((e) => e.source === triggerId);
      if (!hasOutgoing) {
        errors.push('Trigger node must be connected to at least one action');
      }
    }

    // Check for orphan nodes (except trigger)
    for (const node of nodes) {
      if (node.data.nodeType.startsWith('trigger_')) continue;

      const hasIncoming = edges.some((e) => e.target === node.id);
      if (!hasIncoming) {
        errors.push(`Node "${node.data.label}" is not connected to the workflow`);
      }
    }

    // Check for cycles (simple check)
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
        errors.push('Workflow contains a cycle, which is not allowed');
        break;
      }
    }

    set({ validationErrors: errors });
    return errors.length === 0;
  },

  serializeForBackend: (): BackendFlowPayload => {
    const { nodes, edges, name, description } = get();

    // Find trigger node
    const triggerNode = nodes.find((n) =>
      n.data.nodeType.startsWith('trigger_')
    );

    if (!triggerNode) {
      throw new Error('No trigger node found');
    }

    // Build dependency graph
    const getDependencies = (nodeId: string): string[] => {
      return edges
        .filter((e) => e.target === nodeId)
        .map((e) => e.source);
    };

    // Get condition if connected through condition node
    const getCondition = (
      nodeId: string
    ): { expression: string; source_node: string } | undefined => {
      const incomingEdges = edges.filter((e) => e.target === nodeId);

      for (const edge of incomingEdges) {
        const sourceNode = nodes.find((n) => n.id === edge.source);
        if (sourceNode?.data.nodeType === 'condition') {
          const config = sourceNode.data.config as { expression?: string };
          return {
            expression: config.expression || '',
            source_node: sourceNode.id,
          };
        }
      }
      return undefined;
    };

    // Serialize actions (non-trigger nodes)
    const actions = nodes
      .filter((n) => !n.data.nodeType.startsWith('trigger_'))
      .map((node) => ({
        type: node.data.nodeType,
        config: node.data.config as Record<string, unknown>,
        node_id: node.id,
        dependencies: getDependencies(node.id),
        condition: getCondition(node.id),
      }));

    // Serialize flow definition for UI restoration
    const flowDefinition: FlowDefinition = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.data.nodeType,
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        label: e.label,
        data: e.data,
      })),
      version: '1.0',
    };

    return {
      name,
      description: description || undefined,
      trigger: {
        type: triggerNode.data.nodeType.replace('trigger_', ''),
        config: triggerNode.data.config as Record<string, unknown>,
      },
      actions,
      flow_definition: flowDefinition,
    };
  },

  loadFromBackend: (
    automation: BackendAutomation,
    flowDefinition?: FlowDefinition
  ) => {
    // If we have flow_definition, use it directly
    if (flowDefinition || automation.flow_definition) {
      const fd = flowDefinition || automation.flow_definition!;

      set(
        produce((state: FlowState) => {
          state.nodes = fd.nodes.map((n) => ({
            id: n.id,
            // Use the specific node type for specialized components
            type: n.type,
            position: n.position,
            data: n.data,
          }));
          state.edges = fd.edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            sourceHandle: e.sourceHandle,
            targetHandle: e.targetHandle,
            label: e.label,
            data: e.data,
          }));
          state.name = automation.name;
          state.description = automation.description || '';
          state.automationId = automation.id;
          state.isDirty = false;
          state.selectedNodeId = null;
          state.isPanelOpen = false;
        })
      );
      return;
    }

    // Fallback: reconstruct from trigger/actions (legacy format)
    const nodes: FlowNode[] = [];
    const edges: FlowEdge[] = [];
    const nodeDefinitions = getNodeDefinitions();

    // Create trigger node
    const triggerType = `trigger_${automation.trigger_type}` as FlowNodeType;
    const triggerDef = nodeDefinitions[triggerType];
    const triggerId = generateId();

    nodes.push({
      id: triggerId,
      // Use specific trigger type for specialized component
      type: triggerType,
      position: { x: 250, y: 50 },
      data: {
        label: triggerDef?.label || automation.trigger_type,
        nodeType: triggerType,
        config: automation.trigger_config as NodeConfig,
        isValid: true,
        validationErrors: [],
      },
    });

    // Create action nodes
    let yPos = 150;
    let prevNodeId = triggerId;

    for (const action of automation.actions) {
      const actionType = action.type as FlowNodeType;
      const actionDef = nodeDefinitions[actionType];
      const actionId = action.node_id || generateId();

      nodes.push({
        id: actionId,
        // Use specific action type for specialized component
        type: actionType,
        position: { x: 250, y: yPos },
        data: {
          label: actionDef?.label || action.type,
          nodeType: actionType,
          config: action.config as NodeConfig,
          isValid: true,
          validationErrors: [],
        },
      });

      // Connect to previous node
      if (action.dependencies && action.dependencies.length > 0) {
        for (const dep of action.dependencies) {
          edges.push({
            id: generateEdgeId(),
            source: dep,
            target: actionId,
          });
        }
      } else {
        edges.push({
          id: generateEdgeId(),
          source: prevNodeId,
          target: actionId,
        });
      }

      prevNodeId = actionId;
      yPos += 100;
    }

    set(
      produce((state: FlowState) => {
        state.nodes = nodes;
        state.edges = edges;
        state.name = automation.name;
        state.description = automation.description || '';
        state.automationId = automation.id;
        state.isDirty = false;
        state.selectedNodeId = null;
        state.isPanelOpen = false;
      })
    );
  },

  reset: () => set({ ...initialState }),
}));

// Selectors
export const selectSelectedNode = (state: FlowState): FlowNode | null => {
  if (!state.selectedNodeId) return null;
  return state.nodes.find((n) => n.id === state.selectedNodeId) || null;
};

export const selectTriggerNode = (state: FlowState): FlowNode | null => {
  return (
    state.nodes.find((n) => n.data.nodeType.startsWith('trigger_')) || null
  );
};

export const selectActionNodes = (state: FlowState): FlowNode[] => {
  return state.nodes.filter(
    (n) =>
      n.data.nodeType.startsWith('action_') || n.data.nodeType === 'mcp_tool'
  );
};

export const selectControlNodes = (state: FlowState): FlowNode[] => {
  return state.nodes.filter((n) =>
    ['condition', 'delay', 'loop', 'transform'].includes(n.data.nodeType)
  );
};
