import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Store } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS, GLASS_BACKDROP_IMAGE } from '../data/seed';
import { BusinessType, LoyaltyState } from '../types/loyalty';
import { signInWithGoogleAccount } from '../services/googleAuth';
import {
  OwnerAuthStatus,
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
import { DEFAULT_ACCENT_COLOR, buildAccentCssVariables } from '../utils/paletteLogic';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { GoogleSignInButton, useGoogleAuthEnabled } from './GoogleSignInButton';
import { LiquidGlassDefs } from './LiquidGlassDefs';
import {
  ConnectedGoogleProfile,
  OwnerCustomizeFields,
  OwnerRegisterStep,
} from './OwnerCustomizeFields';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './ThreeUIButtonContent';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

type OwnerAuthTab = 'login' | 'register';

interface OwnerLoginViewProps {
  businessName: string;
  businessLogoUrl?: string;
  accentColor?: string;
  initialTab?: OwnerAuthTab;
  status: OwnerAuthStatus | null;
  statusLoading: boolean;
  statusError: string | null;
  onRetryStatus: () => void;
  onAuthenticated: (payload: {
    token: string;
    email: string;
    businessId: string;
    isSetup: boolean;
    state?: LoyaltyState;
    version?: number;
  }) => void;
  onBackToLanding?: () => void;
}

export function OwnerLoginView({
  businessName,
  businessLogoUrl,
  accentColor,
  initialTab = 'login',
  status,
  statusLoading,
  statusError,
  onRetryStatus,
  onAuthenticated,
  onBackToLanding,
}: OwnerLoginViewProps) {
  const isFirstSetup = status !== null && !status.configured;
  const [authTab, setAuthTab] = useState<OwnerAuthTab>(initialTab);
  const [registerStep, setRegisterStep] = useState<OwnerRegisterStep>(1);
  const [googleProfile, setGoogleProfile] = useState<ConnectedGoogleProfile | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regLogoUrl, setRegLogoUrl] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regOwnerRole, setRegOwnerRole] = useState('Dueño');
  const [regAccentColor, setRegAccentColor] = useState(DEFAULT_ACCENT_COLOR);
  const [businessType, setBusinessType] = useState<BusinessType>('Café');
  const [customBusinessType, setCustomBusinessType] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleEnabled = useGoogleAuthEnabled();

  useEffect(() => {
    setAuthTab(initialTab);
    setRegisterStep(1);
    setError(null);
  }, [initialTab]);

  useEffect(() => {
    if (isFirstSetup) {
      setAuthTab('register');
    }
  }, [isFirstSetup]);

  const isRegisterTab = authTab === 'register';
  const requireEmail = Boolean(status?.requireEmail ?? true);

  const previewAccentVars = buildAccentCssVariables(
    isRegisterTab ? regAccentColor : accentColor,
  ) as React.CSSProperties;

  const handleGoogleLogin = async () => {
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
        setGoogleProfile({
          accessToken: gRes.accessToken,
          email: gRes.email,
          displayName: gRes.displayName ?? '',
          photoURL: gRes.photoURL,
        });
        setEmail(gRes.email);
        if (!regOwnerName.trim() && gRes.displayName) {
          setRegOwnerName(gRes.displayName);
        }
        setAuthTab('register');
        setRegisterStep(1);
        setError(null);
        return;
      }
      if (!apiRes.ok || !apiRes.token) {
        setError(apiRes.error ?? 'No se pudo ingresar con Gmail.');
        return;
      }
      onAuthenticated({
        token: apiRes.token,
        email: apiRes.owner?.email ?? gRes.email,
        businessId: apiRes.businessId ?? apiRes.state?.config.businessId ?? 'default',
        isSetup: false,
        state: apiRes.state,
        version: apiRes.version,
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleConnectForWizard = async () => {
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
      setGoogleProfile({
        accessToken: gRes.accessToken,
        email: gRes.email,
        displayName: gRes.displayName ?? '',
        photoURL: gRes.photoURL,
      });
      setEmail(gRes.email);
      if (!regOwnerName.trim() && gRes.displayName) {
        setRegOwnerName(gRes.displayName);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleNextStep = () => {
    setError(null);
    if (registerStep === 1) {
      const check1 = validateOwnerRegisterStep1({
        businessType,
        customBusinessType,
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
        businessName: regBusinessName,
        ownerName: regOwnerName,
        ownerRole: regOwnerRole,
        accentColor: regAccentColor,
        logoUrl: regLogoUrl,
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
    if (!status || submitting || googleLoading) return;
    setError(null);

    if (isRegisterTab) {
      if (registerStep < 3) {
        handleNextStep();
        return;
      }

      const usingGoogle = Boolean(googleProfile?.accessToken);
      const check = validateOwnerRegisterInput({
        businessName: regBusinessName,
        ownerName: regOwnerName,
        ownerRole: regOwnerRole,
        email: usingGoogle ? googleProfile!.email : email,
        password,
        confirmPassword,
        businessType,
        customBusinessType,
        accentColor: regAccentColor,
        logoUrl: regLogoUrl,
        googleAuthenticated: usingGoogle,
        allowedBusinessTypes: BUSINESS_TYPES,
      });
      if (!check.ok) {
        setError(check.error ?? 'Revisa los datos ingresados.');
        return;
      }
      setSubmitting(true);
      const qrBaseUrl =
        typeof window !== 'undefined' ? window.location.origin : undefined;
      const res = usingGoogle
        ? await registerOwnerBusinessWithGoogle({
            accessToken: googleProfile!.accessToken,
            businessName: check.businessName,
            ownerName: check.ownerName,
            ownerRole: check.ownerRole,
            businessType,
            customBusinessType:
              businessType === 'Otro tipo de negocio'
                ? check.customBusinessType
                : undefined,
            accentColor: check.accentColor,
            logoUrl: check.logoUrl,
            qrBaseUrl,
          })
        : await registerOwnerBusiness({
            businessName: check.businessName,
            ownerName: check.ownerName,
            ownerRole: check.ownerRole,
            email: check.email,
            password,
            confirmPassword,
            businessType,
            customBusinessType:
              businessType === 'Otro tipo de negocio'
                ? check.customBusinessType
                : undefined,
            accentColor: check.accentColor,
            logoUrl: check.logoUrl,
            qrBaseUrl,
          });
      setSubmitting(false);
      if (!res.ok || !res.token || !res.businessId) {
        setError(res.error ?? 'No se pudo crear tu negocio.');
        return;
      }
      onAuthenticated({
        token: res.token,
        email: res.owner?.email ?? check.email,
        businessId: res.businessId,
        isSetup: true,
        state: res.state,
        version: res.version,
      });
      return;
    }

    const check = validateOwnerLoginInput({ email, password, requireEmail });
    if (!check.ok) {
      setError(check.error ?? 'Revisa tus credenciales.');
      return;
    }
    setSubmitting(true);
    const res = await loginOwner({
      email: check.email || undefined,
      password,
    });
    setSubmitting(false);
    if (!res.ok || !res.token) {
      setError(res.error ?? 'Correo o contraseña incorrectos.');
      return;
    }
    onAuthenticated({
      token: res.token,
      email: res.owner?.email ?? check.email,
      businessId: res.businessId ?? res.state?.config.businessId ?? 'default',
      isSetup: false,
      state: res.state,
      version: res.version,
    });
  };

  return (
    <div className="relative flex min-h-screen flex-col" style={previewAccentVars}>
      <LiquidGlassDefs />

      <div className="ambient-canvas" aria-hidden="true">
        <img src={GLASS_BACKDROP_IMAGE} alt="" className="ambient-canvas-img" />
      </div>

      {/* Floating Header Bar */}
      <header className="pointer-events-none sticky top-0 z-30 px-3 pt-[max(0.55rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
        <div className="threeui-header-bar pointer-events-auto mx-auto flex h-[50px] max-w-[1180px] items-center justify-between gap-3 rounded-full px-4 sm:h-[58px] sm:px-5">
          <div
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[16px] font-bold tracking-[-0.03em] sm:text-[17px]"
            style={{ color: 'var(--brand-fill-ink)' }}
          >
            <ThreeUISparkleIcon lit className="h-[18px] w-[18px] sm:h-[20px] sm:w-[20px]" />
            <ThreeUIAnimatedText text="AuraPuntos" />
          </div>

          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="brand-header-ctrl inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition-all sm:min-h-[38px] sm:px-4 sm:text-[13px]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Portada
            </button>
          )}
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <section
          aria-labelledby="owner-auth-title"
          className={`surface-content w-full rounded-[28px] p-6 sm:p-8 ${
            isRegisterTab ? 'max-w-[600px]' : 'max-w-[440px]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className="brand-icon-box flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl"
              style={{
                border: '1px solid var(--brand-fill-edge)',
                boxShadow: '0 8px 20px -8px var(--accent-glow-58)',
              }}
            >
              {isRegisterTab ? (
                regLogoUrl ? (
                  <img
                    src={regLogoUrl}
                    alt="Logo del nuevo local"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                )
              ) : businessLogoUrl ? (
                <img
                  src={businessLogoUrl}
                  alt={businessName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Lock className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-[#5c5c61]">
                {isRegisterTab
                  ? regBusinessName.trim() || 'Nuevo negocio independiente'
                  : `${businessName} · Panel del dueño`}
              </p>
              <h1
                id="owner-auth-title"
                className="text-[22px] font-bold leading-tight tracking-[-0.025em] text-[#111113] sm:text-[24px]"
              >
                {statusLoading
                  ? 'Verificando acceso'
                  : isRegisterTab
                  ? 'Registra tu negocio'
                  : 'Inicia sesión'}
              </h1>
            </div>
          </div>

          {!statusLoading && !statusError && (
            <div className="mt-5">
              <GlassSegmentedControl
                ariaLabel="Acceso de dueño"
                fullWidth
                size="sm"
                value={authTab}
                onChange={(next) => {
                  setAuthTab(next);
                  if (next === 'register') setRegisterStep(1);
                  setError(null);
                }}
                options={[
                  { id: 'login', label: 'Iniciar sesión' },
                  { id: 'register', label: 'Crear mi negocio' },
                ]}
              />
            </div>
          )}

          {statusLoading ? (
            <div className="mt-6 space-y-3" aria-busy="true" aria-label="Cargando acceso">
              <div className="h-4 w-4/5 animate-pulse rounded-full bg-black/[0.06]" />
              <div className="h-12 w-full animate-pulse rounded-[14px] bg-black/[0.06]" />
              <div className="h-12 w-full animate-pulse rounded-[14px] bg-black/[0.06]" />
              <div className="h-12 w-full animate-pulse rounded-[16px] bg-black/[0.08]" />
            </div>
          ) : statusError ? (
            <div className="mt-6 space-y-4">
              <p
                role="alert"
                className="rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-800"
              >
                {statusError}
              </p>
              <button
                type="button"
                onClick={onRetryStatus}
                className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[14px] font-semibold"
              >
                Reintentar
              </button>
            </div>
          ) : (
            <>
              <p className="mt-3 text-[14px] leading-relaxed text-[#5c5c61]">
                {isRegisterTab
                  ? registerStep === 1
                    ? 'Paso 1 de 3 · Elige el tipo de negocio para adaptar tus premios.'
                    : registerStep === 2
                    ? 'Paso 2 de 3 · Personaliza tu logo, paleta de color y perfil.'
                    : googleEnabled ? 'Paso 3 de 3 · Conecta Gmail o crea el acceso con correo y contraseña.' : 'Paso 3 de 3 · Crea el acceso con correo y contraseña.'
                  : 'Ingresa con el correo y contraseña de tu negocio.'}
              </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                {isRegisterTab ? (
                  <OwnerCustomizeFields
                    step={registerStep}
                    onStepChange={(next) => {
                      setRegisterStep(next);
                      setError(null);
                    }}
                    businessName={regBusinessName}
                    onChangeBusinessName={setRegBusinessName}
                    logoUrl={regLogoUrl}
                    onChangeLogoUrl={setRegLogoUrl}
                    ownerName={regOwnerName}
                    onChangeOwnerName={setRegOwnerName}
                    ownerRole={regOwnerRole}
                    onChangeOwnerRole={setRegOwnerRole}
                    accentColor={regAccentColor}
                    onChangeAccentColor={setRegAccentColor}
                    businessType={businessType}
                    onChangeBusinessType={setBusinessType}
                    customBusinessType={customBusinessType}
                    onChangeCustomBusinessType={setCustomBusinessType}
                    email={email}
                    onChangeEmail={setEmail}
                    password={password}
                    onChangePassword={setPassword}
                    confirmPassword={confirmPassword}
                    onChangeConfirmPassword={setConfirmPassword}
                    googleProfile={googleProfile}
                    onGoogleConnect={googleEnabled ? handleGoogleConnectForWizard : undefined}
                    onGoogleDisconnect={() => {
                      setGoogleProfile(null);
                      setEmail('');
                    }}
                    googleLoading={googleLoading}
                    onClearError={() => setError(null)}
                  />
                ) : (
                  <>
                    {googleEnabled && <>
                      <GoogleSignInButton enabled label="Continuar con Gmail" onClick={handleGoogleLogin} loading={googleLoading} disabled={submitting} />
                      <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
                        <span className="h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
                        <span>o con correo y contraseña</span>
                        <span className="h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
                      </div>
                    </>}

                    {requireEmail && (
                      <div>
                        <label
                          htmlFor="owner-email"
                          className="block text-[12px] font-semibold text-[#3a3a3c]"
                        >
                          Correo electrónico
                        </label>
                        <div className="relative mt-1.5">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e73]"
                            aria-hidden="true"
                          />
                          <input
                            id="owner-email"
                            name="email"
                            type="email"
                            autoComplete="username"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder="dueno@tunegocio.com"
                            className="ios-input min-h-[48px] w-full rounded-[14px] pl-10 pr-4 text-[15px]"
                            required
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="owner-password"
                        className="block text-[12px] font-semibold text-[#3a3a3c]"
                      >
                        Contraseña
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e73]"
                          aria-hidden="true"
                        />
                        <input
                          id="owner-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Tu contraseña"
                          className="ios-input min-h-[48px] w-full rounded-[14px] pl-10 pr-12 text-[15px]"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] transition-colors hover:bg-black/[0.06] hover:text-[#111113]"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {error && (
                  <p
                    role="alert"
                    className="rounded-[13px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800"
                  >
                    {error}
                  </p>
                )}

                {isRegisterTab ? (
                  <div className="flex items-center gap-2.5 pt-1">
                    {registerStep > 1 && (
                      <button
                        key="owner-wizard-back"
                        type="button"
                        onClick={() => {
                          setRegisterStep((prev) =>
                            prev > 1 ? ((prev - 1) as OwnerRegisterStep) : 1,
                          );
                          setError(null);
                        }}
                        className="btn-secondary inline-flex min-h-[50px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[16px] px-4 text-[14px] font-semibold text-[#111113]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Atrás
                      </button>
                    )}

                    {registerStep < 3 ? (
                      <button
                        key="owner-wizard-next"
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleNextStep();
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="glass-tinted inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold"
                      >
                        <ThreeUIAnimatedText text="Continuar" />
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        key="owner-wizard-submit"
                        type="submit"
                        disabled={submitting || googleLoading}
                        className="glass-tinted inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting ? (
                          <span>Creando negocio…</span>
                        ) : (
                          <>
                            <Store className="h-4 w-4" aria-hidden="true" />
                            <ThreeUIAnimatedText text="Crear mi negocio y entrar" />
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    key="owner-login-submit"
                    type="submit"
                    disabled={submitting || googleLoading}
                    className="glass-tinted inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <span>Entrando…</span>
                    ) : (
                      <>
                        <ThreeUIAnimatedText text="Entrar al panel" />
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                )}
              </form>
            </>
          )}

          {onBackToLanding && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-black/[0.08] pt-4">
              <button
                type="button"
                onClick={onBackToLanding}
                className="btn-inactive-hover inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#5c5c61]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Volver a la portada</span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
