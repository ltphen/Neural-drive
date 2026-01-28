'use client';

import { Icon } from '@iconify/react';
import Link from 'next/link';

const actions = [
    {
        title: 'Upload to Knowledge Base',
        desc: 'Index your PDF, DOCX, and TXT files for AI context.',
        icon: 'ph:upload-simple',
        href: '/drive',
        bg: 'bg-[#f8f8f7]',
    },
    {
        title: 'Draft with AI Editor',
        desc: 'Write contracts or reports with context-aware AI.',
        icon: 'ph:pencil-simple',
        href: '/editor',
        bg: 'bg-[#f8f8f7]',
    },
    {
        title: 'Semantic Search',
        desc: 'Find answers across your entire knowledge base instantly.',
        icon: 'ph:magnifying-glass',
        href: '/search',
        bg: 'bg-[#fcf8f3]',
        cta: 'SEARCH',
        match: 'Fast'
    },
];

export function ActionCards() {
    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {/* Card 1: Upload */}
            <Link href="/drive" className="block">
                <div className="bg-gray-50 rounded-2xl p-6 relative overflow-hidden group hover:shadow-md transition-all border border-transparent hover:border-gray-200 h-full">
                    <div className="relative z-10">
                        <h3 className="text-lg font-bold text-foreground mb-1">Upload to<br />Knowledge Base</h3>
                        <p className="text-sm text-muted-foreground mb-4 opacity-70 group-hover:opacity-100 transition-opacity">Index your files for AI.</p>
                    </div>
                    {/* Abstract visual: Folder/Cloud */}
                    <div className="absolute right-[-10px] bottom-[-10px] opacity-10 group-hover:opacity-20 transition-opacity transform rotate-12">
                        <Icon icon="ph:cloud-arrow-up-fill" className="h-32 w-32 text-foreground" />
                    </div>
                    <div className="absolute top-6 right-6 p-2 bg-white rounded-full shadow-sm">
                        <Icon icon="ph:upload-simple-bold" className="h-5 w-5 text-primary" />
                    </div>
                </div>
            </Link>

            {/* Card 2: Editor */}
            <Link href="/editor" className="block">
                <div className="bg-gray-50 rounded-2xl p-6 relative overflow-hidden group hover:shadow-md transition-all border border-transparent hover:border-gray-200 h-full">
                    <div className="relative z-10">
                        <h3 className="text-lg font-bold text-foreground mb-1">Draft with<br />AI Editor</h3>
                        <p className="text-sm text-muted-foreground mb-4 opacity-70 group-hover:opacity-100 transition-opacity">Write using your data.</p>
                    </div>
                    {/* Abstract visual: Document */}
                    <div className="absolute right-[-10px] bottom-[-20px] opacity-10 group-hover:opacity-20 transition-opacity transform -rotate-6">
                        <Icon icon="ph:file-text-fill" className="h-32 w-32 text-foreground" />
                    </div>
                </div>
            </Link>

            {/* Card 3: Search */}
            <Link href="/search" className="block">
                <div className="bg-gray-50 rounded-2xl p-6 relative overflow-hidden group hover:shadow-md transition-all border border-transparent hover:border-gray-200 h-full">
                    <div className="relative z-10">
                        <h3 className="text-lg font-bold text-foreground mb-1">Semantic<br />Search</h3>
                        <p className="text-sm text-muted-foreground mb-4 opacity-70 group-hover:opacity-100 transition-opacity">Find instant answers.</p>
                    </div>

                    <div className="absolute right-4 bottom-4">
                        <div className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full shadow-lg shadow-primary/20 transform group-hover:scale-105 transition-transform flex items-center gap-1">
                            SEARCH <Icon icon="ph:arrow-right-bold" />
                        </div>
                    </div>
                    <div className="absolute top-6 right-6 flex items-center gap-2">
                        <div className="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded border border-green-100 flex items-center gap-1">
                            <Icon icon="ph:lightning-fill" /> AI Ready
                        </div>
                    </div>
                </div>
            </Link>
        </div>
    );
}
