'use client';

import { useEffect, useState, useCallback } from 'react';
import { Loader2, Plug, AlertCircle, Wrench, ChevronDown } from 'lucide-react';
import { useMCPStore } from '@/stores/mcpStore';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
import type { MCPTool } from '@/lib/api/client';

interface MCPToolConfigProps {
  config: {
    server_id?: string;
    tool_name?: string;
    arguments?: Record<string, unknown>;
  };
  onChange: (field: string | Record<string, unknown>, value?: unknown) => void;
}

interface PropertySchema {
  type: string;
  description?: string;
  enum?: string[];
  default?: unknown;
  items?: PropertySchema;
}

/**
 * Specialized configuration component for MCP Tool nodes
 * Provides server selection, tool selection, and dynamic argument forms
 */
export function MCPToolConfig({ config, onChange }: MCPToolConfigProps) {
  const { servers, isLoading, error, fetchServers, getConnectedServers } = useMCPStore();
  const [selectedTool, setSelectedTool] = useState<MCPTool | null>(null);

  // Fetch servers on mount
  useEffect(() => {
    fetchServers();
  }, [fetchServers]);

  // Find selected tool when config changes
  useEffect(() => {
    if (config.server_id && config.tool_name) {
      const server = servers.find(s => s.id === config.server_id);
      const tool = server?.tools.find(t => t.name === config.tool_name);
      setSelectedTool(tool || null);
    } else {
      setSelectedTool(null);
    }
  }, [config.server_id, config.tool_name, servers]);

  const connectedServers = getConnectedServers();
  const currentServer = servers.find(s => s.id === config.server_id);
  const availableTools = currentServer?.tools || [];

  const handleServerChange = useCallback((serverId: string) => {
    // Batched update to prevent race conditions
    onChange({
      server_id: serverId,
      tool_name: '',
      arguments: {},
    });
  }, [onChange]);

  const handleToolChange = useCallback((toolName: string) => {
    // Batched update to prevent race conditions
    onChange({
      tool_name: toolName,
      arguments: {},
    });
  }, [onChange]);

  const handleArgumentChange = useCallback((argName: string, value: unknown) => {
    const newArgs = { ...(config.arguments || {}), [argName]: value };
    onChange('arguments', newArgs);
  }, [config.arguments, onChange]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-4">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading MCP servers...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 text-red-500 py-4">
        <AlertCircle className="h-4 w-4" />
        <span className="text-sm">{error}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Server Selection */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium flex items-center gap-1">
          <Plug className="h-3.5 w-3.5" />
          MCP Server
          <span className="text-red-500">*</span>
        </label>
        <select
          value={config.server_id || ''}
          onChange={(e) => handleServerChange(e.target.value)}
          className={cn(
            'w-full h-9 px-3 text-sm rounded-md border bg-background',
            'focus:outline-none focus:ring-2 focus:ring-ring',
            !config.server_id && 'text-muted-foreground'
          )}
        >
          <option value="">Select an MCP server...</option>
          {connectedServers.map((server) => (
            <option key={server.id} value={server.id}>
              {server.name} ({server.tools.length} tools)
            </option>
          ))}
        </select>
        {connectedServers.length === 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <AlertCircle className="h-3 w-3" />
            No connected servers. Connect to an MCP server in Settings.
          </p>
        )}
      </div>

      {/* Tool Selection */}
      {config.server_id && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium flex items-center gap-1">
            <Wrench className="h-3.5 w-3.5" />
            Tool
            <span className="text-red-500">*</span>
          </label>
          <select
            value={config.tool_name || ''}
            onChange={(e) => handleToolChange(e.target.value)}
            className={cn(
              'w-full h-9 px-3 text-sm rounded-md border bg-background',
              'focus:outline-none focus:ring-2 focus:ring-ring',
              !config.tool_name && 'text-muted-foreground'
            )}
          >
            <option value="">Select a tool...</option>
            {availableTools.map((tool) => (
              <option key={tool.name} value={tool.name}>
                {tool.name}
              </option>
            ))}
          </select>
          {selectedTool && (
            <p className="text-xs text-muted-foreground">
              {selectedTool.description}
            </p>
          )}
        </div>
      )}

      {/* Dynamic Arguments */}
      {selectedTool && selectedTool.input_schema && (
        <div className="space-y-3 pt-2 border-t">
          <label className="text-sm font-medium">Arguments</label>
          <DynamicArgumentForm
            schema={selectedTool.input_schema}
            values={config.arguments || {}}
            onChange={handleArgumentChange}
          />
        </div>
      )}
    </div>
  );
}

interface DynamicArgumentFormProps {
  schema: Record<string, unknown>;
  values: Record<string, unknown>;
  onChange: (name: string, value: unknown) => void;
}

function DynamicArgumentForm({ schema, values, onChange }: DynamicArgumentFormProps) {
  const properties = (schema.properties || {}) as Record<string, PropertySchema>;
  const required = (schema.required || []) as string[];

  if (Object.keys(properties).length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic">
        This tool has no configurable arguments.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {Object.entries(properties).map(([name, propSchema]) => (
        <ArgumentField
          key={name}
          name={name}
          schema={propSchema}
          value={values[name]}
          required={required.includes(name)}
          onChange={(value) => onChange(name, value)}
        />
      ))}
    </div>
  );
}

interface ArgumentFieldProps {
  name: string;
  schema: PropertySchema;
  value: unknown;
  required: boolean;
  onChange: (value: unknown) => void;
}

function ArgumentField({ name, schema, value, required, onChange }: ArgumentFieldProps) {
  const renderInput = () => {
    // Enum type - render as select
    if (schema.enum && schema.enum.length > 0) {
      return (
        <select
          value={(value as string) ?? schema.default ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            'w-full h-8 px-2 text-sm rounded-md border bg-background',
            'focus:outline-none focus:ring-2 focus:ring-ring'
          )}
        >
          <option value="">Select...</option>
          {schema.enum.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    // Boolean type
    if (schema.type === 'boolean') {
      return (
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={(value as boolean) ?? (schema.default as boolean) ?? false}
            onChange={(e) => onChange(e.target.checked)}
            className="rounded border-gray-300"
          />
          <span className="text-sm text-muted-foreground">
            {schema.description || 'Enable'}
          </span>
        </label>
      );
    }

    // Number/Integer type
    if (schema.type === 'number' || schema.type === 'integer') {
      return (
        <Input
          type="number"
          value={(value as number) ?? schema.default ?? ''}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
          placeholder={schema.description}
          className="h-8 text-sm"
          step={schema.type === 'integer' ? 1 : 'any'}
        />
      );
    }

    // Array type - render as comma-separated input or JSON
    if (schema.type === 'array') {
      const arrayValue = Array.isArray(value) ? value : [];
      return (
        <Input
          value={arrayValue.join(', ')}
          onChange={(e) => {
            const newValue = e.target.value
              .split(',')
              .map(s => s.trim())
              .filter(Boolean);
            onChange(newValue);
          }}
          placeholder={schema.description || 'Comma-separated values'}
          className="h-8 text-sm"
        />
      );
    }

    // Object type - render as JSON textarea
    if (schema.type === 'object') {
      return (
        <textarea
          value={typeof value === 'object' ? JSON.stringify(value, null, 2) : '{}'}
          onChange={(e) => {
            try {
              onChange(JSON.parse(e.target.value));
            } catch {
              // Keep invalid JSON as-is for editing
            }
          }}
          placeholder={schema.description || 'JSON object'}
          className={cn(
            'w-full h-20 px-2 py-1 text-sm font-mono rounded-md border bg-background',
            'focus:outline-none focus:ring-2 focus:ring-ring resize-none'
          )}
        />
      );
    }

    // Default: string type
    return (
      <Input
        value={(value as string) ?? schema.default ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={schema.description}
        className="h-8 text-sm"
      />
    );
  };

  return (
    <div className="space-y-1">
      <label className="text-xs font-medium flex items-center gap-1">
        {name}
        {required && <span className="text-red-500">*</span>}
      </label>
      {renderInput()}
      {schema.description && schema.type !== 'boolean' && (
        <p className="text-xs text-muted-foreground">{schema.description}</p>
      )}
    </div>
  );
}

export default MCPToolConfig;
