'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Highlight from '@tiptap/extension-highlight';
import Typography from '@tiptap/extension-typography';
import { generationApi, documentsApi } from '@/lib/api/client';
import { EditorToolbar } from './EditorToolbar';
import { GoogleDocsHeader } from './GoogleDocsHeader';
import { ContextSidebar } from './ContextSidebar';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { marked } from 'marked';

const AUTOSAVE_DELAY = 30000; // 30 seconds

interface EditorViewProps {
  documentId?: string;
  initialContent?: string;
  initialName?: string;
  folderId?: string;
}

export function EditorView({ documentId: initialDocumentId, initialContent, initialName, folderId }: EditorViewProps = {}) {
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedContext, setSelectedContext] = useState<string[]>([]);
  const [showSidebar, setShowSidebar] = useState(true);

  // Save state
  const [documentId, setDocumentId] = useState<string | undefined>(initialDocumentId);
  const [documentName, setDocumentName] = useState(initialName || 'Untitled Document');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Refs for autosave
  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastContentRef = useRef<string>('');
  const loadedDocumentIdRef = useRef<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Placeholder.configure({
        placeholder: 'Type @ to insert, or just start typing...',
      }),
      Highlight,
      Typography,
    ],
    content: initialContent || '',
    editorProps: {
      attributes: {
        class: 'prose prose-sm sm:prose-base max-w-none focus:outline-none min-h-[900px]',
      },
    },
    onUpdate: ({ editor }) => {
      const content = editor.getHTML();
      if (content !== lastContentRef.current) {
        setHasUnsavedChanges(true);
        lastContentRef.current = content;

        // Reset autosave timer
        if (autosaveTimerRef.current) {
          clearTimeout(autosaveTimerRef.current);
        }
        autosaveTimerRef.current = setTimeout(() => {
          handleSave();
        }, AUTOSAVE_DELAY);
      }
    },
  });

  // Fetch document if documentId is provided but no initialContent
  useEffect(() => {
    async function fetchDocument() {
      if (initialDocumentId && !initialContent) {
        // Prevent re-fetching if already loaded for this ID
        if (loadedDocumentIdRef.current === initialDocumentId) return;

        try {
          const doc = await documentsApi.get(initialDocumentId);
          setDocumentName(doc.name);
          if (doc.content && editor) {
            editor.commands.setContent(doc.content);
            lastContentRef.current = doc.content;
            loadedDocumentIdRef.current = initialDocumentId;
          }
        } catch (error) {
          console.error("Failed to load document:", error);
          toast({
            title: "Failed to load document",
            description: "Could not fetch document content. Please try again.",
            variant: "destructive"
          });
        }
      }
    }

    if (editor && initialDocumentId && !initialContent) {
      fetchDocument();
    }
  }, [editor, initialDocumentId, initialContent]); // Removed toast from deps as it triggers re-renders

  // Handle save
  const handleSave = useCallback(async () => {
    if (!editor || isSaving) return;

    const content = editor.getHTML();
    if (!content.trim() || content === '<p></p>') {
      // Allow saving empty if it's just a quick "save" action, but maybe warn if user explicitly clicked save?
      // GDocs saves empty files. Let's allow it but check if it's just initial load.
      // If manually triggered, we can save.
    }

    setIsSaving(true);
    try {
      if (documentId) {
        // Update existing document
        await documentsApi.updateContent(documentId, content, documentName);
      } else {
        // Create new document
        const newDoc = await documentsApi.create({
          name: documentName,
          content,
          folder_id: folderId || selectedContext[0] || undefined,
        });
        setDocumentId(newDoc.id);
      }

      setHasUnsavedChanges(false);
      setLastSavedAt(new Date());
      lastContentRef.current = content;

      toast({
        title: 'Document saved',
        description: `Saved at ${new Date().toLocaleTimeString()}`,
      });
    } catch (error) {
      console.error('Failed to save document:', error);
      toast({
        title: 'Failed to save',
        description: error instanceof Error ? error.message : 'Unknown error occurred',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  }, [editor, documentId, documentName, folderId, selectedContext, isSaving, toast]);

  // Handle name change
  const handleNameChange = useCallback((name: string) => {
    setDocumentName(name);
    setHasUnsavedChanges(true);
    // Could trigger autosave here or wait
  }, []);

  // Keyboard shortcut for save (Cmd/Ctrl + S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleSave]);

  // Warn about unsaved changes before leaving
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Cleanup autosave timer on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const handleGenerate = useCallback(
    async (prompt: string) => {
      if (!editor) return;

      setIsGenerating(true);
      try {
        let generated = '';

        for await (const chunk of generationApi.generateStream({
          prompt,
          folder_ids: selectedContext.length > 0 ? selectedContext : undefined,
          stream: true,
        })) {
          generated += chunk;
          editor.commands.insertContent(chunk);
        }
      } catch (error) {
        console.error('Generation failed:', error);
      } finally {
        setIsGenerating(false);
      }
    },
    [editor, selectedContext]
  );

  const handleInsertGenerated = useCallback(
    async (prompt: string) => {
      if (!editor) return;

      setIsGenerating(true);
      try {
        const { from, to, empty } = editor.state.selection;
        let finalPrompt = prompt;

        if (!empty) {
          const selectionText = editor.state.doc.textBetween(from, to, ' ');
          finalPrompt = `Context: "${selectionText}"\n\nRequest: ${prompt}`;
        }

        const result = await generationApi.generate({
          prompt: finalPrompt,
          folder_ids: selectedContext.length > 0 ? selectedContext : undefined,
        });

        const html = await marked.parse(result.content);
        editor.commands.insertContent(html);
      } catch (error) {
        console.error('Generation failed:', error);
      } finally {
        setIsGenerating(false);
      }
    },
    [editor, selectedContext]
  );

  const handleMove = useCallback(() => {
    // Placeholder for now
    alert("Move to Folder feature coming soon!");
  }, []);

  return (
    <div className="flex flex-col h-full bg-[#F9FBFD]">
      {/* Header */}
      <GoogleDocsHeader
        documentName={documentName}
        onNameChange={handleNameChange}
        onSave={handleSave}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
        editor={editor}
        onGenerate={handleInsertGenerated}
        onToggleSidebar={() => setShowSidebar(!showSidebar)}
        onMove={handleMove}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Toolbar - Sticky at top of scroll or just below header */}
          <div className="sticky top-0 z-10 bg-[#F9FBFD] pt-1 print:hidden">
            <EditorToolbar
              editor={editor}
              onGenerate={handleInsertGenerated}
              isGenerating={isGenerating}
              showSidebar={showSidebar}
              onToggleSidebar={() => setShowSidebar(!showSidebar)}
            />
          </div>

          {/* Scrollable Page Container */}
          <div className="flex-1 overflow-y-auto px-4 py-4 print:p-0 print:overflow-visible" onClick={() => editor?.commands.focus()}>
            <div className="max-w-[850px] mx-auto bg-white min-h-[1050px] shadow-sm border border-gray-200 px-12 py-12 mb-8 print:shadow-none print:border-none print:m-0 print:w-full print:max-w-none">
              {isGenerating && (
                <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
                  <Spinner size="sm" />
                  <span>Generating content...</span>
                </div>
              )}
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        {/* Context Sidebar */}
        {showSidebar && (
          <div className="w-[350px] border-l bg-background hidden lg:block print:hidden">
            <ContextSidebar
              selectedFolders={selectedContext}
              onSelectionChange={setSelectedContext}
              onInsertContent={async (content) => {
                const html = await marked.parse(content);
                editor?.commands.insertContent(html);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
