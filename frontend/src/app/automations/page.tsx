'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Zap,
  Plus,
  Play,
  Pause,
  Trash2,
  Clock,
  CheckCircle,
  XCircle,
  ChevronRight,
  Edit,
} from 'lucide-react';
import { automationsApi, type Automation } from '@/lib/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { cn, formatDateTime } from '@/lib/utils';

export default function AutomationsPage() {
  const router = useRouter();
  const [selectedAutomation, setSelectedAutomation] = useState<Automation | null>(
    null
  );
  const queryClient = useQueryClient();

  const { data: automations = [], isLoading } = useQuery({
    queryKey: ['automations'],
    queryFn: () => automationsApi.list(),
  });

  const pauseMutation = useMutation({
    mutationFn: (id: string) => automationsApi.pause(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (id: string) => automationsApi.resume(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => automationsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
      setSelectedAutomation(null);
    },
  });

  const triggerMutation = useMutation({
    mutationFn: (id: string) => automationsApi.trigger(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
    },
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'paused':
        return <Pause className="h-4 w-4 text-yellow-500" />;
      default:
        return <XCircle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getTriggerLabel = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="h-full flex">
      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="border-b p-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <Zap className="h-6 w-6" />
                Automations
              </h1>
              <p className="text-muted-foreground mt-1">
                Set up workflows and agents to automate your work
              </p>
            </div>
            <Button onClick={() => router.push('/automations/builder')}>
              <Plus className="h-4 w-4 mr-2" />
              New Automation
            </Button>
          </div>
        </div>

        {/* Automations List */}
        <div className="flex-1 overflow-auto p-6">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Spinner size="lg" />
            </div>
          ) : automations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Zap className="h-12 w-12 mb-4 opacity-50" />
              <p className="text-lg mb-2">No automations yet</p>
              <p className="text-sm mb-4">
                Create your first automation to start automating tasks
              </p>
              <Button onClick={() => router.push('/automations/builder')}>
                <Plus className="h-4 w-4 mr-2" />
                Create Automation
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 max-w-4xl">
              {automations.map((automation) => (
                <Card
                  key={automation.id}
                  className={cn(
                    'cursor-pointer transition-all hover:shadow-md',
                    selectedAutomation?.id === automation.id && 'ring-2 ring-primary'
                  )}
                  onClick={() => setSelectedAutomation(automation)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(automation.status)}
                        <div>
                          <h3 className="font-medium">{automation.name}</h3>
                          {automation.description && (
                            <p className="text-sm text-muted-foreground">
                              {automation.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs bg-muted px-2 py-1 rounded">
                          {getTriggerLabel(automation.trigger_type)}
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </div>

                    <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Play className="h-3 w-3" />
                        {automation.run_count} runs
                      </span>
                      {automation.last_run_at && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Last run: {formatDateTime(automation.last_run_at)}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail Sidebar */}
      {selectedAutomation && (
        <div className="w-96 border-l bg-card flex flex-col">
          <div className="p-4 border-b">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{selectedAutomation.name}</h3>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setSelectedAutomation(null)}
              >
                <XCircle className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-4">
            {/* Status */}
            <div>
              <h4 className="text-sm font-medium mb-2">Status</h4>
              <div className="flex items-center gap-2">
                {getStatusIcon(selectedAutomation.status)}
                <span className="capitalize">{selectedAutomation.status}</span>
              </div>
            </div>

            {/* Trigger */}
            <div>
              <h4 className="text-sm font-medium mb-2">Trigger</h4>
              <Card>
                <CardContent className="p-3">
                  <p className="text-sm">
                    {getTriggerLabel(selectedAutomation.trigger_type)}
                  </p>
                  {Object.keys(selectedAutomation.trigger_config).length > 0 && (
                    <pre className="text-xs bg-muted p-2 rounded mt-2 overflow-auto">
                      {JSON.stringify(selectedAutomation.trigger_config, null, 2)}
                    </pre>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Actions */}
            <div>
              <h4 className="text-sm font-medium mb-2">Actions</h4>
              <div className="space-y-2">
                {selectedAutomation.actions.map((action, index) => (
                  <Card key={index}>
                    <CardContent className="p-3">
                      <p className="text-sm font-medium">
                        {index + 1}. {getTriggerLabel(action.type)}
                      </p>
                      {Object.keys(action.config).length > 0 && (
                        <pre className="text-xs bg-muted p-2 rounded mt-2 overflow-auto">
                          {JSON.stringify(action.config, null, 2)}
                        </pre>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Stats */}
            <div>
              <h4 className="text-sm font-medium mb-2">Statistics</h4>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Total Runs</dt>
                  <dd>{selectedAutomation.run_count}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Created</dt>
                  <dd>{formatDateTime(selectedAutomation.created_at)}</dd>
                </div>
                {selectedAutomation.last_run_at && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Last Run</dt>
                    <dd>{formatDateTime(selectedAutomation.last_run_at)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* Actions */}
          <div className="p-4 border-t space-y-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => router.push(`/automations/builder/${selectedAutomation.id}`)}
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit Workflow
            </Button>

            <Button
              className="w-full"
              onClick={() => triggerMutation.mutate(selectedAutomation.id)}
              disabled={triggerMutation.isPending}
            >
              <Play className="h-4 w-4 mr-2" />
              Run Now
            </Button>

            {selectedAutomation.status === 'active' ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => pauseMutation.mutate(selectedAutomation.id)}
                disabled={pauseMutation.isPending}
              >
                <Pause className="h-4 w-4 mr-2" />
                Pause
              </Button>
            ) : (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => resumeMutation.mutate(selectedAutomation.id)}
                disabled={resumeMutation.isPending}
              >
                <Play className="h-4 w-4 mr-2" />
                Resume
              </Button>
            )}

            <Button
              variant="destructive"
              className="w-full"
              onClick={() => deleteMutation.mutate(selectedAutomation.id)}
              disabled={deleteMutation.isPending}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
