import React from 'react';
import { Bell, CheckCheck, Gift, Sparkles, UserCheck, XCircle } from 'lucide-react';
import { AppNotification } from '../types/loyalty';
import { formatDateTime } from '../utils/loyaltyLogic';
import { BottomSheet } from './BottomSheet';

interface NotificationsSheetProps {
  open: boolean;
  title?: string;
  notifications: AppNotification[];
  role: 'owner' | 'customer';
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectNotification?: (notification: AppNotification) => void;
}

function getIcon(eventType: AppNotification['eventType']) {
  switch (eventType) {
    case 'redemption:requested':
    case 'redemption:approved':
    case 'promo:reserved':
    case 'promo:redeemed':
      return Gift;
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

export function NotificationsSheet({
  open,
  title = 'Notificaciones',
  notifications,
  role,
  onClose,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsSheetProps) {
  const unreadCount = notifications.filter((n) =>
    role === 'owner' ? !n.readByOwner : !n.readByCustomer,
  ).length;

  return (
    <BottomSheet open={open} title={title} onClose={onClose}>
      <div className="space-y-3">
        {unreadCount > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold text-[#111113]"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Marcar todo leído
            </button>
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="rounded-[20px] border border-black/[0.08] bg-white px-5 py-10 text-center">
            <Bell className="mx-auto h-6 w-6 text-[#8e8e93]" aria-hidden="true" />
            <p className="mt-2.5 text-[14px] font-semibold text-[#111113]">
              Sin notificaciones por ahora
            </p>
            <p className="mt-1 text-[12.5px] text-[#5c5c61]">
              Aquí verás cada canje, entrega o movimiento de puntos al instante.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.075] overflow-hidden rounded-[20px] border border-black/[0.08] bg-white">
            {notifications.map((n) => {
              const Icon = getIcon(n.eventType);
              const isUnread = role === 'owner' ? !n.readByOwner : !n.readByCustomer;
              const delta = n.pointsDelta;
              const hasDelta = typeof delta === 'number' && delta !== 0;

              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNotification?.(n);
                      onClose();
                    }}
                    className={`surface-row flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left ${
                      isUnread ? 'bg-[var(--accent-tint-soft)]' : ''
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isUnread
                          ? 'accent-solid'
                          : 'brand-icon-box'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#111113]">
                          {isUnread && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]"
                              aria-label="Sin leer"
                            />
                          )}
                          <span>{n.title}</span>
                        </p>
                        {hasDelta && (
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                              delta > 0
                                ? 'accent-tint-pill'
                                : 'bg-black/[0.06] text-[#3a3a3c]'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta} pts
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[12.5px] leading-snug text-[#5c5c61]">
                        {n.message}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[#8e8e93] tabular-nums">
                        {formatDateTime(n.createdAt)}
                        {n.statusLabel ? ` · ${n.statusLabel}` : ''}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
