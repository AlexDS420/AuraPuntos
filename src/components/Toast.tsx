import React from 'react';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const Icon =
    toast.tone === 'success'
      ? Check
      : toast.tone === 'error'
      ? AlertCircle
      : Info;

  const iconColor =
    toast.tone === 'error' ? 'text-red-700' : 'text-[#111113]';

  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-enter glass-regular fixed bottom-[82px] left-1/2 z-50 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-full px-4 py-3 text-[13px] font-medium text-[#111113] md:bottom-6"
    >
      <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <span className="flex-1 leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar notificación"
        className="-mr-1.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] transition-colors hover:bg-black/6 hover:text-[#111113]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
