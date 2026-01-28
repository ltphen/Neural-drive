'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { aiTablesApi, type AITable } from '@/lib/api/aiTables';

interface AITableListProps {
  onCreateNew?: () => void;
}

export function AITableList({ onCreateNew }: AITableListProps) {
  const router = useRouter();
  const [tables, setTables] = useState<AITable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadTables();
  }, []);

  async function loadTables() {
    try {
      setLoading(true);
      const data = await aiTablesApi.list();
      setTables(data);
      setError(null);
    } catch (err) {
      setError('Failed to load AI tables');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function getStatusColor(status: AITable['status']) {
    switch (status) {
      case 'active':
        return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20';
      case 'processing':
        return 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20';
      case 'draft':
        return 'bg-gray-50 text-gray-700 ring-1 ring-gray-600/20';
      case 'archived':
        return 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20';
      default:
        return 'bg-gray-50 text-gray-700 ring-1 ring-gray-600/20';
    }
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
        <Button onClick={loadTables}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">AI Tables</h1>
          <p className="text-gray-500 mt-1">Extract structured data from your documents automatically.</p>
        </div>
        <Button onClick={onCreateNew} className="bg-green-600 hover:bg-green-700 text-white shadow-md hover:shadow-lg transition-all">
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Table
        </Button>
      </div>

      {tables.length === 0 ? (
        <Card className="p-16 text-center border-dashed border-2 border-gray-200 bg-gray-50/50">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-white shadow-sm ring-1 ring-gray-900/5 flex items-center justify-center">
            <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">No AI Tables yet</h3>
          <p className="text-gray-500 mb-8 max-w-md mx-auto">
            Create your first AI Table to start extracting structured data from documents.
          </p>
          <Button onClick={onCreateNew} size="lg" className="bg-green-600 hover:bg-green-700 text-white">Create AI Table</Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {tables.map((table) => (
            <Card
              key={table.id}
              className="group p-6 hover:shadow-xl transition-all duration-300 cursor-pointer border-gray-100 hover:border-green-100/50 relative overflow-hidden bg-white"
              onClick={() => router.push(`/ai-tables/${table.id}`)}
            >
              <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-green-500 to-green-600 opacity-0 group-hover:opacity-100 transition-opacity" />

              <div className="flex items-start justify-between mb-4">
                <div className="flex-1 mr-4">
                  <h3 className="text-lg font-bold text-gray-900 group-hover:text-green-700 transition-colors line-clamp-1">{table.name}</h3>
                  {table.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">{table.description}</p>
                  )}
                </div>
                <Badge className={getStatusColor(table.status)}>{table.status}</Badge>
              </div>

              <div className="flex items-center gap-6 text-sm text-gray-500 mt-6 pt-6 border-t border-gray-50 group-hover:border-green-50/50 transition-colors">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-md bg-gray-50 text-gray-400 group-hover:bg-green-50 group-hover:text-green-600 transition-colors">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
                    </svg>
                  </div>
                  <span>{table.columns.length} columns</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-md bg-gray-50 text-gray-400 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <span>{table.row_count} rows</span>
                </div>
              </div>

              <div className="mt-4 text-xs text-gray-400 flex items-center justify-between">
                <span>Updated {new Date(table.updated_at).toLocaleDateString()}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
