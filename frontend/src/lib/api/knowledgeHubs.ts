/**
 * Knowledge Hubs API client
 */
import { ApiError } from './client';

const API_BASE = '/api/v1';

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new ApiError(response.status, error.detail || 'Request failed');
  }
  return response.json();
}

// Types
export interface RAGConfig {
  chunk_size: number;
  chunk_overlap: number;
  max_context_chunks: number;
  max_context_tokens: number;
  min_similarity_score: number;
  use_reranking: boolean;
  include_document_summaries: boolean;
  context_window_strategy: string;
}

export interface InclusionRule {
  type: 'file_type' | 'name_pattern' | 'folder_path' | 'tag' | 'date_range' | 'metadata_field';
  value: string;
  operator: string;
  enabled: boolean;
}

export interface KnowledgeHub {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  document_ids: string[];
  folder_ids: string[];
  auto_include_rules: InclusionRule[];
  rag_config: RAGConfig;
  is_public: boolean;
  document_count: number;
  total_chunks: number;
  created_at: string;
  updated_at: string;
  last_indexed_at?: string;
}

export interface CreateHubRequest {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  document_ids?: string[];
  folder_ids?: string[];
  is_public?: boolean;
  rag_config?: Partial<RAGConfig>;
}

export interface UpdateHubRequest {
  name?: string;
  description?: string;
  icon?: string;
  color?: string;
  is_public?: boolean;
  rag_config?: Partial<RAGConfig>;
}

export interface HubDocument {
  id: string;
  name: string;
  chunk_count: number;
  added_at: string;
}

// API Methods
export const knowledgeHubsApi = {
  // Hub CRUD
  list: async (options?: { is_public?: boolean; limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (options?.is_public !== undefined) params.set('is_public', String(options.is_public));
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.offset) params.set('offset', options.offset.toString());

    const response = await fetch(`${API_BASE}/knowledge-hubs/?${params}`);
    return handleResponse<KnowledgeHub[]>(response);
  },

  get: async (id: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${id}`);
    return handleResponse<KnowledgeHub>(response);
  },

  create: async (data: CreateHubRequest) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  update: async (id: string, data: UpdateHubRequest) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  delete: async (id: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  // Document management
  addDocuments: async (hubId: string, documentIds: string[]) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds }),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  removeDocuments: async (hubId: string, documentIds: string[]) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/documents`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds }),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  // Folder management
  addFolders: async (hubId: string, folderIds: string[]) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder_ids: folderIds }),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  removeFolders: async (hubId: string, folderIds: string[]) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/folders`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder_ids: folderIds }),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  // Inclusion rules
  addRule: async (hubId: string, rule: { rule_type: string; value: string; operator?: string }) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    return handleResponse<KnowledgeHub>(response);
  },

  removeRule: async (hubId: string, ruleIndex: number) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/rules/${ruleIndex}`, {
      method: 'DELETE',
    });
    return handleResponse<KnowledgeHub>(response);
  },

  // Get all documents in hub (resolved)
  getDocuments: async (hubId: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/documents`);
    return handleResponse<HubDocument[]>(response);
  },

  // Refresh hub index
  refresh: async (hubId: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/refresh`, {
      method: 'POST',
    });
    return handleResponse<KnowledgeHub>(response);
  },
};
