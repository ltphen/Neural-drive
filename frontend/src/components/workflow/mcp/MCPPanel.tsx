'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plug,
  Plus,
  RefreshCw,
  Trash2,
  Link,
  Unlink,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  CheckCircle,
} from 'lucide-react';
import { mcpApi, type MCPServer, type MCPTool } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/utils';
import { AddMCPServerDialog } from './AddMCPServerDialog';

interface MCPPanelProps {
  onSelectTool?: (serverId: string, tool: MCPTool) => void;
  className?: string;
}

export function MCPPanel({ onSelectTool, className }: MCPPanelProps) {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [expandedServers, setExpandedServers] = useState<Set<string>>(new Set());

  const { data: servers = [], isLoading } = useQuery({
    queryKey: ['mcp-servers'],
    queryFn: () => mcpApi.listServers(),
  });

  const connectMutation = useMutation({
    mutationFn: (id: string) => mcpApi.connectServer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcp-servers'] });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => mcpApi.disconnectServer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcp-servers'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => mcpApi.deleteServer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcp-servers'] });
    },
  });

  const toggleServer = (serverId: string) => {
    setExpandedServers((prev) => {
      const next = new Set(prev);
      if (next.has(serverId)) {
        next.delete(serverId);
      } else {
        next.add(serverId);
      }
      return next;
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'connected':
        return <CheckCircle className="h-3 w-3 text-green-500" />;
      case 'connecting':
        return <RefreshCw className="h-3 w-3 text-blue-500 animate-spin" />;
      case 'error':
        return <AlertCircle className="h-3 w-3 text-red-500" />;
      default:
        return <Unlink className="h-3 w-3 text-muted-foreground" />;
    }
  };

  const handleToolDragStart = (
    event: React.DragEvent,
    serverId: string,
    tool: MCPTool
  ) => {
    event.dataTransfer.setData('application/reactflow', 'mcp_tool');
    event.dataTransfer.setData(
      'mcp-tool-data',
      JSON.stringify({ serverId, tool })
    );
    event.dataTransfer.effectAllowed = 'move';
  };

  if (isLoading) {
    return (
      <div className={cn('flex items-center justify-center p-4', className)}>
        <Spinner size="sm" />
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b">
        <div className="flex items-center gap-2">
          <Plug className="h-4 w-4" />
          <span className="text-sm font-medium">MCP Servers</span>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setIsDialogOpen(true)}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {/* Server List */}
      <div className="flex-1 overflow-auto p-2 space-y-2">
        {servers.length === 0 ? (
          <div className="text-center py-4">
            <p className="text-sm text-muted-foreground mb-2">
              No MCP servers configured
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(true)}
            >
              <Plus className="h-4 w-4 mr-1" />
              Add Server
            </Button>
          </div>
        ) : (
          servers.map((server) => {
            const isExpanded = expandedServers.has(server.id);
            const isConnected = server.status === 'connected';

            return (
              <div
                key={server.id}
                className="rounded-lg border bg-card overflow-hidden"
              >
                {/* Server Header */}
                <div className="flex items-center justify-between p-2">
                  <button
                    onClick={() => toggleServer(server.id)}
                    className="flex items-center gap-2 flex-1 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                    {getStatusIcon(server.status)}
                    <span className="text-sm font-medium truncate">
                      {server.name}
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    {isConnected ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => disconnectMutation.mutate(server.id)}
                        disabled={disconnectMutation.isPending}
                      >
                        <Unlink className="h-3 w-3" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => connectMutation.mutate(server.id)}
                        disabled={connectMutation.isPending}
                      >
                        <Link className="h-3 w-3" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => deleteMutation.mutate(server.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                {/* Server Tools */}
                {isExpanded && (
                  <div className="px-2 pb-2 space-y-1">
                    {server.error_message && (
                      <p className="text-xs text-red-500 px-2">
                        {server.error_message}
                      </p>
                    )}

                    {!isConnected ? (
                      <p className="text-xs text-muted-foreground px-2">
                        Connect to see available tools
                      </p>
                    ) : server.tools.length === 0 ? (
                      <p className="text-xs text-muted-foreground px-2">
                        No tools available
                      </p>
                    ) : (
                      server.tools.map((tool) => (
                        <div
                          key={tool.name}
                          draggable
                          onDragStart={(e) =>
                            handleToolDragStart(e, server.id, tool)
                          }
                          onClick={() => onSelectTool?.(server.id, tool)}
                          className={cn(
                            'px-2 py-1.5 rounded cursor-grab',
                            'hover:bg-muted/50 active:cursor-grabbing',
                            'border border-transparent hover:border-border'
                          )}
                        >
                          <p className="text-xs font-medium">{tool.name}</p>
                          {tool.description && (
                            <p className="text-xs text-muted-foreground truncate">
                              {tool.description}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Server Dialog */}
      <AddMCPServerDialog
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />
    </div>
  );
}

export default MCPPanel;
