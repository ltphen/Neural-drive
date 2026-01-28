'use client';

import { useState } from 'react';
import { Search, MessageSquare, FileText, Send } from 'lucide-react';
import { searchApi, generationApi, type SearchResult } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { cn, truncate } from '@/lib/utils';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) return;

    setIsSearching(true);
    setAnswer(null);
    try {
      const response = await searchApi.search(query, { limit: 10 });
      setResults(response.results);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAsk = async () => {
    if (!query.trim()) return;

    setIsAsking(true);
    try {
      const response = await generationApi.ask({ question: query });
      setAnswer(response.content);
    } catch (error) {
      console.error('Ask failed:', error);
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b p-6">
        <h1 className="text-2xl font-bold mb-2">Search Your Drive</h1>
        <p className="text-muted-foreground">
          Search across all your documents using semantic search
        </p>
      </div>

      {/* Search Bar */}
      <div className="p-6 border-b">
        <div className="max-w-2xl mx-auto">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search or ask a question..."
                className="pl-10 h-12 text-lg"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearch();
                }}
              />
            </div>
            <Button
              size="lg"
              onClick={handleSearch}
              disabled={isSearching || !query.trim()}
            >
              {isSearching ? <Spinner size="sm" /> : <Search className="h-5 w-5" />}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={handleAsk}
              disabled={isAsking || !query.trim()}
              title="Ask AI"
            >
              {isAsking ? (
                <Spinner size="sm" />
              ) : (
                <MessageSquare className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* AI Answer */}
          {answer && (
            <Card className="bg-accent/50 border-primary/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  AI Answer
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap">{answer}</p>
              </CardContent>
            </Card>
          )}

          {/* Search Results */}
          {results.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-sm font-medium text-muted-foreground">
                {results.length} result{results.length !== 1 ? 's' : ''} found
              </h2>

              {results.map((result, index) => (
                <Card key={index} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">{result.document_name}</span>
                          {result.page_number && (
                            <span className="text-xs text-muted-foreground">
                              Page {result.page_number}
                            </span>
                          )}
                          <span className="text-xs bg-muted px-1.5 py-0.5 rounded">
                            {Math.round(result.score * 100)}% match
                          </span>
                        </div>
                        {result.section_title && (
                          <p className="text-sm text-muted-foreground mb-2">
                            {result.section_title}
                          </p>
                        )}
                        <p className="text-sm">{result.content}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isSearching && results.length === 0 && !answer && (
            <div className="text-center py-12 text-muted-foreground">
              <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg">Enter a search query to find documents</p>
              <p className="text-sm">
                Or click the AI button to get an answer based on your documents
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
