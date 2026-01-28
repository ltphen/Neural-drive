'use client';

import { Button } from '@/components/ui/Button';
import { Icon } from '@iconify/react';
import Link from 'next/link';

export function PromoBanner() {
    return (
        <div className="bg-gradient-to-r from-primary/5 to-primary/10 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 mb-10 border border-primary/10">
            <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
                    <Icon icon="ph:robot-fill" className="h-6 w-6" />
                </div>
                <div>
                    <h3 className="font-bold text-foreground">Simplify your workflow</h3>
                    <h3 className="font-bold text-foreground">Deploy intelligent agents today.</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Automate document processing and research with custom AI agents.
                    </p>
                </div>
            </div>
            <Link href="/automations">
                <Button className="font-semibold bg-primary hover:bg-primary/90 text-primary-foreground border-none shadow-lg shadow-primary/20">
                    View Automations
                </Button>
            </Link>
        </div>
    );
}
