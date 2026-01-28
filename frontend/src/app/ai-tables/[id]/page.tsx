'use client';

import { AITableView } from '@/components/ai-tables/AITableView';

interface PageProps {
  params: { id: string };
}

export default function AITableDetailPage({ params }: PageProps) {
  const { id } = params;

  return (
    <div className="flex-1 p-8 bg-gray-50">
      <AITableView tableId={id} />
    </div>
  );
}
