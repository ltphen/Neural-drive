'use client';

import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { ChatSession } from '@/lib/api/hubChat';

interface HubChatSessionListProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isLoading?: boolean;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  onArchiveSession?: (sessionId: string) => void;
}

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function HubChatSessionList({
  sessions,
  activeSessionId,
  isLoading,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onArchiveSession,
}: HubChatSessionListProps) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border/50">
        <h3 className="text-sm font-semibold text-foreground">Chat History</h3>
        <Button
          size="sm"
          variant="ghost"
          onClick={onCreateSession}
          className="h-7 px-2"
        >
          <Icon icon="ph:plus" className="w-4 h-4 mr-1" />
          New
        </Button>
      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isLoading ? (
          <div className="flex items-center justify-center h-20">
            <Icon icon="ph:spinner" className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-center p-4">
            <Icon icon="ph:chat-circle-dots" className="w-8 h-8 text-muted-foreground/50 mb-2" />
            <p className="text-sm text-muted-foreground">No chat sessions yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Start a new conversation</p>
          </div>
        ) : (
          sessions.map((session) => (
            <div
              key={session.id}
              className={cn(
                'group relative flex flex-col p-2.5 rounded-lg cursor-pointer transition-colors',
                activeSessionId === session.id
                  ? 'bg-primary/10 border border-primary/20'
                  : 'hover:bg-muted/50'
              )}
              onClick={() => onSelectSession(session.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    'text-sm font-medium truncate',
                    activeSessionId === session.id ? 'text-foreground' : 'text-foreground/80'
                  )}>
                    {session.title || 'New Chat'}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground">
                      {formatRelativeTime(session.updated_at)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {session.message_count} messages
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className={cn(
                  'flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity',
                  activeSessionId === session.id && 'opacity-100'
                )}>
                  {onArchiveSession && !session.is_archived && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onArchiveSession(session.id);
                      }}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                      title="Archive"
                    >
                      <Icon icon="ph:archive" className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(session.id);
                    }}
                    className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                    title="Delete"
                  >
                    <Icon icon="ph:trash" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {session.is_archived && (
                <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Icon icon="ph:archive" className="w-3 h-3" />
                  Archived
                </span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default HubChatSessionList;
