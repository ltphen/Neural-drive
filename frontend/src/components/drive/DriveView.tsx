'use client';

import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  FolderPlus,
  Search,
  Grid,
  List,
} from 'lucide-react';
import { documentsApi, foldersApi, type Document, type Folder } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import { FileGrid } from './FileGrid';
import { FileList } from './FileList';
import { FolderTree } from './FolderTree';
import { Breadcrumb } from './Breadcrumb';
import { FilePreview } from './FilePreview';
import { CreateFolderDialog } from './CreateFolderDialog';
import { RenameDialog } from './RenameDialog';

interface DriveViewProps {
  selectionMode?: 'none' | 'multiple';
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
}

type PendingAction =
  | { kind: 'rename-folder'; item: Folder }
  | { kind: 'rename-document'; item: Document }
  | { kind: 'delete-folder'; id: string; name: string }
  | { kind: 'delete-document'; id: string; name: string };

export function DriveView({
  selectionMode = 'none',
  selectedIds,
  onSelectionChange,
}: DriveViewProps) {
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState<Document | null>(null);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const queryClient = useQueryClient();

  // Fetch folders
  const { data: folders = [], isLoading: foldersLoading } = useQuery({
    queryKey: ['folders', currentFolderId],
    queryFn: () => foldersApi.list(currentFolderId),
  });

  // Fetch documents
  const { data: documentsData, isLoading: documentsLoading } = useQuery({
    queryKey: ['documents', currentFolderId],
    queryFn: () => documentsApi.list(currentFolderId),
  });

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: (file: File) => documentsApi.upload(file, currentFolderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents', currentFolderId] });
    },
  });

  // Delete folder mutation
  const deleteFolderMutation = useMutation({
    mutationFn: (id: string) => foldersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folders'] });
      queryClient.invalidateQueries({ queryKey: ['folder-tree'] });
      setPendingAction(null);
    },
  });

  // Delete document mutation
  const deleteDocumentMutation = useMutation({
    mutationFn: (id: string) => documentsApi.delete(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['documents', currentFolderId] });
      if (selectedFile?.id === id) setSelectedFile(null);
      setPendingAction(null);
    },
  });

  // Rename folder mutation
  const renameFolderMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      foldersApi.update(id, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folders'] });
      queryClient.invalidateQueries({ queryKey: ['folder-tree'] });
      setPendingAction(null);
    },
  });

  // Rename document mutation
  const renameDocumentMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      documentsApi.rename(id, name),
    onSuccess: (updated: Document) => {
      queryClient.invalidateQueries({ queryKey: ['documents', currentFolderId] });
      if (selectedFile?.id === updated.id) setSelectedFile(updated);
      setPendingAction(null);
    },
  });

  // File drop handler
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      acceptedFiles.forEach((file) => {
        uploadMutation.mutate(file);
      });
    },
    [uploadMutation]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    noClick: true,
  });

  const documents = documentsData?.items || [];
  const isLoading = foldersLoading || documentsLoading;

  // Filter by search
  const filteredFolders = folders.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredDocuments = documents.filter((d) =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isRenaming =
    pendingAction?.kind === 'rename-folder' || pendingAction?.kind === 'rename-document';
  const isDeleting =
    pendingAction?.kind === 'delete-folder' || pendingAction?.kind === 'delete-document';
  const renamePending = renameFolderMutation.isPending || renameDocumentMutation.isPending;
  const deletePending = deleteFolderMutation.isPending || deleteDocumentMutation.isPending;

  const handleConfirmRename = (newName: string) => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'rename-folder') {
      renameFolderMutation.mutate({ id: pendingAction.item.id, name: newName });
    } else if (pendingAction.kind === 'rename-document') {
      renameDocumentMutation.mutate({ id: pendingAction.item.id, name: newName });
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'delete-folder') {
      deleteFolderMutation.mutate(pendingAction.id);
    } else if (pendingAction.kind === 'delete-document') {
      deleteDocumentMutation.mutate(pendingAction.id);
    }
  };

  const sharedHandlers = {
    onRenameFolder: (folder: Folder) =>
      setPendingAction({ kind: 'rename-folder', item: folder }),
    onDeleteFolder: (id: string) => {
      const folder = folders.find((f) => f.id === id);
      setPendingAction({ kind: 'delete-folder', id, name: folder?.name ?? 'this folder' });
    },
    onRenameDocument: (doc: Document) =>
      setPendingAction({ kind: 'rename-document', item: doc }),
    onDeleteDocument: (id: string) => {
      const doc = documents.find((d) => d.id === id);
      setPendingAction({ kind: 'delete-document', id, name: doc?.name ?? 'this file' });
    },
  };

  return (
    <div className="flex h-full">
      {/* Folder Tree Sidebar */}
      <div className="w-64 border-r p-4 overflow-auto">
        <FolderTree
          currentFolderId={currentFolderId}
          onFolderSelect={setCurrentFolderId}
        />
      </div>

      {/* Main Content */}
      <div
        {...getRootProps()}
        className={cn(
          'flex-1 flex flex-col relative',
          isDragActive && 'bg-accent/50'
        )}
      >
        <input {...getInputProps()} />

        {/* Drag Overlay */}
        {isDragActive && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-primary/10 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 text-primary">
              <Upload className="h-12 w-12" />
              <span className="text-lg font-medium">Drop files to upload</span>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="border-b p-4">
          <div className="flex items-center justify-between mb-4">
            <Breadcrumb
              folderId={currentFolderId}
              onNavigate={setCurrentFolderId}
            />
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCreateFolder(true)}
              >
                <FolderPlus className="h-4 w-4 mr-2" />
                New Folder
              </Button>
              <Button
                size="sm"
                onClick={() => document.getElementById('file-upload')?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload
              </Button>
              <input
                id="file-upload"
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  files.forEach((file) => uploadMutation.mutate(file));
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search files and folders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center border rounded-md">
              <Button
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                size="icon-sm"
                onClick={() => setViewMode('grid')}
              >
                <Grid className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                size="icon-sm"
                onClick={() => setViewMode('list')}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-4">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Spinner size="lg" />
            </div>
          ) : filteredFolders.length === 0 && filteredDocuments.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <FolderPlus className="h-12 w-12 mb-4" />
              <p className="text-lg">This folder is empty</p>
              <p className="text-sm">Drop files here or use the upload button</p>
            </div>
          ) : viewMode === 'grid' ? (
            <FileGrid
              folders={filteredFolders}
              documents={filteredDocuments}
              onFolderClick={setCurrentFolderId}
              onFileClick={setSelectedFile}
              uploadingCount={uploadMutation.isPending ? 1 : 0}
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
              {...sharedHandlers}
            />
          ) : (
            <FileList
              folders={filteredFolders}
              documents={filteredDocuments}
              onFolderClick={setCurrentFolderId}
              onFileClick={setSelectedFile}
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
              {...sharedHandlers}
            />
          )}
        </div>
      </div>

      {/* File Preview Sidebar */}
      {selectedFile && (
        <FilePreview
          document={selectedFile}
          onClose={() => setSelectedFile(null)}
        />
      )}

      {/* Create Folder Dialog */}
      <CreateFolderDialog
        open={showCreateFolder}
        onClose={() => setShowCreateFolder(false)}
        parentId={currentFolderId}
      />

      {/* Rename Dialog */}
      <RenameDialog
        open={isRenaming}
        onClose={() => setPendingAction(null)}
        currentName={
          pendingAction?.kind === 'rename-folder' || pendingAction?.kind === 'rename-document'
            ? pendingAction.item.name
            : ''
        }
        onRename={handleConfirmRename}
        isPending={renamePending}
      />

      {/* Delete Confirmation */}
      <Modal
        isOpen={isDeleting}
        onClose={() => setPendingAction(null)}
        title="Delete"
        size="sm"
      >
        <p className="text-sm text-muted-foreground mb-4">
          Are you sure you want to delete{' '}
          <span className="font-medium text-foreground">
            {pendingAction?.kind === 'delete-folder' || pendingAction?.kind === 'delete-document'
              ? pendingAction.name
              : ''}
          </span>
          ? This action cannot be undone.
        </p>
        <ModalFooter>
          <Button variant="outline" onClick={() => setPendingAction(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirmDelete}
            loading={deletePending}
            disabled={deletePending}
          >
            Delete
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
