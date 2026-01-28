'use client';

import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { FlowNodeData } from '@/types/flow';
import { BaseNode } from './BaseNode';
import { useMCPStore } from '@/stores/mcpStore';
import { Plug, AlertCircle } from 'lucide-react';

/**
 * MCP Tool Node Component
 * Displays information about a connected MCP server tool
 */

// Custom comparison to ensure re-render when config changes
function arePropsEqual(
  prevProps: NodeProps<FlowNodeData>,
  nextProps: NodeProps<FlowNodeData>
): boolean {
  // Always re-render if selection state changes
  if (prevProps.selected !== nextProps.selected) return false;

  // Compare config values that affect display
  const prevConfig = prevProps.data.config as Record<string, unknown>;
  const nextConfig = nextProps.data.config as Record<string, unknown>;

  if (prevConfig?.server_id !== nextConfig?.server_id) return false;
  if (prevConfig?.tool_name !== nextConfig?.tool_name) return false;
  if (JSON.stringify(prevConfig?.arguments) !== JSON.stringify(nextConfig?.arguments)) return false;

  // Compare label
  if (prevProps.data.label !== nextProps.data.label) return false;

  return true;
}

export const MCPToolNode = memo(function MCPToolNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    server_id?: string;
    tool_name?: string;
    arguments?: Record<string, unknown>;
  };

  const { getServerById, servers } = useMCPStore();
  const server = config.server_id ? getServerById(config.server_id) : null;
  const tool = server?.tools.find(t => t.name === config.tool_name);

  const argCount = config.arguments
    ? Object.keys(config.arguments).filter(k => config.arguments![k] !== undefined && config.arguments![k] !== '').length
    : 0;

  const isConfigured = config.server_id && config.tool_name;
  const isServerConnected = server?.status === 'connected';

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-1">
        {isConfigured ? (
          <>
            {/* Server info */}
            <div className="flex items-center gap-1">
              <Plug className="h-3 w-3" />
              <span className="font-medium truncate">{server?.name || 'Unknown Server'}</span>
              {!isServerConnected && (
                <AlertCircle className="h-3 w-3 text-amber-500" />
              )}
            </div>
            {/* Tool info */}
            <p className="text-muted-foreground truncate">
              {config.tool_name}
            </p>
            {/* Arguments info */}
            {argCount > 0 && (
              <p className="text-muted-foreground/70">
                {argCount} arg{argCount !== 1 ? 's' : ''} configured
              </p>
            )}
            {/* Warning if server disconnected */}
            {!isServerConnected && (
              <p className="text-amber-600 dark:text-amber-400 text-[10px]">
                Server not connected
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground italic flex items-center gap-1">
            <AlertCircle className="h-3 w-3" />
            Not configured
          </p>
        )}
      </div>
    </BaseNode>
  );
}, arePropsEqual);

// Export for grouped access
export const MCPNodes = {
  mcp_tool: MCPToolNode,
};
