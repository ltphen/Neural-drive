'use client';

import { useEffect, useState } from 'react';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: React.ReactNode;
  duration?: number;
}

interface ToastProps {
  toast: Toast;
  onDismiss: (id: string) => void;
}

const icons: Record<ToastType, typeof CheckCircle> = {
  success: CheckCircle,
  error: AlertCircle,
  info: Info,
  warning: AlertTriangle,
};

const styles: Record<ToastType, string> = {
  success: 'bg-green-50 border-green-200 text-green-900 dark:bg-green-950 dark:border-green-800 dark:text-green-100',
  error: 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950 dark:border-red-800 dark:text-red-100',
  info: 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950 dark:border-blue-800 dark:text-blue-100',
  warning: 'bg-yellow-50 border-yellow-200 text-yellow-900 dark:bg-yellow-950 dark:border-yellow-800 dark:text-yellow-100',
};

const iconStyles: Record<ToastType, string> = {
  success: 'text-green-500',
  error: 'text-red-500',
  info: 'text-blue-500',
  warning: 'text-yellow-500',
};

function ToastItem({ toast, onDismiss }: ToastProps) {
  const Icon = icons[toast.type];

  useEffect(() => {
    if (toast.duration !== 0) {
      const timer = setTimeout(() => {
        onDismiss(toast.id);
      }, toast.duration || 5000);
      return () => clearTimeout(timer);
    }
  }, [toast, onDismiss]);

  return (
    <div
      className={cn(
        'flex items-start gap-3 p-4 rounded-lg border shadow-lg animate-slide-up',
        'min-w-[300px] max-w-[400px]',
        styles[toast.type]
      )}
    >
      <Icon className={cn('h-5 w-5 flex-shrink-0', iconStyles[toast.type])} />
      <div className="flex-1 min-w-0">
        <p className="font-medium">{toast.title}</p>
        {toast.message && (
          <div className="text-sm opacity-80 mt-1">{toast.message}</div>
        )}
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

// Toast store for global state management
let toastListeners: ((toasts: Toast[]) => void)[] = [];
let toasts: Toast[] = [];

function notifyListeners() {
  toastListeners.forEach((listener) => listener([...toasts]));
}

export const toast = {
  success: (title: string, message?: React.ReactNode, duration?: number) => {
    const newToast: Toast = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'success',
      title,
      message,
      duration,
    };
    toasts = [...toasts, newToast];
    notifyListeners();
  },
  error: (title: string, message?: React.ReactNode, duration?: number) => {
    const newToast: Toast = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'error',
      title,
      message,
      duration,
    };
    toasts = [...toasts, newToast];
    notifyListeners();
  },
  info: (title: string, message?: React.ReactNode, duration?: number) => {
    const newToast: Toast = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'info',
      title,
      message,
      duration,
    };
    toasts = [...toasts, newToast];
    notifyListeners();
  },
  warning: (title: string, message?: React.ReactNode, duration?: number) => {
    const newToast: Toast = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'warning',
      title,
      message,
      duration,
    };
    toasts = [...toasts, newToast];
    notifyListeners();
  },
  dismiss: (id: string) => {
    toasts = toasts.filter((t) => t.id !== id);
    notifyListeners();
  },
};

export function useToast() {
  return {
    toast: ({
      title,
      description,
      variant = 'default',
      duration,
    }: {
      title: string;
      description?: React.ReactNode;
      variant?: 'default' | 'destructive';
      duration?: number;
    }) => {
      if (variant === 'destructive') {
        toast.error(title, description, duration);
      } else {
        toast.success(title, description, duration);
      }
    },
    dismiss: (id: string) => toast.dismiss(id),
  };
}

export function useToasts() {
  const [localToasts, setLocalToasts] = useState<Toast[]>(toasts);

  useEffect(() => {
    toastListeners.push(setLocalToasts);
    return () => {
      toastListeners = toastListeners.filter((l) => l !== setLocalToasts);
    };
  }, []);

  return {
    toasts: localToasts,
    dismiss: toast.dismiss,
  };
}
