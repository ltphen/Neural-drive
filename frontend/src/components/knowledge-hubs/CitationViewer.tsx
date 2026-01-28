'use client';

import { Icon } from '@iconify/react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import type { Citation } from '@/lib/api/hubChat';

interface CitationViewerProps {
  citation: Citation | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenDocument?: (documentId: string) => void;
}

export function CitationViewer({
  citation,
  isOpen,
  onClose,
  onOpenDocument,
}: CitationViewerProps) {
  if (!citation) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Citation Details"
      size="lg"
    >
      <div className="space-y-4">
        {/* Document Info */}
        <div className="flex items-start gap-3 p-3 bg-muted/30 rounded-lg">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Icon icon="ph:file-text" className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-foreground truncate">
              {citation.document_name}
            </h3>
            <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
              {citation.page_number && (
                <span className="flex items-center gap-1">
                  <Icon icon="ph:bookmark-simple" className="w-3.5 h-3.5" />
                  Page {citation.page_number}
                </span>
              )}
              {citation.section_title && (
                <span className="flex items-center gap-1">
                  <Icon icon="ph:text-aa" className="w-3.5 h-3.5" />
                  {citation.section_title}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Icon icon="ph:target" className="w-3.5 h-3.5" />
                {Math.round(citation.score * 100)}% match
              </span>
            </div>
          </div>
        </div>

        {/* Content Preview */}
        <div>
          <h4 className="text-sm font-medium text-foreground mb-2 flex items-center gap-2">
            <Icon icon="ph:quotes" className="w-4 h-4 text-muted-foreground" />
            Excerpt
          </h4>
          <div className="p-4 bg-muted/20 rounded-lg border border-border/50">
            <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap">
              {citation.content || 'No content preview available'}
            </p>
          </div>
        </div>

        {/* Relevance Score Visualization */}
        <div>
          <h4 className="text-sm font-medium text-foreground mb-2 flex items-center gap-2">
            <Icon icon="ph:chart-bar" className="w-4 h-4 text-muted-foreground" />
            Relevance Score
          </h4>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all"
                style={{ width: `${citation.score * 100}%` }}
              />
            </div>
            <span className="text-sm font-medium text-foreground w-12 text-right">
              {Math.round(citation.score * 100)}%
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {onOpenDocument && (
            <Button onClick={() => onOpenDocument(citation.document_id)}>
              <Icon icon="ph:arrow-square-out" className="w-4 h-4 mr-2" />
              Open Document
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default CitationViewer;
