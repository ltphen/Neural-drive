'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Folder, Home } from 'lucide-react';
import { foldersApi, type FolderTreeNode } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/Spinner';

interface FolderTreeProps {
  currentFolderId: string | null;
  onFolderSelect: (id: string | null) => void;
}

export function FolderTree({ currentFolderId, onFolderSelect }: FolderTreeProps) {
  const { data: tree = [], isLoading } = useQuery({
    queryKey: ['folder-tree'],
    queryFn: foldersApi.getTree,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-4">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium text-muted-foreground mb-2">Folders</h3>

      {/* Root / All Files */}
      <button
        onClick={() => onFolderSelect(null)}
        className={cn(
          'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors',
          currentFolderId === null
            ? 'bg-accent text-accent-foreground'
            : 'hover:bg-accent hover:text-accent-foreground'
        )}
      >
        <Home className="h-4 w-4 shrink-0" />
        <span>All Files</span>
      </button>

      {/* Folder Tree */}
      {tree.map((node) => (
        <TreeNode
          key={node.id}
          node={node}
          level={0}
          currentFolderId={currentFolderId}
          onSelect={onFolderSelect}
        />
      ))}
    </div>
  );
}

interface TreeNodeProps {
  node: FolderTreeNode;
  level: number;
  currentFolderId: string | null;
  onSelect: (id: string) => void;
}

function TreeNode({ node, level, currentFolderId, onSelect }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = node.children.length > 0;
  const isSelected = currentFolderId === node.id;

  return (
    <div>
      <button
        onClick={() => onSelect(node.id)}
        className={cn(
          'w-full flex items-center gap-1 px-2 py-1.5 rounded-md text-sm transition-colors',
          isSelected
            ? 'bg-accent text-accent-foreground'
            : 'hover:bg-accent hover:text-accent-foreground'
        )}
        style={{ paddingLeft: `${(level + 1) * 12}px` }}
      >
        {hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="p-0.5 hover:bg-muted rounded"
          >
            <ChevronRight
              className={cn(
                'h-3 w-3 transition-transform',
                expanded && 'rotate-90'
              )}
            />
          </button>
        ) : (
          <span className="w-4" />
        )}
        <Folder
          className="h-4 w-4 shrink-0"
          style={{ color: node.color || 'currentColor' }}
        />
        <span className="truncate">{node.name}</span>
      </button>

      {expanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              level={level + 1}
              currentFolderId={currentFolderId}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
