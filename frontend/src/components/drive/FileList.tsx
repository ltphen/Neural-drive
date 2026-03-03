'use client';

import { useState } from 'react';
import { Folder, FileText, FileImage, FileSpreadsheet, File, MoreVertical } from 'lucide-react';
import { type Document, type Folder as FolderType } from '@/lib/api/client';
import { cn, formatFileSize, formatDate, getStatusColor } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { ActionMenu } from './ActionMenu';

interface FileListProps {
  folders: FolderType[];
  documents: Document[];
  onFolderClick: (id: string) => void;
  onFileClick: (doc: Document) => void;
  selectionMode?: 'none' | 'multiple';
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  onRenameFolder?: (folder: FolderType) => void;
  onDeleteFolder?: (id: string) => void;
  onRenameDocument?: (doc: Document) => void;
  onDeleteDocument?: (id: string) => void;
}

export function FileList({
  folders,
  documents,
  onFolderClick,
  onFileClick,
  selectionMode = 'none',
  selectedIds = new Set(),
  onSelectionChange,
  onRenameFolder,
  onDeleteFolder,
  onRenameDocument,
  onDeleteDocument,
}: FileListProps) {
  const toggleSelection = (id: string) => {
    if (!onSelectionChange) return;
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    onSelectionChange(newSelected);
  };

  const toggleAll = () => {
    if (!onSelectionChange) return;
    const allIds = documents.map((d) => d.id);
    const allSelected = allIds.every((id) => selectedIds.has(id));

    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(allIds));
    }
  };

  const isMultiple = selectionMode === 'multiple';

  return (
    <div className="border rounded-lg overflow-hidden">
      <table className="w-full">
        <thead className="bg-muted/50">
          <tr className="text-left text-sm">
            {isMultiple && (
              <th className="px-4 py-3 w-10">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300"
                  checked={documents.length > 0 && documents.every((d) => selectedIds.has(d.id))}
                  onChange={toggleAll}
                />
              </th>
            )}
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="px-4 py-3 font-medium w-32">Size</th>
            <th className="px-4 py-3 font-medium w-40">Modified</th>
            <th className="px-4 py-3 font-medium w-24">Status</th>
            <th className="px-4 py-3 w-10"></th>
          </tr>
        </thead>
        <tbody>
          {folders.map((folder) => (
            <FolderRow
              key={folder.id}
              folder={folder}
              onClick={() => onFolderClick(folder.id)}
              selectionMode={selectionMode}
              onRename={onRenameFolder ? () => onRenameFolder(folder) : undefined}
              onDelete={onDeleteFolder ? () => onDeleteFolder(folder.id) : undefined}
            />
          ))}
          {documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              document={doc}
              onClick={() => {
                if (isMultiple) {
                  toggleSelection(doc.id);
                } else {
                  onFileClick(doc);
                }
              }}
              selectionMode={selectionMode}
              isSelected={selectedIds.has(doc.id)}
              onToggle={() => toggleSelection(doc.id)}
              onRename={onRenameDocument ? () => onRenameDocument(doc) : undefined}
              onDelete={onDeleteDocument ? () => onDeleteDocument(doc.id) : undefined}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FolderRow({
  folder,
  onClick,
  selectionMode,
  onRename,
  onDelete,
}: {
  folder: FolderType;
  onClick: () => void;
  selectionMode: 'none' | 'multiple';
  onRename?: () => void;
  onDelete?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <tr
      onClick={onClick}
      className="border-t hover:bg-accent cursor-pointer transition-colors"
    >
      {selectionMode === 'multiple' && (
        <td className="px-4 py-3">
          {/* Folders not selectable for now in this context */}
        </td>
      )}
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Folder
            className="h-5 w-5 shrink-0"
            style={{ color: folder.color || 'currentColor' }}
          />
          <span className="font-medium">{folder.name}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground">-</td>
      <td className="px-4 py-3 text-sm text-muted-foreground">
        {formatDate(folder.updated_at)}
      </td>
      <td className="px-4 py-3 text-sm">-</td>
      <td className="px-4 py-3">
        <div className="relative">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(true);
            }}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
          <ActionMenu
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            onRename={() => onRename?.()}
            onDelete={() => onDelete?.()}
          />
        </div>
      </td>
    </tr>
  );
}

function DocumentRow({
  document,
  onClick,
  selectionMode,
  isSelected,
  onToggle,
  onRename,
  onDelete,
}: {
  document: Document;
  onClick: () => void;
  selectionMode: 'none' | 'multiple';
  isSelected?: boolean;
  onToggle?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const FileIcon = getFileIconComponent(document.mime_type);
  const isProcessing = document.status === 'processing' || document.status === 'pending';

  return (
    <tr
      onClick={onClick}
      className={cn(
        "border-t hover:bg-accent cursor-pointer transition-colors",
        isSelected && "bg-accent/50"
      )}
    >
      {selectionMode === 'multiple' && (
        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300"
            checked={isSelected}
            onChange={(e) => {
              e.stopPropagation();
              onToggle?.();
            }}
          />
        </td>
      )}
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <FileIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
            {isProcessing && (
              <Spinner size="sm" className="absolute -right-1 -bottom-1 h-3 w-3" />
            )}
          </div>
          <span className="font-medium">{document.name}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground">
        {formatFileSize(document.size)}
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground">
        {formatDate(document.updated_at)}
      </td>
      <td className="px-4 py-3">
        <span className={cn('text-sm capitalize', getStatusColor(document.status))}>
          {document.status}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="relative">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(true);
            }}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
          <ActionMenu
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            onRename={() => onRename?.()}
            onDelete={() => onDelete?.()}
          />
        </div>
      </td>
    </tr>
  );
}

function getFileIconComponent(mimeType: string) {
  if (mimeType.startsWith('image/')) return FileImage;
  if (mimeType === 'application/pdf') return FileText;
  if (mimeType.includes('word') || mimeType.includes('document')) return FileText;
  if (mimeType.includes('sheet') || mimeType.includes('excel') || mimeType === 'text/csv')
    return FileSpreadsheet;
  return File;
}
