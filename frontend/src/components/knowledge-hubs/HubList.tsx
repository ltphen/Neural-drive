'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { knowledgeHubsApi, type KnowledgeHub } from '@/lib/api/knowledgeHubs';

interface HubListProps {
  onCreateNew?: () => void;
  onSelect?: (hub: KnowledgeHub) => void;
  selectable?: boolean;
}

export function HubList({ onCreateNew, onSelect, selectable }: HubListProps) {
  const router = useRouter();
  const [hubs, setHubs] = useState<KnowledgeHub[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadHubs();
  }, []);

  async function loadHubs() {
    try {
      setLoading(true);
      const data = await knowledgeHubsApi.list();
      setHubs(data);
      setError(null);
    } catch (err) {
      setError('Failed to load knowledge hubs');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function handleClick(hub: KnowledgeHub) {
    if (selectable && onSelect) {
      onSelect(hub);
    } else {
      router.push(`/knowledge-hubs/${hub.id}`);
    }
  }

  function getDefaultIcon(hub: KnowledgeHub) {
    return hub.icon || 'book';
  }

  function getDefaultColor(hub: KnowledgeHub) {
    return hub.color || '#6366F1';
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500 mb-4">{error}</p>
        <Button onClick={loadHubs}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Knowledge Hubs</h1>
        {onCreateNew && (
          <Button onClick={onCreateNew}>
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Hub
          </Button>
        )}
      </div>

      {hubs.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-purple-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No Knowledge Hubs yet</h3>
          <p className="text-gray-500 mb-6">
            Create your first Knowledge Hub to organize documents for AI context.
          </p>
          {onCreateNew && <Button onClick={onCreateNew}>Create Knowledge Hub</Button>}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {hubs.map((hub) => (
            <Card
              key={hub.id}
              className="p-6 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => handleClick(hub)}
            >
              <div className="flex items-start gap-4 mb-4">
                <div
                  className="w-12 h-12 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: `${getDefaultColor(hub)}20` }}
                >
                  <svg
                    className="w-6 h-6"
                    style={{ color: getDefaultColor(hub) }}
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
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold text-gray-900 truncate">{hub.name}</h3>
                  {hub.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">{hub.description}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 text-sm text-gray-500">
                <div className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>{hub.document_count} docs</span>
                </div>
                <div className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                  </svg>
                  <span>{hub.total_chunks} chunks</span>
                </div>
                {hub.is_public && (
                  <Badge className="bg-green-100 text-green-800">Public</Badge>
                )}
              </div>

              <div className="mt-4 pt-4 border-t text-xs text-gray-400">
                Updated {new Date(hub.updated_at).toLocaleDateString()}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
