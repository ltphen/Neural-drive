'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Home } from 'lucide-react';
import { foldersApi } from '@/lib/api/client';

interface BreadcrumbProps {
  folderId: string | null;
  onNavigate: (id: string | null) => void;
}

export function Breadcrumb({ folderId, onNavigate }: BreadcrumbProps) {
  const { data: breadcrumb = [] } = useQuery({
    queryKey: ['breadcrumb', folderId],
    queryFn: () => (folderId ? foldersApi.getBreadcrumb(folderId) : []),
    enabled: !!folderId,
  });

  return (
    <nav className="flex items-center gap-1 text-sm">
      <button
        onClick={() => onNavigate(null)}
        className="flex items-center gap-1 px-2 py-1 rounded hover:bg-accent transition-colors"
      >
        <Home className="h-4 w-4" />
        <span>All Files</span>
      </button>

      {breadcrumb.map((item, index) => (
        <div key={item.id} className="flex items-center">
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <button
            onClick={() => onNavigate(item.id)}
            className={`px-2 py-1 rounded hover:bg-accent transition-colors ${
              index === breadcrumb.length - 1
                ? 'font-medium'
                : 'text-muted-foreground'
            }`}
          >
            {item.name}
          </button>
        </div>
      ))}
    </nav>
  );
}
