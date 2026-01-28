'use client';

import { create } from 'zustand';
import { produce } from 'immer';

export interface SelectedHub {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  document_ids: string[];
  folder_ids: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  citations?: Array<{
    documentId: string;
    documentName: string;
    content: string;
    pageNumber?: number;
  }>;
  isStreaming?: boolean;
  error?: string;
}

export interface ContextDocument {
  id: string;
  name: string;
  mimeType: string;
}

export interface SelectedMCPTool {
  serverId: string;
  serverName: string;
  toolName: string;
  description?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  contextDocuments: ContextDocument[];
  contextFolders: string[];
  hub: SelectedHub | null;
  mcpTools: SelectedMCPTool[];
  createdAt: Date;
  updatedAt: Date;
}

interface CopilotState {
  // Current conversation
  conversations: Conversation[];
  activeConversationId: string | null;

  // Input state
  inputValue: string;
  isGenerating: boolean;

  // Context selection
  selectedDocuments: ContextDocument[];
  selectedFolderIds: string[];
  selectedHub: SelectedHub | null;
  selectedMCPTools: SelectedMCPTool[];

  // UI state
  showContextPanel: boolean;
  showHistoryPanel: boolean;

  // Actions
  setInputValue: (value: string) => void;
  setIsGenerating: (value: boolean) => void;

  // Context management
  addDocument: (doc: ContextDocument) => void;
  removeDocument: (docId: string) => void;
  clearDocuments: () => void;
  addFolder: (folderId: string) => void;
  removeFolder: (folderId: string) => void;
  setSelectedHub: (hub: SelectedHub | null) => void;
  clearHub: () => void;
  addMCPTool: (tool: SelectedMCPTool) => void;
  removeMCPTool: (serverId: string, toolName: string) => void;
  clearMCPTools: () => void;

  // Conversation management
  createConversation: () => string;
  setActiveConversation: (id: string | null) => void;
  deleteConversation: (id: string) => void;

  // Message management
  addMessage: (message: Omit<ChatMessage, 'id' | 'timestamp'>) => string;
  updateMessage: (messageId: string, updates: Partial<ChatMessage>) => void;
  appendToMessage: (messageId: string, content: string) => void;

  // UI toggles
  toggleContextPanel: () => void;
  toggleHistoryPanel: () => void;

  // Get current conversation
  getCurrentConversation: () => Conversation | null;
}

const generateId = () => Math.random().toString(36).substring(2, 15);

export const useCopilotStore = create<CopilotState>()((set, get) => ({
  conversations: [],
  activeConversationId: null,
  inputValue: '',
  isGenerating: false,
  selectedDocuments: [],
  selectedFolderIds: [],
  selectedHub: null,
  selectedMCPTools: [],
  showContextPanel: false,
  showHistoryPanel: false,

  setInputValue: (value) => set({ inputValue: value }),

  setIsGenerating: (value) => set({ isGenerating: value }),

  addDocument: (doc) => set((state) => {
    if (state.selectedDocuments.find(d => d.id === doc.id)) {
      return state;
    }
    return { selectedDocuments: [...state.selectedDocuments, doc] };
  }),

  removeDocument: (docId) => set((state) => ({
    selectedDocuments: state.selectedDocuments.filter(d => d.id !== docId)
  })),

  clearDocuments: () => set({ selectedDocuments: [], selectedFolderIds: [], selectedHub: null, selectedMCPTools: [] }),

  setSelectedHub: (hub) => set((state) => {
    if (hub) {
      // When selecting a hub, clear individual selections and use hub's sources
      return {
        selectedHub: hub,
        selectedDocuments: [],
        selectedFolderIds: [],
      };
    }
    return { selectedHub: null };
  }),

  clearHub: () => set({ selectedHub: null }),

  addFolder: (folderId) => set((state) => {
    if (state.selectedFolderIds.includes(folderId)) {
      return state;
    }
    return { selectedFolderIds: [...state.selectedFolderIds, folderId] };
  }),

  removeFolder: (folderId) => set((state) => ({
    selectedFolderIds: state.selectedFolderIds.filter(id => id !== folderId)
  })),

  addMCPTool: (tool) => set((state) => {
    const exists = state.selectedMCPTools.find(
      t => t.serverId === tool.serverId && t.toolName === tool.toolName
    );
    if (exists) return state;
    return { selectedMCPTools: [...state.selectedMCPTools, tool] };
  }),

  removeMCPTool: (serverId, toolName) => set((state) => ({
    selectedMCPTools: state.selectedMCPTools.filter(
      t => !(t.serverId === serverId && t.toolName === toolName)
    )
  })),

  clearMCPTools: () => set({ selectedMCPTools: [] }),

  createConversation: () => {
    const id = generateId();
    const now = new Date();
    const state = get();

    set({
      conversations: [
        ...state.conversations,
        {
          id,
          title: state.selectedHub ? `Chat with ${state.selectedHub.name}` : 'New conversation',
          messages: [],
          contextDocuments: [...state.selectedDocuments],
          contextFolders: [...state.selectedFolderIds],
          hub: state.selectedHub,
          mcpTools: [...state.selectedMCPTools],
          createdAt: now,
          updatedAt: now,
        }
      ],
      activeConversationId: id,
    });

    return id;
  },

  setActiveConversation: (id) => set((state) => {
    if (id) {
      const conv = state.conversations.find(c => c.id === id);
      if (conv) {
        return {
          activeConversationId: id,
          selectedDocuments: [...conv.contextDocuments],
          selectedFolderIds: [...conv.contextFolders],
          selectedHub: conv.hub,
          selectedMCPTools: [...(conv.mcpTools || [])],
        };
      }
    }
    return { activeConversationId: id };
  }),

  deleteConversation: (id) => set((state) => {
    const newConversations = state.conversations.filter(c => c.id !== id);
    return {
      conversations: newConversations,
      activeConversationId: state.activeConversationId === id
        ? newConversations[0]?.id || null
        : state.activeConversationId,
    };
  }),

  addMessage: (message) => {
    const id = generateId();
    const state = get();
    let conversationId = state.activeConversationId;

    // Create new conversation if none active
    if (!conversationId) {
      conversationId = generateId();
      const now = new Date();
      const title = state.selectedHub
        ? `Chat with ${state.selectedHub.name}`
        : message.role === 'user'
          ? message.content.slice(0, 50)
          : 'New conversation';
      set({
        conversations: [
          ...state.conversations,
          {
            id: conversationId,
            title,
            messages: [{
              ...message,
              id,
              timestamp: new Date(),
            }],
            contextDocuments: [...state.selectedDocuments],
            contextFolders: [...state.selectedFolderIds],
            hub: state.selectedHub,
            mcpTools: [...state.selectedMCPTools],
            createdAt: now,
            updatedAt: now,
          }
        ],
        activeConversationId: conversationId,
      });
      return id;
    }

    set(produce((draft) => {
      const conv = draft.conversations.find((c: Conversation) => c.id === conversationId);
      if (conv) {
        conv.messages.push({
          ...message,
          id,
          timestamp: new Date(),
        });
        conv.updatedAt = new Date();

        // Update title from first user message
        if (message.role === 'user' && conv.messages.length === 1) {
          conv.title = message.content.slice(0, 50) + (message.content.length > 50 ? '...' : '');
        }
      }
    }));

    return id;
  },

  updateMessage: (messageId, updates) => set(produce((draft) => {
    for (const conv of draft.conversations) {
      const msg = conv.messages.find((m: ChatMessage) => m.id === messageId);
      if (msg) {
        Object.assign(msg, updates);
        conv.updatedAt = new Date();
        break;
      }
    }
  })),

  appendToMessage: (messageId, content) => set(produce((draft) => {
    for (const conv of draft.conversations) {
      const msg = conv.messages.find((m: ChatMessage) => m.id === messageId);
      if (msg) {
        msg.content += content;
        conv.updatedAt = new Date();
        break;
      }
    }
  })),

  toggleContextPanel: () => set((state) => ({
    showContextPanel: !state.showContextPanel
  })),

  toggleHistoryPanel: () => set((state) => ({
    showHistoryPanel: !state.showHistoryPanel
  })),

  getCurrentConversation: () => {
    const { conversations, activeConversationId } = get();
    return conversations.find(c => c.id === activeConversationId) || null;
  },
}));
