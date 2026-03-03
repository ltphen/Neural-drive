const API_BASE = '/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new ApiError(response.status, error.detail || 'Request failed');
  }
  return response.json();
}

// Documents API
export const documentsApi = {
  list: async (folderId?: string | null, limit?: number) => {
    const params = new URLSearchParams();
    if (folderId) params.set('folder_id', folderId);
    if (limit) params.set('limit', limit.toString());
    const queryString = params.toString();
    const url = `${API_BASE}/documents/${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url);
    return handleResponse<DocumentListResponse>(response);
  },

  get: async (id: string) => {
    const response = await fetch(`${API_BASE}/documents/${id}`);
    return handleResponse<Document>(response);
  },

  upload: async (file: File, folderId?: string | null) => {
    const formData = new FormData();
    formData.append('file', file);
    if (folderId) formData.append('folder_id', folderId);

    const response = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleResponse<Document>(response);
  },

  delete: async (id: string) => {
    const response = await fetch(`${API_BASE}/documents/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  reprocess: async (id: string) => {
    const response = await fetch(`${API_BASE}/documents/${id}/reprocess`, {
      method: 'POST',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  create: async (data: { name: string; content: string; folder_id?: string | null }) => {
    const response = await fetch(`${API_BASE}/documents/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Document>(response);
  },

  updateContent: async (id: string, content: string, name?: string) => {
    const response = await fetch(`${API_BASE}/documents/${id}/content`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, name }),
    });
    return handleResponse<Document>(response);
  },

  rename: async (id: string, name: string) => {
    const response = await fetch(`${API_BASE}/documents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    return handleResponse<Document>(response);
  },
};

// Folders API
export const foldersApi = {
  list: async (parentId?: string | null) => {
    const params = new URLSearchParams();
    if (parentId) params.set('parent_id', parentId);
    const queryString = params.toString();
    const url = `${API_BASE}/folders/${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url);
    return handleResponse<Folder[]>(response);
  },

  get: async (id: string) => {
    const response = await fetch(`${API_BASE}/folders/${id}`);
    return handleResponse<FolderWithContents>(response);
  },

  getTree: async () => {
    const response = await fetch(`${API_BASE}/folders/tree/all`);
    return handleResponse<FolderTreeNode[]>(response);
  },

  getBreadcrumb: async (id: string) => {
    const response = await fetch(`${API_BASE}/folders/${id}/breadcrumb`);
    return handleResponse<BreadcrumbItem[]>(response);
  },

  create: async (data: CreateFolderRequest) => {
    const response = await fetch(`${API_BASE}/folders/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Folder>(response);
  },

  update: async (id: string, data: UpdateFolderRequest) => {
    const response = await fetch(`${API_BASE}/folders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Folder>(response);
  },

  delete: async (id: string) => {
    const response = await fetch(`${API_BASE}/folders/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  move: async (id: string, newParentId?: string | null) => {
    const params = new URLSearchParams();
    if (newParentId) params.set('new_parent_id', newParentId);
    const response = await fetch(`${API_BASE}/folders/${id}/move?${params}`, {
      method: 'POST',
    });
    return handleResponse<{ status: string }>(response);
  },
};

// Search API
export const searchApi = {
  search: async (query: string, options?: SearchOptions) => {
    const params = new URLSearchParams({ q: query });
    if (options?.folderIds) params.set('folder_ids', options.folderIds.join(','));
    if (options?.documentIds) params.set('document_ids', options.documentIds.join(','));
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.minScore) params.set('min_score', options.minScore.toString());

    const response = await fetch(`${API_BASE}/search/?${params}`);
    return handleResponse<SearchResponse>(response);
  },

  hybrid: async (query: string, options?: HybridSearchOptions) => {
    const params = new URLSearchParams({ q: query });
    if (options?.folderIds) params.set('folder_ids', options.folderIds.join(','));
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.vectorWeight) params.set('vector_weight', options.vectorWeight.toString());

    const response = await fetch(`${API_BASE}/search/hybrid?${params}`);
    return handleResponse<SearchResponse>(response);
  },

  getContext: async (query: string, options?: ContextOptions) => {
    const params = new URLSearchParams({ q: query });
    if (options?.folderIds) params.set('folder_ids', options.folderIds.join(','));
    if (options?.documentIds) params.set('document_ids', options.documentIds.join(','));
    if (options?.maxChunks) params.set('max_chunks', options.maxChunks.toString());
    if (options?.maxTokens) params.set('max_tokens', options.maxTokens.toString());

    const response = await fetch(`${API_BASE}/search/context?${params}`);
    return handleResponse<ContextResponse>(response);
  },
};

// Generation API
export const generationApi = {
  generate: async (request: GenerateRequest) => {
    const response = await fetch(`${API_BASE}/generation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    return handleResponse<GenerationResponse>(response);
  },

  generateStream: async function* (request: GenerateRequest) {
    const response = await fetch(`${API_BASE}/generation/generate/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new ApiError(response.status, 'Stream request failed');
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value);
      const lines = text.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') return;
          yield data;
        }
      }
    }
  },

  summarize: async (request: SummarizeRequest) => {
    const response = await fetch(`${API_BASE}/generation/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    return handleResponse<GenerationResponse>(response);
  },

  ask: async (request: QuestionRequest) => {
    const response = await fetch(`${API_BASE}/generation/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    return handleResponse<GenerationResponse>(response);
  },

  chat: async (request: ChatRequest) => {
    // Use agentic RAG for intelligent context retrieval
    const response = await fetch(`${API_BASE}/generation/generate/agentic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: request.message,
        folder_ids: request.folder_ids,
        document_ids: request.document_ids,
        system_prompt: request.system_prompt || buildChatSystemPrompt(request.conversation_history),
        temperature: request.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? 2048,
      }),
    });
    return handleResponse<GenerationResponse>(response);
  },

  chatStream: async function* (request: ChatRequest) {
    // Use agentic RAG for intelligent context retrieval
    // Note: Agentic RAG doesn't support streaming yet (due to tool calling),
    // so we simulate streaming by yielding the full response
    const response = await fetch(`${API_BASE}/generation/generate/agentic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: request.message,
        folder_ids: request.folder_ids,
        document_ids: request.document_ids,
        system_prompt: request.system_prompt || buildChatSystemPrompt(request.conversation_history),
        temperature: request.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? 2048,
        mcp_server_ids: request.mcp_server_ids,
      }),
    });

    if (!response.ok) {
      throw new ApiError(response.status, 'Request failed');
    }

    const result = await response.json();
    // Yield content in chunks to simulate streaming
    const content = result.content || '';
    const chunkSize = 10; // Characters per chunk
    for (let i = 0; i < content.length; i += chunkSize) {
      yield content.slice(i, i + chunkSize);
      // Small delay to simulate streaming effect
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  },

  generateFromTemplate: async (request: TemplateGenerateRequest) => {
    const response = await fetch(`${API_BASE}/generation/template`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    return handleResponse<GenerationResponse>(response);
  },
};

// Helper to build system prompt with conversation history
function buildChatSystemPrompt(history?: Array<{ role: 'user' | 'assistant'; content: string }>): string {
  let prompt = `You are a helpful AI assistant for a document management system called NeuralDrive.
You help users with their documents, answer questions, create content, and assist with workflows.

IMPORTANT: You will be provided with context from the user's documents. You MUST use this context to answer questions accurately.
- Base your answers on the provided document context
- Quote or reference specific information from the documents when relevant
- If asked about someone's profile, experience, or personal information, extract it directly from their documents
- Cite sources using the document name and page number when available
- If the context doesn't contain enough information, say so but still provide what you can find`;

  if (history && history.length > 0) {
    prompt += '\n\nPrevious conversation:\n';
    for (const msg of history.slice(-10)) { // Keep last 10 messages for context
      prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
    }
    prompt += '\nContinue the conversation naturally based on this context.';
  }

  return prompt;
}

// Automations API
export const automationsApi = {
  list: async (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const response = await fetch(`${API_BASE}/automations/?${params}`);
    return handleResponse<Automation[]>(response);
  },

  get: async (id: string) => {
    const response = await fetch(`${API_BASE}/automations/${id}`);
    return handleResponse<Automation>(response);
  },

  create: async (data: CreateAutomationRequest) => {
    const response = await fetch(`${API_BASE}/automations/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Automation>(response);
  },

  update: async (id: string, data: UpdateAutomationRequest) => {
    const response = await fetch(`${API_BASE}/automations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Automation>(response);
  },

  delete: async (id: string) => {
    const response = await fetch(`${API_BASE}/automations/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  pause: async (id: string) => {
    const response = await fetch(`${API_BASE}/automations/${id}/pause`, {
      method: 'POST',
    });
    return handleResponse<Automation>(response);
  },

  resume: async (id: string) => {
    const response = await fetch(`${API_BASE}/automations/${id}/resume`, {
      method: 'POST',
    });
    return handleResponse<Automation>(response);
  },

  trigger: async (id: string, data?: Record<string, unknown>) => {
    const response = await fetch(`${API_BASE}/automations/${id}/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: data || {} }),
    });
    return handleResponse<AutomationRun>(response);
  },

  getRuns: async (id: string, limit = 50) => {
    const response = await fetch(`${API_BASE}/automations/${id}/runs?limit=${limit}`);
    return handleResponse<AutomationRun[]>(response);
  },

  getTriggerTypes: async () => {
    const response = await fetch(`${API_BASE}/automations/meta/trigger-types`);
    return handleResponse<{ value: string; label: string }[]>(response);
  },

  getActionTypes: async () => {
    const response = await fetch(`${API_BASE}/automations/meta/action-types`);
    return handleResponse<{ value: string; label: string }[]>(response);
  },
};

// MCP API
export const mcpApi = {
  listServers: async (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const response = await fetch(`${API_BASE}/mcp/servers?${params}`);
    return handleResponse<MCPServer[]>(response);
  },

  getServer: async (id: string) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}`);
    return handleResponse<MCPServer>(response);
  },

  createServer: async (data: CreateMCPServerRequest) => {
    const response = await fetch(`${API_BASE}/mcp/servers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<MCPServer>(response);
  },

  updateServer: async (id: string, data: UpdateMCPServerRequest) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<MCPServer>(response);
  },

  deleteServer: async (id: string) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  connectServer: async (id: string) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}/connect`, {
      method: 'POST',
    });
    return handleResponse<MCPServer>(response);
  },

  disconnectServer: async (id: string) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}/disconnect`, {
      method: 'POST',
    });
    return handleResponse<MCPServer>(response);
  },

  getTools: async (id: string) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${id}/tools`);
    return handleResponse<MCPTool[]>(response);
  },

  executeTool: async (serverId: string, toolName: string, args: Record<string, unknown>) => {
    const response = await fetch(`${API_BASE}/mcp/servers/${serverId}/tools/${toolName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ arguments: args }),
    });
    return handleResponse<MCPToolExecuteResponse>(response);
  },
};

// Types
export interface Document {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  folder_id: string | null;
  status: string;
  document_type: string;
  chunk_count: number;
  created_at: string;
  updated_at: string;
  processed_at: string | null;
  error_message: string | null;
  content?: string | null;
}

export interface DocumentListResponse {
  items: Document[];
  total: number;
}

export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  description: string | null;
  icon: string | null;
  color: string | null;
  is_smart_folder: boolean;
  created_at: string;
  updated_at: string;
}

export interface FolderWithContents extends Folder {
  children: Folder[];
  document_count: number;
}

export interface FolderTreeNode {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  children: FolderTreeNode[];
}

export interface BreadcrumbItem {
  id: string;
  name: string;
}

export interface CreateFolderRequest {
  name: string;
  parent_id?: string | null;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
}

export interface UpdateFolderRequest {
  name?: string | null;
  description?: string | null;
  parent_id?: string | null;
  icon?: string | null;
  color?: string | null;
}

export interface SearchOptions {
  folderIds?: string[];
  documentIds?: string[];
  limit?: number;
  minScore?: number;
}

export interface HybridSearchOptions {
  folderIds?: string[];
  limit?: number;
  vectorWeight?: number;
}

export interface ContextOptions {
  folderIds?: string[];
  documentIds?: string[];
  maxChunks?: number;
  maxTokens?: number;
}

export interface SearchResult {
  content: string;
  score: number;
  document_id: string;
  document_name: string;
  page_number: number | null;
  section_title: string | null;
  chunk_index: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  total: number;
}

export interface ContextResponse {
  context: string[];
  citations: Record<string, unknown>[];
}

export interface GenerateRequest {
  prompt: string;
  folder_ids?: string[];
  document_ids?: string[];
  system_prompt?: string;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

export interface GenerationResponse {
  content: string;
  citations: Record<string, unknown>[];
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
}

export interface SummarizeRequest {
  document_id: string;
  max_length?: number;
  style?: 'concise' | 'detailed' | 'bullet_points';
}

export interface QuestionRequest {
  question: string;
  folder_ids?: string[];
  document_ids?: string[];
}

export interface ChatRequest {
  message: string;
  conversation_history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  folder_ids?: string[];
  document_ids?: string[];
  system_prompt?: string;
  temperature?: number;
  max_tokens?: number;
  mcp_server_ids?: string[];  // MCP servers to use for tool calling
}

export interface TemplateGenerateRequest {
  template: string;
  data: Record<string, string>;
  context_query?: string;
  folder_ids?: string[];
  temperature?: number;
}

export interface Automation {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  actions: { type: string; config: Record<string, unknown> }[];
  folder_scope: string | null;
  flow_definition?: {
    nodes: unknown[];
    edges: unknown[];
    version: string;
  } | null;
  run_count: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutomationRun {
  id: string;
  automation_id: string;
  status: string;
  trigger_data: Record<string, unknown>;
  results: Record<string, unknown>[];
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
}

export interface CreateAutomationRequest {
  name: string;
  description?: string | null;
  trigger: { type: string; config: Record<string, unknown> };
  actions: { type: string; config: Record<string, unknown> }[];
  folder_scope?: string | null;
  flow_definition?: {
    nodes: unknown[];
    edges: unknown[];
    version: string;
  } | null;
}

export interface UpdateAutomationRequest {
  name?: string | null;
  description?: string | null;
  trigger_config?: Record<string, unknown>;
  actions?: { type: string; config: Record<string, unknown> }[];
  flow_definition?: {
    nodes: unknown[];
    edges: unknown[];
    version: string;
  } | null;
}

// MCP Types
export interface MCPTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  mime_type?: string;
}

export interface MCPServer {
  id: string;
  name: string;
  transport: 'stdio' | 'http';
  command?: string;
  args: string[];
  url?: string;
  status: 'connected' | 'disconnected' | 'connecting' | 'error';
  error_message?: string;
  tools: MCPTool[];
  resources: MCPResource[];
  created_at: string;
  updated_at: string;
  last_connected_at?: string;
}

export interface CreateMCPServerRequest {
  name: string;
  transport: 'stdio' | 'http';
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

export interface MCPToolExecuteResponse {
  success: boolean;
  content: Array<{
    type: string;
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  error?: string;
  execution_time_ms?: number;
}
