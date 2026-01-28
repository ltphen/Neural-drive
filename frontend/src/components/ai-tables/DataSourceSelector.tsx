'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { foldersApi, type FolderTreeNode } from '@/lib/api/client';
import { knowledgeHubsApi, type KnowledgeHub } from '@/lib/api/knowledgeHubs';
import type { DataSourceConfig, DataSourceType } from '@/lib/api/aiTables';
import { ChevronRight, Folder, Database, FileText, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DataSourceSelectorProps {
  value: DataSourceConfig;
  onChange: (config: DataSourceConfig) => void;
  disabled?: boolean;
}

const DATA_SOURCE_OPTIONS: { type: DataSourceType; label: string; description: string; icon: React.ReactNode }[] = [
  {
    type: 'all',
    label: 'All Documents',
    description: 'Process all completed documents in the system',
    icon: <Layers className="w-5 h-5" />,
  },
  {
    type: 'folder',
    label: 'Specific Folder',
    description: 'Process documents from a specific folder',
    icon: <Folder className="w-5 h-5" />,
  },
  {
    type: 'knowledge_hub',
    label: 'Knowledge Hub',
    description: 'Process documents from a knowledge hub',
    icon: <Database className="w-5 h-5" />,
  },
  {
    type: 'document_type',
    label: 'Document Type',
    description: 'Process documents of a specific type',
    icon: <FileText className="w-5 h-5" />,
  },
];

const DOCUMENT_TYPES = [
  { value: 'invoice', label: 'Invoices' },
  { value: 'receipt', label: 'Receipts' },
  { value: 'contract', label: 'Contracts' },
  { value: 'resume', label: 'Resumes/CVs' },
  { value: 'report', label: 'Reports' },
  { value: 'letter', label: 'Letters' },
  { value: 'form', label: 'Forms' },
  { value: 'other', label: 'Other' },
];

export function DataSourceSelector({ value, onChange, disabled }: DataSourceSelectorProps) {
  const [expandedFolder, setExpandedFolder] = useState<string | null>(null);

  const { data: folderTree = [], isLoading: loadingFolders } = useQuery({
    queryKey: ['folder-tree'],
    queryFn: foldersApi.getTree,
    enabled: value.type === 'folder',
  });

  const { data: knowledgeHubs = [], isLoading: loadingHubs } = useQuery({
    queryKey: ['knowledge-hubs'],
    queryFn: () => knowledgeHubsApi.list(),
    enabled: value.type === 'knowledge_hub',
  });

  const handleTypeChange = (type: DataSourceType) => {
    onChange({
      type,
      folder_id: undefined,
      folder_name: undefined,
      knowledge_hub_id: undefined,
      knowledge_hub_name: undefined,
      document_type: undefined,
    });
  };

  const handleFolderSelect = (folderId: string, folderName: string) => {
    onChange({
      ...value,
      folder_id: folderId,
      folder_name: folderName,
    });
  };

  const handleHubSelect = (hubId: string, hubName: string) => {
    onChange({
      ...value,
      knowledge_hub_id: hubId,
      knowledge_hub_name: hubName,
    });
  };

  const handleDocTypeSelect = (docType: string) => {
    onChange({
      ...value,
      document_type: docType,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Data Source
        </label>
        <p className="text-sm text-gray-500 mb-3">
          Choose where to pull documents from for extraction
        </p>
      </div>

      {/* Source Type Selection */}
      <div className="grid grid-cols-2 gap-3">
        {DATA_SOURCE_OPTIONS.map((option) => (
          <button
            key={option.type}
            type="button"
            onClick={() => handleTypeChange(option.type)}
            disabled={disabled}
            className={cn(
              'flex items-start gap-3 p-3 rounded-lg border-2 text-left transition-all',
              value.type === option.type
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50',
              disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            <div className={cn(
              'p-2 rounded-lg',
              value.type === option.type ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-100 text-gray-600'
            )}>
              {option.icon}
            </div>
            <div>
              <div className={cn(
                'font-medium text-sm',
                value.type === option.type ? 'text-indigo-900' : 'text-gray-900'
              )}>
                {option.label}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                {option.description}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Folder Selector */}
      {value.type === 'folder' && (
        <Card className="p-3 max-h-64 overflow-y-auto">
          {loadingFolders ? (
            <div className="flex items-center justify-center py-4">
              <Spinner size="sm" />
            </div>
          ) : folderTree.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">No folders found</p>
          ) : (
            <div className="space-y-1">
              {folderTree.map((node) => (
                <FolderNode
                  key={node.id}
                  node={node}
                  level={0}
                  selectedId={value.folder_id}
                  expandedId={expandedFolder}
                  onSelect={handleFolderSelect}
                  onExpand={setExpandedFolder}
                  disabled={disabled}
                />
              ))}
            </div>
          )}
          {value.folder_name && (
            <div className="mt-3 pt-3 border-t">
              <span className="text-xs text-gray-500">Selected: </span>
              <span className="text-sm font-medium text-gray-900">{value.folder_name}</span>
            </div>
          )}
        </Card>
      )}

      {/* Knowledge Hub Selector */}
      {value.type === 'knowledge_hub' && (
        <Card className="p-3 max-h-64 overflow-y-auto">
          {loadingHubs ? (
            <div className="flex items-center justify-center py-4">
              <Spinner size="sm" />
            </div>
          ) : knowledgeHubs.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">No knowledge hubs found</p>
          ) : (
            <div className="space-y-2">
              {knowledgeHubs.map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => handleHubSelect(hub.id, hub.name)}
                  disabled={disabled}
                  className={cn(
                    'w-full flex items-center gap-3 p-2 rounded-lg text-left transition-all',
                    value.knowledge_hub_id === hub.id
                      ? 'bg-indigo-100 text-indigo-900'
                      : 'hover:bg-gray-100'
                  )}
                >
                  <Database className="w-4 h-4 text-gray-500" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{hub.name}</div>
                    <div className="text-xs text-gray-500">
                      {hub.document_count} documents
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Document Type Selector */}
      {value.type === 'document_type' && (
        <Card className="p-3">
          <div className="grid grid-cols-2 gap-2">
            {DOCUMENT_TYPES.map((docType) => (
              <button
                key={docType.value}
                type="button"
                onClick={() => handleDocTypeSelect(docType.value)}
                disabled={disabled}
                className={cn(
                  'px-3 py-2 rounded-lg text-sm text-left transition-all',
                  value.document_type === docType.value
                    ? 'bg-indigo-100 text-indigo-900 font-medium'
                    : 'bg-gray-50 hover:bg-gray-100 text-gray-700'
                )}
              >
                {docType.label}
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

interface FolderNodeProps {
  node: FolderTreeNode;
  level: number;
  selectedId?: string;
  expandedId: string | null;
  onSelect: (id: string, name: string) => void;
  onExpand: (id: string | null) => void;
  disabled?: boolean;
}

function FolderNode({ node, level, selectedId, expandedId, onSelect, onExpand, disabled }: FolderNodeProps) {
  const hasChildren = node.children.length > 0;
  const isSelected = selectedId === node.id;
  const isExpanded = expandedId === node.id;

  return (
    <div>
      <button
        type="button"
        onClick={() => onSelect(node.id, node.name)}
        disabled={disabled}
        className={cn(
          'w-full flex items-center gap-1 px-2 py-1.5 rounded-md text-sm transition-colors',
          isSelected
            ? 'bg-indigo-100 text-indigo-900'
            : 'hover:bg-gray-100'
        )}
        style={{ paddingLeft: `${(level * 12) + 8}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExpand(isExpanded ? null : node.id);
            }}
            className="p-0.5 hover:bg-gray-200 rounded"
          >
            <ChevronRight
              className={cn(
                'h-3 w-3 transition-transform text-gray-400',
                isExpanded && 'rotate-90'
              )}
            />
          </button>
        ) : (
          <span className="w-4" />
        )}
        <Folder
          className="h-4 w-4 shrink-0"
          style={{ color: node.color || '#6b7280' }}
        />
        <span className="truncate">{node.name}</span>
      </button>

      {isExpanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <FolderNode
              key={child.id}
              node={child}
              level={level + 1}
              selectedId={selectedId}
              expandedId={expandedId}
              onSelect={onSelect}
              onExpand={onExpand}
              disabled={disabled}
            />
          ))}
        </div>
      )}
    </div>
  );
}
