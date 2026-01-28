'use client';

import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { FlowNodeData } from '@/types/flow';
import { BaseNode } from './BaseNode';

/**
 * MCP Tool Node Component
 * Displays information about a connected MCP server tool
 */

export const MCPToolNode = memo(function MCPToolNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    server_id?: string;
    tool_name?: string;
    arguments?: Record<string, unknown>;
  };

  const argCount = config.arguments
    ? Object.keys(config.arguments).length
    : 0;

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.tool_name ? (
          <>
            <p className="text-muted-foreground font-medium">
              {config.tool_name}
            </p>
            {argCount > 0 && (
              <p className="text-muted-foreground">
                {argCount} argument{argCount !== 1 ? 's' : ''} set
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground italic">No tool selected</p>
        )}
      </div>
    </BaseNode>
  );
});

// Export for grouped access
export const MCPNodes = {
  mcp_tool: MCPToolNode,
};
