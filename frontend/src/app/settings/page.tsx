'use client';

import { useState } from 'react';
import { Settings, Server, User, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MCPServerManager } from '@/components/settings/MCPServerManager';

type SettingsTab = 'general' | 'mcp' | 'notifications' | 'account';

interface TabConfig {
  id: SettingsTab;
  label: string;
  icon: typeof Settings;
  description: string;
}

const tabs: TabConfig[] = [
  {
    id: 'general',
    label: 'General',
    icon: Settings,
    description: 'App preferences and defaults',
  },
  {
    id: 'mcp',
    label: 'MCP Servers',
    icon: Server,
    description: 'Manage MCP server connections',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    description: 'Notification preferences',
  },
  {
    id: 'account',
    label: 'Account',
    icon: User,
    description: 'Account settings',
  },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('mcp');

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <nav className="w-64 border-r bg-card p-4">
        <h1 className="text-xl font-semibold mb-6 px-3">Settings</h1>
        <ul className="space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <li key={tab.id}>
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                    activeTab === tab.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-accent text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Content */}
      <main className="flex-1 overflow-auto p-8">
        <div className="max-w-4xl">
          {activeTab === 'general' && <GeneralSettings />}
          {activeTab === 'mcp' && <MCPServerManager />}
          {activeTab === 'notifications' && <NotificationSettings />}
          {activeTab === 'account' && <AccountSettings />}
        </div>
      </main>
    </div>
  );
}

function GeneralSettings() {
  return (
    <div>
      <h2 className="text-2xl font-semibold mb-2">General Settings</h2>
      <p className="text-muted-foreground mb-6">
        Configure app preferences and default behaviors.
      </p>
      <div className="space-y-6">
        <div className="p-4 border rounded-lg">
          <h3 className="font-medium mb-2">Theme</h3>
          <p className="text-sm text-muted-foreground">
            Theme settings coming soon.
          </p>
        </div>
        <div className="p-4 border rounded-lg">
          <h3 className="font-medium mb-2">Language</h3>
          <p className="text-sm text-muted-foreground">
            Language settings coming soon.
          </p>
        </div>
      </div>
    </div>
  );
}

function NotificationSettings() {
  return (
    <div>
      <h2 className="text-2xl font-semibold mb-2">Notifications</h2>
      <p className="text-muted-foreground mb-6">
        Manage notification preferences.
      </p>
      <div className="p-4 border rounded-lg">
        <p className="text-sm text-muted-foreground">
          Notification settings coming soon.
        </p>
      </div>
    </div>
  );
}

function AccountSettings() {
  return (
    <div>
      <h2 className="text-2xl font-semibold mb-2">Account</h2>
      <p className="text-muted-foreground mb-6">
        Manage your account settings.
      </p>
      <div className="p-4 border rounded-lg">
        <p className="text-sm text-muted-foreground">
          Account settings coming soon.
        </p>
      </div>
    </div>
  );
}
