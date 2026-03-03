'use client';

import { useEffect, useRef } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ActionMenuProps {
  open: boolean;
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
  className?: string;
}

export function ActionMenu({ open, onClose, onRename, onDelete, className }: ActionMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      className={cn(
        'absolute z-50 right-0 top-8 w-36 rounded-md border bg-popover shadow-md py-1',
        className
      )}
    >
      <button
        className="flex items-center gap-2 w-full px-3 py-1.5 text-sm hover:bg-accent transition-colors text-left"
        onClick={(e) => {
          e.stopPropagation();
          onRename();
          onClose();
        }}
      >
        <Pencil className="h-3.5 w-3.5" />
        Rename
      </button>
      <button
        className="flex items-center gap-2 w-full px-3 py-1.5 text-sm text-destructive hover:bg-accent transition-colors text-left"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
          onClose();
        }}
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </button>
    </div>
  );
}
