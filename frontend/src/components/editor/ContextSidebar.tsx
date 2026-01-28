'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, FolderOpen, Check, MessageSquare, Send, Sparkles, Layers } from 'lucide-react';
import { generationApi, foldersApi, searchApi } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/Separator';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  id: string;
}

interface ContextSidebarProps {
  selectedFolders: string[];
  onSelectionChange: (folders: string[]) => void;
  onInsertContent: (content: string) => void;
}

export function ContextSidebar({
  selectedFolders,
  onSelectionChange,
  onInsertContent,
}: ContextSidebarProps) {
  const [activeTab, setActiveTab] = useState<'assistant' | 'context'>('assistant');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);

  const { data: folders = [] } = useQuery({
    queryKey: ['all-folders'],
    queryFn: () => foldersApi.list(),
  });

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const result = await searchApi.search(searchQuery, {
        folderIds: selectedFolders.length > 0 ? selectedFolders : undefined,
        limit: 5,
      });
      setSearchResults(result.results);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleFolder = (folderId: string) => {
    if (selectedFolders.includes(folderId)) {
      onSelectionChange(selectedFolders.filter((id) => id !== folderId));
    } else {
      onSelectionChange([...selectedFolders, folderId]);
    }
  };

  const handleAskQuestion = async () => {
    if (!question.trim()) return;

    const userMsg: Message = {
      role: 'user',
      content: question,
      id: Date.now().toString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setIsGenerating(true);

    try {
      // Create a temporary loading message? Or just show spinner at bottom

      const result = await generationApi.generate({
        prompt: userMsg.content,
        folder_ids: selectedFolders.length > 0 ? selectedFolders : undefined,
      });

      const assistantMsg: Message = {
        role: 'assistant',
        content: result.content,
        id: (Date.now() + 1).toString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error) {
      console.error('Generation failed:', error);
      // Optionally add error message
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="w-80 border-l bg-background flex flex-col h-full">
      {/* Tabs Header */}
      <div className="flex items-center border-b">
        <button
          onClick={() => setActiveTab('assistant')}
          className={cn(
            "flex-1 py-3 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2",
            activeTab === 'assistant'
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-gray-50"
          )}
        >
          <Sparkles className="h-4 w-4" />
          Assistant
        </button>
        <button
          onClick={() => setActiveTab('context')}
          className={cn(
            "flex-1 py-3 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2",
            activeTab === 'context'
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-gray-50"
          )}
        >
          <Layers className="h-4 w-4" />
          Context
          {selectedFolders.length > 0 && (
            <span className="bg-primary/10 text-primary text-[10px] px-1.5 py-0.5 rounded-full">
              {selectedFolders.length}
            </span>
          )}
        </button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeTab === 'assistant' ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 space-y-6">

              {/* Intro / Empty State */}
              {messages.length === 0 && searchResults.length === 0 && (
                <div className="text-center py-8 px-4 text-muted-foreground">
                  <div className="w-12 h-12 bg-primary/5 rounded-full flex items-center justify-center mx-auto mb-3">
                    <Sparkles className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-foreground mb-1">AI Assistant</h3>
                  <p className="text-xs">Ask questions to get help with your writing. Responses won't change your document until you click Insert.</p>
                </div>
              )}

              {/* Chat Messages */}
              <div className="space-y-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-lg p-3 text-sm",
                      msg.role === 'user'
                        ? "bg-primary/5 ml-4"
                        : "bg-muted/50 mr-4 border"
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium opacity-70">
                        {msg.role === 'user' ? 'You' : 'Assistant'}
                      </span>
                      {msg.role === 'assistant' && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-5 w-5 hover:bg-background"
                          title="Insert into document"
                          onClick={() => onInsertContent(msg.content)}
                        >
                          <Send className="h-3 w-3 rotate-45" />
                        </Button>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                  </div>
                ))}
                {isGenerating && (
                  <div className="mr-4">
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 border w-fit">
                      <Spinner size="sm" />
                      <span className="text-xs text-muted-foreground">Thinking...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Search Results */}
              {searchResults.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Search Results</h4>
                  {searchResults.map((result, i) => (
                    <div key={i} className="p-3 bg-muted/50 rounded-lg text-sm border hover:border-primary/20 transition-colors cursor-pointer">
                      <div className="flex items-center gap-1.5 text-xs text-primary font-medium mb-1.5">
                        <FolderOpen className="h-3 w-3" />
                        <span className="truncate">{result.document_name}</span>
                        {result.page_number && <span className="opacity-70">• Page {result.page_number}</span>}
                      </div>
                      <p className="line-clamp-3 text-muted-foreground text-xs leading-relaxed">{result.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Input Area */}
            <div className="p-4 border-t bg-background">
              {/* Search Input */}
              <div className="relative mb-3">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search relevant docs..."
                  className="pl-9 bg-muted/30 border-none shadow-sm h-9 text-sm"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                {isSearching && <Spinner size="sm" className="absolute right-2.5 top-2.5" />}
              </div>

              {/* Chat Input */}
              <div className="relative">
                <textarea
                  className="w-full min-h-[80px] p-3 pr-10 rounded-lg border bg-background text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary scrollbar-hide"
                  placeholder="Ask the AI to write or answer..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
                <Button
                  size="icon"
                  className="absolute right-2 bottom-2 h-7 w-7 rounded-md"
                  disabled={!question.trim()}
                  onClick={handleAskQuestion}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-2">
            <div className="p-2">
              <p className="text-xs text-muted-foreground mb-3 px-2">
                Select folders to provide context for the AI.
              </p>
              <div className="space-y-0.5">
                {folders.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => toggleFolder(folder.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all group',
                      selectedFolders.includes(folder.id)
                        ? 'bg-primary/5 text-primary font-medium'
                        : 'hover:bg-gray-50 text-gray-600'
                    )}
                  >
                    <div className={cn(
                      "h-5 w-5 rounded flex items-center justify-center transition-colors",
                      selectedFolders.includes(folder.id) ? "bg-primary text-primary-foreground" : "bg-gray-100 text-gray-400 group-hover:bg-gray-200"
                    )}>
                      {selectedFolders.includes(folder.id) ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <FolderOpen className="h-3 w-3" />
                      )}
                    </div>
                    <span className="flex-1 truncate text-left">{folder.name}</span>
                  </button>
                ))}
                {folders.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    No folders found.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

