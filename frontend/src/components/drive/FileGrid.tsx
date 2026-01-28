'use client';

import { Folder, FileText, FileImage, FileSpreadsheet, File, MoreVertical } from 'lucide-react';
import { type Document, type Folder as FolderType } from '@/lib/api/client';
import { cn, formatFileSize, formatDate, getStatusColor } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

interface FileGridProps {
  folders: FolderType[];
  documents: Document[];
  onFolderClick: (id: string) => void;
  onFileClick: (doc: Document) => void;
  uploadingCount?: number;
  selectionMode?: 'none' | 'multiple';
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
}

export function FileGrid({
  folders,
  documents,
  onFolderClick,
  onFileClick,
  uploadingCount = 0,
  selectionMode = 'none',
  selectedIds = new Set(),
  onSelectionChange,
}: FileGridProps) {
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

  const isMultiple = selectionMode === 'multiple';

  return (
    <div className="space-y-6">
      {/* Folders */}
      {folders.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3">Folders</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {folders.map((folder) => (
              <FolderCard
                key={folder.id}
                folder={folder}
                onClick={() => onFolderClick(folder.id)}
                selectionMode={selectionMode}
              />
            ))}
          </div>
        </div>
      )}

      {/* Documents */}
      {(documents.length > 0 || uploadingCount > 0) && (
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3">Files</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {/* Uploading placeholders */}
            {Array.from({ length: uploadingCount }).map((_, i) => (
              <div
                key={`uploading-${i}`}
                className="group relative flex flex-col items-center p-4 rounded-lg border border-dashed bg-muted/50"
              >
                <Spinner className="h-12 w-12 mb-3" />
                <span className="text-sm text-muted-foreground">Uploading...</span>
              </div>
            ))}

            {documents.map((doc) => (
              <DocumentCard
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
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FolderCard({
  folder,
  onClick,
  selectionMode,
}: {
  folder: FolderType;
  onClick: () => void;
  selectionMode: 'none' | 'multiple';
}) {
  return (
    <div
      onClick={onClick}
      className="group relative flex flex-col items-center p-4 rounded-lg border bg-card hover:bg-accent cursor-pointer transition-colors"
    >
      <Folder
        className="h-12 w-12 mb-3"
        style={{ color: folder.color || 'currentColor' }}
      />
      <span className="text-sm font-medium text-center truncate w-full">
        {folder.name}
      </span>
      {selectionMode !== 'multiple' && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => {
            e.stopPropagation();
            // TODO: Show folder menu
          }}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

function DocumentCard({
  document,
  onClick,
  selectionMode,
  isSelected,
  onToggle,
}: {
  document: Document;
  onClick: () => void;
  selectionMode: 'none' | 'multiple';
  isSelected?: boolean;
  onToggle?: () => void;
}) {
  const FileIcon = getFileIconComponent(document.mime_type);
  const isProcessing = document.status === 'processing' || document.status === 'pending';

  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative flex flex-col items-center p-4 rounded-lg border bg-card hover:bg-accent cursor-pointer transition-colors",
        isSelected && "bg-accent/50 ring-2 ring-primary ring-inset"
      )}
    >
      {selectionMode === 'multiple' && (
        <div className="absolute top-2 left-2 z-10">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300 shadow-sm"
            checked={isSelected}
            onChange={(e) => {
              e.stopPropagation();
              onToggle?.();
            }}
          />
        </div>
      )}
      <div className="relative">
        <FileIcon className="h-12 w-12 mb-3 text-muted-foreground" />
        {isProcessing && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded">
            <Spinner size="sm" />
          </div>
        )}
      </div>
      <span className="text-sm font-medium text-center truncate w-full">
        {document.name}
      </span>
      <span className={cn('text-xs', getStatusColor(document.status))}>
        {document.status === 'completed'
          ? formatFileSize(document.size)
          : document.status}
      </span>
      {selectionMode !== 'multiple' && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => {
            e.stopPropagation();
            // TODO: Show file menu
          }}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      )}
    </div>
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
