'use client';

import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';

interface QuickAction {
  id: string;
  label: string;
  description: string;
  icon: string;
  prompt: string;
  color: string;
}

const quickActions: QuickAction[] = [
  {
    id: 'summarize',
    label: 'Summarize Documents',
    description: 'Get a summary of selected documents',
    icon: 'ph:text-align-left',
    prompt: 'Please provide a comprehensive summary of the documents in my context. Highlight the key points, main themes, and any important conclusions.',
    color: 'text-blue-500 bg-blue-50',
  },
  {
    id: 'research',
    label: 'Market Research',
    description: 'Analyze market trends and insights',
    icon: 'ph:chart-line-up',
    prompt: 'Based on the documents in my context, provide a market research analysis. Include key trends, competitive landscape, opportunities, and potential risks.',
    color: 'text-green-500 bg-green-50',
  },
  {
    id: 'compare',
    label: 'Compare Documents',
    description: 'Find similarities and differences',
    icon: 'ph:arrows-left-right',
    prompt: 'Compare the documents in my context. Identify key similarities, differences, and any conflicting information between them.',
    color: 'text-purple-500 bg-purple-50',
  },
  {
    id: 'extract',
    label: 'Extract Key Data',
    description: 'Pull out important information',
    icon: 'ph:list-magnifying-glass',
    prompt: 'Extract all key data points, statistics, dates, names, and important figures from the documents in my context. Present them in an organized format.',
    color: 'text-orange-500 bg-orange-50',
  },
  {
    id: 'qa',
    label: 'Q&A Session',
    description: 'Ask questions about your docs',
    icon: 'ph:question',
    prompt: 'I want to ask questions about my documents. Please confirm you have access to my context and are ready to answer questions.',
    color: 'text-cyan-500 bg-cyan-50',
  },
  {
    id: 'draft',
    label: 'Draft Document',
    description: 'Create a new document',
    icon: 'ph:file-plus',
    prompt: 'Help me draft a new document. What type of document would you like to create? I can help with reports, proposals, summaries, meeting notes, or any other document type.',
    color: 'text-pink-500 bg-pink-50',
  },
];

interface QuickActionsProps {
  onSelectAction: (prompt: string) => void;
  hasContext: boolean;
}

export function QuickActions({ onSelectAction, hasContext }: QuickActionsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {quickActions.map((action) => (
        <button
          key={action.id}
          onClick={() => onSelectAction(action.prompt)}
          className={cn(
            'flex flex-col items-start gap-2 p-4 rounded-xl border border-border/50',
            'bg-card hover:bg-muted/50 hover:border-border',
            'transition-all duration-200 group text-left',
            !hasContext && action.id !== 'draft' && action.id !== 'qa' && 'opacity-50'
          )}
        >
          <div className={cn('p-2 rounded-lg', action.color)}>
            <Icon icon={action.icon} className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
              {action.label}
            </p>
            <p className="text-xs text-muted-foreground line-clamp-1">
              {action.description}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
}

export default QuickActions;
