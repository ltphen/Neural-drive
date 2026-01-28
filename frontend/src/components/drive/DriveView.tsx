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
  MoreHorizontal,
} from 'lucide-react';
import { documentsApi, foldersApi, type Document, type Folder } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/utils';
import { FileGrid } from './FileGrid';
import { FileList } from './FileList';
import { FolderTree } from './FolderTree';
import { Breadcrumb } from './Breadcrumb';
import { FilePreview } from './FilePreview';
import { CreateFolderDialog } from './CreateFolderDialog';

interface DriveViewProps {
  selectionMode?: 'none' | 'multiple';
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
}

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
    </div>
  );
}
