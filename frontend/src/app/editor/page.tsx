'use client';

import { useSearchParams } from 'next/navigation';
import { EditorView } from '@/components/editor/EditorView';
import { Suspense } from 'react';

function EditorContent() {
  const searchParams = useSearchParams();
  const documentId = searchParams.get('id');

  return <EditorView documentId={documentId || undefined} />;
}

export default function EditorPage() {
  return (
    <div className="h-full">
      <Suspense fallback={<div>Loading editor...</div>}>
        <EditorContent />
      </Suspense>
    </div>
  );
}
