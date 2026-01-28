'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import {
  ChatMessage,
  ContextSelector,
  QuickActions,
  ConversationHistory,
  WorkflowTrigger,
  TemplateCreator,
} from '@/components/copilot';
import { useCopilotStore } from '@/stores/copilotStore';
import { generationApi } from '@/lib/api/client';
import { knowledgeHubsApi } from '@/lib/api/knowledgeHubs';

export default function CopilotPage() {
  const searchParams = useSearchParams();
  const [showContextSelector, setShowContextSelector] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showWorkflowTrigger, setShowWorkflowTrigger] = useState(false);
  const [showTemplateCreator, setShowTemplateCreator] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    inputValue,
    setInputValue,
    isGenerating,
    setIsGenerating,
    selectedDocuments,
    selectedFolderIds,
    selectedHub,
    selectedMCPTools,
    addMessage,
    updateMessage,
    appendToMessage,
    getCurrentConversation,
    clearDocuments,
    setSelectedHub,
    removeMCPTool,
  } = useCopilotStore();

  // Load hub from URL query param if present
  useEffect(() => {
    const hubId = searchParams.get('hub');
    if (hubId && !selectedHub) {
      knowledgeHubsApi.get(hubId).then((hub) => {
        setSelectedHub({
          id: hub.id,
          name: hub.name,
          icon: hub.icon,
          color: hub.color,
          document_ids: hub.document_ids,
          folder_ids: hub.folder_ids,
        });
      }).catch((err) => {
        console.error('Failed to load hub from URL:', err);
      });
    }
  }, [searchParams, selectedHub, setSelectedHub]);

  const conversation = getCurrentConversation();
  const messages = conversation?.messages || [];
  const hasContext = selectedDocuments.length > 0 || selectedFolderIds.length > 0 || selectedHub !== null || selectedMCPTools.length > 0;

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px';
  };

  // Handle send message
  const handleSend = useCallback(async () => {
    const trimmedInput = inputValue.trim();
    if (!trimmedInput || isGenerating) return;

    // Add user message
    addMessage({ role: 'user', content: trimmedInput });
    setInputValue('');
    setIsGenerating(true);

    // Reset textarea height
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    // Create assistant message placeholder
    const assistantMessageId = addMessage({
      role: 'assistant',
      content: '',
      isStreaming: true,
    });

    try {
      // Build conversation history for context
      const history = messages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

      // Determine document/folder context - use hub sources if a hub is selected
      const documentIds = selectedHub
        ? selectedHub.document_ids
        : selectedDocuments.map(d => d.id);
      const folderIds = selectedHub
        ? selectedHub.folder_ids
        : selectedFolderIds;

      // Get unique MCP server IDs from selected tools
      const mcpServerIds = selectedMCPTools.length > 0
        ? Array.from(new Set(selectedMCPTools.map(t => t.serverId)))
        : undefined;

      // Stream response
      const stream = generationApi.chatStream({
        message: trimmedInput,
        conversation_history: history,
        document_ids: documentIds,
        folder_ids: folderIds,
        mcp_server_ids: mcpServerIds,
      });

      for await (const chunk of stream) {
        appendToMessage(assistantMessageId, chunk);
      }

      updateMessage(assistantMessageId, { isStreaming: false });
    } catch (error) {
      console.error('Failed to generate response:', error);
      updateMessage(assistantMessageId, {
        isStreaming: false,
        error: error instanceof Error ? error.message : 'Failed to generate response',
        content: messages.find(m => m.id === assistantMessageId)?.content || '',
      });
    } finally {
      setIsGenerating(false);
    }
  }, [inputValue, isGenerating, messages, selectedDocuments, selectedFolderIds, selectedHub, selectedMCPTools, addMessage, setInputValue, setIsGenerating, appendToMessage, updateMessage]);

  // Handle keyboard submit
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle quick action selection
  const handleQuickAction = (prompt: string) => {
    setInputValue(prompt);
    inputRef.current?.focus();
  };

  // Handle workflow trigger result
  const handleWorkflowTriggered = (automation: any, message: string) => {
    addMessage({ role: 'assistant', content: message });
  };

  // Handle template generation
  const handleTemplateGenerate = (prompt: string) => {
    setInputValue(prompt);
    inputRef.current?.focus();
  };

  return (
    <div className="flex h-full bg-background">
      {/* History Sidebar */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-72 transform transition-transform duration-300 md:relative md:translate-x-0',
          showHistory ? 'translate-x-0' : '-translate-x-full md:hidden'
        )}
      >
        <ConversationHistory onClose={() => setShowHistory(false)} />
      </div>

      {/* Overlay for mobile */}
      {showHistory && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setShowHistory(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center justify-between px-4 md:px-6 py-4 border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowHistory(true)}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
            >
              <Icon icon="ph:sidebar-simple" className="w-5 h-5 text-muted-foreground" />
            </button>
            {selectedHub ? (
              /* Hub branding when a Knowledge Hub is selected */
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${selectedHub.color || '#6366f1'}20` }}
                >
                  <Icon
                    icon={selectedHub.icon || 'ph:books'}
                    className="w-5 h-5"
                    style={{ color: selectedHub.color || '#6366f1' }}
                  />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-foreground">{selectedHub.name}</h1>
                  <p className="text-xs text-muted-foreground">Knowledge Hub Chat</p>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="text-lg font-semibold text-foreground">Copilot</h1>
                <p className="text-xs text-muted-foreground">AI-powered document assistant</p>
              </div>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              useCopilotStore.getState().createConversation();
            }}
            className="gap-2"
          >
            <Icon icon="ph:plus" className="w-4 h-4" />
            New Chat
          </Button>
        </header>

        {/* Messages Area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6">
            {messages.length === 0 ? (
              /* Empty State */
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                <div className="relative mb-8">
                  <div className="absolute inset-0 bg-gradient-to-br from-orange-400/20 to-orange-600/20 rounded-full blur-3xl" />
                  <div className="relative w-20 h-20 bg-gradient-to-br from-orange-400 to-orange-600 rounded-2xl flex items-center justify-center shadow-lg">
                    <Icon icon="ph:sparkle-bold" className="w-10 h-10 text-white" />
                  </div>
                </div>

                <h2 className="text-2xl font-bold text-foreground mb-2">
                  How can I help you today?
                </h2>
                <p className="text-muted-foreground max-w-md mb-8">
                  Chat with your documents, create content, run research, or trigger workflows.
                  {!hasContext && ' Add some documents to get started.'}
                </p>

                {/* Quick Actions */}
                <div className="w-full max-w-2xl">
                  <QuickActions onSelectAction={handleQuickAction} hasContext={hasContext} />
                </div>
              </div>
            ) : (
              /* Message List */
              <div className="space-y-4">
                {messages.map((message) => (
                  <ChatMessage key={message.id} message={message} />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Input Area */}
        <div className="border-t border-border bg-background p-4">
          <div className="max-w-3xl mx-auto">
            {/* Context Documents / Hub Indicator */}
            {hasContext && (
              <div className="flex flex-wrap gap-2 mb-3">
                {selectedHub ? (
                  /* Show hub indicator when a Knowledge Hub is selected */
                  <div
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs"
                    style={{ backgroundColor: `${selectedHub.color || '#6366f1'}15` }}
                  >
                    <Icon
                      icon={selectedHub.icon || 'ph:books'}
                      className="w-4 h-4"
                      style={{ color: selectedHub.color || '#6366f1' }}
                    />
                    <span className="font-medium" style={{ color: selectedHub.color || '#6366f1' }}>
                      {selectedHub.name}
                    </span>
                    <span className="text-muted-foreground">
                      ({selectedHub.document_ids.length} docs, {selectedHub.folder_ids.length} folders)
                    </span>
                  </div>
                ) : (
                  <>
                    {selectedDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 bg-muted rounded-lg text-xs group"
                      >
                        <Icon icon="ph:file-text" className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-foreground truncate max-w-[120px]">{doc.name}</span>
                        <button
                          onClick={() => useCopilotStore.getState().removeDocument(doc.id)}
                          className="text-muted-foreground hover:text-destructive transition-colors"
                        >
                          <Icon icon="ph:x" className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    {selectedFolderIds.length > 0 && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 bg-orange-50 text-orange-600 rounded-lg text-xs">
                        <Icon icon="ph:folders" className="w-3.5 h-3.5" />
                        <span>{selectedFolderIds.length} folder(s)</span>
                      </div>
                    )}
                    {selectedMCPTools.map((tool) => (
                      <div
                        key={`${tool.serverId}-${tool.toolName}`}
                        className="flex items-center gap-2 px-2.5 py-1.5 bg-green-50 text-green-600 rounded-lg text-xs group"
                      >
                        <Icon icon="ph:plug" className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[120px]">{tool.toolName}</span>
                        <button
                          onClick={() => removeMCPTool(tool.serverId, tool.toolName)}
                          className="text-green-400 hover:text-destructive transition-colors"
                        >
                          <Icon icon="ph:x" className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
                <button
                  onClick={clearDocuments}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Input Container */}
            <div className="relative bg-muted/50 rounded-xl border border-border focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 transition-all">
              <textarea
                ref={inputRef}
                value={inputValue}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your documents..."
                disabled={isGenerating}
                rows={1}
                className="w-full bg-transparent px-4 py-3 pr-24 resize-none outline-none text-sm placeholder:text-muted-foreground/60 max-h-[200px]"
              />

              {/* Input Actions */}
              <div className="absolute right-2 bottom-2 flex items-center gap-1">
                <button
                  onClick={() => setShowContextSelector(true)}
                  className={cn(
                    'p-2 rounded-lg transition-colors',
                    hasContext
                      ? 'text-primary bg-primary/10 hover:bg-primary/20'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                  title="Add context"
                >
                  <Icon icon="ph:paperclip" className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setShowTemplateCreator(true)}
                  className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  title="Create from template"
                >
                  <Icon icon="ph:file-plus" className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setShowWorkflowTrigger(true)}
                  className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  title="Run workflow"
                >
                  <Icon icon="ph:lightning" className="w-5 h-5" />
                </button>
                <button
                  onClick={handleSend}
                  disabled={!inputValue.trim() || isGenerating}
                  className={cn(
                    'p-2 rounded-lg transition-all',
                    inputValue.trim() && !isGenerating
                      ? 'bg-primary text-white hover:bg-primary/90'
                      : 'bg-muted text-muted-foreground cursor-not-allowed'
                  )}
                >
                  {isGenerating ? (
                    <Icon icon="ph:spinner" className="w-5 h-5 animate-spin" />
                  ) : (
                    <Icon icon="ph:paper-plane-right-fill" className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Footer hint */}
            <p className="text-xs text-muted-foreground/70 text-center mt-2">
              Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </div>
      </div>

      {/* Context Selector Modal */}
      {showContextSelector && (
        <ContextSelector onClose={() => setShowContextSelector(false)} />
      )}

      {/* Workflow Trigger Modal */}
      {showWorkflowTrigger && (
        <WorkflowTrigger
          onClose={() => setShowWorkflowTrigger(false)}
          onTrigger={handleWorkflowTriggered}
        />
      )}

      {/* Template Creator Modal */}
      {showTemplateCreator && (
        <TemplateCreator
          onClose={() => setShowTemplateCreator(false)}
          onGenerate={handleTemplateGenerate}
        />
      )}
    </div>
  );
}
