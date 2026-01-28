/**
 * MCP Store - Manages MCP server state for workflows
 * Uses Zustand for state management
 */
import { create } from 'zustand';
import { mcpApi, MCPServer, MCPTool } from '@/lib/api/client';

interface MCPState {
  servers: MCPServer[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;

  // Actions
  fetchServers: () => Promise<void>;
  getConnectedServers: () => MCPServer[];
  getServerById: (id: string) => MCPServer | undefined;
  getToolsByServerId: (serverId: string) => MCPTool[];
  getAllTools: () => Array<{ server: MCPServer; tool: MCPTool }>;
}

// Cache expiry time (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

export const useMCPStore = create<MCPState>((set, get) => ({
  servers: [],
  isLoading: false,
  error: null,
  lastFetched: null,

  fetchServers: async () => {
    const { lastFetched, isLoading } = get();

    // Skip if already loading
    if (isLoading) return;

    // Use cache if fresh
    if (lastFetched && Date.now() - lastFetched < CACHE_TTL) {
      return;
    }

    set({ isLoading: true, error: null });

    try {
      const servers = await mcpApi.listServers();
      set({ servers, isLoading: false, lastFetched: Date.now() });
    } catch (error) {
      console.error('Failed to fetch MCP servers:', error);
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch servers',
        isLoading: false
      });
    }
  },

  getConnectedServers: () => {
    return get().servers.filter(s => s.status === 'connected');
  },

  getServerById: (id: string) => {
    return get().servers.find(s => s.id === id);
  },

  getToolsByServerId: (serverId: string) => {
    const server = get().servers.find(s => s.id === serverId);
    return server?.tools || [];
  },

  getAllTools: () => {
    const result: Array<{ server: MCPServer; tool: MCPTool }> = [];
    for (const server of get().servers) {
      if (server.status === 'connected') {
        for (const tool of server.tools) {
          result.push({ server, tool });
        }
      }
    }
    return result;
  },
}));

// Builtin tools that are always available for the agent
export const BUILTIN_TOOLS = [
  {
    name: 'find_documents',
    description: 'Search for documents by filename or type',
    category: 'document_search',
  },
  {
    name: 'search_documents',
    description: 'Semantic search across document summaries to find relevant documents',
    category: 'document_search',
  },
  {
    name: 'retrieve_context',
    description: 'Search for specific information within documents',
    category: 'document_retrieval',
  },
  {
    name: 'web_search',
    description: 'Search the web for current information',
    category: 'web_search',
  },
] as const;
