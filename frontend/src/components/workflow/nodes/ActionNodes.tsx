'use client';

import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { FlowNodeData } from '@/types/flow';
import { BaseNode } from './BaseNode';

/**
 * Action Node Components
 */

// Generate Summary Action
export const GenerateSummaryNode = memo(function GenerateSummaryNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    max_length?: number;
    style?: string;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.style && (
          <p className="text-muted-foreground capitalize">
            Style: {config.style.replace('_', ' ')}
          </p>
        )}
        {config.max_length && (
          <p className="text-muted-foreground">
            Max: {config.max_length} words
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// Organize Files Action
export const OrganizeFilesNode = memo(function OrganizeFilesNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { rules?: unknown[] };
  const ruleCount = config.rules?.length || 0;

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5">
        <p className="text-muted-foreground">
          {ruleCount} rule{ruleCount !== 1 ? 's' : ''} configured
        </p>
      </div>
    </BaseNode>
  );
});

// Generate Document Action
export const GenerateDocumentNode = memo(function GenerateDocumentNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { template_id?: string };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5">
        <p className="text-muted-foreground">
          {config.template_id
            ? `Template: ${config.template_id.slice(0, 8)}...`
            : 'No template selected'}
        </p>
      </div>
    </BaseNode>
  );
});

// Send Notification Action
export const SendNotificationNode = memo(function SendNotificationNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    channel?: string;
    recipients?: string[];
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        <p className="text-muted-foreground capitalize">
          Via: {config.channel || 'email'}
        </p>
        {config.recipients && config.recipients.length > 0 && (
          <p className="text-muted-foreground">
            {config.recipients.length} recipient
            {config.recipients.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// Custom comparison for RunAgentNode to ensure re-render when config changes
function areAgentPropsEqual(
  prevProps: NodeProps<FlowNodeData>,
  nextProps: NodeProps<FlowNodeData>
): boolean {
  if (prevProps.selected !== nextProps.selected) return false;
  if (prevProps.data.label !== nextProps.data.label) return false;

  const prevConfig = prevProps.data.config as Record<string, unknown>;
  const nextConfig = nextProps.data.config as Record<string, unknown>;

  if (prevConfig?.agent_prompt !== nextConfig?.agent_prompt) return false;
  if (prevConfig?.max_iterations !== nextConfig?.max_iterations) return false;
  if (JSON.stringify(prevConfig?.tools) !== JSON.stringify(nextConfig?.tools)) return false;

  return true;
}

// Run Agent Action
export const RunAgentNode = memo(function RunAgentNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    agent_prompt?: string;
    max_iterations?: number;
    tools?: string[];
  };

  const isConfigured = config.agent_prompt && config.agent_prompt.length > 0;
  const toolCount = config.tools?.length || 0;
  const builtinCount = config.tools?.filter(t => t.startsWith('builtin:')).length || 0;
  const mcpCount = toolCount - builtinCount;

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-1">
        {isConfigured ? (
          <>
            <p className="text-muted-foreground line-clamp-2">
              {config.agent_prompt!.slice(0, 60)}
              {config.agent_prompt!.length > 60 ? '...' : ''}
            </p>
            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-muted-foreground/70">
              <span>Max {config.max_iterations || 10} iters</span>
              {toolCount > 0 && (
                <span>
                  {builtinCount > 0 && `${builtinCount} builtin`}
                  {builtinCount > 0 && mcpCount > 0 && ', '}
                  {mcpCount > 0 && `${mcpCount} MCP`}
                </span>
              )}
              {toolCount === 0 && (
                <span className="text-amber-600 dark:text-amber-400">No tools</span>
              )}
            </div>
          </>
        ) : (
          <p className="text-muted-foreground italic">
            Not configured
          </p>
        )}
      </div>
    </BaseNode>
  );
}, areAgentPropsEqual);

// Extract Fields Action
export const ExtractFieldsNode = memo(function ExtractFieldsNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    ai_table_id?: string;
    columns?: Array<{ id: string; name: string }>;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.ai_table_id && (
          <p className="text-muted-foreground">
            Table: {config.ai_table_id.slice(0, 8)}...
          </p>
        )}
        {config.columns && config.columns.length > 0 && (
          <p className="text-muted-foreground">
            {config.columns.length} field{config.columns.length !== 1 ? 's' : ''} to extract
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// Classify Document Action
export const ClassifyDocumentNode = memo(function ClassifyDocumentNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    categories?: string[];
    multi_label?: boolean;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.categories && config.categories.length > 0 && (
          <p className="text-muted-foreground">
            {config.categories.length} categor{config.categories.length !== 1 ? 'ies' : 'y'}
          </p>
        )}
        {config.multi_label && (
          <p className="text-muted-foreground">Multi-label enabled</p>
        )}
      </div>
    </BaseNode>
  );
});

// Run Python Action
export const RunPythonNode = memo(function RunPythonNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    code?: string;
    timeout_seconds?: number;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.code && (
          <p className="text-muted-foreground font-mono line-clamp-2">
            {config.code.slice(0, 60)}
            {config.code.length > 60 ? '...' : ''}
          </p>
        )}
        {config.timeout_seconds && (
          <p className="text-muted-foreground">
            Timeout: {config.timeout_seconds}s
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// HTTP Request Action
export const HttpRequestNode = memo(function HttpRequestNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    url?: string;
    method?: string;
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        <div className="flex items-center gap-2">
          {config.method && (
            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-medium">
              {config.method}
            </span>
          )}
        </div>
        {config.url && (
          <p className="text-muted-foreground line-clamp-1 break-all">
            {config.url}
          </p>
        )}
      </div>
    </BaseNode>
  );
});

// Export all action nodes grouped
export const ActionNodes = {
  action_generate_summary: GenerateSummaryNode,
  action_organize_files: OrganizeFilesNode,
  action_generate_document: GenerateDocumentNode,
  action_send_notification: SendNotificationNode,
  action_run_agent: RunAgentNode,
  action_extract_fields: ExtractFieldsNode,
  action_classify_document: ClassifyDocumentNode,
  action_run_python: RunPythonNode,
  action_http_request: HttpRequestNode,
};
