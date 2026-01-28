'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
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
  AlertCircle,
  TableProperties,
  Tags,
  Code,
  Globe,
  Split,
  Layers,
  Filter as FilterIcon,
} from 'lucide-react';
import type { FlowNodeData, NodeCategory } from '@/types/flow';
import { cn } from '@/lib/utils';
import { nodeDefinitions } from './index';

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
  TableProperties,
  Tags,
  Code,
  Globe,
  Split,
  Layers,
  FilterIcon,
};

// Category styles
// Category styles - Updated for Forma Design (Light Theme Clean Look)
const categoryStyles: Record<
  NodeCategory,
  { bg: string; border: string; handle: string; iconBg: string; text: string }
> = {
  trigger: {
    bg: 'bg-white',
    border: 'border-orange-200 shadow-sm hover:border-orange-400',
    handle: 'bg-orange-500',
    iconBg: 'bg-orange-50 text-orange-600',
    text: 'text-gray-900',
  },
  action: {
    bg: 'bg-white',
    border: 'border-blue-200 shadow-sm hover:border-blue-400',
    handle: 'bg-blue-500',
    iconBg: 'bg-blue-50 text-blue-600',
    text: 'text-gray-900',
  },
  control: {
    bg: 'bg-white',
    border: 'border-purple-200 shadow-sm hover:border-purple-400',
    handle: 'bg-purple-500',
    iconBg: 'bg-purple-50 text-purple-600',
    text: 'text-gray-900',
  },
  mcp: {
    bg: 'bg-white',
    border: 'border-pink-200 shadow-sm hover:border-pink-400',
    handle: 'bg-pink-500',
    iconBg: 'bg-pink-50 text-pink-600',
    text: 'text-gray-900',
  },
};

interface BaseNodeProps extends NodeProps<FlowNodeData> {
  children?: React.ReactNode;
}

export const BaseNode = memo(function BaseNode({
  data,
  selected,
  children,
}: BaseNodeProps) {
  const definition = nodeDefinitions[data.nodeType];
  const category = definition?.category || 'action';
  const styles = categoryStyles[category];
  const IconComponent = iconMap[definition?.icon || 'FileText'] || FileText;

  const isTrigger = category === 'trigger';
  const isCondition = data.nodeType === 'condition';
  const hasError = !data.isValid && data.validationErrors?.length;

  return (
    <div
      className={cn(
        'relative min-w-[240px] rounded-xl border transition-all duration-200 flex flex-col',
        styles.bg,
        styles.border,
        selected && 'ring-2 ring-orange-500 ring-offset-2 border-orange-500 shadow-md',
        hasError && 'border-red-500 ring-red-500',
        "group"
      )}
    >
      {/* Input Handle (not for triggers) */}
      {!isTrigger && (
        <Handle
          type="target"
          position={Position.Top}
          className={cn(
            'w-3 h-3 rounded-full border-2 border-white',
            styles.handle
          )}
        />
      )}

      {/* Node Content */}
      <div className="p-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-2">
          <div
            className={cn(
              'p-2 rounded-lg flex items-center justify-center transition-colors',
              styles.iconBg
            )}
          >
            <IconComponent className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className={cn("font-semibold text-sm truncate", styles.text)}>{data.label}</span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{category}</span>
          </div>

          {hasError && (
            <AlertCircle className="w-4 h-4 text-red-500 ml-auto shrink-0" />
          )}
        </div>

        {/* Description */}
        {data.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {data.description}
          </p>
        )}

        {/* Custom children (for additional content) */}
        {children}

        {/* Validation errors */}
        {hasError && (
          <div className="mt-2 text-xs text-red-600 dark:text-red-400">
            {data.validationErrors?.slice(0, 2).map((err, i) => (
              <p key={i}>• {err}</p>
            ))}
          </div>
        )}
      </div>

      {/* Output Handle */}
      {isCondition ? (
        <>
          {/* True branch */}
          <Handle
            type="source"
            position={Position.Bottom}
            id="true"
            className={cn(
              'w-3 h-3 rounded-full border-2 border-white',
              'bg-green-500',
              '!left-[30%]'
            )}
          />
          {/* False branch */}
          <Handle
            type="source"
            position={Position.Bottom}
            id="false"
            className={cn(
              'w-3 h-3 rounded-full border-2 border-white',
              'bg-red-500',
              '!left-[70%]'
            )}
          />
          {/* Branch labels */}
          <div className="absolute -bottom-5 left-[25%] text-xs text-green-600">
            Yes
          </div>
          <div className="absolute -bottom-5 left-[65%] text-xs text-red-600">
            No
          </div>
        </>
      ) : (
        <Handle
          type="source"
          position={Position.Bottom}
          className={cn(
            'w-3 h-3 rounded-full border-2 border-white',
            styles.handle
          )}
        />
      )}
    </div>
  );
});

export default BaseNode;
