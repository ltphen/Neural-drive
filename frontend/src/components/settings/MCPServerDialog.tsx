'use client';

import { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { mcpApi, MCPServer } from '@/lib/api/client';
import { toast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface MCPServerDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (server: MCPServer) => void;
  editServer: MCPServer | null;
}

type TransportType = 'stdio' | 'http';

export function MCPServerDialog({
  open,
  onClose,
  onSave,
  editServer,
}: MCPServerDialogProps) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<TransportType>('stdio');
  const [command, setCommand] = useState('');
  const [args, setArgs] = useState('');
  const [url, setUrl] = useState('');

  // Reset form when dialog opens/closes or editServer changes
  useEffect(() => {
    if (open) {
      if (editServer) {
        setName(editServer.name);
        setTransport(editServer.transport);
        setCommand(editServer.command || '');
        setArgs(editServer.args?.join(' ') || '');
        setUrl(editServer.url || '');
      } else {
        setName('');
        setTransport('stdio');
        setCommand('');
        setArgs('');
        setUrl('');
      }
    }
  }, [open, editServer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Please enter a server name');
      return;
    }

    if (transport === 'stdio' && !command.trim()) {
      toast.error('Please enter a command for STDIO transport');
      return;
    }

    if (transport === 'http' && !url.trim()) {
      toast.error('Please enter a URL for HTTP transport');
      return;
    }

    setSaving(true);
    try {
      const serverData = {
        name: name.trim(),
        transport,
        command: transport === 'stdio' ? command.trim() : undefined,
        args: transport === 'stdio' && args.trim()
          ? args.trim().split(/\s+/)
          : undefined,
        url: transport === 'http' ? url.trim() : undefined,
      };

      let savedServer: MCPServer;
      if (editServer) {
        savedServer = await mcpApi.updateServer(editServer.id, serverData);
        toast.success('Server updated');
      } else {
        savedServer = await mcpApi.createServer(serverData);
        toast.success('Server created');
      }

      onSave(savedServer);
    } catch (error) {
      console.error('Failed to save server:', error);
      toast.error(editServer ? 'Failed to update server' : 'Failed to create server');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* Dialog */}
      <div className="relative bg-background rounded-lg shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">
            {editServer ? 'Edit MCP Server' : 'Add MCP Server'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-accent rounded"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Name */}
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Server Name <span className="text-red-500">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My MCP Server"
              required
            />
          </div>

          {/* Transport Type */}
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Transport Type
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTransport('stdio')}
                className={cn(
                  'flex-1 px-4 py-2 rounded-lg border text-sm transition-colors',
                  transport === 'stdio'
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-accent'
                )}
              >
                STDIO
              </button>
              <button
                type="button"
                onClick={() => setTransport('http')}
                className={cn(
                  'flex-1 px-4 py-2 rounded-lg border text-sm transition-colors',
                  transport === 'http'
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-accent'
                )}
              >
                HTTP
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {transport === 'stdio'
                ? 'Run a local process and communicate via stdin/stdout.'
                : 'Connect to a remote MCP server via HTTP.'}
            </p>
          </div>

          {/* STDIO fields */}
          {transport === 'stdio' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Command <span className="text-red-500">*</span>
                </label>
                <Input
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="npx, python, node, etc."
                  required
                />
                <p className="text-xs text-muted-foreground mt-1">
                  The executable to run (e.g., npx, python, node)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Arguments
                </label>
                <Input
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                  placeholder="-m mcp_server --port 3000"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Space-separated arguments to pass to the command
                </p>
              </div>
            </>
          )}

          {/* HTTP fields */}
          {transport === 'http' && (
            <div>
              <label className="block text-sm font-medium mb-1.5">
                Server URL <span className="text-red-500">*</span>
              </label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="http://localhost:3000"
                type="url"
                required
              />
              <p className="text-xs text-muted-foreground mt-1">
                The URL of the MCP server
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {editServer ? 'Save Changes' : 'Add Server'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
