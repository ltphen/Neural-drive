'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Server,
  Plus,
  Plug,
  PlugOff,
  Trash2,
  Edit,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle,
  Loader2,
  Wrench,
  Package,
  Settings,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { mcpApi, MCPServer } from '@/lib/api/client';
import { MCPServerDialog } from './MCPServerDialog';
import { MCPCatalog } from './MCPCatalog';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/Toast';

type TabType = 'catalog' | 'custom';

export function MCPServerManager() {
  const [activeTab, setActiveTab] = useState<TabType>('catalog');
  const [servers, setServers] = useState<MCPServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedServer, setExpandedServer] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<MCPServer | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);

  const fetchServers = useCallback(async () => {
    try {
      const data = await mcpApi.listServers();
      setServers(data);
    } catch (error) {
      console.error('Failed to fetch servers:', error);
      toast.error('Failed to load MCP servers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchServers();
  }, [fetchServers]);

  // Filter servers by type
  const presetServers = servers.filter((s) => s.name.startsWith('preset:'));
  const customServers = servers.filter((s) => !s.name.startsWith('preset:'));

  const connectedCount = servers.filter((s) => s.status === 'connected').length;

  const handleConnect = async (serverId: string) => {
    setConnectingId(serverId);
    try {
      const updated = await mcpApi.connectServer(serverId);
      setServers((prev) =>
        prev.map((s) => (s.id === serverId ? updated : s))
      );
      toast.success('Connected to server');
    } catch (error) {
      console.error('Failed to connect:', error);
      toast.error('Failed to connect to server');
    } finally {
      setConnectingId(null);
    }
  };

  const handleDisconnect = async (serverId: string) => {
    setConnectingId(serverId);
    try {
      const updated = await mcpApi.disconnectServer(serverId);
      setServers((prev) =>
        prev.map((s) => (s.id === serverId ? updated : s))
      );
      toast.success('Disconnected from server');
    } catch (error) {
      console.error('Failed to disconnect:', error);
      toast.error('Failed to disconnect from server');
    } finally {
      setConnectingId(null);
    }
  };

  const handleDelete = async (serverId: string) => {
    if (!confirm('Are you sure you want to delete this server?')) {
      return;
    }

    try {
      await mcpApi.deleteServer(serverId);
      setServers((prev) => prev.filter((s) => s.id !== serverId));
      toast.success('Server deleted');
    } catch (error) {
      console.error('Failed to delete:', error);
      toast.error('Failed to delete server');
    }
  };

  const handleEdit = (server: MCPServer) => {
    setEditingServer(server);
    setDialogOpen(true);
  };

  const handleDialogClose = () => {
    setDialogOpen(false);
    setEditingServer(null);
  };

  const handleServerSaved = (server: MCPServer) => {
    if (editingServer) {
      setServers((prev) =>
        prev.map((s) => (s.id === server.id ? server : s))
      );
    } else {
      setServers((prev) => [...prev, server]);
    }
    handleDialogClose();
  };

  const handleServerEnabled = (server: MCPServer) => {
    setServers((prev) => [...prev, server]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-semibold">MCP Integrations</h2>
        <p className="text-muted-foreground">
          Connect external tools and services to enhance AI capabilities.
        </p>
        {connectedCount > 0 && (
          <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300 rounded-full text-sm">
            <CheckCircle className="h-4 w-4" />
            {connectedCount} active connection{connectedCount !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b mb-6">
        <button
          onClick={() => setActiveTab('catalog')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 border-b-2 transition-colors',
            activeTab === 'catalog'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <Package className="h-4 w-4" />
          Catalog
          {presetServers.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-xs bg-primary/10 rounded-full">
              {presetServers.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('custom')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 border-b-2 transition-colors',
            activeTab === 'custom'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <Settings className="h-4 w-4" />
          Custom Servers
          {customServers.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-xs bg-primary/10 rounded-full">
              {customServers.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'catalog' ? (
        <MCPCatalog
          enabledServers={servers}
          onServerEnabled={handleServerEnabled}
        />
      ) : (
        <CustomServersTab
          servers={customServers}
          expandedServer={expandedServer}
          connectingId={connectingId}
          onExpand={setExpandedServer}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onAddNew={() => setDialogOpen(true)}
        />
      )}

      <MCPServerDialog
        open={dialogOpen}
        onClose={handleDialogClose}
        onSave={handleServerSaved}
        editServer={editingServer}
      />
    </div>
  );
}

interface CustomServersTabProps {
  servers: MCPServer[];
  expandedServer: string | null;
  connectingId: string | null;
  onExpand: (id: string | null) => void;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onEdit: (server: MCPServer) => void;
  onDelete: (id: string) => void;
  onAddNew: () => void;
}

function CustomServersTab({
  servers,
  expandedServer,
  connectingId,
  onExpand,
  onConnect,
  onDisconnect,
  onEdit,
  onDelete,
  onAddNew,
}: CustomServersTabProps) {
  const getStatusIcon = (status: MCPServer['status']) => {
    switch (status) {
      case 'connected':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'connecting':
        return <Loader2 className="h-4 w-4 text-yellow-500 animate-spin" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <PlugOff className="h-4 w-4 text-muted-foreground" />;
    }
  };

  if (servers.length === 0) {
    return (
      <div className="border rounded-lg p-8 text-center">
        <Server className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="font-medium mb-2">No Custom Servers</h3>
        <p className="text-sm text-muted-foreground mb-4">
          Add a custom MCP server configuration for specialized integrations.
        </p>
        <Button onClick={onAddNew} variant="outline" className="gap-2">
          <Plus className="h-4 w-4" />
          Add Custom Server
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={onAddNew} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Server
        </Button>
      </div>

      {servers.map((server) => (
        <div key={server.id} className="border rounded-lg overflow-hidden">
          {/* Server Header */}
          <div className="p-4 flex items-center gap-4 bg-card">
            {getStatusIcon(server.status)}

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-medium truncate">{server.name}</h3>
                <span
                  className={cn(
                    'text-xs px-2 py-0.5 rounded-full',
                    server.transport === 'stdio'
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                      : 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
                  )}
                >
                  {server.transport.toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-muted-foreground truncate">
                {server.transport === 'stdio'
                  ? `${server.command} ${server.args?.join(' ') || ''}`
                  : server.url}
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              {server.status === 'connected' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDisconnect(server.id)}
                  disabled={connectingId === server.id}
                  className="gap-2"
                >
                  {connectingId === server.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlugOff className="h-4 w-4" />
                  )}
                  Disconnect
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onConnect(server.id)}
                  disabled={connectingId === server.id}
                  className="gap-2"
                >
                  {connectingId === server.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plug className="h-4 w-4" />
                  )}
                  Connect
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onEdit(server)}
              >
                <Edit className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onDelete(server.id)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() =>
                  onExpand(expandedServer === server.id ? null : server.id)
                }
              >
                {expandedServer === server.id ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Expanded Details */}
          {expandedServer === server.id && (
            <div className="border-t p-4 bg-muted/30 space-y-4">
              {/* Error Message */}
              {server.error_message && (
                <div className="p-3 bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 rounded-lg text-sm">
                  <strong>Error:</strong> {server.error_message}
                </div>
              )}

              {/* Connection Details */}
              <div>
                <h4 className="font-medium text-sm mb-2">Connection Details</h4>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-muted-foreground">Transport</dt>
                  <dd>{server.transport.toUpperCase()}</dd>
                  {server.transport === 'stdio' ? (
                    <>
                      <dt className="text-muted-foreground">Command</dt>
                      <dd className="font-mono text-xs">{server.command}</dd>
                      <dt className="text-muted-foreground">Arguments</dt>
                      <dd className="font-mono text-xs">
                        {server.args?.join(' ') || 'None'}
                      </dd>
                    </>
                  ) : (
                    <>
                      <dt className="text-muted-foreground">URL</dt>
                      <dd className="font-mono text-xs">{server.url}</dd>
                    </>
                  )}
                  <dt className="text-muted-foreground">Last Connected</dt>
                  <dd>
                    {server.last_connected_at
                      ? new Date(server.last_connected_at).toLocaleString()
                      : 'Never'}
                  </dd>
                </dl>
              </div>

              {/* Available Tools */}
              {server.tools.length > 0 && (
                <div>
                  <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                    <Wrench className="h-4 w-4" />
                    Available Tools ({server.tools.length})
                  </h4>
                  <div className="grid gap-2">
                    {server.tools.map((tool) => (
                      <div
                        key={tool.name}
                        className="p-3 bg-background rounded border"
                      >
                        <div className="font-medium text-sm">{tool.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {tool.description || 'No description'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Resources */}
              {server.resources.length > 0 && (
                <div>
                  <h4 className="font-medium text-sm mb-2">
                    Resources ({server.resources.length})
                  </h4>
                  <div className="grid gap-2">
                    {server.resources.map((resource) => (
                      <div
                        key={resource.uri}
                        className="p-3 bg-background rounded border"
                      >
                        <div className="font-medium text-sm">{resource.name}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {resource.uri}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {server.tools.length === 0 && server.resources.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {server.status === 'connected'
                    ? 'No tools or resources available from this server.'
                    : 'Connect to discover available tools and resources.'}
                </p>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
