import { INITIAL_STATE } from '../data/seed';
import { LoyaltyState } from '../types/loyalty';

const STORAGE_PREFIX = 'aurapuntos_state_v2';

function getStorageKey(businessId = 'default'): string {
  return businessId === 'default' ? STORAGE_PREFIX : `${STORAGE_PREFIX}:${businessId}`;
}

// El token de sesion PHP vive solo en memoria JS (nunca en localStorage)
let inMemoryPhpToken: string | null = null;

export function setPhpSessionToken(token: string | null): void {
  inMemoryPhpToken = token;
}

export function getPhpSessionToken(): string | null {
  return inMemoryPhpToken;
}

export function loadLocalState(businessId = 'default'): LoyaltyState {
  try {
    const raw = window.localStorage.getItem(getStorageKey(businessId));
    if (!raw) {
      return INITIAL_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<LoyaltyState>;
    if (!parsed || !parsed.config || !Array.isArray(parsed.members)) {
      return INITIAL_STATE;
    }
    return {
      ...INITIAL_STATE,
      ...parsed,
      config: {
        ...INITIAL_STATE.config,
        ...parsed.config,
        businessId: parsed.config.businessId ?? businessId,
      },
      rewards: Array.isArray(parsed.rewards) ? parsed.rewards : INITIAL_STATE.rewards,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : INITIAL_STATE.transactions,
      redemptions: Array.isArray(parsed.redemptions)
        ? parsed.redemptions
        : INITIAL_STATE.redemptions,
      monthlyHistory: Array.isArray(parsed.monthlyHistory)
        ? parsed.monthlyHistory
        : INITIAL_STATE.monthlyHistory,
      branches: Array.isArray(parsed.branches) && parsed.branches.length > 0
        ? parsed.branches
        : INITIAL_STATE.branches,
      registers: Array.isArray(parsed.registers) && parsed.registers.length > 0
        ? parsed.registers
        : INITIAL_STATE.registers,
      staffMembers: Array.isArray(parsed.staffMembers) && parsed.staffMembers.length > 0
        ? parsed.staffMembers
        : INITIAL_STATE.staffMembers,
      promotions: Array.isArray(parsed.promotions)
        ? parsed.promotions
        : INITIAL_STATE.promotions,
      promoReservations: Array.isArray(parsed.promoReservations)
        ? parsed.promoReservations
        : INITIAL_STATE.promoReservations,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : [],
      activeRegisterId: parsed.activeRegisterId ?? INITIAL_STATE.activeRegisterId,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveLocalState(state: LoyaltyState, businessId?: string): void {
  try {
    const targetId = businessId ?? state.config.businessId ?? 'default';
    window.localStorage.setItem(getStorageKey(targetId), JSON.stringify(state));
  } catch {
    // Ignorar errores de cuota en navegadores restringidos
  }
}

export function clearLocalState(businessId = 'default'): LoyaltyState {
  try {
    window.localStorage.removeItem(getStorageKey(businessId));
  } catch {
    // Ignorar errores de almacenamiento
  }
  return INITIAL_STATE;
}

function buildApiEndpoint(apiUrl: string, action: string): string {
  const clean = apiUrl.trim();
  const sep = clean.includes('?') ? '&' : '?';
  return `${clean}${sep}action=${encodeURIComponent(action)}`;
}

export async function testPhpEndpoint(apiUrl: string): Promise<{
  ok: boolean;
  needsSetup?: boolean;
  message: string;
}> {
  if (!apiUrl.trim()) {
    return { ok: false, message: 'Escribe la URL del archivo api.php.' };
  }
  try {
    const res = await fetch(buildApiEndpoint(apiUrl, 'ping'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, message: `El servidor respondió con estado ${res.status}.` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      phpVersion?: string;
      storageReady?: boolean;
      needsSetup?: boolean;
    };
    if (!data.ok) {
      return { ok: false, message: 'La respuesta del script PHP no es válida.' };
    }
    return {
      ok: true,
      needsSetup: Boolean(data.needsSetup),
      message: `Conectado a PHP ${data.phpVersion ?? ''}. Escritura: ${
        data.storageReady ? 'lista' : 'revisar permisos'
      }. ${data.needsSetup ? 'Falta definir el PIN inicial.' : 'PIN administrador configurado.'}`,
    };
  } catch {
    return {
      ok: false,
      message: 'No se encontró api.php en esta ruta. En vista previa local usa el modo LocalStorage.',
    };
  }
}

export async function setupOrLoginPhp(
  apiUrl: string,
  pin: string,
  mode: 'setup_admin' | 'login',
): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(buildApiEndpoint(apiUrl, mode), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
    if (!res.ok || !data.ok || !data.token) {
      return { ok: false, message: data.error ?? 'No se pudo iniciar sesión en PHP.' };
    }
    setPhpSessionToken(data.token);
    return {
      ok: true,
      message:
        mode === 'setup_admin'
          ? 'PIN administrador configurado y sesión iniciada.'
          : 'Sesión PHP autenticada correctamente.',
    };
  } catch {
    return { ok: false, message: 'Error de red al conectar con api.php.' };
  }
}

export async function syncStateToPhp(
  apiUrl: string,
  state: LoyaltyState,
): Promise<{ ok: boolean; message: string }> {
  if (!inMemoryPhpToken) {
    return {
      ok: false,
      message: 'Primero autentica tu PIN en esta misma sección para sincronizar.',
    };
  }
  try {
    const res = await fetch(buildApiEndpoint(apiUrl, 'import_state'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryPhpToken}`,
      },
      body: JSON.stringify({ state }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, message: data.error ?? `Error (${res.status}) al sincronizar.` };
    }
    return { ok: true, message: 'Base de datos sincronizada correctamente con tu hosting PHP.' };
  } catch {
    return {
      ok: false,
      message: 'No fue posible conectar con api.php. Los cambios siguen guardados en local.',
    };
  }
}
