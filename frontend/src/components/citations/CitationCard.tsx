'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';

export interface Citation {
  id: string;
  document_id: string;
  document_name: string;
  chunk_id: string;
  content: string;
  page_number?: number;
  section_title?: string;
  similarity_score: number;
  bounding_boxes?: BoundingBox[];
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
}

interface CitationCardProps {
  citation: Citation;
  index: number;
  isActive?: boolean;
  onClick?: () => void;
  onHighlight?: (boxes: BoundingBox[]) => void;
}

export function CitationCard({
  citation,
  index,
  isActive,
  onClick,
  onHighlight,
}: CitationCardProps) {
  const [expanded, setExpanded] = useState(false);

  const truncatedContent = citation.content.length > 200 && !expanded
    ? citation.content.slice(0, 200) + '...'
    : citation.content;

  function handleClick() {
    onClick?.();
    if (citation.bounding_boxes && citation.bounding_boxes.length > 0) {
      onHighlight?.(citation.bounding_boxes);
    }
  }

  return (
    <Card
      className={`p-4 cursor-pointer transition-all ${
        isActive
          ? 'ring-2 ring-indigo-500 bg-indigo-50'
          : 'hover:bg-gray-50'
      }`}
      onClick={handleClick}
    >
      <div className="flex items-start gap-3">
        {/* Citation Number */}
        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-semibold">
          {index + 1}
        </div>

        <div className="flex-1 min-w-0">
          {/* Source Info */}
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="text-sm font-medium text-gray-900 truncate">
              {citation.document_name}
            </span>
          </div>

          {/* Location Info */}
          <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
            {citation.page_number && (
              <span className="flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                Page {citation.page_number}
              </span>
            )}
            {citation.section_title && (
              <span className="truncate">{citation.section_title}</span>
            )}
            {citation.bounding_boxes && citation.bounding_boxes.length > 0 && (
              <span className="flex items-center gap-1 text-indigo-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                Visual
              </span>
            )}
          </div>

          {/* Content Preview */}
          <p className="text-sm text-gray-600 leading-relaxed">
            {truncatedContent}
          </p>

          {citation.content.length > 200 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(!expanded);
              }}
              className="text-xs text-indigo-600 hover:text-indigo-700 mt-1"
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}

          {/* Confidence Score */}
          <div className="flex items-center gap-2 mt-3">
            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-500 rounded-full"
                style={{ width: `${Math.round(citation.similarity_score * 100)}%` }}
              />
            </div>
            <span className="text-xs text-gray-500">
              {Math.round(citation.similarity_score * 100)}% match
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
