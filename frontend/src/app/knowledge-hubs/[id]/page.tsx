'use client';

import { HubDetail } from '@/components/knowledge-hubs/HubDetail';

interface PageProps {
  params: { id: string };
}

export default function KnowledgeHubDetailPage({ params }: PageProps) {
  const { id } = params;

  return (
    <div className="flex-1 p-8 bg-gray-50">
      <HubDetail hubId={id} />
    </div>
  );
}
