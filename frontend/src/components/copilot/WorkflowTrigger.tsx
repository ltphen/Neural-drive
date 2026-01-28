'use client';

import { useState, useEffect } from 'react';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { automationsApi, type Automation } from '@/lib/api/client';

interface WorkflowTriggerProps {
  onClose: () => void;
  onTrigger: (automation: Automation, message: string) => void;
}

export function WorkflowTrigger({ onClose, onTrigger }: WorkflowTriggerProps) {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState<string | null>(null);

  useEffect(() => {
    async function loadAutomations() {
      try {
        const data = await automationsApi.list('active');
        setAutomations(data);
      } catch (error) {
        console.error('Failed to load automations:', error);
      } finally {
        setLoading(false);
      }
    }
    loadAutomations();
  }, []);

  const handleTrigger = async (automation: Automation) => {
    setTriggering(automation.id);
    try {
      await automationsApi.trigger(automation.id);
      onTrigger(automation, `Successfully triggered workflow "${automation.name}". The workflow is now running.`);
      onClose();
    } catch (error) {
      console.error('Failed to trigger automation:', error);
      onTrigger(automation, `Failed to trigger workflow "${automation.name}": ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setTriggering(null);
    }
  };

  const getTriggerIcon = (type: string) => {
    switch (type) {
      case 'FILE_UPLOADED': return 'ph:upload';
      case 'FILE_PROCESSED': return 'ph:check-circle';
      case 'FOLDER_CHANGED': return 'ph:folder-open';
      case 'SCHEDULED': return 'ph:clock';
      case 'MANUAL': return 'ph:play';
      case 'WEBHOOK': return 'ph:webhook';
      default: return 'ph:lightning';
    }
  };

  return (
    <div className="absolute inset-0 bg-background/95 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Trigger Workflow</h2>
            <p className="text-sm text-muted-foreground">
              Run an automation workflow manually
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <Icon icon="ph:x" className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[400px] overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Icon icon="ph:spinner" className="w-6 h-6 text-muted-foreground animate-spin" />
            </div>
          ) : automations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Icon icon="ph:lightning-slash" className="w-12 h-12 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">No active automations found</p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                Create automations in the Automations page
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {automations.map((automation) => (
                <div
                  key={automation.id}
                  className="flex items-center gap-4 p-4 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/30 transition-all group"
                >
                  <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
                    <Icon icon={getTriggerIcon(automation.trigger_type)} className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {automation.name}
                    </p>
                    {automation.description && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {automation.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                        {automation.trigger_type.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {automation.run_count} runs
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleTrigger(automation)}
                    disabled={triggering === automation.id}
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    {triggering === automation.id ? (
                      <Icon icon="ph:spinner" className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Icon icon="ph:play-fill" className="w-4 h-4 mr-1" />
                        Run
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default WorkflowTrigger;
