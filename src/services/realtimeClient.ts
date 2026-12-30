import { useCallback, useEffect, useRef } from 'react';
import { AppNotification, LoyaltyState } from '../types/loyalty';
import { RealtimeAction } from '../utils/realtimeLogic';

export interface RealtimeDispatchResult {
  ok: boolean;
  error?: string;
  businessId?: string;
  version?: number;
  state?: LoyaltyState;
  notifications?: AppNotification[];
  payload?: Record<string, unknown>;
}

interface UseRealtimeSyncOptions {
  businessId: string;
  role: 'staff' | 'customer';
  memberId?: string;
  authToken?: string | null;
  onUnauthorized?: () => void;
  onSyncState: (state: LoyaltyState, version: number, businessId?: string) => void;
  onIncomingNotifications: (notifications: AppNotification[], originClientId?: string) => void;
}

function getOrCreateClientId(): string {
  try {
    const key = 'aurapuntos_client_id';
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `cli-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

function buildWebSocketUrl(businessId: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?businessId=${encodeURIComponent(businessId)}`;
}

export function useRealtimeSync({
  businessId,
  role,
  memberId,
  authToken,
  onUnauthorized,
  onSyncState,
  onIncomingNotifications,
}: UseRealtimeSyncOptions) {
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const wsRef = useRef<WebSocket | null>(null);
  const versionRef = useRef<number>(0);
  const activeBusinessRef = useRef<string>(businessId);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const businessIdRef = useRef(businessId);
  const roleRef = useRef(role);
  const memberIdRef = useRef(memberId);
  const authTokenRef = useRef(authToken);
  const onUnauthorizedRef = useRef(onUnauthorized);
  const onSyncStateRef = useRef(onSyncState);
  const onIncomingNotifRef = useRef(onIncomingNotifications);

  if (activeBusinessRef.current !== businessId) {
    activeBusinessRef.current = businessId;
    versionRef.current = 0;
  }

  businessIdRef.current = businessId;
  roleRef.current = role;
  memberIdRef.current = memberId;
  authTokenRef.current = authToken;
  onUnauthorizedRef.current = onUnauthorized;
  onSyncStateRef.current = onSyncState;
  onIncomingNotifRef.current = onIncomingNotifications;

  const sendPresence = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'presence:register',
          clientId: clientIdRef.current,
          businessId: businessIdRef.current,
          role: roleRef.current,
          memberId: memberIdRef.current,
          authToken: authTokenRef.current || undefined,
        }),
      );
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    versionRef.current = 0;

    const connect = () => {
      if (!mountedRef.current) return;
      try {
        const ws = new WebSocket(buildWebSocketUrl(businessIdRef.current));
        wsRef.current = ws;

        ws.addEventListener('open', () => {
          reconnectAttemptRef.current = 0;
          sendPresence();
        });

        ws.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              businessId?: string;
              version?: number;
              state?: LoyaltyState;
              notifications?: AppNotification[];
              originClientId?: string;
            };

            const msgBusinessId = msg.businessId ?? businessIdRef.current;
            if (msgBusinessId !== businessIdRef.current) {
              return;
            }

            if (msg.type === 'init' && msg.state && typeof msg.version === 'number') {
              if (msg.version >= versionRef.current) {
                versionRef.current = msg.version;
                onSyncStateRef.current(msg.state, msg.version, msgBusinessId);
              }
              return;
            }

            if (msg.type === 'event' && msg.state && typeof msg.version === 'number') {
              if (msg.version >= versionRef.current) {
                versionRef.current = msg.version;
                onSyncStateRef.current(msg.state, msg.version, msgBusinessId);
              }
              if (Array.isArray(msg.notifications) && msg.notifications.length > 0) {
                onIncomingNotifRef.current(msg.notifications, msg.originClientId);
              }
            }
          } catch {
            // Ignorar payload inválido
          }
        });

        ws.addEventListener('close', () => {
          wsRef.current = null;
          if (!mountedRef.current) return;
          const attempt = reconnectAttemptRef.current;
          reconnectAttemptRef.current = Math.min(attempt + 1, 5);
          const delayMs = Math.min(1000 * 2 ** attempt, 10000);
          reconnectTimerRef.current = window.setTimeout(connect, delayMs);
        });

        ws.addEventListener('error', () => {
          ws.close();
        });
      } catch {
        const delayMs = 3000;
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      }
    };

    connect();

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authTokenRef.current) {
      headers.Authorization = `Bearer ${authTokenRef.current}`;
    }

    fetch(`/api/state?businessId=${encodeURIComponent(businessId)}`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { businessId?: string; version?: number; state?: LoyaltyState } | null) => {
        if (!mountedRef.current || !data?.state || typeof data.version !== 'number') return;
        const respBusinessId = data.businessId ?? businessId;
        if (respBusinessId !== businessIdRef.current) return;
        if (data.version >= versionRef.current) {
          versionRef.current = data.version;
          onSyncStateRef.current(data.state, data.version, respBusinessId);
        }
      })
      .catch(() => {
        // Ignorar si no hay servidor aún
      });

    return () => {
      mountedRef.current = false;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [businessId, sendPresence]);

  useEffect(() => {
    sendPresence();
  }, [businessId, role, memberId, authToken, sendPresence]);

  const dispatchAction = useCallback(
    async (action: RealtimeAction): Promise<RealtimeDispatchResult> => {
      const eventId = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (authTokenRef.current) {
          headers.Authorization = `Bearer ${authTokenRef.current}`;
        }
        const res = await fetch('/api/action', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            businessId: businessIdRef.current,
            action,
            eventId,
            originClientId: clientIdRef.current,
          }),
        });
        if (res.status === 401) {
          onUnauthorizedRef.current?.();
        }
        const data = (await res.json()) as RealtimeDispatchResult;
        if (
          data.state &&
          typeof data.version === 'number' &&
          (!data.businessId || data.businessId === businessIdRef.current) &&
          data.version >= versionRef.current
        ) {
          versionRef.current = data.version;
          onSyncStateRef.current(data.state, data.version, data.businessId ?? businessIdRef.current);
        }
        return data;
      } catch {
        return {
          ok: false,
          error: 'No se pudo sincronizar con el servidor en tiempo real.',
        };
      }
    },
    [],
  );

  return {
    clientId: clientIdRef.current,
    dispatchAction,
  };
}
