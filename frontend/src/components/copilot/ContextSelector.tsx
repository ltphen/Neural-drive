'use client';

import { useState, useEffect } from 'react';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useCopilotStore, type ContextDocument, type SelectedHub, type SelectedMCPTool } from '@/stores/copilotStore';
import { documentsApi, foldersApi, mcpApi, type Document, type FolderTreeNode, type MCPServer } from '@/lib/api/client';
import { knowledgeHubsApi, type KnowledgeHub } from '@/lib/api/knowledgeHubs';

interface ContextSelectorProps {
  onClose: () => void;
}

export function ContextSelector({ onClose }: ContextSelectorProps) {
  const [activeTab, setActiveTab] = useState<'documents' | 'folders' | 'hubs' | 'mcp'>('documents');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [folders, setFolders] = useState<FolderTreeNode[]>([]);
  const [hubs, setHubs] = useState<KnowledgeHub[]>([]);
  const [mcpServers, setMcpServers] = useState<MCPServer[]>([]);
  const [expandedServers, setExpandedServers] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const {
    selectedDocuments,
    selectedFolderIds,
    selectedHub,
    selectedMCPTools,
    addDocument,
    removeDocument,
    addFolder,
    removeFolder,
    setSelectedHub,
    addMCPTool,
    removeMCPTool,
  } = useCopilotStore();

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        // Fetch all completed documents (not filtered by folder)
        const [docsResponse, foldersRes, hubsRes, mcpRes] = await Promise.all([
          fetch('/api/v1/documents/?status=completed&limit=200'),
          foldersApi.getTree(),
          knowledgeHubsApi.list(),
          mcpApi.listServers(),
        ]);
        const docsRes = await docsResponse.json();

        setDocuments(docsRes.items || []);
        setFolders(foldersRes);
        setHubs(hubsRes || []);
        setMcpServers(mcpRes || []);
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredDocuments = documents.filter(doc =>
    doc.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredHubs = hubs.filter(hub =>
    hub.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (hub.description?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Filter MCP servers based on search
  const filteredServers = mcpServers.filter(server =>
    server.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    server.tools.some(tool =>
      tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.description?.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  // Helper to connect a server
  const handleConnectServer = async (serverId: string) => {
    try {
      const updated = await mcpApi.connectServer(serverId);
      setMcpServers(prev => prev.map(s => s.id === serverId ? updated : s));
    } catch (error) {
      console.error('Failed to connect server:', error);
    }
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.includes('pdf')) return 'ph:file-pdf';
    if (mimeType.includes('word') || mimeType.includes('document')) return 'ph:file-doc';
    if (mimeType.includes('sheet') || mimeType.includes('excel')) return 'ph:file-xls';
    if (mimeType.includes('image')) return 'ph:file-image';
    return 'ph:file-text';
  };

  const isDocumentSelected = (id: string) => selectedDocuments.some(d => d.id === id);
  const isFolderSelected = (id: string) => selectedFolderIds.includes(id);
  const isMCPToolSelected = (serverId: string, toolName: string) =>
    selectedMCPTools.some(t => t.serverId === serverId && t.toolName === toolName);

  const toggleDocument = (doc: Document) => {
    if (isDocumentSelected(doc.id)) {
      removeDocument(doc.id);
    } else {
      addDocument({
        id: doc.id,
        name: doc.name,
        mimeType: doc.mime_type,
      });
    }
  };

  const toggleFolder = (id: string) => {
    if (isFolderSelected(id)) {
      removeFolder(id);
    } else {
      addFolder(id);
    }
  };

  const toggleMCPTool = (server: MCPServer, tool: { name: string; description?: string }) => {
    if (isMCPToolSelected(server.id, tool.name)) {
      removeMCPTool(server.id, tool.name);
    } else {
      addMCPTool({
        serverId: server.id,
        serverName: server.name,
        toolName: tool.name,
        description: tool.description,
      });
    }
  };

  const toggleServerExpanded = (serverId: string) => {
    setExpandedServers(prev => {
      const next = new Set(prev);
      if (next.has(serverId)) {
        next.delete(serverId);
      } else {
        next.add(serverId);
      }
      return next;
    });
  };

  const selectHub = (hub: KnowledgeHub) => {
    const hubData: SelectedHub = {
      id: hub.id,
      name: hub.name,
      icon: hub.icon,
      color: hub.color,
      document_ids: hub.document_ids,
      folder_ids: hub.folder_ids,
    };
    setSelectedHub(hubData);
    onClose();
  };

  const isHubSelected = (hubId: string) => selectedHub?.id === hubId;

  const renderFolderTree = (nodes: FolderTreeNode[], depth = 0) => {
    return nodes.map(folder => (
      <div key={folder.id}>
        <button
          onClick={() => toggleFolder(folder.id)}
          className={cn(
            'w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
            isFolderSelected(folder.id)
              ? 'bg-primary/10 text-primary'
              : 'hover:bg-muted'
          )}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          <Icon
            icon={isFolderSelected(folder.id) ? 'ph:check-square-fill' : 'ph:square'}
            className="w-4 h-4 flex-shrink-0"
          />
          <Icon icon="ph:folder-fill" className="w-4 h-4 text-orange-500 flex-shrink-0" />
          <span className="truncate">{folder.name}</span>
        </button>
        {folder.children && folder.children.length > 0 && (
          <div>
            {renderFolderTree(folder.children, depth + 1)}
          </div>
        )}
      </div>
    ));
  };

  return (
    <div className="absolute inset-0 bg-background/95 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Add Context</h2>
            <p className="text-sm text-muted-foreground">
              Select documents, folders, or tools to include in the conversation
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <Icon icon="ph:x" className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border overflow-x-auto">
          <button
            onClick={() => setActiveTab('documents')}
            className={cn(
              'flex-1 px-3 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap',
              activeTab === 'documents'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon icon="ph:files" className="w-4 h-4 inline mr-1.5" />
            Documents ({selectedDocuments.length})
          </button>
          <button
            onClick={() => setActiveTab('folders')}
            className={cn(
              'flex-1 px-3 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap',
              activeTab === 'folders'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon icon="ph:folders" className="w-4 h-4 inline mr-1.5" />
            Folders ({selectedFolderIds.length})
          </button>
          <button
            onClick={() => setActiveTab('hubs')}
            className={cn(
              'flex-1 px-3 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap',
              activeTab === 'hubs'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon icon="ph:books" className="w-4 h-4 inline mr-1.5" />
            Hubs {selectedHub && '(1)'}
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            className={cn(
              'flex-1 px-3 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap',
              activeTab === 'mcp'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon icon="ph:plug" className="w-4 h-4 inline mr-1.5" />
            MCP Tools ({selectedMCPTools.length})
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-border">
          <div className="relative">
            <Icon icon="ph:magnifying-glass" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={`Search ${activeTab === 'mcp' ? 'MCP tools' : activeTab}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-muted/50 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>
        </div>

        {/* Content */}
        <div className="h-[300px] overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Icon icon="ph:spinner" className="w-6 h-6 text-muted-foreground animate-spin" />
            </div>
          ) : activeTab === 'documents' ? (
            <div className="space-y-1">
              {filteredDocuments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No documents found
                </p>
              ) : (
                filteredDocuments.map(doc => (
                  <button
                    key={doc.id}
                    onClick={() => toggleDocument(doc)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                      isDocumentSelected(doc.id)
                        ? 'bg-primary/10 text-primary'
                        : 'hover:bg-muted'
                    )}
                  >
                    <Icon
                      icon={isDocumentSelected(doc.id) ? 'ph:check-square-fill' : 'ph:square'}
                      className="w-4 h-4 flex-shrink-0"
                    />
                    <Icon icon={getFileIcon(doc.mime_type)} className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                    <span className="truncate text-left flex-1">{doc.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {Math.round(doc.size / 1024)}KB
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : activeTab === 'folders' ? (
            <div className="space-y-1">
              {folders.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No folders found
                </p>
              ) : (
                renderFolderTree(folders)
              )}
            </div>
          ) : activeTab === 'hubs' ? (
            /* Knowledge Hubs tab */
            <div className="space-y-2">
              {filteredHubs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No knowledge hubs found
                </p>
              ) : (
                filteredHubs.map(hub => (
                  <button
                    key={hub.id}
                    onClick={() => selectHub(hub)}
                    className={cn(
                      'w-full flex items-start gap-3 p-3 rounded-lg text-sm transition-colors border',
                      isHubSelected(hub.id)
                        ? 'bg-primary/10 border-primary/30 text-primary'
                        : 'hover:bg-muted border-transparent'
                    )}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${hub.color || '#6366f1'}20` }}
                    >
                      <Icon
                        icon={hub.icon || 'ph:books'}
                        className="w-5 h-5"
                        style={{ color: hub.color || '#6366f1' }}
                      />
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground truncate">{hub.name}</span>
                        {isHubSelected(hub.id) && (
                          <Icon icon="ph:check-circle-fill" className="w-4 h-4 text-primary flex-shrink-0" />
                        )}
                      </div>
                      {hub.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                          {hub.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Icon icon="ph:files" className="w-3 h-3" />
                          {hub.document_ids.length} docs
                        </span>
                        <span className="flex items-center gap-1">
                          <Icon icon="ph:folders" className="w-3 h-3" />
                          {hub.folder_ids.length} folders
                        </span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            /* MCP Tools tab */
            <div className="space-y-2">
              {filteredServers.length === 0 ? (
                <div className="text-center py-8">
                  <Icon icon="ph:plug" className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {mcpServers.length === 0
                      ? 'No MCP servers configured'
                      : 'No matching servers found'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Add servers in the MCP Tools page to use them here
                  </p>
                </div>
              ) : (
                filteredServers.map(server => {
                  const isConnected = server.status === 'connected';
                  const isConnecting = server.status === 'connecting';
                  const isExpanded = expandedServers.has(server.id);
                  const selectedToolsCount = server.tools.filter(
                    t => isMCPToolSelected(server.id, t.name)
                  ).length;

                  return (
                    <div key={server.id} className={cn(
                      "border rounded-lg overflow-hidden",
                      !isConnected && "opacity-75"
                    )}>
                      {/* Server Header */}
                      <div className="flex items-center gap-3 p-3 hover:bg-muted/50 transition-colors">
                        {isConnected ? (
                          <button
                            onClick={() => toggleServerExpanded(server.id)}
                            className="flex items-center gap-3 flex-1 text-left"
                          >
                            <Icon
                              icon={isExpanded ? 'ph:caret-down' : 'ph:caret-right'}
                              className="w-4 h-4 text-muted-foreground flex-shrink-0"
                            />
                            <Icon icon="ph:plug" className="w-4 h-4 text-green-500 flex-shrink-0" />
                            <span className="font-medium text-sm flex-1 truncate">
                              {server.name.replace('preset:', '')}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {server.tools.length} tools
                            </span>
                            {selectedToolsCount > 0 && (
                              <span className="px-1.5 py-0.5 bg-primary/10 text-primary text-xs rounded-full">
                                {selectedToolsCount} selected
                              </span>
                            )}
                          </button>
                        ) : (
                          <>
                            <Icon
                              icon={isConnecting ? 'ph:spinner' : 'ph:plug'}
                              className={cn(
                                "w-4 h-4 flex-shrink-0",
                                isConnecting ? "text-blue-500 animate-spin" : "text-muted-foreground"
                              )}
                            />
                            <span className="font-medium text-sm flex-1 truncate text-muted-foreground">
                              {server.name.replace('preset:', '')}
                            </span>
                            <span className={cn(
                              "text-xs px-2 py-0.5 rounded-full",
                              server.status === 'error' ? "bg-red-100 text-red-600" : "bg-muted text-muted-foreground"
                            )}>
                              {server.status === 'error' ? 'Error' : 'Disconnected'}
                            </span>
                            <button
                              onClick={() => handleConnectServer(server.id)}
                              disabled={isConnecting}
                              className="px-2 py-1 text-xs bg-primary text-white rounded hover:bg-primary/90 transition-colors disabled:opacity-50"
                            >
                              {isConnecting ? 'Connecting...' : 'Connect'}
                            </button>
                          </>
                        )}
                      </div>

                      {/* Error message */}
                      {server.status === 'error' && server.error_message && (
                        <div className="px-3 pb-2">
                          <p className="text-xs text-red-500">{server.error_message}</p>
                        </div>
                      )}

                      {/* Tools List - only for connected servers */}
                      {isConnected && isExpanded && (
                        <div className="border-t bg-muted/20 p-2 space-y-1">
                          {server.tools.length === 0 ? (
                            <p className="text-xs text-muted-foreground text-center py-2">
                              No tools available
                            </p>
                          ) : (
                            server.tools.map(tool => (
                              <button
                                key={tool.name}
                                onClick={() => toggleMCPTool(server, tool)}
                                className={cn(
                                  'w-full flex items-start gap-3 p-2 rounded-lg text-sm transition-colors text-left',
                                  isMCPToolSelected(server.id, tool.name)
                                    ? 'bg-primary/10 text-primary'
                                    : 'hover:bg-muted'
                                )}
                              >
                                <Icon
                                  icon={isMCPToolSelected(server.id, tool.name) ? 'ph:check-square-fill' : 'ph:square'}
                                  className="w-4 h-4 flex-shrink-0 mt-0.5"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium truncate">{tool.name}</div>
                                  {tool.description && (
                                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                      {tool.description}
                                    </p>
                                  )}
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
          <p className="text-sm text-muted-foreground">
            {selectedHub
              ? `Using "${selectedHub.name}" knowledge hub`
              : `${selectedDocuments.length} docs, ${selectedFolderIds.length} folders, ${selectedMCPTools.length} tools`}
          </p>
          <Button onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ContextSelector;
