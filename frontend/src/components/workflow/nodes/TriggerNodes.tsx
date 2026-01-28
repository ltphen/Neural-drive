'use client';

import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { FlowNodeData } from '@/types/flow';
import { BaseNode } from './BaseNode';
import { cn } from '@/lib/utils';

/**
 * Trigger Node Components
 * All trigger nodes use BaseNode with optional customization
 */

// File Uploaded Trigger
export const FileUploadedNode = memo(function FileUploadedNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { folder_id?: string; file_types?: string[] };

  return (
    <BaseNode {...props}>
      {(config.folder_id || (config.file_types && config.file_types.length > 0)) && (
        <div className="mt-2 text-xs bg-gray-50 rounded p-2 border border-gray-100">
          {config.file_types && config.file_types.length > 0 && (
            <p className="text-muted-foreground font-medium">
              Types: <span className="text-foreground">{config.file_types.join(', ')}</span>
            </p>
          )}
        </div>
      )}
    </BaseNode>
  );
});

// File Processed Trigger
export const FileProcessedNode = memo(function FileProcessedNode(
  props: NodeProps<FlowNodeData>
) {
  return <BaseNode {...props} />;
});

// Folder Changed Trigger
export const FolderChangedNode = memo(function FolderChangedNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { folder_id?: string; watch_subfolders?: boolean };

  return (
    <BaseNode {...props}>
      {config.folder_id && (
        <div className="mt-2 text-xs bg-gray-50 rounded p-2 border border-gray-100">
          <p className="text-muted-foreground truncate font-medium">
            Folder: <span className="text-foreground">{config.folder_id.slice(0, 8)}...</span>
          </p>
          {config.watch_subfolders && (
            <p className="text-muted-foreground mt-0.5">Including subfolders</p>
          )}
        </div>
      )}
    </BaseNode>
  );
});

// Scheduled Trigger
export const ScheduledNode = memo(function ScheduledNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { cron?: string; interval_minutes?: number };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-gray-50 rounded p-2 border border-gray-100">
        {config.cron ? (
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Cron:</span>
            <code className="text-foreground bg-gray-100 px-1 rounded">{config.cron}</code>
          </div>
        ) : config.interval_minutes ? (
          <p className="text-muted-foreground font-medium">
            Every <span className="text-foreground">{config.interval_minutes}</span> minutes
          </p>
        ) : (
          <p className="text-muted-foreground italic">Not configured</p>
        )}
      </div>
    </BaseNode>
  );
});

// Manual Trigger
export const ManualNode = memo(function ManualNode(
  props: NodeProps<FlowNodeData>
) {
  return <BaseNode {...props} />;
});

// Webhook Trigger
export const WebhookNode = memo(function WebhookNode(
  props: NodeProps<FlowNodeData>
) {
  const config = props.data.config as { secret?: string };

  return (
    <BaseNode {...props}>
      <div className="mt-2 text-xs bg-gray-50 rounded p-2 border border-gray-100">
        <p className={cn("font-medium", config.secret ? "text-green-600" : "text-amber-600")}>
          {config.secret ? '• Secret configured' : '• No authentication'}
        </p>
      </div>
    </BaseNode>
  );
});

// Export all trigger nodes grouped
export const TriggerNodes = {
  trigger_file_uploaded: FileUploadedNode,
  trigger_file_processed: FileProcessedNode,
  trigger_folder_changed: FolderChangedNode,
  trigger_scheduled: ScheduledNode,
  trigger_manual: ManualNode,
  trigger_webhook: WebhookNode,
};
