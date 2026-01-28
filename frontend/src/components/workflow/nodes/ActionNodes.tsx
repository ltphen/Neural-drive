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

// Run Agent Action
export const RunAgentNode = memo(function RunAgentNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as {
    agent_prompt?: string;
    max_iterations?: number;
    tools?: string[];
  };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-white/50 dark:bg-black/20 rounded p-1.5 space-y-0.5">
        {config.agent_prompt && (
          <p className="text-muted-foreground line-clamp-1">
            {config.agent_prompt.slice(0, 40)}
            {config.agent_prompt.length > 40 ? '...' : ''}
          </p>
        )}
        <div className="flex gap-2">
          {config.max_iterations && (
            <span className="text-muted-foreground">
              Max: {config.max_iterations} iters
            </span>
          )}
          {config.tools && config.tools.length > 0 && (
            <span className="text-muted-foreground">
              {config.tools.length} tool{config.tools.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>
    </BaseNode>
  );
});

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
