'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

// Navigation mapped to NeuralDrive functionalities
const mainNav = [
  { href: '/', icon: 'ph:squares-four', label: 'Overview' },
  { href: '/copilot', icon: 'ph:chat-circle-dots', label: 'Copilot' },
  { href: '/drive', icon: 'ph:folder-open', label: 'Documents' },
  { href: '/editor', icon: 'ph:file-text', label: 'Editor' },
];

const aiFeatures = [
  { href: '/ai-tables', icon: 'ph:table', label: 'AI Tables', badge: 'New' },
  { href: '/knowledge-hubs', icon: 'ph:books', label: 'Knowledge Hubs' },
  { href: '/automations', icon: 'ph:lightning', label: 'Automations' },
  { href: '/mcp', icon: 'ph:plug', label: 'MCP Tools' },
  { href: '/settings', icon: 'ph:gear', label: 'Settings' },
];

const bottomNav = [
  // Removed Plans/FAQ as this seems like an internal tool/workspace
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  return (
    <aside
      className={cn(
        'flex flex-col border-r border-border bg-card transition-all duration-300 py-4',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Header */}
      <div className={cn("flex items-center justify-between px-4 mb-6", collapsed ? "flex-col gap-4" : "")}>
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-primary flex items-center justify-center text-primary-foreground">
            <Icon icon="ph:brain-bold" className="h-6 w-6" />
          </div>
          {!collapsed && (
            <div className="flex flex-col">
              <span className="font-bold text-foreground leading-none">NeuralDrive</span>
              <span className="text-xs text-muted-foreground">Workspace</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <Icon icon={collapsed ? "ph:caret-right" : "ph:sidebar-simple"} className="h-5 w-5" />
        </button>
      </div>

      {/* Search - Clickable to navigate to search page */}
      <div className="px-4 mb-6">
        <button
          onClick={() => router.push('/search')}
          className={cn(
            "w-full flex items-center bg-gray-50 dark:bg-gray-900 rounded-lg px-3 py-2 border border-transparent hover:border-primary/20 transition-all cursor-pointer",
            collapsed && "justify-center px-0 bg-transparent"
          )}
        >
          <Icon icon="ph:magnifying-glass" className="h-5 w-5 text-muted-foreground" />
          {!collapsed && (
            <span className="text-sm ml-2 text-muted-foreground/70">
              Search anything
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-8 scrollbar-hide">
        {/* Main Nav */}
        <nav className="space-y-1">
          {mainNav.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors relative group',
                  isActive
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-muted-foreground hover:bg-gray-50 hover:text-foreground',
                  collapsed && 'justify-center px-0'
                )}
              >
                <Icon icon={item.icon} className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* AI Features */}
        <div className="space-y-1">
          {!collapsed && <h3 className="text-xs font-semibold text-muted-foreground mb-3 px-3">AI FEATURES</h3>}
          <nav className="space-y-1">
            {aiFeatures.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors group',
                  pathname === item.href
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-muted-foreground hover:bg-gray-50 hover:text-foreground',
                  collapsed && 'justify-center px-0'
                )}
              >
                <Icon icon={item.icon} className="h-5 w-5 text-muted-foreground group-hover:text-foreground" />
                {!collapsed && (
                  <div className="flex items-center flex-1 justify-between">
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="bg-primary text-primary-foreground text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            ))}
          </nav>
        </div>

        {/* Bottom Nav */}
        <div className="space-y-1">
          {/* Settings moved to AI Features / Apps section for cleaner look or just append at bottom */}
        </div>

      </div>

      {/* User Footer */}
      <div className="p-4 mt-auto border-t border-border/50">
        <div className={cn("flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer", collapsed && "justify-center p-0")}>
          <img
            src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix"
            alt="User"
            className="h-9 w-9 rounded-full bg-gray-200"
          />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">Admin User</p>
              <p className="text-xs text-muted-foreground truncate">admin.sys@gmail.com</p>
            </div>
          )}
          {!collapsed && <Icon icon="ph:caret-up-down" className="h-4 w-4 text-muted-foreground" />}
        </div>
      </div>
    </aside>
  );
}
