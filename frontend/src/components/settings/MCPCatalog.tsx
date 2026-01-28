'use client';

import { useState } from 'react';
import {
  Search,
  Globe,
  Github,
  FileText,
  Database,
  Mail,
  Calendar,
  Cloud,
  Zap,
  Image,
  Code,
  MessageSquare,
  Loader2,
  Check,
  Settings,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
import { mcpApi, MCPServer } from '@/lib/api/client';
import { toast } from '@/components/ui/Toast';

export interface PresetServer {
  id: string;
  name: string;
  description: string;
  icon: typeof Search;
  iconColor: string;
  category: 'search' | 'productivity' | 'development' | 'ai' | 'storage' | 'communication';
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  url?: string;
  requiresApiKey?: boolean;
  apiKeyName?: string;
  apiKeyPlaceholder?: string;
  docsUrl?: string;
  popular?: boolean;
}

const PRESET_SERVERS: PresetServer[] = [
  // Search & Web
  {
    id: 'brave-search',
    name: 'Brave Search',
    description: 'Web search using Brave Search API for real-time information',
    icon: Globe,
    iconColor: 'text-orange-500',
    category: 'search',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-brave-search'],
    requiresApiKey: true,
    apiKeyName: 'BRAVE_API_KEY',
    apiKeyPlaceholder: 'Enter your Brave Search API key',
    docsUrl: 'https://brave.com/search/api/',
    popular: true,
  },
  {
    id: 'everything',
    name: 'Everything',
    description: 'Reference MCP server with prompts, resources, and tools for testing',
    icon: Zap,
    iconColor: 'text-purple-500',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-everything'],
    popular: true,
  },

  // Development
  {
    id: 'github',
    name: 'GitHub',
    description: 'Access repositories, issues, pull requests, and code search',
    icon: Github,
    iconColor: 'text-gray-800 dark:text-gray-200',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    requiresApiKey: true,
    apiKeyName: 'GITHUB_PERSONAL_ACCESS_TOKEN',
    apiKeyPlaceholder: 'Enter your GitHub personal access token',
    docsUrl: 'https://github.com/settings/tokens',
    popular: true,
  },
  {
    id: 'filesystem',
    name: 'Filesystem',
    description: 'Read and write files on your local filesystem',
    icon: Database,
    iconColor: 'text-green-500',
    category: 'storage',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', '/app'],
    popular: true,
  },
  {
    id: 'fetch',
    name: 'Fetch',
    description: 'Fetch and process content from the web',
    icon: Globe,
    iconColor: 'text-blue-400',
    category: 'search',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-fetch'],
    popular: true,
  },
  {
    id: 'git',
    name: 'Git',
    description: 'Interact with local Git repositories',
    icon: Github,
    iconColor: 'text-orange-600',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-git'],
    popular: true,
  },
  {
    id: 'sqlite',
    name: 'SQLite',
    description: 'Query and interact with local SQLite databases',
    icon: Database,
    iconColor: 'text-blue-500',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sqlite', '--db-path', '/app/data.db'],
  },

  // Productivity
  {
    id: 'slack',
    name: 'Slack',
    description: 'Send messages, read channels, and manage Slack workspace',
    icon: MessageSquare,
    iconColor: 'text-pink-500',
    category: 'communication',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-slack'],
    requiresApiKey: true,
    apiKeyName: 'SLACK_BOT_TOKEN',
    apiKeyPlaceholder: 'Enter your Slack Bot token (xoxb-...)',
    docsUrl: 'https://api.slack.com/apps',
    popular: true,
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    description: 'Access and manage files in Google Drive',
    icon: Cloud,
    iconColor: 'text-yellow-500',
    category: 'storage',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-gdrive'],
    requiresApiKey: true,
    apiKeyName: 'GDRIVE_CREDS',
    apiKeyPlaceholder: 'Path to Google credentials JSON',
    docsUrl: 'https://console.cloud.google.com/',
  },
  {
    id: 'google-maps',
    name: 'Google Maps',
    description: 'Access Google Maps API for geocoding and directions',
    icon: Globe,
    iconColor: 'text-green-600',
    category: 'search',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-google-maps'],
    requiresApiKey: true,
    apiKeyName: 'GOOGLE_MAPS_API_KEY',
    apiKeyPlaceholder: 'Enter your Google Maps API key',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
  },
  {
    id: 'postgres',
    name: 'PostgreSQL',
    description: 'Query and interact with PostgreSQL databases',
    icon: Database,
    iconColor: 'text-blue-600',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-postgres'],
    requiresApiKey: true,
    apiKeyName: 'POSTGRES_CONNECTION_STRING',
    apiKeyPlaceholder: 'postgresql://user:pass@host:5432/db',
    docsUrl: 'https://www.postgresql.org/docs/',
  },
  {
    id: 'puppeteer',
    name: 'Puppeteer',
    description: 'Browser automation for web scraping and testing',
    icon: Globe,
    iconColor: 'text-teal-500',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-puppeteer'],
  },
  {
    id: 'memory',
    name: 'Memory',
    description: 'Persistent memory for storing context across conversations',
    icon: Zap,
    iconColor: 'text-amber-500',
    category: 'ai',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
  },
  {
    id: 'sequential-thinking',
    name: 'Sequential Thinking',
    description: 'Enhanced reasoning with step-by-step thought processes',
    icon: Code,
    iconColor: 'text-cyan-500',
    category: 'ai',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sequential-thinking'],
  },
  {
    id: 'sentry',
    name: 'Sentry',
    description: 'Access Sentry issues and error tracking data',
    icon: Code,
    iconColor: 'text-red-500',
    category: 'development',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sentry'],
    requiresApiKey: true,
    apiKeyName: 'SENTRY_AUTH_TOKEN',
    apiKeyPlaceholder: 'Enter your Sentry auth token',
    docsUrl: 'https://sentry.io/settings/account/api/auth-tokens/',
  },
  {
    id: 'aws-kb-retrieval',
    name: 'AWS Knowledge Base',
    description: 'Retrieve from AWS Bedrock Knowledge Bases using RAG',
    icon: Cloud,
    iconColor: 'text-orange-400',
    category: 'ai',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-aws-kb-retrieval'],
    requiresApiKey: true,
    apiKeyName: 'AWS_ACCESS_KEY_ID',
    apiKeyPlaceholder: 'Enter your AWS access key ID',
    docsUrl: 'https://docs.aws.amazon.com/bedrock/',
  },
];

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'search', label: 'Search' },
  { id: 'ai', label: 'AI & ML' },
  { id: 'development', label: 'Development' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'storage', label: 'Storage' },
  { id: 'communication', label: 'Communication' },
];

interface MCPCatalogProps {
  enabledServers: MCPServer[];
  onServerEnabled: (server: MCPServer) => void;
}

export function MCPCatalog({ enabledServers, onServerEnabled }: MCPCatalogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [configuringServer, setConfiguringServer] = useState<PresetServer | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [enabling, setEnabling] = useState<string | null>(null);

  const enabledIds = new Set(
    enabledServers
      .filter((s) => s.name.toLowerCase().includes('preset:'))
      .map((s) => s.name.replace('preset:', '').toLowerCase())
  );

  const filteredServers = PRESET_SERVERS.filter((server) => {
    const matchesSearch =
      server.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      server.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategory === 'all' || server.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const popularServers = PRESET_SERVERS.filter((s) => s.popular);

  const handleEnable = async (preset: PresetServer) => {
    if (preset.requiresApiKey && !apiKey) {
      setConfiguringServer(preset);
      return;
    }

    setEnabling(preset.id);
    try {
      // Build environment variables
      const env: Record<string, string> = {};
      if (preset.requiresApiKey && apiKey && preset.apiKeyName) {
        env[preset.apiKeyName] = apiKey;
      }

      const serverData = {
        name: `preset:${preset.id}`,
        transport: preset.transport,
        command: preset.command,
        args: preset.args,
        url: preset.url,
        env: Object.keys(env).length > 0 ? env : undefined,
      };

      const created = await mcpApi.createServer(serverData);

      // Try to connect immediately
      try {
        const connected = await mcpApi.connectServer(created.id);
        onServerEnabled(connected);
        toast.success(`${preset.name} enabled and connected`);
      } catch {
        onServerEnabled(created);
        toast.success(`${preset.name} enabled (connect manually)`);
      }

      setConfiguringServer(null);
      setApiKey('');
    } catch (error) {
      console.error('Failed to enable server:', error);
      toast.error(`Failed to enable ${preset.name}`);
    } finally {
      setEnabling(null);
    }
  };

  const isEnabled = (presetId: string) => enabledIds.has(presetId);

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search integrations..."
            className="pl-10"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={cn(
                'px-3 py-1.5 rounded-full text-sm transition-colors',
                selectedCategory === cat.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted hover:bg-muted/80'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Popular Section */}
      {selectedCategory === 'all' && !searchQuery && (
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3">Popular Integrations</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {popularServers.map((preset) => (
              <PresetCard
                key={preset.id}
                preset={preset}
                enabled={isEnabled(preset.id)}
                enabling={enabling === preset.id}
                onEnable={() => handleEnable(preset)}
                onConfigure={() => setConfiguringServer(preset)}
              />
            ))}
          </div>
        </div>
      )}

      {/* All Integrations */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3">
          {selectedCategory === 'all' && !searchQuery
            ? 'All Integrations'
            : `${filteredServers.length} Integration${filteredServers.length !== 1 ? 's' : ''}`}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredServers.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              enabled={isEnabled(preset.id)}
              enabling={enabling === preset.id}
              onEnable={() => handleEnable(preset)}
              onConfigure={() => setConfiguringServer(preset)}
            />
          ))}
        </div>
      </div>

      {filteredServers.length === 0 && (
        <div className="text-center py-12">
          <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="font-medium mb-2">No integrations found</h3>
          <p className="text-sm text-muted-foreground">
            Try a different search term or category
          </p>
        </div>
      )}

      {/* Configuration Modal */}
      {configuringServer && (
        <ConfigurationModal
          preset={configuringServer}
          apiKey={apiKey}
          onApiKeyChange={setApiKey}
          onClose={() => {
            setConfiguringServer(null);
            setApiKey('');
          }}
          onEnable={() => handleEnable(configuringServer)}
          enabling={enabling === configuringServer.id}
        />
      )}
    </div>
  );
}

interface PresetCardProps {
  preset: PresetServer;
  enabled: boolean;
  enabling: boolean;
  onEnable: () => void;
  onConfigure: () => void;
}

function PresetCard({ preset, enabled, enabling, onEnable, onConfigure }: PresetCardProps) {
  const Icon = preset.icon;

  return (
    <div
      className={cn(
        'border rounded-lg p-4 transition-all',
        enabled
          ? 'border-primary bg-primary/5'
          : 'hover:border-muted-foreground/30'
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'p-2 rounded-lg',
            enabled ? 'bg-primary/10' : 'bg-muted'
          )}
        >
          <Icon className={cn('h-5 w-5', preset.iconColor)} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-medium truncate">{preset.name}</h4>
            {enabled && (
              <Check className="h-4 w-4 text-primary flex-shrink-0" />
            )}
          </div>
          <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
            {preset.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-4">
        {enabled ? (
          <Button variant="outline" size="sm" className="flex-1" disabled>
            <Check className="h-4 w-4 mr-2" />
            Enabled
          </Button>
        ) : (
          <Button
            variant={preset.requiresApiKey ? 'outline' : 'default'}
            size="sm"
            className="flex-1"
            onClick={onEnable}
            disabled={enabling}
          >
            {enabling ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : preset.requiresApiKey ? (
              <Settings className="h-4 w-4 mr-2" />
            ) : null}
            {enabling ? 'Enabling...' : preset.requiresApiKey ? 'Configure' : 'Enable'}
          </Button>
        )}

        {preset.docsUrl && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => window.open(preset.docsUrl, '_blank')}
            title="View documentation"
          >
            <ExternalLink className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface ConfigurationModalProps {
  preset: PresetServer;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  onClose: () => void;
  onEnable: () => void;
  enabling: boolean;
}

function ConfigurationModal({
  preset,
  apiKey,
  onApiKeyChange,
  onClose,
  onEnable,
  enabling,
}: ConfigurationModalProps) {
  const Icon = preset.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg shadow-xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className={cn('p-2 rounded-lg bg-muted')}>
            <Icon className={cn('h-6 w-6', preset.iconColor)} />
          </div>
          <div>
            <h3 className="font-semibold">{preset.name}</h3>
            <p className="text-sm text-muted-foreground">Configure integration</p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground mb-4">{preset.description}</p>

        {preset.requiresApiKey && (
          <div className="mb-4">
            <label className="block text-sm font-medium mb-1.5">
              {preset.apiKeyName}
            </label>
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => onApiKeyChange(e.target.value)}
              placeholder={preset.apiKeyPlaceholder}
            />
            {preset.docsUrl && (
              <a
                href={preset.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline mt-1 inline-flex items-center gap-1"
              >
                Get your API key <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={enabling}>
            Cancel
          </Button>
          <Button onClick={onEnable} disabled={enabling || (preset.requiresApiKey && !apiKey)}>
            {enabling && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Enable {preset.name}
          </Button>
        </div>
      </div>
    </div>
  );
}
