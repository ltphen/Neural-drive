'use client';

import { create } from 'zustand';
import { produce } from 'immer';
import { hubChatApi, type ChatSession, type ChatMessage, type Citation } from '@/lib/api/hubChat';

interface HubChatState {
  // Current state
  activeHubId: string | null;
  activeSessionId: string | null;
  sessions: ChatSession[];
  messages: ChatMessage[];

  // Loading states
  isLoadingSessions: boolean;
  isLoadingMessages: boolean;
  isStreaming: boolean;
  isSending: boolean;

  // Streaming state
  streamingContent: string;
  streamingCitations: Citation[];

  // Input
  inputValue: string;

  // Error state
  error: string | null;

  // Actions - Hub
  setActiveHub: (hubId: string | null) => void;

  // Actions - Sessions
  loadSessions: (hubId: string) => Promise<void>;
  createSession: (hubId: string, title?: string) => Promise<ChatSession>;
  selectSession: (sessionId: string) => Promise<void>;
  updateSession: (sessionId: string, data: { title?: string; is_archived?: boolean }) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  archiveSession: (sessionId: string) => Promise<void>;

  // Actions - Messages
  loadMessages: (sessionId: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  sendMessageStream: (content: string) => Promise<void>;

  // Actions - Input
  setInputValue: (value: string) => void;

  // Actions - State
  clearError: () => void;
  reset: () => void;
}

export const useHubChatStore = create<HubChatState>()((set, get) => ({
  // Initial state
  activeHubId: null,
  activeSessionId: null,
  sessions: [],
  messages: [],
  isLoadingSessions: false,
  isLoadingMessages: false,
  isStreaming: false,
  isSending: false,
  streamingContent: '',
  streamingCitations: [],
  inputValue: '',
  error: null,

  setActiveHub: (hubId) => {
    const currentHubId = get().activeHubId;
    if (currentHubId !== hubId) {
      set({
        activeHubId: hubId,
        activeSessionId: null,
        sessions: [],
        messages: [],
        error: null,
      });
    }
  },

  loadSessions: async (hubId) => {
    set({ isLoadingSessions: true, error: null });
    try {
      const sessions = await hubChatApi.listSessions(hubId);
      set({ sessions, isLoadingSessions: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load sessions',
        isLoadingSessions: false,
      });
    }
  },

  createSession: async (hubId, title) => {
    set({ error: null });
    try {
      const session = await hubChatApi.createSession(hubId, { title });
      set(produce((state) => {
        state.sessions.unshift(session);
        state.activeSessionId = session.id;
        state.messages = [];
      }));
      return session;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to create session' });
      throw err;
    }
  },

  selectSession: async (sessionId) => {
    const { activeHubId } = get();
    if (!activeHubId) return;

    set({ activeSessionId: sessionId, isLoadingMessages: true, error: null });
    try {
      const { messages } = await hubChatApi.getSession(activeHubId, sessionId);
      set({ messages, isLoadingMessages: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load messages',
        isLoadingMessages: false,
      });
    }
  },

  updateSession: async (sessionId, data) => {
    const { activeHubId } = get();
    if (!activeHubId) return;

    try {
      const updated = await hubChatApi.updateSession(activeHubId, sessionId, data);
      set(produce((state) => {
        const idx = state.sessions.findIndex((s: ChatSession) => s.id === sessionId);
        if (idx !== -1) {
          state.sessions[idx] = updated;
        }
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to update session' });
    }
  },

  deleteSession: async (sessionId) => {
    const { activeHubId, activeSessionId } = get();
    if (!activeHubId) return;

    try {
      await hubChatApi.deleteSession(activeHubId, sessionId);
      set(produce((state) => {
        state.sessions = state.sessions.filter((s: ChatSession) => s.id !== sessionId);
        if (activeSessionId === sessionId) {
          state.activeSessionId = null;
          state.messages = [];
        }
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to delete session' });
    }
  },

  archiveSession: async (sessionId) => {
    const { activeHubId } = get();
    if (!activeHubId) return;

    try {
      const updated = await hubChatApi.archiveSession(activeHubId, sessionId);
      set(produce((state) => {
        const idx = state.sessions.findIndex((s: ChatSession) => s.id === sessionId);
        if (idx !== -1) {
          state.sessions[idx] = updated;
        }
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to archive session' });
    }
  },

  loadMessages: async (sessionId) => {
    const { activeHubId } = get();
    if (!activeHubId) return;

    set({ isLoadingMessages: true, error: null });
    try {
      const messages = await hubChatApi.getMessages(activeHubId, sessionId);
      set({ messages, isLoadingMessages: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load messages',
        isLoadingMessages: false,
      });
    }
  },

  sendMessage: async (content) => {
    const { activeHubId, activeSessionId } = get();
    if (!activeHubId || !activeSessionId) return;

    // Add user message optimistically
    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      session_id: activeSessionId,
      role: 'user',
      content,
      citations: [],
      token_count: 0,
      created_at: new Date().toISOString(),
    };

    set(produce((state) => {
      state.messages.push(userMessage);
      state.isSending = true;
      state.inputValue = '';
      state.error = null;
    }));

    try {
      const response = await hubChatApi.sendMessage(activeHubId, activeSessionId, content);
      set(produce((state) => {
        // Remove temp user message and add real messages
        state.messages = state.messages.filter((m: ChatMessage) => !m.id.startsWith('temp-'));
        // Add both user message (from server) and assistant response
        const serverUserMsg: ChatMessage = {
          id: `user-${Date.now()}`,
          session_id: activeSessionId!,
          role: 'user',
          content,
          citations: [],
          token_count: 0,
          created_at: new Date().toISOString(),
        };
        state.messages.push(serverUserMsg);
        state.messages.push(response);
        state.isSending = false;

        // Update session message count
        const sessionIdx = state.sessions.findIndex((s: ChatSession) => s.id === activeSessionId);
        if (sessionIdx !== -1) {
          state.sessions[sessionIdx].message_count += 2;
        }
      }));
    } catch (err) {
      set(produce((state) => {
        state.isSending = false;
        state.error = err instanceof Error ? err.message : 'Failed to send message';
        // Remove optimistic message on error
        state.messages = state.messages.filter((m: ChatMessage) => !m.id.startsWith('temp-'));
      }));
    }
  },

  sendMessageStream: async (content) => {
    const { activeHubId, activeSessionId } = get();
    if (!activeHubId || !activeSessionId) return;

    // Add user message
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      session_id: activeSessionId,
      role: 'user',
      content,
      citations: [],
      token_count: 0,
      created_at: new Date().toISOString(),
    };

    set(produce((state) => {
      state.messages.push(userMessage);
      state.isStreaming = true;
      state.streamingContent = '';
      state.streamingCitations = [];
      state.inputValue = '';
      state.error = null;
    }));

    try {
      const stream = hubChatApi.streamMessage(activeHubId, activeSessionId, content);
      let fullContent = '';

      for await (const chunk of stream) {
        if (chunk && typeof chunk === 'object' && 'type' in chunk && chunk.type === 'content') {
          fullContent += chunk.content;
          set({ streamingContent: fullContent });
        }
      }

      // Create assistant message from streamed content
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        session_id: activeSessionId,
        role: 'assistant',
        content: fullContent,
        citations: get().streamingCitations,
        token_count: 0,
        created_at: new Date().toISOString(),
      };

      set(produce((state) => {
        state.messages.push(assistantMessage);
        state.isStreaming = false;
        state.streamingContent = '';

        // Update session message count
        const sessionIdx = state.sessions.findIndex((s: ChatSession) => s.id === activeSessionId);
        if (sessionIdx !== -1) {
          state.sessions[sessionIdx].message_count += 2;
        }
      }));
    } catch (err) {
      set({
        isStreaming: false,
        streamingContent: '',
        error: err instanceof Error ? err.message : 'Failed to stream message',
      });
    }
  },

  setInputValue: (value) => set({ inputValue: value }),

  clearError: () => set({ error: null }),

  reset: () => set({
    activeHubId: null,
    activeSessionId: null,
    sessions: [],
    messages: [],
    isLoadingSessions: false,
    isLoadingMessages: false,
    isStreaming: false,
    isSending: false,
    streamingContent: '',
    streamingCitations: [],
    inputValue: '',
    error: null,
  }),
}));
