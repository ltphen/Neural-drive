'use client';

import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { DriveView } from './DriveView';

interface DocumentPickerProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (documentIds: string[]) => void;
}

export function DocumentPicker({ isOpen, onClose, onSelect }: DocumentPickerProps) {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

    const handleSelect = () => {
        onSelect(Array.from(selectedIds));
        setSelectedIds(new Set());
        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Select Documents"
            className="max-w-4xl h-[80vh] flex flex-col"
        >
            <div className="flex-1 overflow-hidden min-h-0 border rounded-md mb-4 bg-background">
                <DriveView
                    selectionMode="multiple"
                    selectedIds={selectedIds}
                    onSelectionChange={setSelectedIds}
                />
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t">
                <Button variant="outline" onClick={onClose}>
                    Cancel
                </Button>
                <Button onClick={handleSelect} disabled={selectedIds.size === 0}>
                    Add {selectedIds.size} Document{selectedIds.size !== 1 ? 's' : ''}
                </Button>
            </div>
        </Modal>
    );
}
