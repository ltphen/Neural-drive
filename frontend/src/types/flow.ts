/**
 * Type definitions for the Visual Workflow Builder
 */
import type { Node, Edge, XYPosition, Connection } from 'reactflow';

// ============================================
// Node Type Enums
// ============================================

export type TriggerNodeType =
  | 'trigger_file_uploaded'
  | 'trigger_file_processed'
  | 'trigger_folder_changed'
  | 'trigger_scheduled'
  | 'trigger_manual'
  | 'trigger_webhook';

export type ActionNodeType =
  | 'action_generate_summary'
  | 'action_organize_files'
  | 'action_generate_document'
  | 'action_send_notification'
  | 'action_run_agent'
  | 'action_extract_fields'
  | 'action_classify_document'
  | 'action_run_python'
  | 'action_http_request';

export type ControlNodeType = 'condition' | 'delay' | 'loop' | 'transform' | 'parallel' | 'map_reduce' | 'filter';

export type MCPNodeType = 'mcp_tool';

export type FlowNodeType =
  | TriggerNodeType
  | ActionNodeType
  | ControlNodeType
  | MCPNodeType;

// ============================================
// Node Category
// ============================================

export type NodeCategory = 'trigger' | 'action' | 'control' | 'mcp';

export function getNodeCategory(type: FlowNodeType): NodeCategory {
  if (type.startsWith('trigger_')) return 'trigger';
  if (type.startsWith('action_')) return 'action';
  if (type === 'mcp_tool') return 'mcp';
  return 'control';
}

// ============================================
// Node Configurations
// ============================================

// Trigger Configs
export interface FileUploadedConfig {
  folder_id?: string;
  file_types?: string[];
}

export interface FileProcessedConfig {
  folder_id?: string;
}

export interface FolderChangedConfig {
  folder_id: string;
  watch_subfolders?: boolean;
}

export interface ScheduledConfig {
  cron?: string;
  interval_minutes?: number;
}

export interface ManualConfig {}

export interface WebhookConfig {
  secret?: string;
  allowed_ips?: string[];
}

// Action Configs
export interface GenerateSummaryConfig {
  max_length?: number;
  style?: 'concise' | 'detailed' | 'bullet_points';
  output_folder_id?: string;
}

export interface OrganizeFilesConfig {
  rules?: Array<{
    condition: string;
    destination_folder_id: string;
  }>;
}

export interface GenerateDocumentConfig {
  template_id?: string;
  output_folder_id?: string;
  variables?: Record<string, string>;
}

export interface SendNotificationConfig {
  channel?: 'email' | 'webhook' | 'slack';
  recipients?: string[];
  message_template?: string;
}

export interface RunAgentConfig {
  agent_prompt?: string;
  max_iterations?: number;
  tools?: string[];
}

// New Action Configs
export interface ExtractFieldsConfig {
  ai_table_id?: string;
  columns?: Array<{
    id: string;
    name: string;
    extraction_prompt: string;
  }>;
}

export interface ClassifyDocumentConfig {
  categories: string[];
  prompt?: string;
  multi_label?: boolean;
}

export interface RunPythonConfig {
  code: string;
  timeout_seconds?: number;
}

export interface HttpRequestConfig {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body_template?: string;
}

// Control Configs
export interface ConditionConfig {
  expression: string;
  true_label?: string;
  false_label?: string;
}

export interface DelayConfig {
  duration_seconds: number;
}

export interface LoopConfig {
  collection_path: string;
  item_variable?: string;
  max_iterations?: number;
}

export interface TransformConfig {
  mappings: Array<{
    source: string;
    target: string;
    transform?: string;
  }>;
}

// New Control Configs
export interface ParallelConfig {
  branches: string[];
  wait_all?: boolean;
}

export interface MapReduceConfig {
  collection_path: string;
  map_action?: string;
  reduce_action?: string;
}

export interface FilterConfig {
  expression: string;
  collection_path?: string;
}

// MCP Tool Config
export interface MCPToolConfig {
  server_id: string;
  tool_name: string;
  arguments?: Record<string, unknown>;
}

export type NodeConfig =
  | FileUploadedConfig
  | FileProcessedConfig
  | FolderChangedConfig
  | ScheduledConfig
  | ManualConfig
  | WebhookConfig
  | GenerateSummaryConfig
  | OrganizeFilesConfig
  | GenerateDocumentConfig
  | SendNotificationConfig
  | RunAgentConfig
  | ExtractFieldsConfig
  | ClassifyDocumentConfig
  | RunPythonConfig
  | HttpRequestConfig
  | ConditionConfig
  | DelayConfig
  | LoopConfig
  | TransformConfig
  | ParallelConfig
  | MapReduceConfig
  | FilterConfig
  | MCPToolConfig;

// ============================================
// Flow Node Data
// ============================================

export interface FlowNodeData {
  label: string;
  nodeType: FlowNodeType;
  config: NodeConfig;
  description?: string;
  isValid?: boolean;
  validationErrors?: string[];
}

export type FlowNode = Node<FlowNodeData>;
export type FlowEdge = Edge<{
  label?: string;
  condition?: string;
}>;

// ============================================
// Node Definition Registry
// ============================================

export interface NodeDefinition {
  type: FlowNodeType;
  label: string;
  description: string;
  category: NodeCategory;
  icon: string;
  color: string;
  defaultConfig: NodeConfig;
  configSchema?: Record<string, ConfigFieldSchema>;
}

export interface ConfigFieldSchema {
  type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json';
  label: string;
  description?: string;
  required?: boolean;
  defaultValue?: unknown;
  options?: Array<{ value: string; label: string }>;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
}

// ============================================
// Flow State
// ============================================

export interface FlowState {
  // Data
  nodes: FlowNode[];
  edges: FlowEdge[];
  name: string;
  description: string;
  automationId: string | null;

  // UI State
  selectedNodeId: string | null;
  isPanelOpen: boolean;
  isDirty: boolean;
  validationErrors: string[];

  // Actions
  setName: (name: string) => void;
  setDescription: (description: string) => void;
  addNode: (type: FlowNodeType, position: XYPosition) => string;
  updateNode: (id: string, data: Partial<FlowNodeData>) => void;
  updateNodePosition: (id: string, position: XYPosition) => void;
  deleteNode: (id: string) => void;
  selectNode: (id: string | null) => void;
  addEdge: (connection: Connection) => void;
  deleteEdge: (id: string) => void;
  onNodesChange: (changes: unknown[]) => void;
  onEdgesChange: (changes: unknown[]) => void;
  onConnect: (connection: Connection) => void;

  // Validation
  validate: () => boolean;

  // Serialization
  serializeForBackend: () => BackendFlowPayload;
  loadFromBackend: (automation: BackendAutomation, flowDefinition?: FlowDefinition) => void;
  reset: () => void;
}

// ============================================
// Backend Serialization Types
// ============================================

export interface SerializedNode {
  id: string;
  type: FlowNodeType;
  position: XYPosition;
  data: FlowNodeData;
}

export interface SerializedEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
  data?: {
    condition?: string;
  };
}

export interface FlowDefinition {
  nodes: SerializedNode[];
  edges: SerializedEdge[];
  version: string;
}

export interface BackendFlowPayload {
  name: string;
  description?: string;
  trigger: {
    type: string;
    config: Record<string, unknown>;
  };
  actions: Array<{
    type: string;
    config: Record<string, unknown>;
    node_id: string;
    dependencies: string[];
    condition?: {
      expression: string;
      source_node: string;
    };
  }>;
  flow_definition: FlowDefinition;
}

export interface BackendAutomation {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  actions: Array<{
    type: string;
    config: Record<string, unknown>;
    node_id?: string;
    dependencies?: string[];
    condition?: {
      expression: string;
      source_node: string;
    };
  }>;
  flow_definition?: FlowDefinition;
  folder_scope: string | null;
  run_count: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// Validation Types
// ============================================

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  nodeId?: string;
  edgeId?: string;
  field?: string;
  message: string;
  severity: 'error' | 'warning';
}
