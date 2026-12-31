import { isValidHexColor, normalizeAccentColor } from './paletteLogic.ts';
import type { RealtimeAction } from './realtimeLogic.ts';

export const DEFAULT_BUSINESS_ID = 'default';
const MAX_LOGO_DATA_URL_CHARS = 480_000;
const MAX_AVATAR_URL_CHARS = 2048;
const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

const CUSTOMER_PUBLIC_ACTIONS = new Set<RealtimeAction['type']>([
  'toggleCheckIn',
  'registerMember',
  'requestReward',
  'reservePromotion',
]);

export function isActionAllowedWithoutOwner(action: RealtimeAction): boolean {
  if (CUSTOMER_PUBLIC_ACTIONS.has(action.type)) {
    return true;
  }
  if (action.type === 'updateMember') {
    return action.source === 'customer';
  }
  if (action.type === 'markNotificationsRead') {
    return action.role === 'customer';
  }
  return false;
}

export function sanitizeBusinessId(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!isValidBusinessId(cleaned)) {
    return DEFAULT_BUSINESS_ID;
  }
  return cleaned;
}

export function isValidBusinessId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/i.test(raw.trim());
}

export function createBusinessSlug(businessName: string): string {
  const ascii = businessName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22);
  return ascii || 'local';
}

export function validateLogoDataUrl(raw?: string): {
  ok: boolean;
  value?: string;
  error?: string;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  if (trimmed.length > MAX_LOGO_DATA_URL_CHARS) {
    return {
      ok: false,
      error: 'El logo es demasiado pesado. Sube una imagen más ligera (JPG, PNG o WebP).',
    };
  }
  if (!SAFE_RASTER_DATA_URL_RE.test(trimmed)) {
    return {
      ok: false,
      error: 'Formato de logo no permitido. Usa únicamente imagen PNG, JPG o WebP.',
    };
  }
  return { ok: true, value: trimmed };
}

export function validateAvatarUrl(raw?: string | null): {
  ok: boolean;
  value?: string;
  error?: string;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  if (trimmed.startsWith('data:')) {
    const check = validateLogoDataUrl(trimmed);
    if (!check.ok) {
      return {
        ok: false,
        error: 'Formato de foto no permitido. Sube una imagen PNG, JPG o WebP.',
      };
    }
    return check;
  }
  if (trimmed.length > MAX_AVATAR_URL_CHARS) {
    return { ok: false, error: 'El enlace de la foto es demasiado largo.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'La foto de perfil debe usar una conexión segura (HTTPS).' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'El enlace de la foto de perfil no es válido.' };
  }
}

export function normalizeOwnerEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidOwnerEmail(raw: string): boolean {
  const email = normalizeOwnerEmail(raw);
  if (!email) return true; // Optional when server only configures password
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function validateOwnerSetupInput(input: {
  email?: string;
  password: string;
  confirmPassword: string;
  businessType?: string;
  customBusinessType?: string;
  allowedBusinessTypes?: string[];
}): {
  ok: boolean;
  error?: string;
  email: string;
  businessType?: string;
  customBusinessType?: string;
} {
  const email = normalizeOwnerEmail(input.email ?? '');
  if (!email) {
    return {
      ok: false,
      error: 'Ingresa el correo del dueño.',
      email,
    };
  }
  if (!isValidOwnerEmail(email)) {
    return {
      ok: false,
      error: 'Ingresa un correo válido.',
      email,
    };
  }
  if (input.password.length < 8) {
    return {
      ok: false,
      error: 'La contraseña debe tener al menos 8 caracteres.',
      email,
    };
  }
  if (input.password !== input.confirmPassword) {
    return {
      ok: false,
      error: 'Las contraseñas no coinciden.',
      email,
    };
  }

  const businessType = (input.businessType ?? '').trim();
  const customBusinessType = (input.customBusinessType ?? '').trim().slice(0, 60);
  if (input.allowedBusinessTypes) {
    if (!businessType || !input.allowedBusinessTypes.includes(businessType)) {
      return {
        ok: false,
        error: 'Selecciona el giro de tu negocio.',
        email,
      };
    }
    if (businessType === 'Otro tipo de negocio' && customBusinessType.length < 2) {
      return {
        ok: false,
        error: 'Especifica el giro de tu negocio.',
        email,
      };
    }
  }

  return {
    ok: true,
    email,
    businessType: businessType || undefined,
    customBusinessType:
      businessType === 'Otro tipo de negocio' && customBusinessType
        ? customBusinessType
        : undefined,
  };
}

export function validateOwnerRegisterStep1(input: {
  businessType: string;
  customBusinessType?: string;
  allowedBusinessTypes: string[];
}): {
  ok: boolean;
  error?: string;
  businessType?: string;
  customBusinessType?: string;
} {
  const businessType = (input.businessType ?? '').trim();
  const customBusinessType = (input.customBusinessType ?? '').trim().slice(0, 60);
  if (!businessType || !input.allowedBusinessTypes.includes(businessType)) {
    return { ok: false, error: 'Selecciona el tipo de tu negocio para continuar.' };
  }
  if (businessType === 'Otro tipo de negocio' && customBusinessType.length < 2) {
    return { ok: false, error: 'Especifica el giro de tu negocio para continuar.' };
  }
  return {
    ok: true,
    businessType,
    customBusinessType:
      businessType === 'Otro tipo de negocio' && customBusinessType
        ? customBusinessType
        : undefined,
  };
}

export function validateOwnerRegisterStep2(input: {
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  accentColor?: string;
  logoUrl?: string;
}): {
  ok: boolean;
  error?: string;
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  accentColor: string;
  logoUrl?: string;
} {
  const businessName = (input.businessName ?? '').trim().slice(0, 60);
  const ownerName = (input.ownerName ?? '').trim().slice(0, 60);
  const ownerRole = (input.ownerRole ?? '').trim().slice(0, 40) || undefined;
  const accentColor =
    input.accentColor && isValidHexColor(input.accentColor)
      ? normalizeAccentColor(input.accentColor)
      : normalizeAccentColor();

  if (businessName.length < 2) {
    return {
      ok: false,
      error: 'Escribe el nombre de tu local (mínimo 2 letras).',
      businessName,
      ownerName,
      ownerRole,
      accentColor,
    };
  }
  if (ownerName.length < 2) {
    return {
      ok: false,
      error: 'Escribe tu nombre para el perfil de dueño.',
      businessName,
      ownerName,
      ownerRole,
      accentColor,
    };
  }

  const logoCheck = validateLogoDataUrl(input.logoUrl);
  if (!logoCheck.ok) {
    return {
      ok: false,
      error: logoCheck.error,
      businessName,
      ownerName,
      ownerRole,
      accentColor,
    };
  }

  return {
    ok: true,
    businessName,
    ownerName,
    ownerRole,
    accentColor,
    logoUrl: logoCheck.value,
  };
}

export function validateOwnerRegisterInput(input: {
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  email: string;
  password: string;
  confirmPassword: string;
  businessType: string;
  customBusinessType?: string;
  accentColor?: string;
  logoUrl?: string;
  googleAuthenticated?: boolean;
  allowedBusinessTypes: string[];
}): {
  ok: boolean;
  error?: string;
  businessName: string;
  ownerName: string;
  ownerRole?: string;
  email: string;
  businessType?: string;
  customBusinessType?: string;
  accentColor: string;
  logoUrl?: string;
} {
  const email = normalizeOwnerEmail(input.email ?? '');
  const step1 = validateOwnerRegisterStep1({
    businessType: input.businessType,
    customBusinessType: input.customBusinessType,
    allowedBusinessTypes: input.allowedBusinessTypes,
  });
  const step2 = validateOwnerRegisterStep2({
    businessName: input.businessName,
    ownerName: input.ownerName,
    ownerRole: input.ownerRole,
    accentColor: input.accentColor,
    logoUrl: input.logoUrl,
  });
  if (!step2.ok) {
    return {
      ok: false,
      error: step2.error,
      businessName: step2.businessName,
      ownerName: step2.ownerName,
      ownerRole: step2.ownerRole,
      email,
      accentColor: step2.accentColor,
    };
  }
  if (!step1.ok || !step1.businessType) {
    return {
      ok: false,
      error: step1.error,
      businessName: step2.businessName,
      ownerName: step2.ownerName,
      ownerRole: step2.ownerRole,
      email,
      accentColor: step2.accentColor,
      logoUrl: step2.logoUrl,
    };
  }

  if (input.googleAuthenticated) {
    if (!email || !isValidOwnerEmail(email)) {
      return {
        ok: false,
        error: 'Conecta una cuenta de Gmail válida.',
        businessName: step2.businessName,
        ownerName: step2.ownerName,
        ownerRole: step2.ownerRole,
        email,
        accentColor: step2.accentColor,
        logoUrl: step2.logoUrl,
      };
    }
    return {
      ok: true,
      businessName: step2.businessName,
      ownerName: step2.ownerName,
      ownerRole: step2.ownerRole,
      email,
      businessType: step1.businessType,
      customBusinessType: step1.customBusinessType,
      accentColor: step2.accentColor,
      logoUrl: step2.logoUrl,
    };
  }

  const baseCheck = validateOwnerSetupInput({
    email: input.email,
    password: input.password,
    confirmPassword: input.confirmPassword,
    businessType: input.businessType,
    customBusinessType: input.customBusinessType,
    allowedBusinessTypes: input.allowedBusinessTypes,
  });
  if (!baseCheck.ok) {
    return {
      ok: false,
      error: baseCheck.error,
      businessName: step2.businessName,
      ownerName: step2.ownerName,
      ownerRole: step2.ownerRole,
      email: baseCheck.email,
      accentColor: step2.accentColor,
      logoUrl: step2.logoUrl,
    };
  }

  return {
    ok: true,
    businessName: step2.businessName,
    ownerName: step2.ownerName,
    ownerRole: step2.ownerRole,
    email: baseCheck.email,
    businessType: baseCheck.businessType,
    customBusinessType: baseCheck.customBusinessType,
    accentColor: step2.accentColor,
    logoUrl: step2.logoUrl,
  };
}

export function validateOwnerLoginInput(input: {
  email?: string;
  password: string;
  requireEmail: boolean;
}): { ok: boolean; error?: string; email: string } {
  const email = normalizeOwnerEmail(input.email ?? '');
  if (input.requireEmail && !email) {
    return { ok: false, error: 'Ingresa tu correo de dueño.', email };
  }
  if (email && !isValidOwnerEmail(email)) {
    return { ok: false, error: 'Ingresa un correo válido.', email };
  }
  if (!input.password) {
    return { ok: false, error: 'Ingresa tu contraseña.', email };
  }
  return { ok: true, email };
}
