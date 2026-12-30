import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Gift,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AppNotification } from '../types/loyalty';

interface RealtimePopupProps {
  popups: AppNotification[];
  onDismiss: (id: string) => void;
  onAction?: (notification: AppNotification) => void;
  actionLabelFor?: (notification: AppNotification) => string | null;
}

function getNotificationIcon(eventType: AppNotification['eventType']) {
  switch (eventType) {
    case 'redemption:requested':
      return Gift;
    case 'redemption:approved':
    case 'promo:redeemed':
      return CheckCircle2;
    case 'redemption:rejected':
    case 'transaction:reversed':
      return XCircle;
    case 'points:awarded':
    case 'points:adjusted':
      return Sparkles;
    case 'checkin:updated':
    case 'member:registered':
      return UserCheck;
    default:
      return Bell;
  }
}

function PopupCard({
  notification,
  onDismiss,
  onAction,
  actionLabel,
}: {
  notification: AppNotification;
  onDismiss: (id: string) => void;
  onAction?: (notification: AppNotification) => void;
  actionLabel: string | null;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(notification.id), 7200);
    return () => window.clearTimeout(timer);
  }, [paused, notification.id, onDismiss]);

  const Icon = getNotificationIcon(notification.eventType);
  const delta = notification.pointsDelta;
  const hasDelta = typeof delta === 'number' && delta !== 0;

  return (
    <div
      role="alert"
      aria-live="assertive"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="popup-enter brand-fill pointer-events-auto relative overflow-hidden rounded-[22px] p-4"
      style={{
        border: '1px solid var(--brand-fill-edge)',
        boxShadow: '0 18px 40px -14px rgba(0,0,0,0.38), 0 0 0 1px var(--accent-glow-28)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-35"
        style={{
          background:
            'linear-gradient(0deg, var(--brand-glow-after-main) 0%, transparent 100%)',
        }}
      />

      <div className="relative flex items-start gap-3">
        <span
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
          style={{
            backgroundColor: 'var(--brand-fill-tile)',
            borderColor: 'var(--brand-fill-tile-border)',
            color: 'var(--brand-fill-ink)',
          }}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <p
                className="text-[14px] font-bold leading-tight tracking-[-0.01em]"
                style={{ color: 'var(--brand-fill-ink)' }}
              >
                {notification.title}
              </p>
              {hasDelta && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                    delta > 0 ? 'border' : 'opacity-90'
                  }`}
                  style={{
                    backgroundColor: 'var(--brand-fill-tile)',
                    borderColor: 'var(--brand-fill-tile-border)',
                    color: 'var(--brand-fill-ink)',
                  }}
                >
                  {delta > 0 ? `+${delta}` : delta} pts
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismiss(notification.id)}
              aria-label="Cerrar aviso"
              className="-mr-1.5 -mt-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity hover:opacity-100 opacity-75"
              style={{ color: 'var(--brand-fill-ink)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p
            className="mt-1 text-[12.5px] leading-snug"
            style={{ color: 'var(--brand-fill-ink-muted)' }}
          >
            {notification.message}
          </p>

          {actionLabel && onAction && (
            <button
              type="button"
              onClick={() => {
                onAction(notification);
                onDismiss(notification.id);
              }}
              className="brand-header-ctrl mt-2.5 inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors"
            >
              {actionLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function RealtimePopupStack({
  popups,
  onDismiss,
  onAction,
  actionLabelFor,
}: RealtimePopupProps) {
  if (popups.length === 0) return null;

  return (
    <aside
      aria-label="Notificaciones en tiempo real"
      className="no-print pointer-events-none fixed inset-x-3 top-[66px] z-50 flex flex-col gap-2.5 sm:left-auto sm:right-6 sm:top-[84px] sm:w-[368px]"
    >
      {popups.slice(0, 3).map((notification) => (
        <PopupCard
          key={notification.id}
          notification={notification}
          onDismiss={onDismiss}
          onAction={onAction}
          actionLabel={actionLabelFor ? actionLabelFor(notification) : null}
        />
      ))}
    </aside>
  );
}
