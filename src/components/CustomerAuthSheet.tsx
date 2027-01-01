import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Store,
  User,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
import { BusinessType, LoyaltyState } from '../types/loyalty';
import { signInWithGoogleAccount } from '../services/googleAuth';
import {
  authCustomerWithGoogle,
  loginOwner,
  loginOwnerWithGoogle,
  registerOwnerBusiness,
  registerOwnerBusinessWithGoogle,
} from '../services/ownerAuth';
import {
  validateOwnerLoginInput,
  validateOwnerRegisterInput,
  validateOwnerRegisterStep1,
  validateOwnerRegisterStep2,
} from '../utils/ownerAuthLogic';
import { DEFAULT_ACCENT_COLOR } from '../utils/paletteLogic';
import { BottomSheet } from './BottomSheet';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { GoogleSignInButton, useGoogleAuthEnabled } from './GoogleSignInButton';
import {
  ConnectedGoogleProfile,
  OwnerCustomizeFields,
  OwnerRegisterStep,
} from './OwnerCustomizeFields';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './ThreeUIButtonContent';

type RoleTab = 'customer' | 'owner';
type AuthMode = 'register' | 'login';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

export interface OwnerAuthSuccessPayload {
  token: string;
  email: string;
  businessId: string;
  isSetup: boolean;
  state?: LoyaltyState;
  version?: number;
}

interface CustomerAuthSheetProps {
  open: boolean;
  businessId?: string;
  initialRole?: RoleTab;
  initialMode?: AuthMode;
  initialPhone?: string;
  businessName: string;
  allowGoogleRegistration: boolean;
  allowWhatsApp: boolean;
  onClose: () => void;
  onLogin: (
    phone: string,
    password: string,
  ) => Promise<{
    ok: boolean;
    cardCode?: string;
    error?: string;
    notFound?: boolean;
    needsPassword?: boolean;
  }>;
  onRegister: (input: {
    name: string;
    phone: string;
    password: string;
    whatsappOptIn: boolean;
  }) => Promise<{ ok: boolean; cardCode?: string; error?: string }>;
  onGoogleCustomerAuthenticated?: (payload: {
    cardCode: string;
    token: string;
    isNew?: boolean;
    memberName?: string;
    state?: LoyaltyState;
  }) => void;
  onAuthenticated: (cardCode: string) => void;
  onOwnerAuthenticated?: (payload: OwnerAuthSuccessPayload) => void;
}

export function CustomerAuthSheet({
  open,
  businessId,
  initialRole = 'customer',
  initialMode = 'login',
  initialPhone = '',
  businessName,
  allowGoogleRegistration,
  allowWhatsApp,
  onClose,
  onLogin,
  onRegister,
  onGoogleCustomerAuthenticated,
  onAuthenticated,
  onOwnerAuthenticated,
}: CustomerAuthSheetProps) {
  const [role, setRole] = useState<RoleTab>(initialRole);
  const [mode, setMode] = useState<AuthMode>(initialMode);

  // Customer fields
  const [phone, setPhone] = useState(initialPhone);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [offerRegister, setOfferRegister] = useState(false);

  // Owner login + 3-step register wizard fields
  const [ownerMode, setOwnerMode] = useState<AuthMode>('login');
  const [registerStep, setRegisterStep] = useState<OwnerRegisterStep>(1);
  const [ownerGoogleProfile, setOwnerGoogleProfile] = useState<ConnectedGoogleProfile | null>(null);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerLoginEmail, setOwnerLoginEmail] = useState('');
  const [ownerLoginPassword, setOwnerLoginPassword] = useState('');
  const [ownerConfirmPassword, setOwnerConfirmPassword] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [ownerBusinessName, setOwnerBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerRole, setOwnerRole] = useState('Dueño');
  const [ownerAccentColor, setOwnerAccentColor] = useState(DEFAULT_ACCENT_COLOR);
  const [ownerBusinessType, setOwnerBusinessType] = useState<BusinessType>('Café');
  const [ownerCustomBusinessType, setOwnerCustomBusinessType] = useState('');

  const [googleLoading, setGoogleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleEnabled = useGoogleAuthEnabled();

  useEffect(() => {
    if (!open) return;
    setRole(initialRole);
    setMode(initialMode);
    setPhone(initialPhone);
    setPassword('');
    setName('');
    setShowPassword(false);
    setOwnerMode('login');
    setRegisterStep(1);
    setOwnerGoogleProfile(null);
    setOwnerEmail('');
    setOwnerPassword('');
    setOwnerLoginEmail('');
    setOwnerLoginPassword('');
    setOwnerConfirmPassword('');
    setShowOwnerPassword(false);
    setOwnerBusinessName('');
    setOwnerName('');
    setOwnerRole('Dueño');
    setOwnerAccentColor(DEFAULT_ACCENT_COLOR);
    setOwnerBusinessType('Café');
    setOwnerCustomBusinessType('');
    setGoogleLoading(false);
    setError(null);
    setOfferRegister(false);
  }, [open, initialRole, initialMode, initialPhone]);

  const isOwnerWizard = role === 'owner' && ownerMode === 'register';

  const handleCustomerGoogleAuth = async () => {
    if (googleLoading || submitting) return;
    setError(null);
    setOfferRegister(false);
    setGoogleLoading(true);
    try {
      const gRes = await signInWithGoogleAccount();
      if (gRes.cancelled) return;
      if (!gRes.ok || !gRes.accessToken) {
        setError(gRes.error ?? 'No se pudo conectar con Gmail.');
        return;
      }
      const apiRes = await authCustomerWithGoogle({
        accessToken: gRes.accessToken,
        businessId,
      });
      if (!apiRes.ok || !apiRes.cardCode || !apiRes.token) {
        setError(apiRes.error ?? 'No se pudo iniciar sesión con Gmail.');
        return;
      }
      if (onGoogleCustomerAuthenticated) {
        onGoogleCustomerAuthenticated({
          cardCode: apiRes.cardCode,
          token: apiRes.token,
          isNew: apiRes.isNew,
          memberName: apiRes.memberName,
          state: apiRes.state,
        });
      } else {
        onAuthenticated(apiRes.cardCode);
      }
      onClose();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleOwnerGoogleLogin = async () => {
    if (googleLoading || submitting) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const gRes = await signInWithGoogleAccount();
      if (gRes.cancelled) return;
      if (!gRes.ok || !gRes.accessToken || !gRes.email) {
        setError(gRes.error ?? 'No se pudo conectar con Gmail.');
        return;
      }
      const apiRes = await loginOwnerWithGoogle(gRes.accessToken);
      if (apiRes.needsRegistration) {
        setOwnerGoogleProfile({
          accessToken: gRes.accessToken,
          email: gRes.email,
          displayName: gRes.displayName ?? '',
          photoURL: gRes.photoURL,
        });
        setOwnerEmail(gRes.email);
        if (!ownerName.trim() && gRes.displayName) {
          setOwnerName(gRes.displayName);
        }
        setOwnerMode('register');
        setRegisterStep(1);
        setError(null);
        return;
      }
      if (!apiRes.ok || !apiRes.token) {
        setError(apiRes.error ?? 'No se pudo ingresar con Gmail.');
        return;
      }
      onOwnerAuthenticated?.({
        token: apiRes.token,
        email: apiRes.owner?.email ?? gRes.email,
        businessId: apiRes.businessId ?? apiRes.state?.config.businessId ?? 'default',
        isSetup: false,
        state: apiRes.state,
        version: apiRes.version,
      });
      onClose();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleOwnerGoogleConnectForWizard = async () => {
    if (googleLoading || submitting) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const gRes = await signInWithGoogleAccount();
      if (gRes.cancelled) return;
      if (!gRes.ok || !gRes.accessToken || !gRes.email) {
        setError(gRes.error ?? 'No se pudo conectar con Gmail.');
        return;
      }
      setOwnerGoogleProfile({
        accessToken: gRes.accessToken,
        email: gRes.email,
        displayName: gRes.displayName ?? '',
        photoURL: gRes.photoURL,
      });
      setOwnerEmail(gRes.email);
      if (!ownerName.trim() && gRes.displayName) {
        setOwnerName(gRes.displayName);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleNextRegisterStep = () => {
    setError(null);
    if (registerStep === 1) {
      const check1 = validateOwnerRegisterStep1({
        businessType: ownerBusinessType,
        customBusinessType: ownerCustomBusinessType,
        allowedBusinessTypes: BUSINESS_TYPES,
      });
      if (!check1.ok) {
        setError(check1.error ?? 'Selecciona el tipo de negocio.');
        return;
      }
      setRegisterStep(2);
      return;
    }
    if (registerStep === 2) {
      const check2 = validateOwnerRegisterStep2({
        businessName: ownerBusinessName,
        ownerName,
        ownerRole,
        accentColor: ownerAccentColor,
      });
      if (!check2.ok) {
        setError(check2.error ?? 'Completa el nombre de tu local y tu perfil.');
        return;
      }
      setRegisterStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleLoading) return;
    setError(null);
    setOfferRegister(false);

    if (role === 'owner') {
      if (ownerMode === 'login') {
        const check = validateOwnerLoginInput({
          email: ownerLoginEmail,
          password: ownerLoginPassword,
          requireEmail: true,
        });
        if (!check.ok) {
          setError(check.error ?? 'Revisa tus credenciales de dueño.');
          return;
        }
        setSubmitting(true);
        try {
          const res = await loginOwner({
            email: check.email,
            password: ownerLoginPassword,
          });
          if (!res.ok || !res.token) {
            setError(res.error ?? 'Correo o contraseña incorrectos.');
            return;
          }
          onOwnerAuthenticated?.({
            token: res.token,
            email: res.owner?.email ?? check.email,
            businessId: res.businessId ?? res.state?.config.businessId ?? 'default',
            isSetup: false,
            state: res.state,
            version: res.version,
          });
          onClose();
        } finally {
          setSubmitting(false);
        }
        return;
      }

      // If still on Step 1 or Step 2, advance instead of submitting prematurely
      if (registerStep < 3) {
        handleNextRegisterStep();
        return;
      }

      const usingGoogle = Boolean(ownerGoogleProfile?.accessToken);
      const check = validateOwnerRegisterInput({
        businessName: ownerBusinessName,
        ownerName,
        ownerRole,
        email: usingGoogle ? ownerGoogleProfile!.email : ownerEmail,
        password: ownerPassword,
        confirmPassword: ownerConfirmPassword,
        businessType: ownerBusinessType,
        customBusinessType: ownerCustomBusinessType,
        accentColor: ownerAccentColor,
        googleAuthenticated: usingGoogle,
        allowedBusinessTypes: BUSINESS_TYPES,
      });
      if (!check.ok) {
        setError(check.error ?? 'Revisa los datos de tu negocio.');
        return;
      }

      setSubmitting(true);
      try {
        const qrBaseUrl =
          typeof window !== 'undefined' ? window.location.origin : undefined;
        const res = usingGoogle
          ? await registerOwnerBusinessWithGoogle({
              accessToken: ownerGoogleProfile!.accessToken,
              businessName: check.businessName,
              ownerName: check.ownerName,
              ownerRole: check.ownerRole,
              businessType: ownerBusinessType,
              customBusinessType:
                ownerBusinessType === 'Otro tipo de negocio'
                  ? check.customBusinessType
                  : undefined,
              accentColor: check.accentColor,
              qrBaseUrl,
            })
          : await registerOwnerBusiness({
              businessName: check.businessName,
              ownerName: check.ownerName,
              ownerRole: check.ownerRole,
              email: check.email,
              password: ownerPassword,
              confirmPassword: ownerConfirmPassword,
              businessType: ownerBusinessType,
              customBusinessType:
                ownerBusinessType === 'Otro tipo de negocio'
                  ? check.customBusinessType
                  : undefined,
              accentColor: check.accentColor,
              qrBaseUrl,
            });
        if (!res.ok || !res.token || !res.businessId) {
          setError(res.error ?? 'No se pudo registrar tu negocio.');
          return;
        }
        onOwnerAuthenticated?.({
          token: res.token,
          email: res.owner?.email ?? check.email,
          businessId: res.businessId,
          isSetup: true,
          state: res.state,
          version: res.version,
        });
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Customer flows
    if (mode === 'login') {
      if (phone.replace(/[^\d]/g, '').length < 7) {
        setError('Ingresa tu número de celular registrado.');
        return;
      }
      if (!password) {
        setError('Escribe tu contraseña para ingresar.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await onLogin(phone, password);
        if (!res.ok || !res.cardCode) {
          setError(res.error ?? 'No se pudo iniciar sesión.');
          if (res.notFound || res.needsPassword) {
            setOfferRegister(true);
          }
          return;
        }
        onAuthenticated(res.cardCode);
        onClose();
      } catch {
        setError('No se pudo iniciar sesión. Revisa tu conexión e inténtalo de nuevo.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (name.trim().length < 2) {
      setError('Escribe tu nombre para identificar tu tarjeta.');
      return;
    }
    if (phone.replace(/[^\d]/g, '').length < 7) {
      setError('Ingresa un número de celular válido.');
      return;
    }
    if (password.length < 4) {
      setError('Crea una contraseña de al menos 4 caracteres.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onRegister({
        name: name.trim(),
        phone: phone.trim(),
        password,
        whatsappOptIn: allowWhatsApp && whatsappOptIn,
      });
      if (!res.ok || !res.cardCode) {
        setError(res.error ?? 'No se pudo guardar tu cuenta.');
        return;
      }
      onAuthenticated(res.cardCode);
      onClose();
    } catch {
      setError('No se pudo guardar tu cuenta. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const showCustomerGoogle = googleEnabled && (mode === 'login' || allowGoogleRegistration);
  const sheetTitle =
    role === 'owner'
      ? ownerMode === 'register'
        ? 'Crea tu negocio'
        : 'Acceso de dueño'
      : mode === 'register'
      ? 'Guarda tu cuenta'
      : 'Entra con tu cuenta';

  const sheetSubtitle =
    role === 'owner'
      ? ownerMode === 'register'
        ? registerStep === 1
          ? 'Paso 1 de 3 · Elige el tipo de negocio.'
          : registerStep === 2
          ? 'Paso 2 de 3 · Personaliza el color y tu perfil.'
          : 'Paso 3 de 3 · Crea el acceso a tu negocio.'
        : 'Accede al panel de tu negocio.'
      : mode === 'register'
      ? showCustomerGoogle ? 'Regístrate con Gmail o con tu número de celular.' : 'Usa tu celular para crear tu tarjeta.'
      : showCustomerGoogle ? 'Ingresa con tu cuenta de Gmail o tu número de celular.' : 'Ingresa tu celular y contraseña para ver tu tarjeta.';

  return (
    <BottomSheet
      open={open}
      title={sheetTitle}
      subtitle={sheetSubtitle}
      onClose={onClose}
    >
      <div className="space-y-3.5">
        {onOwnerAuthenticated && (
          <div className="ap-auth-choice" role="group" aria-label="Tipo de cuenta">
            <button
              type="button"
              aria-pressed={role === 'customer'}
              onClick={() => {
                setRole('customer');
                setError(null);
              }}
              disabled={googleLoading || submitting}
              className={`flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-3 text-[12.5px] font-semibold transition-colors ${
                role === 'customer'
                  ? 'bg-[var(--panel)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Soy cliente
            </button>
            <button
              type="button"
              aria-pressed={role === 'owner'}
              onClick={() => {
                setRole('owner');
                setError(null);
                setOfferRegister(false);
              }}
              disabled={googleLoading || submitting}
              className={`flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-3 text-[12.5px] font-semibold transition-colors ${
                role === 'owner'
                  ? 'bg-[var(--panel)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Soy dueño
            </button>
          </div>
        )}

        {role === 'customer' ? (
          <GlassSegmentedControl
            ariaLabel="Modo de acceso"
            fullWidth
            size="sm"
            value={mode}
            onChange={(next) => {
              if (submitting || googleLoading) return;
              setMode(next);
              setError(null);
              setOfferRegister(false);
            }}
            options={[
              { id: 'login', label: 'Ya tengo cuenta' },
              { id: 'register', label: 'Guarda tu cuenta' },
            ]}
          />
        ) : (
          <GlassSegmentedControl
            ariaLabel="Modo de acceso de dueño"
            fullWidth
            size="sm"
            value={ownerMode}
            onChange={(next) => {
              if (submitting || googleLoading) return;
              setShowOwnerPassword(false);
              setOwnerMode(next);
              if (next === 'register') setRegisterStep(1);
              setError(null);
            }}
            options={[
              { id: 'login', label: 'Ya tengo cuenta' },
              { id: 'register', label: 'Crear mi negocio' },
            ]}
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {role === 'customer' ? (
            <>
              {showCustomerGoogle && <>
              <GoogleSignInButton
                enabled
                label={mode === 'register' ? 'Registrarme con Gmail' : 'Ingresar con Gmail'}
                onClick={handleCustomerGoogleAuth}
                loading={googleLoading}
                disabled={submitting}
              />

              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                <span className="h-px flex-1 bg-[var(--soft)]" aria-hidden="true" />
                <span>o con tu celular</span>
                <span className="h-px flex-1 bg-[var(--soft)]" aria-hidden="true" />
              </div>
              </>}

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--ink)]">
                    Tu nombre *
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Valeria Gómez"
                      className="ios-input min-h-[48px] w-full rounded-[16px] pl-10 pr-4 text-[15px]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-phone" className="block text-xs font-medium text-[var(--ink)]">
                  Número de celular *
                </label>
                <div className="relative mt-1.5">
                  <Phone
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="999 123 456"
                    className="ios-input min-h-[50px] w-full rounded-[16px] pl-10 pr-4 text-[16px] font-medium tabular-nums"
                  />
                </div>
                <p className="mt-1.5 text-[11.5px] text-[var(--muted)]">
                  Si no es de Perú, escríbelo con + y el código del país.
                </p>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--ink)]">
                  {mode === 'register' ? 'Crea tu contraseña *' : 'Tu contraseña *'}
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password" maxLength={64}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Mínimo 4 caracteres' : '••••••••'}
                    className="ios-input min-h-[50px] w-full rounded-[16px] pl-10 pr-12 text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'register' && allowWhatsApp && (
                <label className="flex min-h-[52px] cursor-pointer items-start gap-3 rounded-[16px] bg-[var(--soft)] px-3.5 py-3 text-[12.5px] leading-snug text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--action)]"
                  />
                  <span>
                    Quiero que <strong>{businessName}</strong> me escriba por WhatsApp sobre puntos,
                    premios y cumpleaños. Puedo desactivarlo en «Mi perfil».
                  </span>
                </label>
              )}
            </>
          ) : ownerMode === 'login' ? (
            <>
              {googleEnabled && <GoogleSignInButton
                enabled
                label="Ingresar con Gmail"
                onClick={handleOwnerGoogleLogin}
                loading={googleLoading}
                disabled={submitting}
              />}

              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                <span className="h-px flex-1 bg-[var(--soft)]" aria-hidden="true" />
                <span>o con correo y contraseña</span>
                <span className="h-px flex-1 bg-[var(--soft)]" aria-hidden="true" />
              </div>

              <div>
                <label htmlFor="sheet-owner-email" className="block text-xs font-medium text-[var(--ink)]">
                  Correo electrónico *
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="sheet-owner-email"
                    type="email"
                    autoComplete="username"
                    value={ownerLoginEmail}
                    onChange={(e) => {
                      setOwnerLoginEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="dueno@tunegocio.com"
                    className="ios-input min-h-[50px] w-full rounded-[16px] pl-10 pr-4 text-[15px]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sheet-owner-password" className="block text-xs font-medium text-[var(--ink)]">
                  Contraseña *
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="sheet-owner-password"
                    type={showOwnerPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={ownerLoginPassword}
                    onChange={(e) => {
                      setOwnerLoginPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    className="ios-input min-h-[50px] w-full rounded-[16px] pl-10 pr-12 text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerPassword((prev) => !prev)}
                    aria-label={showOwnerPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
                  >
                    {showOwnerPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-[14px] bg-[var(--soft)] px-3.5 py-2.5 text-[12px] text-[var(--muted)]">
                ¿Nuevo negocio? Cambia a{' '}
                <button
                  type="button"
                  onClick={() => {
                    setShowOwnerPassword(false);
                    setOwnerMode('register');
                    setRegisterStep(1);
                    setError(null);
                  }}
                  className="cursor-pointer font-semibold text-[var(--ink)] underline underline-offset-2"
                >
                  Crear mi negocio
                </button>{' '}
                para configurarlo en 3 pasos rápidos.
              </div>
            </>
          ) : (
            <OwnerCustomizeFields
              compact
              step={registerStep}
              onStepChange={(next) => {
                setRegisterStep(next);
                setError(null);
              }}
              businessName={ownerBusinessName}
              onChangeBusinessName={setOwnerBusinessName}
              ownerName={ownerName}
              onChangeOwnerName={setOwnerName}
              ownerRole={ownerRole}
              onChangeOwnerRole={setOwnerRole}
              accentColor={ownerAccentColor}
              onChangeAccentColor={setOwnerAccentColor}
              businessType={ownerBusinessType}
              onChangeBusinessType={setOwnerBusinessType}
              customBusinessType={ownerCustomBusinessType}
              onChangeCustomBusinessType={setOwnerCustomBusinessType}
              email={ownerEmail}
              onChangeEmail={setOwnerEmail}
              password={ownerPassword}
              onChangePassword={setOwnerPassword}
              confirmPassword={ownerConfirmPassword}
              onChangeConfirmPassword={setOwnerConfirmPassword}
              googleProfile={ownerGoogleProfile}
              onGoogleConnect={googleEnabled ? handleOwnerGoogleConnectForWizard : undefined}
              onGoogleDisconnect={() => {
                setOwnerGoogleProfile(null);
                setOwnerEmail('');
              }}
              googleLoading={googleLoading}
              onClearError={() => setError(null)}
            />
          )}

          {error && (
            <div
              role="alert"
              className="space-y-2 rounded-[14px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-800"
            >
              <p className="font-medium">{error}</p>
              {role === 'customer' && offerRegister && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setOfferRegister(false);
                  }}
                  className="cursor-pointer font-semibold text-[var(--ink)] underline underline-offset-2"
                >
                  Ir a «Guarda tu cuenta» con este número
                </button>
              )}
            </div>
          )}

          {isOwnerWizard ? (
            <div className="flex items-center gap-2.5 pt-1">
              {registerStep > 1 && (
                <button
                  key="wizard-back"
                  type="button"
                  onClick={() => {
                    setRegisterStep((prev) => (prev > 1 ? ((prev - 1) as OwnerRegisterStep) : 1));
                    setError(null);
                  }}
                  className="btn-secondary inline-flex min-h-[50px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[16px] px-4 text-[14px] font-semibold text-[var(--ink)]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Atrás
                </button>
              )}

              {registerStep < 3 ? (
                <button
                  key="wizard-next"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleNextRegisterStep();
                    const scroller = e.currentTarget.closest('.overflow-y-auto');
                    if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="glass-tinted inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold"
                >
                  <ThreeUIAnimatedText text="Continuar" />
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  key="wizard-submit"
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="glass-tinted inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
                >
                  <ThreeUISparkleIcon className="h-4 w-4" />
                  <ThreeUIAnimatedText
                    text={submitting ? 'Creando…' : 'Crear mi negocio'}
                  />
                </button>
              )}
            </div>
          ) : (
            <button
              key="auth-submit"
              type="submit"
              disabled={submitting || googleLoading}
              className="glass-tinted inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
            >
              <ThreeUISparkleIcon className="h-4 w-4" />
              <ThreeUIAnimatedText
                text={
                  submitting
                    ? 'Validando…'
                    : role === 'owner'
                    ? 'Entrar al panel'
                    : mode === 'register'
                    ? 'Guardar mi cuenta'
                    : 'Entrar a mi cuenta'
                }
              />
            </button>
          )}

          {role === 'customer' && (
            <p className="text-center text-[11.5px] leading-relaxed text-[var(--muted)]">
              Al {mode === 'register' ? 'guardarla' : 'ingresar'} autorizas el uso de tu cuenta para
              tus puntos y premios, según la política de privacidad.
            </p>
          )}
        </form>
      </div>
    </BottomSheet>
  );
}
