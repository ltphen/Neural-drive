'use client';

import { useState, useEffect } from 'react';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface RenameDialogProps {
  open: boolean;
  onClose: () => void;
  currentName: string;
  onRename: (newName: string) => void;
  isPending?: boolean;
}

export function RenameDialog({
  open,
  onClose,
  currentName,
  onRename,
  isPending,
}: RenameDialogProps) {
  const [name, setName] = useState(currentName);

  useEffect(() => {
    if (open) setName(currentName);
  }, [open, currentName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed && trimmed !== currentName) {
      onRename(trimmed);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="Rename" size="sm">
      <form onSubmit={handleSubmit}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          onFocus={(e) => e.target.select()}
          className="mb-4"
        />
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!name.trim() || name.trim() === currentName || isPending}
            loading={isPending}
          >
            Rename
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
