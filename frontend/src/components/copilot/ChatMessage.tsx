'use client';

import { memo } from 'react';
import { Icon } from '@iconify/react';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import type { ChatMessage as ChatMessageType } from '@/stores/copilotStore';

interface ChatMessageProps {
  message: ChatMessageType;
}

export const ChatMessage = memo(function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const isStreaming = message.isStreaming;

  return (
    <div
      className={cn(
        'flex gap-3 p-4 rounded-xl',
        isUser ? 'bg-primary/5' : 'bg-muted/30'
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          'flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center',
          isUser ? 'bg-primary text-white' : 'bg-gradient-to-br from-orange-400 to-orange-600 text-white'
        )}
      >
        {isUser ? (
          <Icon icon="ph:user-bold" className="w-4 h-4" />
        ) : (
          <Icon icon="ph:sparkle-bold" className="w-4 h-4" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm font-semibold text-foreground">
            {isUser ? 'You' : 'NeuralDrive'}
          </span>
          <span className="text-xs text-muted-foreground">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {isStreaming && (
            <span className="flex items-center gap-1 text-xs text-orange-500">
              <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse" />
              Generating
            </span>
          )}
        </div>

        {/* Message content */}
        <div className="text-sm text-foreground/90 break-words leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:my-2 prose-strong:text-foreground">
          {message.content ? (
            <>
              <ReactMarkdown>{message.content}</ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-1.5 h-4 bg-orange-500 ml-0.5 animate-pulse" />
              )}
            </>
          ) : (
            isStreaming && (
              <span className="text-muted-foreground italic">Thinking...</span>
            )
          )}
        </div>

        {/* Error state */}
        {message.error && (
          <div className="mt-2 flex items-center gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
            <Icon icon="ph:warning-circle" className="w-4 h-4" />
            {message.error}
          </div>
        )}

        {/* Citations */}
        {message.citations && message.citations.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Sources:</p>
            <div className="flex flex-wrap gap-2">
              {message.citations.map((citation, idx) => (
                <button
                  key={idx}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-background border border-border/50 rounded-lg text-xs hover:bg-muted transition-colors group"
                >
                  <Icon icon="ph:file-text" className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                  <span className="text-foreground/80 group-hover:text-foreground truncate max-w-[150px]">
                    {citation.documentName}
                  </span>
                  {citation.pageNumber && (
                    <span className="text-muted-foreground">p.{citation.pageNumber}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default ChatMessage;
