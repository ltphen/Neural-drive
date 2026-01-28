'use client';

import { GreetingHeader } from '@/components/dashboard/GreetingHeader';
import { ActionCards } from '@/components/dashboard/ActionCards';
import { PromoBanner } from '@/components/dashboard/PromoBanner';
import { RecentFiles } from '@/components/dashboard/RecentFiles';

export default function Home() {
  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="max-w-7xl mx-auto p-6 md:p-10 space-y-6">
        <GreetingHeader />
        <ActionCards />
        <PromoBanner />
        <RecentFiles />
      </div>
    </div>
  );
}
