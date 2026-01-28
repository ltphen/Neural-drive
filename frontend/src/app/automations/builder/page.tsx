'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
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
import { cn } from '@/lib/utils';

export default function WorkflowBuilderPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { validateFlow } = useFlowValidation();

  const isPanelOpen = useFlowStore((state) => state.isPanelOpen);
  const selectNode = useFlowStore((state) => state.selectNode);
  const serializeForBackend = useFlowStore((state) => state.serializeForBackend);
  const reset = useFlowStore((state) => state.reset);
  const setValidationErrors = useFlowStore.setState;

  // Reset flow state on mount for new workflow
  useEffect(() => {
    reset();
  }, [reset]);

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = serializeForBackend();
      // Transform to API format
      const apiPayload = {
        name: payload.name,
        description: payload.description,
        trigger: payload.trigger,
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
      return automationsApi.create(apiPayload);
    },
    onSuccess: (automation) => {
      toast({
        title: 'Workflow saved',
        description: `"${automation.name}" has been created successfully.`,
      });
      router.push('/automations');
    },
    onError: (error) => {
      toast({
        title: 'Error saving workflow',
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
        ) as unknown as string, // Cast to match string type expectation if not fully updated, but we updated the hook
        variant: 'destructive',
      });
    }

    return result.isValid;
  }, [validateFlow, toast, setValidationErrors]);

  const handleSave = useCallback(async () => {
    await createMutation.mutateAsync();
  }, [createMutation]);

  const handleClosePanel = useCallback(() => {
    selectNode(null);
  }, [selectNode]);

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <WorkflowToolbar
        onSave={handleSave}
        onValidate={handleValidate}
        isSaving={createMutation.isPending}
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
