/**
 * Type definitions for MCP (Model Context Protocol) integration
 */

// ============================================
// MCP Server Types
// ============================================

export type MCPTransport = 'stdio' | 'http';
export type MCPServerStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

export interface MCPServer {
  id: string;
  name: string;
  transport: MCPTransport;
  command?: string; // For stdio transport
  args?: string[];
  url?: string; // For http transport
  env?: Record<string, string>;
  status: MCPServerStatus;
  error_message?: string;
  tools: MCPTool[];
  resources?: MCPResource[];
  created_at: string;
  updated_at: string;
  last_connected_at?: string;
}

// ============================================
// MCP Tool Types
// ============================================

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: MCPToolInputSchema;
}

export interface MCPToolInputSchema {
  type: 'object';
  properties: Record<string, MCPPropertySchema>;
  required?: string[];
}

export interface MCPPropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: string[];
  default?: unknown;
  items?: MCPPropertySchema;
  properties?: Record<string, MCPPropertySchema>;
  required?: string[];
}

// ============================================
// MCP Resource Types
// ============================================

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

// ============================================
// API Request/Response Types
// ============================================

export interface CreateMCPServerRequest {
  name: string;
  transport: MCPTransport;
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
}

export interface UpdateMCPServerRequest {
  name?: string;
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
}

export interface MCPToolExecutionRequest {
  arguments: Record<string, unknown>;
}

export interface MCPToolExecutionResponse {
  success: boolean;
  content: MCPToolContent[];
  error?: string;
  execution_time_ms?: number;
}

export interface MCPToolContent {
  type: 'text' | 'image' | 'resource';
  text?: string;
  data?: string; // Base64 for images
  mimeType?: string;
  uri?: string;
}

// ============================================
// MCP State Types
// ============================================

export interface MCPState {
  servers: MCPServer[];
  selectedServerId: string | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchServers: () => Promise<void>;
  addServer: (request: CreateMCPServerRequest) => Promise<MCPServer>;
  updateServer: (id: string, request: UpdateMCPServerRequest) => Promise<MCPServer>;
  deleteServer: (id: string) => Promise<void>;
  connectServer: (id: string) => Promise<void>;
  disconnectServer: (id: string) => Promise<void>;
  refreshTools: (id: string) => Promise<void>;
  executeTool: (
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<MCPToolExecutionResponse>;
  selectServer: (id: string | null) => void;
}

// ============================================
// MCP UI Types
// ============================================

export interface MCPToolFormField {
  name: string;
  schema: MCPPropertySchema;
  value: unknown;
  error?: string;
}

export interface MCPServerFormData {
  name: string;
  transport: MCPTransport;
  command: string;
  args: string;
  url: string;
  env: string;
}
