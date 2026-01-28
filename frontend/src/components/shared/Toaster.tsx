'use client';

import { ToastContainer, useToasts } from '@/components/ui/Toast';

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return <ToastContainer toasts={toasts} onDismiss={dismiss} />;
}
