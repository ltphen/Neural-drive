'use client';

import { useEffect, useMemo } from 'react';
import { Bot, Loader2, Search, FileText, Globe, Wrench, Check, Plug } from 'lucide-react';
import { useMCPStore, BUILTIN_TOOLS } from '@/stores/mcpStore';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

interface AgentConfigProps {
  config: {
    agent_prompt?: string;
    max_iterations?: number;
    tools?: string[];
  };
  onChange: (field: string, value: unknown) => void;
}

interface ToolOption {
  id: string;
  name: string;
  description: string;
  category: string;
  source: 'builtin' | 'mcp';
  serverName?: string;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  document_search: <Search className="h-3.5 w-3.5" />,
  document_retrieval: <FileText className="h-3.5 w-3.5" />,
  web_search: <Globe className="h-3.5 w-3.5" />,
  mcp: <Plug className="h-3.5 w-3.5" />,
};

/**
 * Specialized configuration component for Agent nodes
 * Provides tool selection from builtin and MCP sources
 */
export function AgentConfig({ config, onChange }: AgentConfigProps) {
  const { servers, isLoading, fetchServers, getConnectedServers } = useMCPStore();

  // Fetch servers on mount
  useEffect(() => {
    fetchServers();
  }, [fetchServers]);

  // Build combined tool list
  const availableTools = useMemo((): ToolOption[] => {
    const tools: ToolOption[] = [];

    // Add builtin tools
    for (const tool of BUILTIN_TOOLS) {
      tools.push({
        id: `builtin:${tool.name}`,
        name: tool.name,
        description: tool.description,
        category: tool.category,
        source: 'builtin',
      });
    }

    // Add MCP tools from connected servers
    for (const server of getConnectedServers()) {
      for (const tool of server.tools) {
        tools.push({
          id: `mcp:${server.id}:${tool.name}`,
          name: tool.name,
          description: tool.description || 'No description',
          category: 'mcp',
          source: 'mcp',
          serverName: server.name,
        });
      }
    }

    return tools;
  }, [servers, getConnectedServers]);

  // Group tools by category
  const groupedTools = useMemo(() => {
    const groups: Record<string, ToolOption[]> = {};
    for (const tool of availableTools) {
      const category = tool.source === 'mcp' ? tool.serverName || 'MCP Tools' : getCategoryLabel(tool.category);
      if (!groups[category]) {
        groups[category] = [];
      }
      groups[category].push(tool);
    }
    return groups;
  }, [availableTools]);

  const selectedTools = config.tools || [];

  const handleToolToggle = (toolId: string) => {
    const newTools = selectedTools.includes(toolId)
      ? selectedTools.filter(t => t !== toolId)
      : [...selectedTools, toolId];
    onChange('tools', newTools);
  };

  const handleSelectAll = (category: string) => {
    const categoryTools = groupedTools[category] || [];
    const categoryToolIds = categoryTools.map(t => t.id);
    const allSelected = categoryToolIds.every(id => selectedTools.includes(id));

    if (allSelected) {
      // Deselect all in category
      onChange('tools', selectedTools.filter(t => !categoryToolIds.includes(t)));
    } else {
      // Select all in category
      const newTools = [...new Set([...selectedTools, ...categoryToolIds])];
      onChange('tools', newTools);
    }
  };

  return (
    <div className="space-y-4">
      {/* Agent Prompt */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium flex items-center gap-1">
          <Bot className="h-3.5 w-3.5" />
          Agent Prompt
          <span className="text-red-500">*</span>
        </label>
        <textarea
          value={config.agent_prompt || ''}
          onChange={(e) => onChange('agent_prompt', e.target.value)}
          placeholder="Describe what the agent should do..."
          className={cn(
            'w-full h-24 px-3 py-2 text-sm rounded-md border bg-background',
            'focus:outline-none focus:ring-2 focus:ring-ring resize-none'
          )}
        />
        <p className="text-xs text-muted-foreground">
          Instructions for the AI agent. Be specific about the task and expected output.
        </p>
      </div>

      {/* Max Iterations */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Max Iterations</label>
        <Input
          type="number"
          value={config.max_iterations ?? 10}
          onChange={(e) => onChange('max_iterations', parseInt(e.target.value) || 10)}
          min={1}
          max={100}
          className="h-8 text-sm w-24"
        />
        <p className="text-xs text-muted-foreground">
          Maximum number of tool calls the agent can make (1-100).
        </p>
      </div>

      {/* Tool Selection */}
      <div className="space-y-2 pt-2 border-t">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium flex items-center gap-1">
            <Wrench className="h-3.5 w-3.5" />
            Available Tools
          </label>
          <span className="text-xs text-muted-foreground">
            {selectedTools.length} selected
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Loading tools...</span>
          </div>
        ) : (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {Object.entries(groupedTools).map(([category, tools]) => (
              <ToolCategory
                key={category}
                category={category}
                tools={tools}
                selectedTools={selectedTools}
                onToolToggle={handleToolToggle}
                onSelectAll={() => handleSelectAll(category)}
              />
            ))}

            {availableTools.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                No tools available. Connect to MCP servers in Settings to add more tools.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface ToolCategoryProps {
  category: string;
  tools: ToolOption[];
  selectedTools: string[];
  onToolToggle: (toolId: string) => void;
  onSelectAll: () => void;
}

function ToolCategory({ category, tools, selectedTools, onToolToggle, onSelectAll }: ToolCategoryProps) {
  const allSelected = tools.every(t => selectedTools.includes(t.id));
  const someSelected = tools.some(t => selectedTools.includes(t.id));
  const isMcpCategory = tools[0]?.source === 'mcp';

  return (
    <div className="border rounded-md overflow-hidden">
      {/* Category Header */}
      <button
        onClick={onSelectAll}
        className={cn(
          'w-full px-3 py-2 flex items-center justify-between',
          'bg-muted/50 hover:bg-muted transition-colors text-left',
          isMcpCategory && 'border-l-2 border-l-violet-500'
        )}
      >
        <div className="flex items-center gap-2">
          {isMcpCategory ? (
            <Plug className="h-3.5 w-3.5 text-violet-500" />
          ) : (
            CATEGORY_ICONS[tools[0]?.category] || <Wrench className="h-3.5 w-3.5" />
          )}
          <span className="text-sm font-medium">{category}</span>
          <span className="text-xs text-muted-foreground">
            ({tools.length})
          </span>
        </div>
        <div
          className={cn(
            'h-4 w-4 rounded border flex items-center justify-center transition-colors',
            allSelected
              ? 'bg-primary border-primary'
              : someSelected
              ? 'bg-primary/50 border-primary'
              : 'border-input'
          )}
        >
          {(allSelected || someSelected) && (
            <Check className="h-3 w-3 text-primary-foreground" />
          )}
        </div>
      </button>

      {/* Tools List */}
      <div className="divide-y">
        {tools.map((tool) => (
          <label
            key={tool.id}
            className={cn(
              'flex items-start gap-3 px-3 py-2 cursor-pointer',
              'hover:bg-muted/30 transition-colors'
            )}
          >
            <input
              type="checkbox"
              checked={selectedTools.includes(tool.id)}
              onChange={() => onToolToggle(tool.id)}
              className="mt-0.5 rounded border-gray-300"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium truncate">{tool.name}</span>
                {tool.source === 'mcp' && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-violet-100 dark:bg-violet-900 text-violet-700 dark:text-violet-300 rounded">
                    MCP
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground line-clamp-2">
                {tool.description}
              </p>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    document_search: 'Document Search',
    document_retrieval: 'Document Retrieval',
    web_search: 'Web Search',
    general: 'General',
    file_operations: 'File Operations',
    external_api: 'External API',
  };
  return labels[category] || category;
}

export default AgentConfig;
