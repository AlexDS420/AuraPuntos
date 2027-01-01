import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toCanvas } from 'html-to-image';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
import type { AppAspectMode, BusinessType, LoyaltyState } from '../types/loyalty';
import { LANDING_PLANS, type LandingPlanId, type LandingBillingCycle, validateLandingInquiryInput } from '../utils/landingLogic';
import { createIndependentBusinessState, registerMemberInState } from '../utils/loyaltyLogic';
import { buildAccentCssVariables } from '../utils/paletteLogic';
import { customerPassDetails, DashboardPass } from './DashboardPass';
import { LiquidGlassDefs } from './LiquidGlassDefs';
import { CashierView } from './CashierView';
import './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/foundation.css';
import { PREVIEW_INDUSTRIES } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/catalog';
import { useLandingTheme } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/useLandingTheme';
import { useSectionReveal } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/useSectionReveal';
import { Masthead } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Masthead';
import { ScreenTheme } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Handset';
import { Hero, Invitation } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Hero';
import { Intro, Impact, Gallery } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Editorial';
import { Features } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Features';
import { Journey, BrandPreview } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Journey';
import { Timeline } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Timeline';
import { Pricing, type Audience } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Pricing';
import { Industries } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Industries';
import { Rewards, FAQ, Contact } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Closing';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
type InquiryError = Pick<ReturnType<typeof validateLandingInquiryInput>, 'field'> & { message: string };

function showSection(id: string, block: ScrollLogicalPosition = 'start') {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ behavior: motion(), block, inline: 'start' });
}

async function capturePreview(node: HTMLElement) {
  const canvas = await toCanvas(node, { pixelRatio: 2, skipFonts: true });
  return { src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}

interface AuraLandingViewProps {
  onOpenOwnerRegister: (businessType: BusinessType) => void;
  onOpenOwnerLogin: (businessType: BusinessType) => void;
}

export function AuraLandingView({
  onOpenOwnerRegister: openRegistration,
  onOpenOwnerLogin: openLogin,
}: AuraLandingViewProps) {
  const root = useRef<HTMLDivElement>(null);
  useSectionReveal(root);
  // On a direct visit the browser can look for the fragment before React mounts.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id.startsWith('landing-') && !id.startsWith('ap-')) return;
    const section = document.getElementById(id);
    if (!section || !root.current?.contains(section)) return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled && window.scrollY === 0 && window.location.hash === '#' + id) {
        section.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    });
    return () => { cancelled = true; };
  }, []);
  const { theme, toggleTheme } = useLandingTheme({ landing: true });
  // Keep product screens in contrast with the surrounding page.
  const screenTheme = theme === 'light' ? 'dark' : 'light';
  const [previewAspect, setPreviewAspect] = useState<AppAspectMode>(PREVIEW_INDUSTRIES[0].aspectMode);
  const [previewAccent, setPreviewAccent] = useState(PREVIEW_INDUSTRIES[0].accentHex);
  const [selectedIndustryId, setSelectedIndustryId] = useState<string>('cafe');
  const cashierCaptureRef = useRef<HTMLDivElement>(null);

  const [audience, setAudience] = useState<Audience>('Todos');
  const [cycle, setCycle] = useState<LandingBillingCycle>('annual');
  const [leadName, setLeadName] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadBusinessType, setLeadBusinessType] = useState<BusinessType>('Café');
  const onOpenOwnerRegister = () => openRegistration(leadBusinessType);
  const onOpenOwnerLogin = () => openLogin(leadBusinessType);
  const [leadPlan, setLeadPlan] = useState<LandingPlanId>('negocio');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadError, setLeadError] = useState<InquiryError | null>(null);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSuccessMessage, setLeadSuccessMessage] = useState<string | null>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (leadSuccessMessage) confirmation.current?.focus();
  }, [leadSuccessMessage]);

  const fieldProps = (name: NonNullable<InquiryError['field']>) => ({
    name,
    'aria-invalid': leadError?.field === name || undefined,
    'aria-describedby': leadError?.field === name ? 'lead-error' : undefined,
  });
  const errorMessage = (field?: InquiryError['field']) => leadError && leadError.field === field && (
    <p id="lead-error" role="alert" className="mt-2 rounded-[13px] border border-red-200 px-3.5 py-2.5 text-[13px] font-medium">
      {leadError.message}
    </p>
  );

  const selectedIndustry =
    PREVIEW_INDUSTRIES.find((p) => p.id === selectedIndustryId) ?? PREVIEW_INDUSTRIES[0];

  const previewCssVars = useMemo(
    () => buildAccentCssVariables(previewAccent, previewAspect) as React.CSSProperties,
    [previewAccent, previewAspect],
  );

  const previewSample = useMemo(() => {
    const base: LoyaltyState = createIndependentBusinessState({
      businessId: `preview-${selectedIndustry.id}`,
      businessName: selectedIndustry.businessName,
      ownerName: 'Dueño',
      ownerEmail: 'hola@aurapuntos.app',
      accentColor: previewAccent,
      businessType: selectedIndustry.businessType,
    });
    const reg = registerMemberInState(base, {
      name: selectedIndustry.memberName,
      phone: '999 888 777',
      whatsappOptIn: true,
    });
    const member = {
      ...(reg.member ?? {
        id: 'preview-mem',
        code: 'AP-0800',
        cardLastFour: '0800',
        name: selectedIndustry.memberName,
        phone: '999 888 777',
        points: selectedIndustry.points,
        totalEarned: selectedIndustry.points,
        totalSpent: 150,
        visits: 4,
        checkedIn: true,
        whatsappOptIn: true,
        joinedAt: '2026-12-01T12:00:00Z',
        lastVisitAt: '2026-12-29T12:00:00Z',
      }),
      points: selectedIndustry.points,
      visits: 4,
    };
    return {
      member,
      state: {
        ...reg.nextState,
        config: {
          ...base.config,
          name: selectedIndustry.businessName,
          accentColor: previewAccent,
          aspectMode: previewAspect,
        },
        members: [member],
        activeMemberId: member.id,
        branches: reg.nextState.branches.map((branch) => ({ ...branch, isOpen: true })),
        registers: reg.nextState.registers.map((register) => ({
          ...register,
          hasPassword: true,
          passwordHash: 'preview-capture-only',
          isOpen: true,
        })),
      },
    };
  }, [selectedIndustry, previewAccent, previewAspect]);

  const { passProps } = customerPassDetails(previewSample.state, previewSample.member);
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const media = matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  // Release the offscreen register after capture. Never show stale images for a new business.
  const [capture, setCapture] = useState<{
    sample: typeof previewSample;
    theme: typeof theme;
    desktop: boolean;
    cashier: Awaited<ReturnType<typeof capturePreview>> | null;
  } | null>(null);
  const preview = capture?.sample === previewSample && capture.theme === screenTheme && capture.desktop === desktop ? capture : null;

  useEffect(() => {
    const cashierNode = cashierCaptureRef.current;
    if (!cashierNode) return;

    let isCurrentCapture = true;
    const captureCashier = async () => {
      try {
        if ('fonts' in document) await document.fonts.ready;
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        if (!isCurrentCapture) return;
        const cashier = await capturePreview(cashierNode);
        if (isCurrentCapture) setCapture({ sample: previewSample, desktop, theme: screenTheme, cashier });
      } catch {
        if (isCurrentCapture) {
          setCapture({ sample: previewSample, desktop, theme: screenTheme, cashier: null });
        }
      }
    };

    void captureCashier();
    return () => {
      isCurrentCapture = false;
    };
  }, [previewSample, screenTheme, desktop]);

  const handleSelectIndustry = (id: string) => {
    const preset = PREVIEW_INDUSTRIES.find(item => item.id === id);
    if (!preset) return;
    setSelectedIndustryId(preset.id);
    setPreviewAccent(preset.accentHex);
    setPreviewAspect(preset.aspectMode);
    setLeadBusinessType(preset.businessType);
  };

  const previewIndustry = (id: string) => {
    handleSelectIndustry(id);
    showSection('ap-card-example', 'center');
  };

  const handleSelectPlan = (planId: LandingPlanId) => {
    if (planId === 'inicial') {
      onOpenOwnerRegister();
      return;
    }
    setLeadPlan(planId);
    setLeadError(null);
    setLeadSuccessMessage(null);
    showSection('landing-contacto');
  };

  const handleInquirySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (leadSubmitting) return;
    setLeadError(null);
    setLeadSuccessMessage(null);

    const check = validateLandingInquiryInput({
      name: leadName,
      businessName: leadBusiness,
      email: leadEmail,
      phone: leadPhone,
      businessType: leadBusinessType,
      planId: leadPlan,
      notes: [
        'Rubro de negocio · ' + leadBusinessType,
        leadPlan === 'inicial' ? '' : 'Facturación ' + (cycle === 'annual' ? 'anual' : 'mensual'),
        leadNotes.trim(),
      ].filter(Boolean).join('\n'),
    });
    if (!check.ok || !check.cleaned) {
      setLeadError({ field: check.field, message: check.error ?? 'Revisa los datos ingresados.' });
      const invalid = check.field && e.currentTarget.elements.namedItem(check.field);
      if (invalid instanceof HTMLInputElement) invalid.focus();
      return;
    }

    setLeadSubmitting(true);
    try {
      const res = await fetch('/api/landing/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(check.cleaned),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setLeadError({ message: data.error ?? 'No se pudo enviar tu solicitud. Intenta nuevamente.' });
        return;
      }
      setLeadSuccessMessage(
        data.message ?? 'Solicitud recibida. Te contactaremos pronto para activar tu cuenta.',
      );
      setLeadName('');
      setLeadBusiness('');
      setLeadEmail('');
      setLeadPhone('');
      setLeadNotes('');
    } catch {
      setLeadError({ message: 'No se pudo conectar con el servidor. Intenta de nuevo en unos segundos.' });
    } finally {
      setLeadSubmitting(false);
    }
  };

  return (
    <div ref={root} id="top" className="aura-landing" data-theme={theme}>
      <LiquidGlassDefs />
      <Masthead onLogin={onOpenOwnerLogin} theme={theme} onThemeChange={toggleTheme} />
      <main id="ap-content" tabIndex={-1}>
        <ScreenTheme.Provider value={screenTheme}>
        <Hero onRegister={onOpenOwnerRegister} onPromo={() => {
          setAudience('Empresarial');
          setCycle('annual');
          requestAnimationFrame(() => showSection('ap-plan-negocio'));
        }} />
        <Intro onChoose={previewIndustry} />
        <Features onRegister={onOpenOwnerRegister} />
        <Journey sample={previewSample.state} cashier={preview?.cashier ?? null} />
        <Timeline />
        <Impact />
        <BrandPreview
          industry={selectedIndustryId} onChoose={handleSelectIndustry}
          accent={previewAccent} onAccent={(accent) => {
            setPreviewAccent(accent);
            setPreviewAspect('color');
          }}
          aspect={previewAspect} onAspect={setPreviewAspect}
        >
          {(finalStep) => <div className="aura-theme-preview" style={previewCssVars} data-aspect={previewAspect}
            id={finalStep ? 'ap-card-example' : undefined} tabIndex={finalStep ? -1 : undefined}>
            <DashboardPass {...passProps} caption={previewSample.member.visits + ' visitas'} />
          </div>}
        </BrandPreview>
        <Invitation onRegister={onOpenOwnerRegister} onLogin={onOpenOwnerLogin} />
        </ScreenTheme.Provider>
        <Pricing onSelect={handleSelectPlan} audience={audience} setAudience={setAudience}
          cycle={cycle} setCycle={setCycle} />
        <Industries items={PREVIEW_INDUSTRIES} onChoose={previewIndustry} />
        <Rewards />
        <FAQ />
        <Gallery />
      </main>
      <Contact onRegister={onOpenOwnerRegister} onLogin={onOpenOwnerLogin}>
        <div>
          {leadSuccessMessage ? (
            <div
              role="status"
              tabIndex={-1}
              ref={confirmation}
              className="surface-inset flex h-full flex-col justify-center rounded-[20px] p-6 sm:p-8"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-current">
                Solicitud enviada
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-current">
                {leadSuccessMessage}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onOpenOwnerRegister}
                  className="ap-button"
                >
                  Crear mi negocio ahora
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLeadSuccessMessage(null);
                    requestAnimationFrame(() => document.getElementById('lead-name')?.focus());
                  }}
                  className="ap-button secondary"
                >
                  Enviar otra consulta
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInquirySubmit} className="space-y-4" noValidate aria-busy={leadSubmitting}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lead-name"
                    className="block text-[12px] font-semibold text-current"
                  >
                    Tu nombre *
                  </label>
                  <input
                    id="lead-name"
                    {...fieldProps('name')}
                    autoComplete="name"
                    type="text"
                    value={leadName}
                    onChange={(e) => {
                      setLeadName(e.target.value);
                      if (leadError?.field === 'name') setLeadError(null);
                    }}
                    placeholder="Nombre y apellido"
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                    required
                  />
                  {errorMessage('name')}
                </div>
                <div>
                  <label
                    htmlFor="lead-business"
                    className="block text-[12px] font-semibold text-current"
                  >
                    Nombre de tu local *
                  </label>
                  <input
                    id="lead-business"
                    {...fieldProps('businessName')}
                    autoComplete="organization"
                    type="text"
                    value={leadBusiness}
                    onChange={(e) => {
                      setLeadBusiness(e.target.value);
                      if (leadError?.field === 'businessName') setLeadError(null);
                    }}
                    placeholder="Ej. Café Origen"
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                    required
                  />
                  {errorMessage('businessName')}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lead-email"
                    className="block text-[12px] font-semibold text-current"
                  >
                    Correo electrónico
                  </label>
                  <input
                    id="lead-email"
                    {...fieldProps('email')}
                    autoComplete="email"
                    spellCheck={false}
                    type="email"
                    value={leadEmail}
                    onChange={(e) => {
                      setLeadEmail(e.target.value);
                      if (leadError?.field === 'email') setLeadError(null);
                    }}
                    placeholder="hola@tunegocio.com"
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                  />
                  {errorMessage('email')}
                </div>
                <div>
                  <label
                    htmlFor="lead-phone"
                    className="block text-[12px] font-semibold text-current"
                  >
                    WhatsApp
                  </label>
                  <input
                    id="lead-phone"
                    {...fieldProps('phone')}
                    autoComplete="tel"
                    type="tel"
                    value={leadPhone}
                    onChange={(e) => {
                      setLeadPhone(e.target.value);
                      if (leadError?.field === 'phone' || (!leadEmail && leadError?.field === 'email')) setLeadError(null);
                    }}
                    placeholder="+51 999 123 456"
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px] tabular-nums"
                  />
                  {errorMessage('phone')}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lead-type"
                    className="block text-[12px] font-semibold text-current"
                  >
                    Tipo de negocio
                  </label>
                  <select
                    id="lead-type"
                    value={leadBusinessType}
                    onChange={(e) => setLeadBusinessType(e.target.value as BusinessType)}
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="lead-plan"
                    className="block text-[12px] font-semibold text-current"
                  >
                    Plan de interés
                  </label>
                  <select
                    id="lead-plan"
                    value={leadPlan}
                    onChange={(e) => setLeadPlan(e.target.value as LandingPlanId)}
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                  >
                    {LANDING_PLANS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                {leadPlan !== 'inicial' && (
                  <label className="mb-4 flex items-center justify-between gap-3">
                    Facturación
                    <select value={cycle} onChange={event => setCycle(event.target.value as LandingBillingCycle)}
                      className="ios-input min-h-[44px] px-4">
                      <option value="monthly">Mensual</option>
                      <option value="annual">Anual</option>
                    </select>
                  </label>
                )}
                <label
                  htmlFor="lead-notes"
                  className="block text-[12px] font-semibold text-current"
                >
                  ¿Cuántas sucursales o cajas manejas? (opcional)
                </label>
                <input
                  id="lead-notes"
                  type="text"
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Ej. 2 locales con 2 cajas cada uno"
                  className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                />
              </div>

              {errorMessage()}

              <button
                type="submit"
                disabled={leadSubmitting}
                className="ap-button"
              >
                {leadSubmitting ? 'Enviando solicitud…' : 'Solicitar asesoría para mi negocio'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </Contact>

      {!preview && <div className="landing-capture-stage" aria-hidden="true" inert>
        <div style={previewCssVars} data-aspect={previewAspect}>
          <div ref={cashierCaptureRef} className="aura-app owner-app ap-register-preview" data-theme={screenTheme}>
            <div className="owner-main">
              <CashierView
                state={previewSample.state}
                unlockedRegisterId={previewSample.state.registers[0]?.id ?? null}
                onUnlockRegister={async () => ({ ok: true })}
                onOpenSetRegisterPassword={() => undefined}
                onLock={() => undefined}
                onAwardPoints={async () => ({ ok: true })}
                onResolveRedemption={() => undefined}
                onToggleDoublePoints={() => undefined}
                onOpenLedger={() => undefined}
                onSelectTransaction={() => undefined}
              />
            </div>
          </div>
        </div>
      </div>}
    </div>
  );
}
