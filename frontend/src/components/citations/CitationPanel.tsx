'use client';

import { useState } from 'react';
import { CitationCard, type Citation, type BoundingBox } from './CitationCard';

interface CitationPanelProps {
  citations: Citation[];
  activeCitationId?: string;
  onCitationClick?: (citation: Citation) => void;
  onHighlight?: (boxes: BoundingBox[]) => void;
  onClose?: () => void;
  className?: string;
}

export function CitationPanel({
  citations,
  activeCitationId,
  onCitationClick,
  onHighlight,
  onClose,
  className = '',
}: CitationPanelProps) {
  const [filter, setFilter] = useState<'all' | 'visual'>('all');

  const filteredCitations = filter === 'visual'
    ? citations.filter((c) => c.bounding_boxes && c.bounding_boxes.length > 0)
    : citations;

  const visualCount = citations.filter(
    (c) => c.bounding_boxes && c.bounding_boxes.length > 0
  ).length;

  return (
    <div className={`flex flex-col h-full bg-white border-l ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        <div>
          <h3 className="font-semibold text-gray-900">Sources</h3>
          <p className="text-sm text-gray-500">
            {citations.length} citation{citations.length !== 1 ? 's' : ''} found
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 p-4 border-b">
        <button
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-sm rounded-full transition-colors ${
            filter === 'all'
              ? 'bg-indigo-100 text-indigo-700'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          All ({citations.length})
        </button>
        <button
          onClick={() => setFilter('visual')}
          className={`px-3 py-1.5 text-sm rounded-full transition-colors flex items-center gap-1 ${
            filter === 'visual'
              ? 'bg-indigo-100 text-indigo-700'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          Visual ({visualCount})
        </button>
      </div>

      {/* Citations List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filteredCitations.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-sm">
              {filter === 'visual'
                ? 'No visual citations available'
                : 'No citations found'}
            </p>
          </div>
        ) : (
          filteredCitations.map((citation, index) => (
            <CitationCard
              key={citation.id}
              citation={citation}
              index={index}
              isActive={activeCitationId === citation.id}
              onClick={() => onCitationClick?.(citation)}
              onHighlight={onHighlight}
            />
          ))
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t bg-gray-50">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>
            Click a citation to view in document
          </span>
        </div>
      </div>
    </div>
  );
}

// Export types for use in other components
export type { Citation, BoundingBox };
