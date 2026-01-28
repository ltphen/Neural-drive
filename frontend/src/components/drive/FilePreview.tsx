'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  X,
  FileText,
  Download,
  Trash2,
  RefreshCw,
  MessageSquare,
  Copy,
  Edit,
} from 'lucide-react';
import { type Document, documentsApi, generationApi } from '@/lib/api/client';
import { formatFileSize, formatDateTime, getStatusColor, cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useState } from 'react';

interface FilePreviewProps {
  document: Document;
  onClose: () => void;
}

export function FilePreview({ document, onClose }: FilePreviewProps) {
  const [summary, setSummary] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  const deleteMutation = useMutation({
    mutationFn: () => documentsApi.delete(document.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      onClose();
    },
  });

  const reprocessMutation = useMutation({
    mutationFn: () => documentsApi.reprocess(document.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });

  const handleSummarize = async () => {
    setSummarizing(true);
    try {
      const result = await generationApi.summarize({
        document_id: document.id,
        max_length: 300,
        style: 'concise',
      });
      setSummary(result.content);
    } catch (error) {
      console.error('Failed to summarize:', error);
    } finally {
      setSummarizing(false);
    }
  };

  return (
    <div className="w-80 border-l bg-card flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        <h3 className="font-semibold truncate">{document.name}</h3>
        <Button variant="ghost" size="icon-sm" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* File Icon */}
        <div className="flex justify-center py-4">
          <div className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center">
            <FileText className="h-10 w-10 text-muted-foreground" />
          </div>
        </div>

        {/* Status */}
        <div className="text-center">
          <span className={cn('text-sm capitalize', getStatusColor(document.status))}>
            {document.status}
          </span>
          {document.status === 'completed' && document.chunk_count > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              {document.chunk_count} chunks indexed
            </p>
          )}
          {document.error_message && (
            <p className="text-xs text-destructive mt-1">{document.error_message}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-center gap-2">
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-1" />
            Download
          </Button>
          {(document.mime_type.startsWith('text/') || document.mime_type.includes('json') || document.mime_type.includes('markdown')) && (
            <Button
              variant="default"
              size="sm"
              onClick={() => router.push(`/editor?id=${document.id}`)}
            >
              <Edit className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSummarize}
            disabled={summarizing || document.status !== 'completed'}
          >
            {summarizing ? (
              <Spinner size="sm" className="mr-1" />
            ) : (
              <MessageSquare className="h-4 w-4 mr-1" />
            )}
            Summarize
          </Button>
        </div>

        {/* Summary */}
        {summary && (
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Summary</CardTitle>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => navigator.clipboard.writeText(summary)}
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{summary}</p>
            </CardContent>
          </Card>
        )}

        {/* Details */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium">Details</h4>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Type</dt>
              <dd>{document.document_type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Size</dt>
              <dd>{formatFileSize(document.size)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">MIME Type</dt>
              <dd className="truncate ml-4">{document.mime_type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDateTime(document.created_at)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Modified</dt>
              <dd>{formatDateTime(document.updated_at)}</dd>
            </div>
            {document.processed_at && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Processed</dt>
                <dd>{formatDateTime(document.processed_at)}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t space-y-2">
        <Button
          variant="outline"
          className="w-full"
          onClick={() => reprocessMutation.mutate()}
          disabled={reprocessMutation.isPending}
        >
          <RefreshCw className={cn('h-4 w-4 mr-2', reprocessMutation.isPending && 'animate-spin')} />
          Reprocess
        </Button>
        <Button
          variant="destructive"
          className="w-full"
          onClick={() => deleteMutation.mutate()}
          disabled={deleteMutation.isPending}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete
        </Button>
      </div>
    </div>
  );
}
