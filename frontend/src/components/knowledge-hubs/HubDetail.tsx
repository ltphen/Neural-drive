'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { Modal } from '@/components/ui/Modal';
import { DocumentPicker } from '@/components/drive/DocumentPicker';
import { HubEditor } from './HubEditor';
import { knowledgeHubsApi, type KnowledgeHub, type HubDocument } from '@/lib/api/knowledgeHubs';
import { useCopilotStore } from '@/stores/copilotStore';

interface HubDetailProps {
  hubId: string;
}

export function HubDetail({ hubId }: HubDetailProps) {
  const router = useRouter();
  const [hub, setHub] = useState<KnowledgeHub | null>(null);
  const [documents, setDocuments] = useState<HubDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [showDocumentPicker, setShowDocumentPicker] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const setSelectedHub = useCopilotStore((state) => state.setSelectedHub);
  const [removingDoc, setRemovingDoc] = useState<string | null>(null);

  useEffect(() => {
    loadHub();
  }, [hubId]);

  async function loadHub() {
    try {
      setLoading(true);
      const [hubData, docsData] = await Promise.all([
        knowledgeHubsApi.get(hubId),
        knowledgeHubsApi.getDocuments(hubId),
      ]);
      setHub(hubData);
      setDocuments(docsData);
      setError(null);
    } catch (err) {
      setError('Failed to load knowledge hub');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    try {
      setDeleting(true);
      await knowledgeHubsApi.delete(hubId);
      router.push('/knowledge-hubs');
    } catch (err) {
      console.error('Failed to delete hub:', err);
      setDeleting(false);
    }
  }

  async function handleRemoveDocument(documentId: string) {
    try {
      setRemovingDoc(documentId);
      await knowledgeHubsApi.removeDocuments(hubId, [documentId]);
      setDocuments(documents.filter((d) => d.id !== documentId));
      if (hub) {
        setHub({ ...hub, document_count: hub.document_count - 1 });
      }
    } catch (err) {
      console.error('Failed to remove document:', err);
    } finally {
      setRemovingDoc(null);
    }
  }

  async function handleAddDocuments(documentIds: string[]) {
    try {
      await knowledgeHubsApi.addDocuments(hubId, documentIds);
      loadHub(); // Reload to get updated list
    } catch (err) {
      console.error('Failed to add documents:', err);
      // TODO: Show error toast
    }
  }

  function handleSave(updatedHub: KnowledgeHub) {
    setHub(updatedHub);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !hub) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500 mb-4">{error || 'Hub not found'}</p>
        <Button onClick={() => router.push('/knowledge-hubs')}>Back to Hubs</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4">
          <button
            onClick={() => router.push('/knowledge-hubs')}
            className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div
            className="w-14 h-14 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: `${hub.color || '#6366F1'}20` }}
          >
            <svg
              className="w-7 h-7"
              style={{ color: hub.color || '#6366F1' }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">{hub.name}</h1>
              {hub.is_public && (
                <Badge className="bg-green-100 text-green-800">Public</Badge>
              )}
            </div>
            {hub.description && (
              <p className="text-gray-500 mt-1">{hub.description}</p>
            )}
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
              <span>{hub.document_count} documents</span>
              <span>{hub.total_chunks} chunks</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => {
            // Set the hub in the store for immediate use
            setSelectedHub({
              id: hub.id,
              name: hub.name,
              icon: hub.icon,
              color: hub.color,
              document_ids: hub.document_ids,
              folder_ids: hub.folder_ids,
            });
            // Navigate with hub param for shareable URL
            router.push(`/copilot?hub=${hub.id}`);
          }}>
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            Chat
          </Button>
          <Button variant="outline" onClick={() => setShowEditor(true)}>
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowDeleteConfirm(true)}
            className="text-red-600 hover:text-red-700 hover:bg-red-50"
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="text-sm text-gray-500">Documents</div>
          <div className="text-2xl font-bold text-gray-900">{hub.document_count}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-gray-500">Total Chunks</div>
          <div className="text-2xl font-bold text-gray-900">{hub.total_chunks}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-gray-500">Last Updated</div>
          <div className="text-2xl font-bold text-gray-900">
            {new Date(hub.updated_at).toLocaleDateString()}
          </div>
        </Card>
      </div>

      {/* Documents List */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Documents</h2>
          <Button size="sm" onClick={() => setShowDocumentPicker(true)}>
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Documents
          </Button>
        </div>

        {documents.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>No documents in this hub yet.</p>
            <p className="text-sm mt-1">Add documents to use as AI context.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50"
              >
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  <div>
                    <div className="font-medium text-gray-900">{doc.name}</div>
                    <div className="text-sm text-gray-500">{doc.chunk_count} chunks</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">
                    Added {new Date(doc.added_at).toLocaleDateString()}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveDocument(doc.id)}
                    disabled={removingDoc === doc.id}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    {removingDoc === doc.id ? 'Removing...' : 'Remove'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Modal */}
      <HubEditor
        hub={hub}
        isOpen={showEditor}
        onClose={() => setShowEditor(false)}
        onSave={handleSave}
      />

      {/* Document Picker */}
      <DocumentPicker
        isOpen={showDocumentPicker}
        onClose={() => setShowDocumentPicker(false)}
        onSelect={handleAddDocuments}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Knowledge Hub"
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Are you sure you want to delete <strong>{hub.name}</strong>? This action cannot be undone.
          </p>
          <p className="text-sm text-gray-500">
            This will not delete the documents themselves, only remove them from this hub.
          </p>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? 'Deleting...' : 'Delete Hub'}
            </Button>
          </div>
        </div>
      </Modal>

      </div>
  );
}
