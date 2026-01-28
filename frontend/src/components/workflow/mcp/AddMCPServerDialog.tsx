'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Server, Terminal, Globe } from 'lucide-react';
import { mcpApi, type CreateMCPServerRequest } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface AddMCPServerDialogProps {
  open: boolean;
  onClose: () => void;
}

type Transport = 'stdio' | 'http';

export function AddMCPServerDialog({ open, onClose }: AddMCPServerDialogProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [transport, setTransport] = useState<Transport>('stdio');
  const [command, setCommand] = useState('');
  const [args, setArgs] = useState('');
  const [url, setUrl] = useState('');

  const createMutation = useMutation({
    mutationFn: (data: CreateMCPServerRequest) => mcpApi.createServer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcp-servers'] });
      toast({
        title: 'MCP Server added',
        description: 'Server has been registered successfully.',
      });
      handleClose();
    },
    onError: (error) => {
      toast({
        title: 'Failed to add server',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    },
  });

  const handleClose = () => {
    setName('');
    setTransport('stdio');
    setCommand('');
    setArgs('');
    setUrl('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: 'Name required',
        description: 'Please enter a name for the server.',
        variant: 'destructive',
      });
      return;
    }

    if (transport === 'stdio' && !command.trim()) {
      toast({
        title: 'Command required',
        description: 'Please enter a command for stdio transport.',
        variant: 'destructive',
      });
      return;
    }

    if (transport === 'http' && !url.trim()) {
      toast({
        title: 'URL required',
        description: 'Please enter a URL for HTTP transport.',
        variant: 'destructive',
      });
      return;
    }

    const data: CreateMCPServerRequest = {
      name: name.trim(),
      transport,
    };

    if (transport === 'stdio') {
      data.command = command.trim();
      data.args = args
        .split(/\s+/)
        .map((a) => a.trim())
        .filter(Boolean);
    } else {
      data.url = url.trim();
    }

    createMutation.mutate(data);
  };

  return (
    <Modal isOpen={open} onClose={handleClose}>
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            <h2 className="text-lg font-semibold">Add MCP Server</h2>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={handleClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Server Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., File System Tools"
              className="h-9"
            />
          </div>

          {/* Transport Type */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Transport</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTransport('stdio')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-colors',
                  transport === 'stdio'
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-muted-foreground'
                )}
              >
                <Terminal className="h-4 w-4" />
                <span className="text-sm font-medium">stdio</span>
              </button>
              <button
                type="button"
                onClick={() => setTransport('http')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-colors',
                  transport === 'http'
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-muted-foreground'
                )}
              >
                <Globe className="h-4 w-4" />
                <span className="text-sm font-medium">HTTP</span>
              </button>
            </div>
          </div>

          {/* Transport-specific fields */}
          {transport === 'stdio' ? (
            <>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Command</label>
                <Input
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="e.g., npx or python"
                  className="h-9 font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  The executable to run the MCP server
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Arguments</label>
                <Input
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                  placeholder="e.g., -y @modelcontextprotocol/server-filesystem /path"
                  className="h-9 font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Space-separated command arguments
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Server URL</label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="e.g., http://localhost:3001"
                className="h-9"
              />
              <p className="text-xs text-muted-foreground">
                HTTP endpoint for the MCP server
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Adding...' : 'Add Server'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default AddMCPServerDialog;
