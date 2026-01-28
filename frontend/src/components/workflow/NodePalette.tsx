'use client';

import { useState } from 'react';
import {
  Upload,
  CheckCircle,
  FolderSync,
  Clock,
  Play,
  Webhook,
  FileText,
  FolderTree,
  FilePlus,
  Bell,
  Bot,
  GitBranch,
  Timer,
  Repeat,
  Shuffle,
  Plug,
  ChevronDown,
  ChevronRight,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { nodeDefinitions, getNodesByCategory } from './nodes';
import type { FlowNodeType, NodeCategory } from '@/types/flow';
import { Input } from '@/components/ui/Input';

// Icon mapping
const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Upload,
  CheckCircle,
  FolderSync,
  Clock,
  Play,
  Webhook,
  FileText,
  FolderTree,
  FilePlus,
  Bell,
  Bot,
  GitBranch,
  Timer,
  Repeat,
  Shuffle,
  Plug,
};

// Category metadata - Updated for Forma Design
const categoryMeta: Record<
  NodeCategory,
  { label: string; color: string; bgColor: string; borderColor: string }
> = {
  trigger: {
    label: 'Triggers',
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-100',
  },
  action: {
    label: 'Actions',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-100',
  },
  control: {
    label: 'Control Flow',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-100',
  },
  mcp: {
    label: 'MCP Tools',
    color: 'text-pink-600',
    bgColor: 'bg-pink-50',
    borderColor: 'border-pink-100',
  },
};

interface NodePaletteProps {
  className?: string;
}

export function NodePalette({ className }: NodePaletteProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<NodeCategory>>(
    new Set(['trigger', 'action', 'control', 'mcp'])
  );

  const toggleCategory = (category: NodeCategory) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const handleDragStart = (
    event: React.DragEvent,
    nodeType: FlowNodeType
  ) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  // Filter nodes based on search query
  const filterNodes = (category: NodeCategory) => {
    const nodes = getNodesByCategory(category);
    if (!searchQuery.trim()) return nodes;

    const query = searchQuery.toLowerCase();
    return nodes.filter(
      (node) =>
        node.label.toLowerCase().includes(query) ||
        node.description.toLowerCase().includes(query)
    );
  };

  const categories: NodeCategory[] = ['trigger', 'action', 'control', 'mcp'];

  return (
    <div className={cn('flex flex-col h-full', className)}>
      {/* Search */}
      <div className="p-3 border-b">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search nodes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
      </div>

      {/* Node Categories */}
      <div className="flex-1 overflow-auto p-2 space-y-2">
        {categories.map((category) => {
          const meta = categoryMeta[category];
          const nodes = filterNodes(category);
          const isExpanded = expandedCategories.has(category);

          if (nodes.length === 0 && searchQuery) return null;

          return (

            <div key={category} className="mb-4">
              {/* Category Header */}
              <button
                onClick={() => toggleCategory(category)}
                className={cn(
                  'w-full flex items-center justify-between px-2 py-1.5 text-sm font-semibold mb-1',
                  meta.color
                )}
              >
                <span>{meta.label}</span>
                {isExpanded ? (
                  <ChevronDown className={cn("h-4 w-4", meta.color)} />
                ) : (
                  <ChevronRight className={cn("h-4 w-4", meta.color)} />
                )}
              </button>

              {/* Category Nodes */}
              {isExpanded && (
                <div className="space-y-2 px-1">
                  {nodes.map((node) => {
                    const IconComponent = iconMap[node.icon] || FileText;

                    return (
                      <div
                        key={node.type}
                        draggable
                        onDragStart={(e) => handleDragStart(e, node.type)}
                        className={cn(
                          'flex items-start gap-3 p-3 rounded-xl cursor-grab bg-white',
                          'border border-transparent shadow-sm',
                          'hover:border-gray-200 hover:shadow-md',
                          'active:cursor-grabbing',
                          'transition-all duration-200 group'
                        )}
                      >
                        <div
                          className={cn(
                            'p-2 rounded-lg flex-shrink-0 transition-colors',
                            meta.bgColor
                          )}
                        >
                          <IconComponent className={cn('h-5 w-5', meta.color)} />
                        </div>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className="text-sm font-semibold text-gray-900 leading-none mb-1 group-hover:text-primary transition-colors">
                            {node.label}
                          </p>
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {node.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {nodes.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      No matching nodes
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Help Text */}
      <div className="p-3 border-t bg-muted/30">
        <p className="text-xs text-muted-foreground text-center">
          Drag nodes onto the canvas to build your workflow
        </p>
      </div>
    </div>
  );
}

export default NodePalette;
