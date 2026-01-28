'use client';

import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { FlowNodeData } from '@/types/flow';
import { BaseNode } from './BaseNode';

/**
 * Control Flow Node Components
 */

// Condition Node
export const ConditionNode = memo(function ConditionNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    expression?: string;
    true_label?: string;
    false_label?: string;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5">
        {config.expression ? (
          <p className="text-muted-foreground font-mono truncate">
            {config.expression}
          </p>
        ) : (
          <p className="text-muted-foreground italic">No condition set</p>
        )}
      </div>
    </BaseNode>
  );
});

// Delay Node
export const DelayNode = memo(function DelayNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { duration_seconds?: number };
  const duration = config.duration_seconds || 0;

  const formatDuration = (seconds: number): string => {
    if (seconds < 60) return `${seconds} seconds`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours`;
    return `${Math.floor(seconds / 86400)} days`;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5">
        <p className="text-muted-foreground">
          Wait: {formatDuration(duration)}
        </p>
      </div>
    </BaseNode>
  );
});

// Loop Node
export const LoopNode = memo(function LoopNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    collection_path?: string;
    item_variable?: string;
    max_iterations?: number;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.collection_path ? (
          <p className="text-muted-foreground font-mono truncate">
            {config.collection_path}
          </p>
        ) : (
          <p className="text-muted-foreground italic">No collection set</p>
        )}
        <div className="flex gap-2 text-muted-foreground">
          {config.item_variable && (
            <span>as: {config.item_variable}</span>
          )}
          {config.max_iterations && (
            <span>max: {config.max_iterations}</span>
          )}
        </div>
      </div>
    </BaseNode>
  );
});

// Transform Node
export const TransformNode = memo(function TransformNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    mappings?: Array<{ source: string; target: string }>;
  };
  const mappingCount = config.mappings?.length || 0;

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5">
        <p className="text-muted-foreground">
          {mappingCount} mapping{mappingCount !== 1 ? 's' : ''} configured
        </p>
      </div>
    </BaseNode>
  );
});

// Parallel Node
export const ParallelNode = memo(function ParallelNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    branches?: string[];
    wait_all?: boolean;
  };
  const branchCount = config.branches?.length || 0;

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        <p className="text-muted-foreground">
          {branchCount} branch{branchCount !== 1 ? 'es' : ''}
        </p>
        {config.wait_all !== false && (
          <p className="text-muted-foreground">Wait for all</p>
        )}
      </div>
    </BaseNode>
  );
});

// MapReduce Node
export const MapReduceNode = memo(function MapReduceNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    collection_path?: string;
    map_action?: string;
    reduce_action?: string;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.collection_path ? (
          <p className="text-muted-foreground font-mono truncate">
            {config.collection_path}
          </p>
        ) : (
          <p className="text-muted-foreground italic">No collection set</p>
        )}
        <div className="flex gap-2 text-muted-foreground">
          {config.map_action && <span>map: ✓</span>}
          {config.reduce_action && <span>reduce: ✓</span>}
        </div>
      </div>
    </BaseNode>
  );
});

// Filter Node
export const FilterNode = memo(function FilterNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    expression?: string;
    collection_path?: string;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.expression ? (
          <p className="text-muted-foreground font-mono truncate">
            {config.expression}
          </p>
        ) : (
          <p className="text-muted-foreground italic">No filter set</p>
        )}
        {config.collection_path && (
          <p className="text-muted-foreground truncate">
            From: {config.collection_path}
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// Export all control nodes grouped
export const ControlNodes = {
  condition: ConditionNode,
  delay: DelayNode,
  loop: LoopNode,
  transform: TransformNode,
  parallel: ParallelNode,
  map_reduce: MapReduceNode,
  filter: FilterNode,
};
