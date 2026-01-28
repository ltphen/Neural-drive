'use client';

import { useState, useEffect } from 'react';
import { X, Trash2, Settings } from 'lucide-react';
import { useFlowStore, selectSelectedNode } from '@/stores/flowStore';
import { nodeDefinitions } from './nodes';
import { MCPToolConfig, AgentConfig } from './config';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
import type { ConfigFieldSchema, NodeConfig, FlowNodeType } from '@/types/flow';

// Node types that have specialized config components
const SPECIALIZED_CONFIG_NODES: FlowNodeType[] = ['mcp_tool', 'action_run_agent'];

interface ConfigPanelProps {
  className?: string;
  onClose?: () => void;
}

export function ConfigPanel({ className, onClose }: ConfigPanelProps) {
  const selectedNode = useFlowStore(selectSelectedNode);
  const updateNode = useFlowStore((state) => state.updateNode);
  const deleteNode = useFlowStore((state) => state.deleteNode);

  const [localConfig, setLocalConfig] = useState<NodeConfig>({});
  const [localLabel, setLocalLabel] = useState('');

  // Sync local state with selected node
  useEffect(() => {
    if (selectedNode) {
      setLocalConfig({ ...selectedNode.data.config });
      setLocalLabel(selectedNode.data.label);
    }
  }, [selectedNode?.id]);

  if (!selectedNode) {
    return (
      <div className={cn('flex flex-col h-full', className)}>
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <Settings className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Select a node to configure</p>
          </div>
        </div>
      </div>
    );
  }

  const definition = nodeDefinitions[selectedNode.data.nodeType];
  const configSchema = definition?.configSchema || {};

  const handleLabelChange = (value: string) => {
    setLocalLabel(value);
    updateNode(selectedNode.id, { label: value });
  };

  const handleConfigChange = (field: string | Record<string, unknown>, value?: unknown) => {
    let newConfig: NodeConfig;
    if (typeof field === 'string') {
      newConfig = { ...localConfig, [field]: value };
    } else {
      newConfig = { ...localConfig, ...field };
    }

    setLocalConfig(newConfig);
    updateNode(selectedNode.id, { config: newConfig });
  };

  const handleDelete = () => {
    deleteNode(selectedNode.id);
  };

  const renderField = (name: string, schema: ConfigFieldSchema) => {
    const value = (localConfig as Record<string, unknown>)[name];

    switch (schema.type) {
      case 'string':
        return (
          <Input
            value={(value as string) || ''}
            onChange={(e) => handleConfigChange(name, e.target.value)}
            placeholder={schema.description}
            className="h-8 text-sm"
          />
        );

      case 'number':
        return (
          <Input
            type="number"
            value={(value as number) ?? schema.defaultValue ?? ''}
            onChange={(e) =>
              handleConfigChange(name, parseFloat(e.target.value) || 0)
            }
            min={schema.validation?.min}
            max={schema.validation?.max}
            className="h-8 text-sm"
          />
        );

      case 'boolean':
        return (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={(value as boolean) ?? schema.defaultValue ?? false}
              onChange={(e) => handleConfigChange(name, e.target.checked)}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-muted-foreground">
              {schema.description}
            </span>
          </label>
        );

      case 'select':
        return (
          <select
            value={(value as string) ?? schema.defaultValue ?? ''}
            onChange={(e) => handleConfigChange(name, e.target.value)}
            className={cn(
              'w-full h-8 px-2 text-sm rounded-md border bg-background',
              'focus:outline-none focus:ring-2 focus:ring-ring'
            )}
          >
            <option value="">Select...</option>
            {schema.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        );

      case 'multiselect':
        const selectedValues = (value as string[]) || [];
        return (
          <div className="space-y-1">
            {schema.options?.map((opt) => (
              <label
                key={opt.value}
                className="flex items-center gap-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedValues.includes(opt.value)}
                  onChange={(e) => {
                    const newValues = e.target.checked
                      ? [...selectedValues, opt.value]
                      : selectedValues.filter((v) => v !== opt.value);
                    handleConfigChange(name, newValues);
                  }}
                  className="rounded border-gray-300"
                />
                <span className="text-sm">{opt.label}</span>
              </label>
            ))}
            {!schema.options?.length && (
              <Input
                placeholder="Enter comma-separated values"
                value={selectedValues.join(', ')}
                onChange={(e) =>
                  handleConfigChange(
                    name,
                    e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                  )
                }
                className="h-8 text-sm"
              />
            )}
          </div>
        );

      case 'json':
        return (
          <textarea
            value={
              typeof value === 'string'
                ? value
                : JSON.stringify(value || schema.defaultValue || {}, null, 2)
            }
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                handleConfigChange(name, parsed);
              } catch {
                // Keep as string if not valid JSON
                handleConfigChange(name, e.target.value);
              }
            }}
            placeholder={schema.description}
            className={cn(
              'w-full h-24 px-2 py-1 text-sm font-mono rounded-md border bg-background',
              'focus:outline-none focus:ring-2 focus:ring-ring resize-none'
            )}
          />
        );

      default:
        return (
          <Input
            value={String(value || '')}
            onChange={(e) => handleConfigChange(name, e.target.value)}
            className="h-8 text-sm"
          />
        );
    }
  };

  return (
    <div className={cn('flex flex-col h-full', className)}>
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b">
        <h3 className="font-semibold text-sm">Configure Node</h3>
        <Button variant="ghost" size="icon-sm" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-3 space-y-4">
        {/* Node Type Badge */}
        <div
          className="inline-flex px-2 py-1 rounded-md text-xs font-medium"
          style={{ backgroundColor: definition?.color + '20', color: definition?.color }}
        >
          {definition?.label || selectedNode.data.nodeType}
        </div>

        {/* Basic Info */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Label</label>
          <Input
            value={localLabel}
            onChange={(e) => handleLabelChange(e.target.value)}
            placeholder="Node label"
            className="h-8 text-sm"
          />
        </div>

        {/* Specialized Configuration Components */}
        {selectedNode.data.nodeType === 'mcp_tool' && (
          <MCPToolConfig
            config={localConfig as {
              server_id?: string;
              tool_name?: string;
              arguments?: Record<string, unknown>;
            }}
            onChange={handleConfigChange}
          />
        )}

        {selectedNode.data.nodeType === 'action_run_agent' && (
          <AgentConfig
            config={localConfig as {
              agent_prompt?: string;
              max_iterations?: number;
              tools?: string[];
            }}
            onChange={handleConfigChange}
          />
        )}

        {/* Generic Configuration Fields (for non-specialized nodes) */}
        {!SPECIALIZED_CONFIG_NODES.includes(selectedNode.data.nodeType) && (
          <>
            {Object.entries(configSchema).map(([name, schema]) => (
              <div key={name} className="space-y-1.5">
                <label className="text-sm font-medium flex items-center gap-1">
                  {schema.label}
                  {schema.required && (
                    <span className="text-red-500">*</span>
                  )}
                </label>
                {renderField(name, schema)}
                {schema.description && schema.type !== 'boolean' && (
                  <p className="text-xs text-muted-foreground">
                    {schema.description}
                  </p>
                )}
              </div>
            ))}

            {/* No config message */}
            {Object.keys(configSchema).length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                This node has no configuration options
              </p>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t">
        <Button
          variant="destructive"
          size="sm"
          className="w-full"
          onClick={handleDelete}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete Node
        </Button>
      </div>
    </div>
  );
}

export default ConfigPanel;
