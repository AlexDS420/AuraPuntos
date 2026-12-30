import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  dirty?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  title,
  subtitle,
  dirty = false,
  onClose,
  children,
}: BottomSheetProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dirty) {
          setConfirmDiscard(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, dirty, onClose]);

  if (!open) return null;

  const requestClose = () => {
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[3px] transition-opacity"
        onClick={requestClose}
        aria-hidden="true"
      />

      <div className="sheet-enter relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[30px] bg-white shadow-[0_-12px_42px_-12px_rgba(0,0,0,0.28)] md:max-h-[86vh] md:rounded-[28px] md:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.34)]">
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-[5px] w-10 rounded-full bg-black/15" />
        </div>

        <header className="flex items-start justify-between gap-3 border-b border-black/[0.08] px-5 pb-3.5 pt-3 md:px-6 md:pt-5">
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-semibold tracking-tight text-[#111113]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#6e6e73]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Cerrar hoja"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.06] text-[#111113] transition-colors hover:bg-black/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {confirmDiscard && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-[#f5f5f7] px-5 py-3 text-xs text-[#111113] md:px-6"
          >
            <span className="font-medium">Tienes cambios sin guardar. ¿Descartarlos?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[40px] cursor-pointer rounded-full bg-white px-3.5 font-semibold text-[#111113] ring-1 ring-black/10"
              >
                Seguir
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[40px] cursor-pointer rounded-full bg-red-700 px-3.5 font-semibold text-white"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        <div className="overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 md:px-6 md:pb-6">
          {children}
        </div>
      </div>
    </div>
  );
}
