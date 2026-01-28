'use client';

import { MCPServerManager } from '@/components/settings/MCPServerManager';

export default function MCPPage() {
  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-4xl mx-auto p-6">
        <MCPServerManager />
      </div>
    </div>
  );
}
