'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  Play,
  CheckCircle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useFlowStore } from '@/stores/flowStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

import { cn } from '@/lib/utils';

interface WorkflowToolbarProps {
  onSave: () => Promise<void>;
  onValidate: () => boolean;
  isSaving?: boolean;
  className?: string;
}

export function WorkflowToolbar({
  onSave,
  onValidate,
  isSaving = false,
  className,
}: WorkflowToolbarProps) {
  const router = useRouter();
  const name = useFlowStore((state) => state.name);
  const setName = useFlowStore((state) => state.setName);
  const isDirty = useFlowStore((state) => state.isDirty);
  const validationErrors = useFlowStore((state) => state.validationErrors);

  const [isEditing, setIsEditing] = useState(false);
  const [localName, setLocalName] = useState(name);
  const [validationStatus, setValidationStatus] = useState<
    'idle' | 'valid' | 'invalid'
  >('idle');

  const handleBack = () => {
    if (isDirty) {
      if (
        window.confirm(
          'You have unsaved changes. Are you sure you want to leave?'
        )
      ) {
        router.push('/automations');
      }
    } else {
      router.push('/automations');
    }
  };

  const handleNameSubmit = () => {
    setName(localName);
    setIsEditing(false);
  };

  const handleNameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleNameSubmit();
    } else if (e.key === 'Escape') {
      setLocalName(name);
      setIsEditing(false);
    }
  };

  const handleValidate = () => {
    const isValid = onValidate();
    setValidationStatus(isValid ? 'valid' : 'invalid');
    // Reset status after 3 seconds
    setTimeout(() => setValidationStatus('idle'), 3000);
  };

  const handleSave = async () => {
    const isValid = onValidate();
    if (!isValid) {
      setValidationStatus('invalid');
      return;
    }
    await onSave();
  };

  return (
    <div
      className={cn(
        'flex items-center justify-between px-4 py-2 border-b bg-card',
        className
      )}
    >
      {/* Left Section */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon-sm" onClick={handleBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>

        {/* Workflow Name */}
        {isEditing ? (
          <Input
            value={localName}
            onChange={(e) => setLocalName(e.target.value)}
            onBlur={handleNameSubmit}
            onKeyDown={handleNameKeyDown}
            autoFocus
            className="h-8 w-64 text-sm font-medium"
          />
        ) : (
          <button
            onClick={() => {
              setLocalName(name);
              setIsEditing(true);
            }}
            className="text-lg font-semibold hover:bg-muted px-2 py-1 rounded transition-colors"
          >
            {name}
          </button>
        )}

        {/* Dirty Indicator */}
        {isDirty && (
          <span className="text-xs text-muted-foreground">(unsaved changes)</span>
        )}
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-2">
        {/* Validation Status */}
        {validationStatus === 'valid' && (
          <div className="flex items-center gap-1 text-green-600 text-sm">
            <CheckCircle className="h-4 w-4" />
            <span>Valid</span>
          </div>
        )}
        {validationStatus === 'invalid' && (
          <div className="relative group">
            <div className="flex items-center gap-1 text-red-600 text-sm cursor-help">
              <AlertCircle className="h-4 w-4" />
              <span>{validationErrors.length} error(s)</span>
            </div>
            {/* Tooltip */}
            <div className="hidden group-hover:block absolute top-full right-0 mt-2 w-64 bg-slate-900 text-slate-50 text-xs p-3 rounded-md shadow-xl z-50 whitespace-normal animate-in fade-in zoom-in-95 duration-200">
              <div className="mb-1 font-semibold text-slate-200 pb-1 border-b border-slate-700">
                Validation Errors
              </div>
              <ul className="list-disc pl-4 space-y-1 mt-1">
                {validationErrors.map((error, index) => (
                  <li key={index}>
                    {error}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Validate Button */}
        <Button variant="outline" size="sm" onClick={handleValidate}>
          <CheckCircle className="h-4 w-4 mr-1" />
          Validate
        </Button>

        {/* Save Button */}
        <Button size="sm" onClick={handleSave} disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4 mr-1" />
              Save Workflow
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

export default WorkflowToolbar;
