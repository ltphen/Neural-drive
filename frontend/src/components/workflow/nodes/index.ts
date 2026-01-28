/**
 * Node type registry and definitions
 */
import type { NodeDefinition, FlowNodeType, NodeConfig } from '@/types/flow';

// Node definitions with default configs
export const nodeDefinitions: Record<FlowNodeType, NodeDefinition> = {
  // ============================================
  // Trigger Nodes
  // ============================================
  trigger_file_uploaded: {
    type: 'trigger_file_uploaded',
    label: 'File Uploaded',
    description: 'Triggers when a new file is uploaded',
    category: 'trigger',
    icon: 'Upload',
    color: '#10b981', // emerald-500
    defaultConfig: {
      folder_id: undefined,
      file_types: [],
    },
    configSchema: {
      folder_id: {
        type: 'string',
        label: 'Folder',
        description: 'Limit trigger to specific folder (optional)',
      },
      file_types: {
        type: 'multiselect',
        label: 'File Types',
        description: 'Filter by file types (leave empty for all)',
        options: [
          { value: 'pdf', label: 'PDF' },
          { value: 'docx', label: 'Word Document' },
          { value: 'txt', label: 'Text File' },
          { value: 'md', label: 'Markdown' },
          { value: 'csv', label: 'CSV' },
          { value: 'xlsx', label: 'Excel' },
        ],
      },
    },
  },
  trigger_file_processed: {
    type: 'trigger_file_processed',
    label: 'File Processed',
    description: 'Triggers after a file has been processed',
    category: 'trigger',
    icon: 'CheckCircle',
    color: '#10b981',
    defaultConfig: {
      folder_id: undefined,
    },
    configSchema: {
      folder_id: {
        type: 'string',
        label: 'Folder',
        description: 'Limit trigger to specific folder (optional)',
      },
    },
  },
  trigger_folder_changed: {
    type: 'trigger_folder_changed',
    label: 'Folder Changed',
    description: 'Triggers when folder contents change',
    category: 'trigger',
    icon: 'FolderSync',
    color: '#10b981',
    defaultConfig: {
      folder_id: '',
      watch_subfolders: false,
    },
    configSchema: {
      folder_id: {
        type: 'string',
        label: 'Folder',
        description: 'Folder to watch',
        required: true,
      },
      watch_subfolders: {
        type: 'boolean',
        label: 'Watch Subfolders',
        description: 'Also trigger for changes in subfolders',
        defaultValue: false,
      },
    },
  },
  trigger_scheduled: {
    type: 'trigger_scheduled',
    label: 'Scheduled',
    description: 'Triggers on a schedule (cron or interval)',
    category: 'trigger',
    icon: 'Clock',
    color: '#10b981',
    defaultConfig: {
      cron: undefined,
      interval_minutes: 60,
    },
    configSchema: {
      cron: {
        type: 'string',
        label: 'Cron Expression',
        description: 'Cron expression (e.g., "0 9 * * *" for 9 AM daily)',
      },
      interval_minutes: {
        type: 'number',
        label: 'Interval (minutes)',
        description: 'Run every N minutes (used if no cron)',
        defaultValue: 60,
        validation: { min: 1, max: 43200 },
      },
    },
  },
  trigger_manual: {
    type: 'trigger_manual',
    label: 'Manual Trigger',
    description: 'Triggered manually by user action',
    category: 'trigger',
    icon: 'Play',
    color: '#10b981',
    defaultConfig: {},
  },
  trigger_webhook: {
    type: 'trigger_webhook',
    label: 'Webhook',
    description: 'Triggers via external HTTP request',
    category: 'trigger',
    icon: 'Webhook',
    color: '#10b981',
    defaultConfig: {
      secret: undefined,
      allowed_ips: [],
    },
    configSchema: {
      secret: {
        type: 'string',
        label: 'Secret Token',
        description: 'Optional secret for webhook verification',
      },
      allowed_ips: {
        type: 'multiselect',
        label: 'Allowed IPs',
        description: 'IP addresses allowed to call webhook (empty = all)',
      },
    },
  },

  // ============================================
  // Action Nodes
  // ============================================
  action_generate_summary: {
    type: 'action_generate_summary',
    label: 'Generate Summary',
    description: 'Generate a summary of the document',
    category: 'action',
    icon: 'FileText',
    color: '#3b82f6', // blue-500
    defaultConfig: {
      max_length: 500,
      style: 'concise',
      output_folder_id: undefined,
    },
    configSchema: {
      max_length: {
        type: 'number',
        label: 'Max Length',
        description: 'Maximum summary length in words',
        defaultValue: 500,
        validation: { min: 50, max: 2000 },
      },
      style: {
        type: 'select',
        label: 'Style',
        description: 'Summary style',
        defaultValue: 'concise',
        options: [
          { value: 'concise', label: 'Concise' },
          { value: 'detailed', label: 'Detailed' },
          { value: 'bullet_points', label: 'Bullet Points' },
        ],
      },
      output_folder_id: {
        type: 'string',
        label: 'Output Folder',
        description: 'Save summary to folder (optional)',
      },
    },
  },
  action_organize_files: {
    type: 'action_organize_files',
    label: 'Organize Files',
    description: 'Move files based on rules',
    category: 'action',
    icon: 'FolderTree',
    color: '#3b82f6',
    defaultConfig: {
      rules: [],
    },
    configSchema: {
      rules: {
        type: 'json',
        label: 'Organization Rules',
        description: 'Rules for organizing files (JSON array)',
      },
    },
  },
  action_generate_document: {
    type: 'action_generate_document',
    label: 'Generate Document',
    description: 'Create a document from template',
    category: 'action',
    icon: 'FilePlus',
    color: '#3b82f6',
    defaultConfig: {
      template_id: undefined,
      output_folder_id: undefined,
      variables: {},
    },
    configSchema: {
      template_id: {
        type: 'string',
        label: 'Template',
        description: 'Template to use for generation',
        required: true,
      },
      output_folder_id: {
        type: 'string',
        label: 'Output Folder',
        description: 'Folder to save generated document',
      },
      variables: {
        type: 'json',
        label: 'Variables',
        description: 'Template variables (JSON object)',
      },
    },
  },
  action_send_notification: {
    type: 'action_send_notification',
    label: 'Send Notification',
    description: 'Send alerts via email, webhook, or Slack',
    category: 'action',
    icon: 'Bell',
    color: '#3b82f6',
    defaultConfig: {
      channel: 'email',
      recipients: [],
      message_template: '',
    },
    configSchema: {
      channel: {
        type: 'select',
        label: 'Channel',
        description: 'Notification channel',
        defaultValue: 'email',
        options: [
          { value: 'email', label: 'Email' },
          { value: 'webhook', label: 'Webhook' },
          { value: 'slack', label: 'Slack' },
        ],
      },
      recipients: {
        type: 'multiselect',
        label: 'Recipients',
        description: 'Email addresses or webhook URLs',
      },
      message_template: {
        type: 'string',
        label: 'Message Template',
        description: 'Message template with {{variables}}',
      },
    },
  },
  action_run_agent: {
    type: 'action_run_agent',
    label: 'Run Agent',
    description: 'Execute a custom AI agent',
    category: 'action',
    icon: 'Bot',
    color: '#3b82f6',
    defaultConfig: {
      agent_prompt: '',
      max_iterations: 10,
      tools: [],
    },
    configSchema: {
      agent_prompt: {
        type: 'string',
        label: 'Agent Prompt',
        description: 'Instructions for the agent',
        required: true,
      },
      max_iterations: {
        type: 'number',
        label: 'Max Iterations',
        description: 'Maximum agent iterations',
        defaultValue: 10,
        validation: { min: 1, max: 100 },
      },
      tools: {
        type: 'multiselect',
        label: 'Available Tools',
        description: 'Tools the agent can use',
      },
    },
  },
  action_extract_fields: {
    type: 'action_extract_fields',
    label: 'Extract Fields',
    description: 'Extract structured data from documents using AI',
    category: 'action',
    icon: 'TableProperties',
    color: '#3b82f6',
    defaultConfig: {
      ai_table_id: undefined,
      columns: [],
    },
    configSchema: {
      ai_table_id: {
        type: 'string',
        label: 'AI Table',
        description: 'Select an AI Table to use its schema',
      },
      columns: {
        type: 'json',
        label: 'Extraction Columns',
        description: 'Fields to extract (JSON array)',
      },
    },
  },
  action_classify_document: {
    type: 'action_classify_document',
    label: 'Classify Document',
    description: 'Classify documents into categories using AI',
    category: 'action',
    icon: 'Tags',
    color: '#3b82f6',
    defaultConfig: {
      categories: [],
      prompt: '',
      multi_label: false,
    },
    configSchema: {
      categories: {
        type: 'multiselect',
        label: 'Categories',
        description: 'Available classification categories',
        required: true,
      },
      prompt: {
        type: 'string',
        label: 'Classification Prompt',
        description: 'Additional instructions for classification',
      },
      multi_label: {
        type: 'boolean',
        label: 'Multi-label',
        description: 'Allow multiple categories per document',
        defaultValue: false,
      },
    },
  },
  action_run_python: {
    type: 'action_run_python',
    label: 'Run Python',
    description: 'Execute custom Python code',
    category: 'action',
    icon: 'Code',
    color: '#3b82f6',
    defaultConfig: {
      code: '# Access context via `ctx` variable\n# Return result as dict\nresult = {"output": ctx.get("input", "")}\nreturn result',
      timeout_seconds: 30,
    },
    configSchema: {
      code: {
        type: 'string',
        label: 'Python Code',
        description: 'Python code to execute',
        required: true,
      },
      timeout_seconds: {
        type: 'number',
        label: 'Timeout (seconds)',
        description: 'Maximum execution time',
        defaultValue: 30,
        validation: { min: 1, max: 300 },
      },
    },
  },
  action_http_request: {
    type: 'action_http_request',
    label: 'HTTP Request',
    description: 'Make an HTTP request to an external service',
    category: 'action',
    icon: 'Globe',
    color: '#3b82f6',
    defaultConfig: {
      url: '',
      method: 'POST',
      headers: {},
      body_template: '',
    },
    configSchema: {
      url: {
        type: 'string',
        label: 'URL',
        description: 'Request URL (supports {{variables}})',
        required: true,
      },
      method: {
        type: 'select',
        label: 'Method',
        description: 'HTTP method',
        defaultValue: 'POST',
        options: [
          { value: 'GET', label: 'GET' },
          { value: 'POST', label: 'POST' },
          { value: 'PUT', label: 'PUT' },
          { value: 'DELETE', label: 'DELETE' },
          { value: 'PATCH', label: 'PATCH' },
        ],
      },
      headers: {
        type: 'json',
        label: 'Headers',
        description: 'Request headers (JSON object)',
      },
      body_template: {
        type: 'string',
        label: 'Body Template',
        description: 'Request body with {{variables}}',
      },
    },
  },

  // ============================================
  // Control Flow Nodes
  // ============================================
  condition: {
    type: 'condition',
    label: 'Condition',
    description: 'Branch based on a condition',
    category: 'control',
    icon: 'GitBranch',
    color: '#f59e0b', // amber-500
    defaultConfig: {
      expression: '',
      true_label: 'Yes',
      false_label: 'No',
    },
    configSchema: {
      expression: {
        type: 'string',
        label: 'Expression',
        description: 'JavaScript expression that evaluates to true/false',
        required: true,
      },
      true_label: {
        type: 'string',
        label: 'True Label',
        description: 'Label for the true branch',
        defaultValue: 'Yes',
      },
      false_label: {
        type: 'string',
        label: 'False Label',
        description: 'Label for the false branch',
        defaultValue: 'No',
      },
    },
  },
  delay: {
    type: 'delay',
    label: 'Delay',
    description: 'Wait for a specified duration',
    category: 'control',
    icon: 'Timer',
    color: '#f59e0b',
    defaultConfig: {
      duration_seconds: 60,
    },
    configSchema: {
      duration_seconds: {
        type: 'number',
        label: 'Duration (seconds)',
        description: 'How long to wait',
        required: true,
        defaultValue: 60,
        validation: { min: 1, max: 86400 },
      },
    },
  },
  loop: {
    type: 'loop',
    label: 'Loop',
    description: 'Iterate over a collection',
    category: 'control',
    icon: 'Repeat',
    color: '#f59e0b',
    defaultConfig: {
      collection_path: '',
      item_variable: 'item',
      max_iterations: 100,
    },
    configSchema: {
      collection_path: {
        type: 'string',
        label: 'Collection Path',
        description: 'Path to the collection to iterate (e.g., data.items)',
        required: true,
      },
      item_variable: {
        type: 'string',
        label: 'Item Variable',
        description: 'Variable name for current item',
        defaultValue: 'item',
      },
      max_iterations: {
        type: 'number',
        label: 'Max Iterations',
        description: 'Maximum number of iterations',
        defaultValue: 100,
        validation: { min: 1, max: 10000 },
      },
    },
  },
  transform: {
    type: 'transform',
    label: 'Transform',
    description: 'Map and transform data',
    category: 'control',
    icon: 'Shuffle',
    color: '#f59e0b',
    defaultConfig: {
      mappings: [],
    },
    configSchema: {
      mappings: {
        type: 'json',
        label: 'Mappings',
        description:
          'Array of {source, target, transform?} objects',
      },
    },
  },
  parallel: {
    type: 'parallel',
    label: 'Parallel',
    description: 'Execute multiple branches in parallel',
    category: 'control',
    icon: 'Split',
    color: '#f59e0b',
    defaultConfig: {
      branches: [],
      wait_all: true,
    },
    configSchema: {
      branches: {
        type: 'multiselect',
        label: 'Branches',
        description: 'Parallel execution branches',
      },
      wait_all: {
        type: 'boolean',
        label: 'Wait for All',
        description: 'Wait for all branches to complete',
        defaultValue: true,
      },
    },
  },
  map_reduce: {
    type: 'map_reduce',
    label: 'Map/Reduce',
    description: 'Process collection items and aggregate results',
    category: 'control',
    icon: 'Layers',
    color: '#f59e0b',
    defaultConfig: {
      collection_path: '',
      map_action: '',
      reduce_action: '',
    },
    configSchema: {
      collection_path: {
        type: 'string',
        label: 'Collection Path',
        description: 'Path to collection (e.g., data.items)',
        required: true,
      },
      map_action: {
        type: 'string',
        label: 'Map Action',
        description: 'Action to apply to each item',
      },
      reduce_action: {
        type: 'string',
        label: 'Reduce Action',
        description: 'Action to aggregate results',
      },
    },
  },
  filter: {
    type: 'filter',
    label: 'Filter',
    description: 'Filter items based on conditions',
    category: 'control',
    icon: 'FilterIcon',
    color: '#f59e0b',
    defaultConfig: {
      expression: '',
      collection_path: '',
    },
    configSchema: {
      expression: {
        type: 'string',
        label: 'Filter Expression',
        description: 'Expression to filter items (e.g., item.status == "active")',
        required: true,
      },
      collection_path: {
        type: 'string',
        label: 'Collection Path',
        description: 'Path to collection to filter',
      },
    },
  },

  // ============================================
  // MCP Tool Node
  // ============================================
  mcp_tool: {
    type: 'mcp_tool',
    label: 'MCP Tool',
    description: 'Execute a tool from an MCP server',
    category: 'mcp',
    icon: 'Plug',
    color: '#8b5cf6', // violet-500
    defaultConfig: {
      server_id: '',
      tool_name: '',
      arguments: {},
    },
    configSchema: {
      server_id: {
        type: 'string',
        label: 'MCP Server',
        description: 'Select an MCP server',
        required: true,
      },
      tool_name: {
        type: 'string',
        label: 'Tool',
        description: 'Select a tool from the server',
        required: true,
      },
      arguments: {
        type: 'json',
        label: 'Arguments',
        description: 'Tool arguments (JSON object)',
      },
    },
  },
};

// Helper to get nodes by category
export const getNodesByCategory = (category: string): NodeDefinition[] => {
  return Object.values(nodeDefinitions).filter((def) => def.category === category);
};

// Export node types
export { TriggerNodes } from './TriggerNodes';
export { ActionNodes } from './ActionNodes';
export { ControlNodes } from './ControlNodes';
export { MCPToolNode } from './MCPToolNode';
export { BaseNode } from './BaseNode';
