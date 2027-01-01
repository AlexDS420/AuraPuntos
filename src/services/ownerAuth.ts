import { BusinessType, LoyaltyState } from '../types/loyalty';

export interface OwnerAuthStatus {
  configured: boolean;
  authenticated: boolean;
  requireEmail: boolean;
  emailHint?: string;
  envManaged: boolean;
  canRegisterNew?: boolean;
  businessId?: string;
  owner?: {
    email: string;
    name: string;
    role?: string;
    businessId: string;
  };
}

export interface OwnerAuthResponse {
  ok: boolean;
  needsRegistration?: boolean;
  googleProfile?: {
    email: string;
    name: string;
    photoURL?: string;
  };
  token?: string;
  businessId?: string;
  owner?: {
    email: string;
    name: string;
    role?: string;
    businessId?: string;
  };
  version?: number;
  state?: LoyaltyState;
  error?: string;
}

export interface RegisterOwnerBusinessPayload {
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  email: string;
  password: string;
  confirmPassword: string;
  businessType: BusinessType;
  customBusinessType?: string;
  accentColor?: string;
  logoUrl?: string;
  qrBaseUrl?: string;
}

export interface RegisterOwnerGooglePayload {
  accessToken: string;
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  businessType: BusinessType;
  customBusinessType?: string;
  accentColor?: string;
  logoUrl?: string;
  qrBaseUrl?: string;
}

export interface CustomerGoogleAuthResponse {
  ok: boolean;
  token?: string;
  isNew?: boolean;
  cardCode?: string;
  memberId?: string;
  memberName?: string;
  state?: LoyaltyState;
  version?: number;
  error?: string;
}

interface CustomerPasswordAuthResponse extends CustomerGoogleAuthResponse {
  notFound?: boolean;
  needsPassword?: boolean;
}

export async function loginCustomer(
  businessId: string,
  phone: string,
  password: string,
): Promise<CustomerPasswordAuthResponse> {
  try {
    const res = await fetch('/api/customer/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId, phone, password }),
    });
    return (await res.json()) as CustomerPasswordAuthResponse;
  } catch {
    return { ok: false, error: 'No se pudo iniciar sesión. Intenta nuevamente.' };
  }
}

export async function fetchOwnerStatus(
  token?: string | null,
  businessId?: string,
): Promise<OwnerAuthStatus> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const qs = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
  const res = await fetch(`/api/owner/status${qs}`, { headers });
  if (!res.ok) {
    throw new Error('No se pudo verificar el estado de acceso.');
  }
  return (await res.json()) as OwnerAuthStatus;
}

export async function registerOwnerBusiness(
  input: RegisterOwnerBusinessPayload,
): Promise<OwnerAuthResponse> {
  try {
    const res = await fetch('/api/owner/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return (await res.json()) as OwnerAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function loginOwnerWithGoogle(
  accessToken: string,
): Promise<OwnerAuthResponse> {
  try {
    const res = await fetch('/api/owner/google-login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    });
    return (await res.json()) as OwnerAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function registerOwnerBusinessWithGoogle(
  input: RegisterOwnerGooglePayload,
): Promise<OwnerAuthResponse> {
  try {
    const { accessToken, ...body } = input;
    const res = await fetch('/api/owner/google-register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });
    return (await res.json()) as OwnerAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function authCustomerWithGoogle(input: {
  accessToken: string;
  businessId?: string;
}): Promise<CustomerGoogleAuthResponse> {
  try {
    const res = await fetch('/api/customer/google-auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.accessToken}`,
      },
      body: JSON.stringify({ businessId: input.businessId }),
    });
    return (await res.json()) as CustomerGoogleAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function setupOwnerAccount(input: {
  email: string;
  password: string;
  confirmPassword: string;
  businessType: BusinessType;
  customBusinessType?: string;
}): Promise<OwnerAuthResponse> {
  try {
    const res = await fetch('/api/owner/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return (await res.json()) as OwnerAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function loginOwner(input: {
  email?: string;
  password: string;
}): Promise<OwnerAuthResponse> {
  try {
    const res = await fetch('/api/owner/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return (await res.json()) as OwnerAuthResponse;
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intenta nuevamente.',
    };
  }
}

export async function changeOwnerPassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/owner/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const body = await res.json() as { ok?: boolean; error?: string };
    return res.ok && body.ok ? { ok: true } : { ok: false, error: body.error ?? 'No se pudo cambiar la contraseña.' };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor. Intenta nuevamente.' };
  }
}

export async function changeCustomerPassword(
  token: string,
  businessId: string,
  currentPassword: string,
  newPasswordHash: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/customer/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ businessId, currentPassword, newPasswordHash }),
    });
    const body = await res.json() as { ok?: boolean; error?: string };
    return res.ok && body.ok ? { ok: true } : { ok: false, error: body.error ?? 'No se pudo cambiar la contraseña.' };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor. Intenta nuevamente.' };
  }
}

export async function logoutOwner(token?: string | null): Promise<boolean> {
  if (!token) return true;
  try {
    const response = await fetch('/api/owner/logout', {
      keepalive: true,
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.ok;
  } catch {
    return false;
  }
}
