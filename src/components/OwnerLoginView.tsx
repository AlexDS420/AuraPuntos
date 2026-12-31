import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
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
import { DEFAULT_ACCENT_COLOR } from '../utils/paletteLogic';
import { GoogleSignInButton, useGoogleAuthEnabled } from './GoogleSignInButton';
import {
  ConnectedGoogleProfile,
  OwnerCustomizeFields,
  OwnerRegisterStep,
} from './OwnerCustomizeFields';
import './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/foundation.css';
import { ThemeSwitch, Wordmark } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Masthead';
import { useLandingTheme } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/useLandingTheme';
import { OwnerPassPreview } from './OwnerPassPreview';
import './OwnerLoginView.css';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

type OwnerAuthTab = 'login' | 'register';

interface OwnerLoginViewProps {
  businessName: string;
  businessLogoUrl?: string;
  initialBusinessType?: BusinessType;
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
  initialBusinessType = 'Café',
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
  const [loginEmail, setLoginEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regOwnerRole, setRegOwnerRole] = useState('Dueño');
  const [regAccentColor, setRegAccentColor] = useState(DEFAULT_ACCENT_COLOR);
  const [businessType, setBusinessType] = useState<BusinessType>(initialBusinessType);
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

  const { theme, toggleTheme } = useLandingTheme();
  const busy = submitting || googleLoading;
  const heading = useRef<HTMLHeadingElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const lastStep = useRef(registerStep);

  useEffect(() => {
    if (lastStep.current !== registerStep && isRegisterTab) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    lastStep.current = registerStep;
  }, [registerStep, isRegisterTab]);

  useEffect(() => {
    if (error) errorMessage.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  function chooseTab(next: OwnerAuthTab) {
    if (next === authTab || busy) return;
    setAuthTab(next);
    setShowPassword(false);
    setError(null);
  }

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

    const check = validateOwnerLoginInput({ email: loginEmail, password: loginPassword, requireEmail });
    if (!check.ok) {
      setError(check.error ?? 'Revisa tus credenciales.');
      return;
    }
    setSubmitting(true);
    const res = await loginOwner({
      email: check.email || undefined,
      password: loginPassword,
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

  const title = statusLoading ? 'Verificando acceso' : isRegisterTab ? 'Registra tu negocio' : 'Inicia sesión';
  const namedBusiness = businessName.trim() && businessName !== 'AuraPuntos';
  const loginDescription = namedBusiness ? `Panel de ${businessName}` : 'Accede al panel de tu negocio.';

  return (
    <div className="aura-landing ap-access" data-theme={theme} data-register={isRegisterTab} id="top">
      <header className="ap-access-header">
        <Wordmark onHome={onBackToLanding} disabled={busy} />
        <ThemeSwitch theme={theme} onThemeChange={toggleTheme} />
        {onBackToLanding && (
          <button type="button" className="ap-access-home" disabled={busy} onClick={onBackToLanding}>
            <ArrowLeft size={17} aria-hidden="true" /> Portada
          </button>
        )}
      </header>

      <main className="ap-access-main">
        <OwnerPassPreview
          businessType={isRegisterTab ? businessType : initialBusinessType}
          name={isRegisterTab ? regBusinessName : ''}
          color={isRegisterTab && registerStep > 1 ? regAccentColor : undefined}
        />
        <section className="ap-auth-sheet" aria-labelledby="owner-auth-title">
          <div className="ap-auth-heading">
            {!isRegisterTab && businessLogoUrl && <img src={businessLogoUrl} alt="" />}
            <div>
              <h1 id="owner-auth-title" tabIndex={-1} ref={heading}>{title}</h1>
              {!isRegisterTab && !statusLoading && <p>{loginDescription}</p>}
            </div>
          </div>

          {statusLoading ? (
            <div className="ap-auth-loading" role="status" aria-label="Cargando acceso" aria-busy="true">
              <span /><span /><span />
            </div>
          ) : statusError ? (
            <>
              <p role="alert" className="ap-auth-error">{statusError}</p>
              <button type="button" className="ap-auth-next" onClick={onRetryStatus}>Reintentar</button>
            </>
          ) : (
            <>
              <div className="ap-auth-choice" role="group" aria-label="Acceso de dueño">
                <button type="button" aria-pressed={!isRegisterTab} disabled={busy} onClick={() => chooseTab('login')}>Iniciar sesión</button>
                <button type="button" aria-pressed={isRegisterTab} disabled={busy} onClick={() => chooseTab('register')}>Crear mi negocio</button>
              </div>

              <form onSubmit={handleSubmit} noValidate aria-busy={busy}>
                <fieldset disabled={busy} className="ap-access-fields">
                  {isRegisterTab ? (
                    <OwnerCustomizeFields
                      step={registerStep}
                      onStepChange={(next) => {
                        setRegisterStep(next);
                        setError(null);
                      }}
                      businessName={regBusinessName}
                      onChangeBusinessName={setRegBusinessName}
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
                        <div className="ap-auth-or">o con tu correo</div>
                      </>}
                      {requireEmail && (
                        <div className="ap-field">
                          <label htmlFor="owner-email">Correo electrónico</label>
                          <div className="ap-input">
                            <Mail size={18} aria-hidden="true" />
                            <input id="owner-email" name="email" type="email" autoComplete="username"
                              value={loginEmail} onChange={e => { setLoginEmail(e.target.value); setError(null); }}
                              placeholder="tu@negocio.com" required />
                          </div>
                        </div>
                      )}
                      <div className="ap-field">
                        <label htmlFor="owner-password">Contraseña</label>
                        <div className="ap-input">
                          <Lock size={18} aria-hidden="true" />
                          <input id="owner-password" name="password" type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password" value={loginPassword}
                            onChange={e => { setLoginPassword(e.target.value); setError(null); }}
                            placeholder="Tu contraseña" required />
                          <button type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            onClick={() => setShowPassword(prev => !prev)}>
                            {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                  {error && <p ref={errorMessage} className="ap-auth-error" role="alert">{error}</p>}

                  <div className="ap-auth-actions">
                    {isRegisterTab && registerStep > 1 && (
                      <button type="button" className="ap-auth-back" onClick={() => {
                        setRegisterStep(registerStep === 3 ? 2 : 1);
                        setError(null);
                      }}>
                        <ArrowLeft size={17} aria-hidden="true" /> Atrás
                      </button>
                    )}
                    <button type="submit" className="ap-auth-next" disabled={busy}>
                      {isRegisterTab
                        ? registerStep < 3 ? 'Continuar' : submitting ? 'Creando negocio…' : 'Crear y entrar'
                        : submitting ? 'Entrando…' : 'Entrar al panel'}
                      {!busy && <ArrowRight size={18} aria-hidden="true" />}
                    </button>
                  </div>
                </fieldset>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
