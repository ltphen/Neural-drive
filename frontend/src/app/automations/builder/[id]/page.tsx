'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FlowCanvas,
  NodePalette,
  ConfigPanel,
  WorkflowToolbar,
} from '@/components/workflow';
import { useFlowStore } from '@/stores/flowStore';
import { useFlowValidation } from '@/hooks/useFlowValidation';
import { automationsApi } from '@/lib/api/client';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/utils';
import type { BackendAutomation } from '@/types/flow';

export default function EditWorkflowPage() {
  const router = useRouter();
  const params = useParams();
  const automationId = params.id as string;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { validateFlow } = useFlowValidation();

  const isPanelOpen = useFlowStore((state) => state.isPanelOpen);
  const selectNode = useFlowStore((state) => state.selectNode);
  const serializeForBackend = useFlowStore((state) => state.serializeForBackend);
  const loadFromBackend = useFlowStore((state) => state.loadFromBackend);
  const setValidationErrors = useFlowStore.setState;

  // Fetch automation
  const { data: automation, isLoading, error } = useQuery({
    queryKey: ['automation', automationId],
    queryFn: () => automationsApi.get(automationId),
    enabled: !!automationId,
  });

  // Load automation into flow store
  useEffect(() => {
    if (automation) {
      // Cast to BackendAutomation type with flow_definition
      const backendAutomation = automation as BackendAutomation;
      loadFromBackend(backendAutomation, backendAutomation.flow_definition);
    }
  }, [automation, loadFromBackend]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async () => {
      const payload = serializeForBackend();
      const apiPayload = {
        name: payload.name,
        description: payload.description,
        trigger_config: payload.trigger.config,
        actions: payload.actions.map((a) => ({
          type: a.type,
          config: {
            ...a.config,
            node_id: a.node_id,
            dependencies: a.dependencies,
            condition: a.condition,
          },
        })),
        flow_definition: payload.flow_definition,
      };
      return automationsApi.update(automationId, apiPayload);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
      queryClient.invalidateQueries({ queryKey: ['automation', automationId] });
      toast({
        title: 'Workflow updated',
        description: `"${updated.name}" has been saved.`,
      });
      // Reset dirty state
      useFlowStore.setState({ isDirty: false });
    },
    onError: (error) => {
      toast({
        title: 'Error updating workflow',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    },
  });

  const handleValidate = useCallback(() => {
    const result = validateFlow();
    setValidationErrors({ validationErrors: result.errors.map((e) => e.message) });

    if (!result.isValid) {
      toast({
        title: 'Validation failed',
        description: (
          <ul className="list-disc pl-4 space-y-1">
            {result.errors.map((e, index) => (
              <li key={index} className="text-sm">
                {e.message}
              </li>
            ))}
          </ul>
        ) as unknown as string,
        variant: 'destructive',
      });
    }

    return result.isValid;
  }, [validateFlow, toast, setValidationErrors]);

  const handleSave = useCallback(async () => {
    await updateMutation.mutateAsync();
  }, [updateMutation]);

  const handleClosePanel = useCallback(() => {
    selectNode(null);
  }, [selectNode]);

  // Loading state
  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4">
        <p className="text-destructive">Failed to load workflow</p>
        <button
          onClick={() => router.push('/automations')}
          className="text-primary hover:underline"
        >
          Back to Automations
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <WorkflowToolbar
        onSave={handleSave}
        onValidate={handleValidate}
        isSaving={updateMutation.isPending}
      />

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Node Palette (Left Sidebar) */}
        <div className="w-64 border-r bg-card flex-shrink-0">
          <NodePalette />
        </div>

        {/* Flow Canvas */}
        <div className="flex-1 relative">
          <FlowCanvas />
        </div>

        {/* Config Panel (Right Sidebar) */}
        <div
          className={cn(
            'border-l bg-card flex-shrink-0 transition-all duration-200',
            isPanelOpen ? 'w-80' : 'w-0 overflow-hidden'
          )}
        >
          {isPanelOpen && <ConfigPanel onClose={handleClosePanel} />}
        </div>
      </div>
    </div>
  );
}
