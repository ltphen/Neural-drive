'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useHubChatStore } from '@/stores/hubChatStore';
import { HubChatMessage } from './HubChatMessage';
import { HubChatSessionList } from './HubChatSessionList';
import { CitationViewer } from './CitationViewer';
import type { Citation } from '@/lib/api/hubChat';

interface HubChatPanelProps {
  hubId: string;
  hubName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function HubChatPanel({ hubId, hubName, isOpen, onClose }: HubChatPanelProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [showSessionList, setShowSessionList] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);

  const {
    activeSessionId,
    sessions,
    messages,
    isLoadingSessions,
    isLoadingMessages,
    isStreaming,
    isSending,
    streamingContent,
    inputValue,
    error,
    setActiveHub,
    loadSessions,
    createSession,
    selectSession,
    deleteSession,
    archiveSession,
    sendMessageStream,
    setInputValue,
    clearError,
  } = useHubChatStore();

  // Initialize hub on mount
  useEffect(() => {
    if (isOpen && hubId) {
      setActiveHub(hubId);
      loadSessions(hubId);
    }
  }, [isOpen, hubId, setActiveHub, loadSessions]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen && activeSessionId) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, activeSessionId]);

  const handleSend = async () => {
    const content = inputValue.trim();
    if (!content || isStreaming || isSending) return;

    // Create a session if none exists
    if (!activeSessionId) {
      await createSession(hubId);
    }

    await sendMessageStream(content);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCreateSession = async () => {
    await createSession(hubId);
    setShowSessionList(false);
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={cn(
          'fixed right-0 top-0 h-full w-full sm:w-[420px] bg-background border-l border-border z-50',
          'flex flex-col shadow-xl',
          'animate-slide-in-right'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border/50">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSessionList(!showSessionList)}
              className={cn(
                'p-2 rounded-lg transition-colors',
                showSessionList ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-muted-foreground'
              )}
            >
              <Icon icon="ph:sidebar-simple" className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-semibold text-foreground">Chat with {hubName}</h2>
              <p className="text-xs text-muted-foreground">
                {activeSessionId
                  ? `${messages.length} messages`
                  : 'Start a new conversation'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
          >
            <Icon icon="ph:x" className="w-5 h-5" />
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Session List Sidebar */}
          {showSessionList && (
            <div className="w-64 border-r border-border/50 flex-shrink-0">
              <HubChatSessionList
                sessions={sessions}
                activeSessionId={activeSessionId}
                isLoading={isLoadingSessions}
                onSelectSession={(id) => {
                  selectSession(id);
                  setShowSessionList(false);
                }}
                onCreateSession={handleCreateSession}
                onDeleteSession={deleteSession}
                onArchiveSession={archiveSession}
              />
            </div>
          )}

          {/* Chat Area */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {isLoadingMessages ? (
                <div className="flex items-center justify-center h-full">
                  <Icon icon="ph:spinner" className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : messages.length === 0 && !activeSessionId ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center mb-4">
                    <Icon icon="ph:books" className="w-8 h-8 text-indigo-500" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    Chat with your Knowledge Hub
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4 max-w-sm">
                    Ask questions about your documents and get AI-powered answers with citations.
                  </p>
                  <Button onClick={handleCreateSession}>
                    <Icon icon="ph:chat-text" className="w-4 h-4 mr-2" />
                    Start New Chat
                  </Button>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <Icon icon="ph:chat-circle-dots" className="w-10 h-10 text-muted-foreground/30 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    No messages yet. Start the conversation!
                  </p>
                </div>
              ) : (
                <>
                  {messages.map((message) => (
                    <HubChatMessage
                      key={message.id}
                      message={message}
                      onCitationClick={setSelectedCitation}
                    />
                  ))}
                  {isStreaming && (
                    <HubChatMessage
                      message={{
                        id: 'streaming',
                        session_id: activeSessionId || '',
                        role: 'assistant',
                        content: streamingContent,
                        citations: [],
                        token_count: 0,
                        created_at: new Date().toISOString(),
                      }}
                      isStreaming
                      streamingContent={streamingContent}
                    />
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 bg-destructive/10 text-destructive text-sm rounded-lg">
                <Icon icon="ph:warning-circle" className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1">{error}</span>
                <button onClick={clearError} className="p-1 hover:bg-destructive/20 rounded">
                  <Icon icon="ph:x" className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Input Area */}
            <div className="p-4 border-t border-border/50">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <textarea
                    ref={inputRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about your documents..."
                    disabled={!activeSessionId && sessions.length === 0 ? false : !activeSessionId}
                    className={cn(
                      'w-full px-4 py-3 pr-12 rounded-xl border border-border bg-background',
                      'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
                      'resize-none text-sm placeholder:text-muted-foreground',
                      'disabled:opacity-50 disabled:cursor-not-allowed'
                    )}
                    rows={1}
                    style={{ minHeight: '48px', maxHeight: '120px' }}
                  />
                  <Button
                    size="sm"
                    onClick={handleSend}
                    disabled={!inputValue.trim() || isStreaming || isSending}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
                  >
                    {isStreaming || isSending ? (
                      <Icon icon="ph:spinner" className="w-4 h-4 animate-spin" />
                    ) : (
                      <Icon icon="ph:paper-plane-right-fill" className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Press Enter to send, Shift+Enter for new line
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Citation Viewer Modal */}
      <CitationViewer
        citation={selectedCitation}
        isOpen={!!selectedCitation}
        onClose={() => setSelectedCitation(null)}
      />

      <style jsx global>{`
        @keyframes slide-in-right {
          from {
            transform: translateX(100%);
          }
          to {
            transform: translateX(0);
          }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.2s ease-out;
        }
      `}</style>
    </>
  );
}

export default HubChatPanel;
