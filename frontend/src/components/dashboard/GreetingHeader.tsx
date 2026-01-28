'use client';

import { Icon } from '@iconify/react';

export function GreetingHeader() {
    return (
        <div className="mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-2">Good Morning, Gray!</h1>
            <p className="text-muted-foreground">
                A new day, a new opportunity! Let's create something amazing together.
            </p>
        </div>
    );
}
