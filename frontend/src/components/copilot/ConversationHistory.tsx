'use client';

import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { useCopilotStore } from '@/stores/copilotStore';
import { formatDistanceToNow } from 'date-fns';

interface ConversationHistoryProps {
  onClose: () => void;
}

export function ConversationHistory({ onClose }: ConversationHistoryProps) {
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    deleteConversation,
    createConversation,
  } = useCopilotStore();

  const sortedConversations = [...conversations].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const handleNewChat = () => {
    createConversation();
    onClose();
  };

  return (
    <div className="h-full flex flex-col bg-card border-r border-border">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <h2 className="text-sm font-semibold text-foreground">History</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={handleNewChat}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors"
            title="New chat"
          >
            <Icon icon="ph:plus" className="w-4 h-4 text-muted-foreground" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors md:hidden"
          >
            <Icon icon="ph:x" className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto p-2">
        {sortedConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <Icon icon="ph:chat-circle-dots" className="w-10 h-10 text-muted-foreground/50 mb-2" />
            <p className="text-sm text-muted-foreground">No conversations yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              Start a new chat to begin
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {sortedConversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  'group relative flex items-start gap-2 p-3 rounded-lg cursor-pointer transition-colors',
                  activeConversationId === conv.id
                    ? 'bg-primary/10 text-primary'
                    : 'hover:bg-muted'
                )}
                onClick={() => {
                  setActiveConversation(conv.id);
                  onClose();
                }}
              >
                <Icon
                  icon="ph:chat-circle"
                  className={cn(
                    'w-4 h-4 mt-0.5 flex-shrink-0',
                    activeConversationId === conv.id ? 'text-primary' : 'text-muted-foreground'
                  )}
                />
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    'text-sm font-medium truncate',
                    activeConversationId === conv.id ? 'text-primary' : 'text-foreground'
                  )}>
                    {conv.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(conv.updatedAt), { addSuffix: true })}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConversation(conv.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:bg-destructive/10 rounded transition-all"
                  title="Delete conversation"
                >
                  <Icon icon="ph:trash" className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ConversationHistory;
