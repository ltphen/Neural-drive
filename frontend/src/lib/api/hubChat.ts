/**
 * Knowledge Hub Chat API client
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
export interface Citation {
  document_id: string;
  document_name: string;
  content: string;
  page_number?: number;
  section_title?: string;
  chunk_index: number;
  score: number;
  bounding_boxes?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    page?: number;
  }>;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations: Citation[];
  token_count: number;
  created_at: string;
}

export interface ChatSession {
  id: string;
  knowledge_hub_id: string;
  title?: string;
  system_prompt?: string;
  is_archived: boolean;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface SessionWithMessages {
  session: ChatSession;
  messages: ChatMessage[];
}

export interface CreateSessionRequest {
  title?: string;
  system_prompt?: string;
}

export interface UpdateSessionRequest {
  title?: string;
  system_prompt?: string;
  is_archived?: boolean;
}

export interface SendMessageRequest {
  content: string;
}

// API Methods
export const hubChatApi = {
  // Session management
  createSession: async (hubId: string, data?: CreateSessionRequest) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data || {}),
    });
    return handleResponse<ChatSession>(response);
  },

  listSessions: async (
    hubId: string,
    options?: { includeArchived?: boolean; limit?: number; offset?: number }
  ) => {
    const params = new URLSearchParams();
    if (options?.includeArchived) params.set('include_archived', 'true');
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.offset) params.set('offset', options.offset.toString());

    const queryString = params.toString();
    const url = `${API_BASE}/knowledge-hubs/${hubId}/chat/sessions${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url);
    return handleResponse<ChatSession[]>(response);
  },

  getSession: async (hubId: string, sessionId: string, options?: { messageLimit?: number; messageOffset?: number }) => {
    const params = new URLSearchParams();
    if (options?.messageLimit) params.set('message_limit', options.messageLimit.toString());
    if (options?.messageOffset) params.set('message_offset', options.messageOffset.toString());

    const queryString = params.toString();
    const url = `${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url);
    return handleResponse<SessionWithMessages>(response);
  },

  updateSession: async (hubId: string, sessionId: string, data: UpdateSessionRequest) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<ChatSession>(response);
  },

  deleteSession: async (hubId: string, sessionId: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  archiveSession: async (hubId: string, sessionId: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}/archive`, {
      method: 'POST',
    });
    return handleResponse<ChatSession>(response);
  },

  // Messaging
  sendMessage: async (hubId: string, sessionId: string, content: string) => {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    return handleResponse<ChatMessage>(response);
  },

  streamMessage: async function* (hubId: string, sessionId: string, content: string) {
    const response = await fetch(`${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}/messages/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });

    if (!response.ok) {
      throw new ApiError(response.status, 'Stream request failed');
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let citations: Citation[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value);
      const lines = text.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            return { citations };
          }
          if (data.startsWith('[ERROR]')) {
            throw new Error(data.slice(8));
          }
          // Check for citations at the end
          if (data.startsWith('__CITATIONS__:')) {
            try {
              citations = JSON.parse(data.slice(14));
            } catch {
              // Ignore parse errors
            }
          } else {
            yield { type: 'content' as const, content: data };
          }
        }
      }
    }

    // Return citations after streaming completes
    return { citations };
  },

  getMessages: async (
    hubId: string,
    sessionId: string,
    options?: { limit?: number; offset?: number }
  ) => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.offset) params.set('offset', options.offset.toString());

    const queryString = params.toString();
    const url = `${API_BASE}/knowledge-hubs/${hubId}/chat/sessions/${sessionId}/messages${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url);
    return handleResponse<ChatMessage[]>(response);
  },
};
