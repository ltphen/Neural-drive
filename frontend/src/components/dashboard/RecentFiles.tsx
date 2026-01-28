'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '@iconify/react';
import { documentsApi } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/Spinner';

import { useRouter } from 'next/navigation';

function FileCard({ doc }: { doc: any }) {
    const router = useRouter();

    return (
        <div
            onClick={() => router.push(`/editor?id=${doc.id}`)}
            className="group bg-white rounded-xl border border-border p-4 hover:shadow-md transition-all cursor-pointer"
        >
            <div className="aspect-[4/3] bg-gray-50 rounded-lg mb-3 flex items-center justify-center p-4 overflow-hidden relative">
                {/* Document Preview Placeholder */}
                <div className="w-full h-full bg-white shadow-sm border border-gray-100 p-2 text-[6px] text-gray-300 select-none overflow-hidden">
                    <div className="w-1/2 h-1 bg-gray-200 mb-1 rounded"></div>
                    <div className="w-full h-0.5 bg-gray-100 mb-0.5"></div>
                    <div className="w-full h-0.5 bg-gray-100 mb-0.5"></div>
                    <div className="w-full h-0.5 bg-gray-100 mb-0.5"></div>
                    <div className="w-2/3 h-0.5 bg-gray-100 mb-2"></div>
                    <div className="w-full h-0.5 bg-gray-100 mb-0.5"></div>
                    <div className="w-full h-0.5 bg-gray-100 mb-0.5"></div>
                </div>

                {/* Hover Overlay */}
                <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="bg-white/90 p-1.5 rounded-full shadow-sm">
                        <Icon icon="ph:arrow-right" className="h-4 w-4 text-foreground" />
                    </div>
                </div>
            </div>

            <div>
                <h4 className="font-semibold text-sm truncate">{doc.name}</h4>
                <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground">
                    <span>Last edited {new Date(doc.created_at).toLocaleDateString()}</span>
                    {doc.status === 'completed' && <Icon icon="ph:check-circle" className="h-3 w-3 text-green-500" />}
                </div>
            </div>
        </div>
    );
}

export function RecentFiles() {
    const [activeTab, setActiveTab] = useState('recent');
    const { data: recentDocs, isLoading } = useQuery({
        queryKey: ['documents', 'recent'],
        queryFn: () => documentsApi.list(null, 8),
    });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                    <button
                        onClick={() => setActiveTab('recent')}
                        className={cn(
                            "text-sm font-semibold pb-1 border-b-2 transition-colors",
                            activeTab === 'recent' ? "text-foreground border-primary" : "text-muted-foreground border-transparent hover:text-foreground"
                        )}
                    >
                        Recently Opened
                    </button>
                    <button
                        onClick={() => setActiveTab('shared')}
                        className={cn(
                            "text-sm font-semibold pb-1 border-b-2 transition-colors",
                            activeTab === 'shared' ? "text-foreground border-primary" : "text-muted-foreground border-transparent hover:text-foreground"
                        )}
                    >
                        Shared files
                    </button>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground bg-white border border-border rounded-lg px-3 py-1.5 cursor-pointer hover:border-gray-300">
                        <span>All Files</span>
                        <Icon icon="ph:caret-down" className="h-3 w-3" />
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground bg-white border border-border rounded-lg px-3 py-1.5 cursor-pointer hover:border-gray-300">
                        <span>Last viewed</span>
                        <Icon icon="ph:caret-down" className="h-3 w-3" />
                    </div>
                    <div className="flex bg-white border border-border rounded-lg p-0.5">
                        <button className="p-1 rounded bg-gray-100 text-foreground"><Icon icon="ph:squares-four" className="h-4 w-4" /></button>
                        <button className="p-1 rounded text-muted-foreground hover:bg-gray-50"><Icon icon="ph:list-dashes" className="h-4 w-4" /></button>
                    </div>
                </div>
            </div>

            {isLoading ? (
                <div className="flex justify-center py-12">
                    <Spinner />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {recentDocs?.items?.map((doc) => (
                        <FileCard key={doc.id} doc={doc} />
                    ))}
                    {(!recentDocs?.items || recentDocs.items.length === 0) && (
                        <div className="col-span-full py-12 flex flex-col items-center justify-center text-muted-foreground">
                            <Icon icon="ph:files" className="h-12 w-12 mb-3 text-gray-300" />
                            <p>No recent files found</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
