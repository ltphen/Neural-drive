'use client';

import { useState } from 'react';
import { HubList } from '@/components/knowledge-hubs/HubList';
import { HubEditor } from '@/components/knowledge-hubs/HubEditor';
import type { KnowledgeHub } from '@/lib/api/knowledgeHubs';

export default function KnowledgeHubsPage() {
  const [showEditor, setShowEditor] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  function handleSave(_hub: KnowledgeHub) {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="flex-1 p-8 bg-gray-50">
      <HubList key={refreshKey} onCreateNew={() => setShowEditor(true)} />

      <HubEditor
        isOpen={showEditor}
        onClose={() => setShowEditor(false)}
        onSave={handleSave}
      />
    </div>
  );
}
