'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { knowledgeHubsApi, type KnowledgeHub, type CreateHubRequest } from '@/lib/api/knowledgeHubs';

interface HubEditorProps {
  hub?: KnowledgeHub;
  isOpen: boolean;
  onClose: () => void;
  onSave: (hub: KnowledgeHub) => void;
}

const COLOR_OPTIONS = [
  '#6366F1', // Indigo
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#EF4444', // Red
  '#F97316', // Orange
  '#EAB308', // Yellow
  '#22C55E', // Green
  '#14B8A6', // Teal
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
];

export function HubEditor({ hub, isOpen, onClose, onSave }: HubEditorProps) {
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<CreateHubRequest>({
    name: hub?.name || '',
    description: hub?.description || '',
    icon: hub?.icon || '',
    color: hub?.color || COLOR_OPTIONS[0],
    is_public: hub?.is_public || false,
  });

  async function handleSave() {
    if (!formData.name.trim()) return;

    try {
      setSaving(true);
      let savedHub: KnowledgeHub;

      if (hub) {
        savedHub = await knowledgeHubsApi.update(hub.id, formData);
      } else {
        savedHub = await knowledgeHubsApi.create(formData);
      }

      onSave(savedHub);
      onClose();
    } catch (err) {
      console.error('Failed to save hub:', err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={hub ? 'Edit Knowledge Hub' : 'Create Knowledge Hub'}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Hub Name
          </label>
          <Input
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g., Legal Contracts"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Description (optional)
          </label>
          <textarea
            value={formData.description || ''}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Describe the purpose of this knowledge hub..."
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm min-h-[80px]"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Color
          </label>
          <div className="flex gap-2">
            {COLOR_OPTIONS.map((color) => (
              <button
                key={color}
                onClick={() => setFormData({ ...formData, color })}
                className={`w-8 h-8 rounded-full transition-transform ${
                  formData.color === color ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={formData.is_public}
              onChange={(e) => setFormData({ ...formData, is_public: e.target.checked })}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">Make this hub public</span>
          </label>
          <p className="text-xs text-gray-500 mt-1 ml-6">
            Public hubs are visible to all users
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !formData.name.trim()}>
            {saving ? 'Saving...' : hub ? 'Save Changes' : 'Create Hub'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
