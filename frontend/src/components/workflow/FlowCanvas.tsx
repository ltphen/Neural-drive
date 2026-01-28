'use client';

import { useCallback, useMemo, useRef } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  type NodeTypes,
  type EdgeTypes,
  type ReactFlowInstance,
  type Connection,
  type Node,
  type Edge,
} from 'reactflow';
import 'reactflow/dist/style.css';

import { useFlowStore } from '@/stores/flowStore';
import { TriggerNodes } from './nodes/TriggerNodes';
import { ActionNodes } from './nodes/ActionNodes';
import { ControlNodes } from './nodes/ControlNodes';
import { MCPToolNode } from './nodes/MCPToolNode';
import { BaseNode } from './nodes/BaseNode';
import { ConditionalEdge } from './edges/ConditionalEdge';
import type { FlowNodeType, FlowNode, FlowEdge } from '@/types/flow';
import { getNodeCategory } from '@/types/flow';

// Combine all node types
const nodeTypes: NodeTypes = {
  // Fallback category types (for backwards compatibility)
  trigger: BaseNode,
  action: BaseNode,
  control: BaseNode,
  mcp: MCPToolNode,
  // MCP tool node (specific type)
  mcp_tool: MCPToolNode,
  // Spread all specific node types
  ...Object.fromEntries(
    Object.entries(TriggerNodes).map(([key, Component]) => [key, Component])
  ),
  ...Object.fromEntries(
    Object.entries(ActionNodes).map(([key, Component]) => [key, Component])
  ),
  ...Object.fromEntries(
    Object.entries(ControlNodes).map(([key, Component]) => [key, Component])
  ),
};

const edgeTypes: EdgeTypes = {
  conditional: ConditionalEdge,
};

interface FlowCanvasProps {
  onNodeSelect?: (nodeId: string | null) => void;
}

export function FlowCanvas({ onNodeSelect }: FlowCanvasProps) {
  const reactFlowRef = useRef<ReactFlowInstance | null>(null);

  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const onNodesChange = useFlowStore((state) => state.onNodesChange);
  const onEdgesChange = useFlowStore((state) => state.onEdgesChange);
  const onConnect = useFlowStore((state) => state.onConnect);
  const addNode = useFlowStore((state) => state.addNode);
  const selectNode = useFlowStore((state) => state.selectNode);

  // Handle node selection
  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      selectNode(node.id);
      onNodeSelect?.(node.id);
    },
    [selectNode, onNodeSelect]
  );

  // Handle pane click (deselect)
  const handlePaneClick = useCallback(() => {
    selectNode(null);
    onNodeSelect?.(null);
  }, [selectNode, onNodeSelect]);

  // Handle drop from palette
  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const type = event.dataTransfer.getData('application/reactflow') as FlowNodeType;
      if (!type || !reactFlowRef.current) return;

      // Get the position where the node was dropped
      const position = reactFlowRef.current.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode(type, position);
    },
    [addNode]
  );

  // Handle connection validation
  const isValidConnection = useCallback(
    (connection: Connection): boolean => {
      // Prevent connecting to self
      if (connection.source === connection.target) return false;

      // Prevent duplicate connections
      const exists = edges.some(
        (edge) =>
          edge.source === connection.source &&
          edge.target === connection.target &&
          edge.sourceHandle === connection.sourceHandle
      );
      if (exists) return false;

      // Triggers can only be sources
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);

      if (targetNode?.data.nodeType.startsWith('trigger_')) {
        return false;
      }

      return true;
    },
    [nodes, edges]
  );

  // Custom node change handler to track position changes
  const handleNodesChange = useCallback(
    (changes: unknown[]) => {
      onNodesChange(changes);
    },
    [onNodesChange]
  );

  // Custom edge change handler
  const handleEdgesChange = useCallback(
    (changes: unknown[]) => {
      onEdgesChange(changes);
    },
    [onEdgesChange]
  );

  // Custom connect handler
  const handleConnect = useCallback(
    (connection: Connection) => {
      onConnect(connection);
    },
    [onConnect]
  );

  // MiniMap node color
  const getNodeColor = (node: Node): string => {
    const category = getNodeCategory(
      (node as FlowNode).data?.nodeType || 'action_generate_summary'
    );
    switch (category) {
      case 'trigger':
        return '#10b981';
      case 'action':
        return '#3b82f6';
      case 'control':
        return '#f59e0b';
      case 'mcp':
        return '#8b5cf6';
      default:
        return '#6b7280';
    }
  };

  return (
    <div className="w-full h-full">
      <ReactFlow
        onInit={(instance) => {
          reactFlowRef.current = instance;
        }}
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        isValidConnection={isValidConnection}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        snapToGrid
        snapGrid={[15, 15]}
        defaultEdgeOptions={{
          type: 'smoothstep',
          animated: true,
        }}
        connectionLineStyle={{ stroke: '#6b7280', strokeWidth: 2 }}
        minZoom={0.2}
        maxZoom={2}
      >
        <Background color="#d1d5db" gap={15} size={1} />
        <Controls />
        <MiniMap
          nodeColor={getNodeColor}
          maskColor="rgba(0, 0, 0, 0.1)"
          className="bg-card border rounded-lg"
        />
      </ReactFlow>
    </div>
  );
}

export default FlowCanvas;
