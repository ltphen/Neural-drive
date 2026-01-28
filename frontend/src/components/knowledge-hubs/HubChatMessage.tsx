'use client';

import { memo, useState } from 'react';
import { Icon } from '@iconify/react';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import type { ChatMessage, Citation } from '@/lib/api/hubChat';

interface HubChatMessageProps {
  message: ChatMessage;
  isStreaming?: boolean;
  streamingContent?: string;
  onCitationClick?: (citation: Citation) => void;
}

export const HubChatMessage = memo(function HubChatMessage({
  message,
  isStreaming,
  streamingContent,
  onCitationClick,
}: HubChatMessageProps) {
  const isUser = message.role === 'user';
  const content = isStreaming && streamingContent !== undefined ? streamingContent : message.content;
  const [expandedCitation, setExpandedCitation] = useState<number | null>(null);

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
          isUser ? 'bg-primary text-white' : 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white'
        )}
      >
        {isUser ? (
          <Icon icon="ph:user-bold" className="w-4 h-4" />
        ) : (
          <Icon icon="ph:books-bold" className="w-4 h-4" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm font-semibold text-foreground">
            {isUser ? 'You' : 'Knowledge Hub'}
          </span>
          <span className="text-xs text-muted-foreground">
            {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {isStreaming && (
            <span className="flex items-center gap-1 text-xs text-indigo-500">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse" />
              Generating
            </span>
          )}
        </div>

        {/* Message content */}
        <div className="text-sm text-foreground/90 break-words leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:my-2 prose-strong:text-foreground">
          {content ? (
            <>
              <ReactMarkdown>{content}</ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-1.5 h-4 bg-indigo-500 ml-0.5 animate-pulse" />
              )}
            </>
          ) : (
            isStreaming && (
              <span className="text-muted-foreground italic">Thinking...</span>
            )
          )}
        </div>

        {/* Citations */}
        {message.citations && message.citations.length > 0 && !isStreaming && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
              <Icon icon="ph:quotes" className="w-3.5 h-3.5" />
              Sources ({message.citations.length})
            </p>
            <div className="space-y-2">
              {message.citations.map((citation, idx) => (
                <div key={idx} className="group">
                  <button
                    onClick={() => {
                      if (onCitationClick) {
                        onCitationClick(citation);
                      } else {
                        setExpandedCitation(expandedCitation === idx ? null : idx);
                      }
                    }}
                    className={cn(
                      'w-full flex items-center gap-2 px-3 py-2 bg-background border border-border/50 rounded-lg text-xs hover:bg-muted transition-colors text-left',
                      expandedCitation === idx && 'bg-muted border-primary/30'
                    )}
                  >
                    <Icon icon="ph:file-text" className="w-4 h-4 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                    <span className="text-foreground/80 group-hover:text-foreground truncate flex-1">
                      {citation.document_name}
                    </span>
                    {citation.page_number && (
                      <span className="text-muted-foreground flex-shrink-0">p.{citation.page_number}</span>
                    )}
                    {citation.score && (
                      <span className="text-muted-foreground flex-shrink-0">
                        {Math.round(citation.score * 100)}%
                      </span>
                    )}
                    <Icon
                      icon={expandedCitation === idx ? 'ph:caret-up' : 'ph:caret-down'}
                      className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0"
                    />
                  </button>
                  {expandedCitation === idx && citation.content && (
                    <div className="mt-1 ml-6 p-3 bg-muted/50 rounded-lg border border-border/30">
                      <p className="text-xs text-foreground/70 leading-relaxed line-clamp-4">
                        {citation.content}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default HubChatMessage;
