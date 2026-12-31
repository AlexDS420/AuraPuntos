import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Check,
  CheckCircle2,
  Menu,
  Pause,
  Play,
  ShieldCheck,
  Store,
  Zap,
  X,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS, GLASS_BACKDROP_IMAGE } from '../data/seed';
import { AppAspectMode, BusinessType, LoyaltyState } from '../types/loyalty';
import {
  LANDING_PLANS,
  LandingBillingCycle,
  LandingPlanId,
  getPlanDisplayPrice,
  validateLandingInquiryInput,
} from '../utils/landingLogic';
import { createIndependentBusinessState, registerMemberInState } from '../utils/loyaltyLogic';
import { DASHBOARD_PALETTES, buildAccentCssVariables } from '../utils/paletteLogic';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { LiquidCard } from './LiquidCard';
import { LiquidGlassDefs } from './LiquidGlassDefs';
import { ThreeUIAnimatedText, ThreeUISparkleIcon } from './ThreeUIButtonContent';
import { CashierView } from './CashierView';

import HERO_COUNTER_IMAGE from '../assets/images/hero_aurapuntos_counter_1798652013153.jpg';
import RUBRO_CAFE_IMAGE from '../assets/images/rubro_cafeteria_bar_1798652012082.jpg';
import RUBRO_BARBER_IMAGE from '../assets/images/rubro_barberia_salon_1798652012680.jpg';
import RUBRO_BAKERY_IMAGE from '../assets/images/rubro_panaderia_boutique_1798652013274.jpg';
import REWARD_CAPPUCCINO_IMAGE from '../assets/images/reward_cappuccino_1798573003601.jpg';
import REWARD_COLD_BREW_IMAGE from '../assets/images/reward_cold_brew_1798573005061.jpg';
import REWARD_CAKE_IMAGE from '../assets/images/reward_coffee_cake_1798573005216.jpg';
import REWARD_BRUNCH_IMAGE from '../assets/images/reward_brunch_two_1798573005274.jpg';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];
const LANDING_NAV_ITEMS = [
  { href: '#landing-premios', label: 'Premios' },
  { href: '#landing-capacidades', label: 'Sistema' },
  { href: '#landing-recorrido', label: 'Vistas' },
  { href: '#landing-flujo', label: 'Cómo funciona' },
  { href: '#landing-planes', label: 'Planes' },
  { href: '#landing-contacto', label: 'Contacto' },
];

const REWARD_EXAMPLES = [
  {
    name: 'Un café de la casa',
    detail: 'Ideal para celebrar una visita frecuente.',
    image: REWARD_CAPPUCCINO_IMAGE,
    alt: 'Capuchino con arte latte servido en una taza blanca',
  },
  {
    name: 'Cold brew de temporada',
    detail: 'Un premio fresco para los días de calor.',
    image: REWARD_COLD_BREW_IMAGE,
    alt: 'Cold brew con leche en vaso de vidrio',
  },
  {
    name: 'Porción de torta',
    detail: 'Convierte un antojo en la próxima visita.',
    image: REWARD_CAKE_IMAGE,
    alt: 'Porción de torta artesanal acompañada de café',
  },
  {
    name: 'Brunch para compartir',
    detail: 'Un premio especial para tus mejores clientes.',
    image: REWARD_BRUNCH_IMAGE,
    alt: 'Brunch con croissants y bebidas en una mesa de cafetería',
  },
];

interface PreviewIndustryPreset {
  id: string;
  label: string;
  businessName: string;
  businessType: BusinessType;
  accentHex: string;
  aspectMode: AppAspectMode;
  memberName: string;
  points: number;
  imageUrl: string;
  imageAlt: string;
}

const PREVIEW_INDUSTRIES: PreviewIndustryPreset[] = [
  {
    id: 'cafe',
    label: 'Café y Espresso',
    businessName: 'Café Origen',
    businessType: 'Café',
    accentHex: '#059669',
    aspectMode: 'color',
    memberName: 'Camila Torres',
    points: 27,
    imageUrl: RUBRO_CAFE_IMAGE,
    imageAlt: 'Barra de café de especialidad preparando espresso y arte latte',
  },
  {
    id: 'barberia',
    label: 'Barbería y Estudio',
    businessName: 'Navaja & Co.',
    businessType: 'Barbería',
    accentHex: '#e6192e',
    aspectMode: 'dark',
    memberName: 'Mateo Salcedo',
    points: 42,
    imageUrl: RUBRO_BARBER_IMAGE,
    imageAlt: 'Estudio moderno de barbería con sillón minimalista e iluminación natural',
  },
  {
    id: 'panaderia',
    label: 'Panadería y Boutique',
    businessName: 'Panadería Aurora',
    businessType: 'Panadería',
    accentHex: '#7c3aed',
    aspectMode: 'dark',
    memberName: 'Valeria Paredes',
    points: 18,
    imageUrl: RUBRO_BAKERY_IMAGE,
    imageAlt: 'Mostrador artesanal con croissants dorados y pan de masa madre',
  },
];

interface AuraLandingViewProps {
  onOpenOwnerRegister: () => void;
  onOpenOwnerLogin: () => void;
}

export function AuraLandingView({
  onOpenOwnerRegister,
  onOpenOwnerLogin,
}: AuraLandingViewProps) {
  const [pricingAudience, setPricingAudience] = useState<'individual' | 'enterprise'>('individual');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewAspect, setPreviewAspect] = useState<AppAspectMode>('dark');
  const [previewAccent, setPreviewAccent] = useState<string>('#e6192e');
  const [selectedIndustryId, setSelectedIndustryId] = useState<string>('cafe');
  const [billingCycle, setBillingCycle] = useState<LandingBillingCycle>('annual');
  const [heroImgError, setHeroImgError] = useState(false);
  const [failedRubroIds, setFailedRubroIds] = useState<Record<string, boolean>>({});
  const [productCardScreenshot, setProductCardScreenshot] = useState<string | null>(null);
  const [cashierScreenshot, setCashierScreenshot] = useState<string | null>(null);
  const [promoPaused, setPromoPaused] = useState(false);
  const productCardCaptureRef = useRef<HTMLDivElement>(null);
  const cashierCaptureRef = useRef<HTMLDivElement>(null);

  // Contact / Lead Form State
  const [leadName, setLeadName] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadBusinessType, setLeadBusinessType] = useState<BusinessType>('Café');
  const [leadPlan, setLeadPlan] = useState<LandingPlanId>('negocio');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSuccessMessage, setLeadSuccessMessage] = useState<string | null>(null);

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
      config: {
        ...base.config,
        name: selectedIndustry.businessName,
        accentColor: previewAccent,
        aspectMode: previewAspect,
      },
      member,
      rewards: base.rewards,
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
          passwordHash: 'demo-capture-only',
          isOpen: true,
        })),
      },
    };
  }, [selectedIndustry, previewAccent, previewAspect]);

  useEffect(() => {
    const cardNode = productCardCaptureRef.current;
    const cashierNode = cashierCaptureRef.current;
    if (!cardNode || !cashierNode) return;

    let isCurrentCapture = true;
    const captureCard = async () => {
      try {
        if ('fonts' in document) await document.fonts.ready;
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        const captureOptions = {
          pixelRatio: 2,
          waitForFonts: true,
          backgroundColor: '#f2f2f7',
        } as const;
        const [cardImage, cashierImage] = await Promise.all([
          toPng(cardNode, captureOptions),
          toPng(cashierNode, captureOptions),
        ]);
        if (isCurrentCapture) {
          setProductCardScreenshot(cardImage);
          setCashierScreenshot(cashierImage);
        }
      } catch {
        if (isCurrentCapture) {
          setProductCardScreenshot(null);
          setCashierScreenshot(null);
        }
      }
    };

    void captureCard();
    return () => {
      isCurrentCapture = false;
    };
  }, [previewSample]);

  const handleSelectIndustry = (preset: PreviewIndustryPreset) => {
    setSelectedIndustryId(preset.id);
    setPreviewAccent(preset.accentHex);
    setPreviewAspect(preset.aspectMode);
    setLeadBusinessType(preset.businessType);
  };

  const handleSelectPlan = (planId: LandingPlanId) => {
    if (planId === 'inicial') {
      onOpenOwnerRegister();
      return;
    }
    setLeadPlan(planId);
    setLeadSuccessMessage(null);
    const el = document.getElementById('landing-contacto');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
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
      notes: leadNotes,
    });
    if (!check.ok || !check.cleaned) {
      setLeadError(check.error ?? 'Revisa los datos ingresados.');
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
        setLeadError(data.error ?? 'No se pudo enviar tu solicitud. Intenta nuevamente.');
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
      setLeadError('No se pudo conectar con el servidor. Intenta de nuevo en unos segundos.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  return (
    <div id="top" className="aura-fitpulse relative min-h-screen" data-landing-style="fitpulse-inspired">
      <LiquidGlassDefs />

      <div className="ambient-canvas" aria-hidden="true">
        <img src={GLASS_BACKDROP_IMAGE} alt="" className="ambient-canvas-img" />
      </div>

      <div className="scroll-edge-top" aria-hidden="true" />

      {/* Strict 3-Zone Top Bar matching AuraPuntos Signature Header */}
      <header className="pointer-events-none sticky top-0 z-40 bg-gradient-to-b from-[#f2f2f7]/95 via-[#f2f2f7]/80 to-transparent px-3 pb-2 pt-[max(0.45rem,env(safe-area-inset-top))] backdrop-blur-[2px] sm:px-6 sm:pt-3">
        <div className="landing-promo-banner pointer-events-auto mx-auto mb-2 max-w-[1120px]" aria-label="Promoción del plan Negocio">
          <span className="sr-only">Promoción del plan Negocio: S/ 66 al mes con facturación anual.</span>
          <div className="landing-promo-marquee" aria-hidden="true">
            <div className="landing-promo-track" style={{ animationPlayState: promoPaused ? 'paused' : 'running' }}>
              <span>Promoción Negocio · S/ 66 al mes con facturación anual · Clientes y movimientos ilimitados</span>
              <span>Promoción Negocio · S/ 66 al mes con facturación anual · Clientes y movimientos ilimitados</span>
            </div>
          </div>
          <button
            type="button"
            className="landing-promo-toggle"
            aria-label={promoPaused ? 'Reanudar animación de promoción' : 'Pausar animación de promoción'}
            aria-pressed={promoPaused}
            onClick={() => setPromoPaused((paused) => !paused)}
          >
            {promoPaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        <div className="threeui-header-bar pointer-events-auto mx-auto flex h-[50px] max-w-[1120px] items-center justify-between gap-8 rounded-full px-4 sm:h-[58px] sm:px-5">
          {/* Zone 1: Single-element Brand wordmark */}
          <a
            href="#top"
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[16px] font-bold tracking-[-0.03em] text-white sm:text-[17px]"
          >
            <ThreeUISparkleIcon lit className="h-[18px] w-[18px] sm:h-[20px] sm:w-[20px]" />
            <span>
              <ThreeUIAnimatedText text="AuraPuntos" />
            </span>
          </a>

          {/* Zone 2: 4 Single-line typography links */}
          <nav
            aria-label="Secciones de AuraPuntos"
            className="hidden items-center gap-7 md:flex"
          >
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="whitespace-nowrap shrink-0 text-[13px] font-medium text-white/80 transition-colors hover:text-white hover:underline hover:underline-offset-[6px]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={onOpenOwnerRegister}
            className="brand-header-ctrl hidden min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold transition-all md:inline-flex"
          >
            <span>Crear mi negocio</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={mobileNavOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileNavOpen}
            aria-controls="landing-mobile-nav"
            onClick={() => setMobileNavOpen((open) => !open)}
            className="aura-mobile-menu-trigger inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full md:hidden"
          >
            {mobileNavOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        <nav
          id="landing-mobile-nav"
          aria-label="Secciones de AuraPuntos"
          className={`aura-mobile-nav pointer-events-auto mx-auto mt-2 max-w-[1120px] rounded-[22px] p-3 md:hidden ${mobileNavOpen ? 'block' : 'hidden'}`}
        >
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-[44px] items-center rounded-[14px] px-3 text-[14px] font-medium"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onOpenOwnerRegister();
            }}
            className="brand-header-ctrl mt-1 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] px-4 text-[13px] font-semibold"
          >
            Crear mi negocio
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      </header>

      <main className="mx-auto max-w-[1120px] space-y-20 px-4 pb-24 pt-7 sm:px-6 sm:pt-12 lg:space-y-24 lg:pt-14">
        {/* ============================================================
            HERO SPLIT: Value Proposition + Live Brand Playground
            ============================================================ */}
        <section className="aura-hero grid grid-cols-1 items-start gap-9 lg:grid-cols-12 lg:items-center lg:gap-12">
          {/* Left Copy & Actions */}
          <div className="aura-hero-copy space-y-6 lg:col-span-6">
            <div className="aura-hero-copy-block space-y-3.5">
              <p className="text-[13px] font-medium text-[#5c5c61]">
                Fidelización digital para negocios físicos
              </p>
              <h1 className="max-w-[17ch] text-[clamp(2.2rem,4.1vw,3.45rem)] font-bold leading-[1.06] tracking-[-0.035em] text-[#111113]">
                Tus clientes vuelven por el premio.
              </h1>
              <p className="max-w-[52ch] text-[15.5px] leading-relaxed text-[#5c5c61] sm:text-[16.5px]">
                Cambia las tarjetas de papel por un programa de puntos con QR. Suma desde caja, muestra cuánto falta para el premio y convierte una visita en la próxima.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenOwnerRegister}
                className="threeui-btn inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-6 text-[14.5px] font-semibold"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <ThreeUIAnimatedText text="Crear mi negocio gratis" />
              </button>
              <button
                type="button"
                onClick={onOpenOwnerLogin}
                className="btn-secondary inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold text-[#111113]"
              >
                <span>Ya tengo cuenta</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-[13px] text-[#5c5c61]">
              Sin apps que descargar ni instalación técnica. Tus clientes escanean el QR en tu mostrador.
            </p>

          </div>

          {/* Right Hero Photography + Interactive Live AuraPuntos Theme Showcase */}
          <div className="aura-hero-visual space-y-4 lg:col-span-6">
            <div className="aura-hero-artwork relative mx-auto w-full">
              <div className="surface-content overflow-hidden rounded-[26px]">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1b1b1d]">
                {!heroImgError ? (
                  <img
                    src={HERO_COUNTER_IMAGE}
                    alt="Mostrador de cafetería moderna usando tablet de caja AuraPuntos y tarjeta digital en smartphone"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="brand-fill flex h-full w-full items-center justify-center p-6 text-center text-white">
                    <div>
                      <Store className="mx-auto h-8 w-8 opacity-80" aria-hidden="true" />
                      <p className="mt-2 text-sm font-semibold">
                        Mostrador y tarjeta digital AuraPuntos
                      </p>
                    </div>
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-4 py-3 text-white">
                  <span className="truncate text-[12.5px] font-semibold">
                    Mostrador en tiempo real · Caja + Celular del cliente
                  </span>
                  <span className="shrink-0 font-mono text-[11.5px] text-white/80 tabular-nums">
                    QR + Puntos
                  </span>
                </div>
                </div>
              </div>
              <div className="aura-floating-facts" aria-label="Datos clave de AuraPuntos">
                <div className="aura-floating-fact">
                  <strong>50</strong>
                  <span>clientes en Inicial</span>
                </div>
                <div className="aura-floating-fact">
                  <strong>4</strong>
                  <span>premios iniciales</span>
                </div>
                <div className="aura-floating-fact">
                  <strong>QR</strong>
                  <span>sin instalar una app</span>
                </div>
              </div>
            </div>

            {/* Interactive Live Theme Playground (Dark vs Color + Brand Palette) */}
            <div
              className="aura-theme-preview surface-content rounded-[24px] p-4 sm:p-5"
              style={previewCssVars}
              data-aspect={previewAspect}
            >
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-[#111113]">
                    Vista previa interactiva de tu marca
                  </p>
                  <p className="text-[11.5px] text-[#5c5c61]">
                    Prueba cómo cambia tu tarjeta en modo Dark o Color
                  </p>
                </div>

                <GlassSegmentedControl
                  ariaLabel="Probar versión de aspecto"
                  size="sm"
                  value={previewAspect}
                  onChange={setPreviewAspect}
                  options={[
                    { id: 'dark', label: 'Dark' },
                    { id: 'color', label: 'Color' },
                  ]}
                />
              </div>

              <div ref={productCardCaptureRef} className="landing-card-capture">
                <LiquidCard
                  config={previewSample.config}
                  member={previewSample.member}
                  rewards={previewSample.rewards}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11.5px] font-medium text-[#5c5c61]">
                  Color del dueño:
                </span>
                <div className="flex items-center gap-2" role="group" aria-label="Colores de marca">
                  {DASHBOARD_PALETTES.slice(0, 5).map((swatch) => {
                    const active = previewAccent.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setPreviewAccent(swatch.hex)}
                        aria-label={`Color ${swatch.label}`}
                        aria-pressed={active}
                        className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition-transform ${
                          active ? 'scale-110 ring-2 ring-[#111113] ring-offset-2' : 'border-black/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="landing-premios" className="scroll-mt-[128px] space-y-7" aria-labelledby="landing-premios-title">
          <div className="flex flex-col gap-3 border-b border-black/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[12.5px] font-medium text-[#5c5c61]">La razón para volver</p>
              <h2 id="landing-premios-title" className="mt-1 max-w-[22ch] text-[25px] font-bold leading-[1.12] tracking-[-0.03em] text-[#111113] sm:text-[34px]">
                Cada visita acerca a tus clientes a algo que sí quieren.
              </h2>
            </div>
            <p className="max-w-[36ch] text-[14px] leading-relaxed text-[#5c5c61]">
              Define premios simples para tu negocio y deja que cada persona vea su avance desde el celular.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {REWARD_EXAMPLES.map((reward, index) => (
              <article key={reward.name} className={`landing-reward-editorial ${index === 1 ? 'sm:translate-y-5' : ''}`}>
                <div className="landing-reward-editorial-image-wrap">
                  <img src={reward.image} alt={reward.alt} loading="lazy" className="landing-reward-editorial-image" />
                  <span className="landing-reward-index">0{index + 1}</span>
                </div>
                <div className="pt-3">
                  <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[#111113]">{reward.name}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#5c5c61]">{reward.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ============================================================
            CAPABILITIES: Asymmetric 12-Col Bento Grid (Zero Cards Inside Cards Chaos)
            ============================================================ */}
        <section id="landing-capacidades" className="scroll-mt-[128px] space-y-6">
          <div className="flex flex-col gap-2 border-b border-black/[0.08] pb-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1">
              <p className="text-[12.5px] font-medium text-[#5c5c61]">
                Capacidades del sistema
              </p>
              <h2 className="max-w-[26ch] text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[30px]">
                Todo lo que pasa en mostrador, sincronizado al instante.
              </h2>
            </div>
            <p className="max-w-[38ch] text-[13.5px] leading-relaxed text-[#5c5c61]">
              Cada negocio opera de forma independiente con su propia base de clientes, premios,
              cajas y estética.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* 01. Wide capability */}
            <article className="surface-content flex flex-col justify-between rounded-[24px] p-6 lg:col-span-7">
              <div>
                <p className="font-mono text-[12px] font-semibold text-[#5c5c61]">01 · Tarjeta del cliente</p>
                <h3 className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                  Tarjeta QR e historial de puntos
                </h3>
                <p className="mt-2 max-w-[54ch] text-[14px] leading-relaxed text-[#5c5c61]">
                  Cada cliente ve sus puntos, visitas y avance al próximo premio desde el celular. El QR identifica su tarjeta dentro de tu negocio.
                </p>
              </div>

              <figure className="landing-product-shot mt-5" aria-label="Captura de la tarjeta digital de un cliente">
                {productCardScreenshot ? (
                  <img
                    src={productCardScreenshot}
                    alt={`Vista de demostración de la tarjeta digital de ${selectedIndustry.businessName}, con puntos y avance al premio`}
                    className="landing-product-shot-image"
                  />
                ) : (
                  <div className="landing-product-shot-placeholder" aria-hidden="true">
                    <LiquidCard
                      config={previewSample.config}
                      member={previewSample.member}
                      rewards={previewSample.rewards}
                      compact
                    />
                  </div>
                )}
                <figcaption>Vista de ejemplo del cliente · {selectedIndustry.businessName}</figcaption>
              </figure>

              <dl className="mt-6 grid grid-cols-1 divide-y divide-black/[0.07] border-t border-black/[0.07] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="py-3 sm:pr-4">
                  <dt className="text-[11.5px] text-[#5c5c61]">Acceso del cliente</dt>
                  <dd className="mt-0.5 text-[14px] font-semibold text-[#111113]">
                    QR y celular; Google desde Negocio
                  </dd>
                </div>
                <div className="py-3 sm:px-4">
                  <dt className="text-[11.5px] text-[#5c5c61]">Canje en barra</dt>
                  <dd className="mt-0.5 text-[14px] font-semibold text-[#111113]">
                    Solicitud y aprobación en vivo
                  </dd>
                </div>
                <div className="py-3 sm:pl-4">
                  <dt className="text-[11.5px] text-[#5c5c61]">Transparencia</dt>
                  <dd className="mt-0.5 text-[14px] font-semibold text-[#111113]">
                    Movimientos filtrables y avisos
                  </dd>
                </div>
              </dl>
            </article>

            {/* 02. Narrow capability */}
            <article className="surface-content flex flex-col justify-between rounded-[24px] p-6 lg:col-span-5">
              <div>
                <p className="font-mono text-[12px] font-semibold text-[#5c5c61]">02.</p>
                <h3 className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                  Sucursales y cajas con contraseña
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5c5c61]">
                  Ninguna caja se abre sin su contraseña. Crea sucursales nuevas, asigna claves
                  por caja y controla qué dispositivo está atendiendo.
                </p>
              </div>

              <figure className="landing-product-shot mt-5" aria-label="Captura de demostración de la vista de caja">
                {cashierScreenshot ? (
                  <img
                    src={cashierScreenshot}
                    alt="Vista de demostración de caja con búsqueda de cliente, suma de puntos y movimientos recientes"
                    className="landing-product-shot-image"
                  />
                ) : (
                  <div className="landing-product-shot-placeholder" aria-hidden="true">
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
                )}
                <figcaption>Vista de ejemplo del negocio · Caja y puntos</figcaption>
              </figure>
            </article>

            {/* 03. Narrow capability */}
            <article className="surface-content flex flex-col justify-between rounded-[24px] p-6 lg:col-span-5">
              <div>
                <p className="font-mono text-[12px] font-semibold text-[#5c5c61]">03.</p>
                <h3 className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                  Promociones con cupo limitado
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5c5c61]">
                  Lanza campañas rápidas como «Los primeros 20 se llevan un regalo». El cliente
                  reserva su cupo en un toque y presenta su código en caja.
                </p>
              </div>

              <div className="mt-6 space-y-2 border-t border-black/[0.07] pt-4">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#111113]">
                    2x1 en Latte de Temporada
                  </span>
                  <span className="font-mono font-semibold text-[#111113] tabular-nums">
                    6 / 20 cupos
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.08]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: '70%', backgroundColor: previewAccent }}
                  />
                </div>
              </div>
            </article>

            {/* 04. Wide industry photography showcase (interactive!) */}
            <article className="surface-content flex flex-col justify-between rounded-[24px] p-6 lg:col-span-7">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-mono text-[12px] font-semibold text-[#5c5c61]">04.</p>
                  <h3 className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                    Preconfigurado para 24 rubros distintos
                  </h3>
                </div>
                <p className="text-[12px] text-[#5c5c61]">
                  Haz clic en un rubro para previsualizarlo arriba
                </p>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PREVIEW_INDUSTRIES.map((preset) => {
                  const active = selectedIndustryId === preset.id;
                  const failed = Boolean(failedRubroIds[preset.id]);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectIndustry(preset)}
                      aria-pressed={active}
                      className={`group relative overflow-hidden rounded-[18px] text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                        active ? 'ring-2 ring-[#111113] ring-offset-2' : ''
                      }`}
                    >
                      <div className="aspect-[4/3] w-full bg-[#1b1b1d]">
                        {!failed ? (
                          <img
                            src={preset.imageUrl}
                            alt={preset.imageAlt}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedRubroIds((prev) => ({ ...prev, [preset.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#242426] text-white/75">
                            <Store className="h-6 w-6" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                        <p className="text-[13px] font-semibold leading-tight">
                          {preset.businessName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/80">{preset.label}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </article>
          </div>
        </section>

        <section id="landing-recorrido" className="landing-journey-breakout scroll-mt-[128px]" aria-labelledby="landing-journey-title">
          <div className="mx-auto max-w-[1120px] px-4 py-14 sm:px-6 sm:py-20">
            <div className="grid grid-cols-1 items-end gap-5 md:grid-cols-[1fr_auto]">
              <div>
                <p className="text-[12.5px] font-semibold text-white/65">Del mostrador al celular</p>
                <h2 id="landing-journey-title" className="mt-2 max-w-[19ch] text-[28px] font-bold leading-[1.08] tracking-[-0.035em] text-white sm:text-[40px]">
                  El cliente entiende sus puntos. Tú ves cada movimiento.
                </h2>
              </div>
              <p className="max-w-[35ch] text-[14px] leading-relaxed text-white/70">
                AuraPuntos conecta la atención diaria con una tarjeta digital y un panel de caja fácil de seguir.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <figure className="landing-journey-shot lg:col-span-5">
                <div className="landing-journey-shot-frame">
                  {productCardScreenshot ? (
                    <img src={productCardScreenshot} alt={`Captura real de la tarjeta digital de ${selectedIndustry.businessName}, con saldo de puntos y premio próximo`} loading="lazy" />
                  ) : (
                    <div className="landing-journey-shot-fallback"><LiquidCard config={previewSample.config} member={previewSample.member} rewards={previewSample.rewards} compact /></div>
                  )}
                </div>
                <figcaption><span>01</span> La tarjeta digital del cliente</figcaption>
              </figure>
              <figure className="landing-journey-shot lg:col-span-7">
                <div className="landing-journey-shot-frame landing-journey-shot-cashier">
                  {cashierScreenshot ? (
                    <img src={cashierScreenshot} alt="Captura real del panel de caja de AuraPuntos, con el registro del cliente y sus movimientos" loading="lazy" />
                  ) : (
                    <div className="landing-journey-shot-fallback"><CashierView state={previewSample.state} unlockedRegisterId={previewSample.state.registers[0]?.id ?? null} onUnlockRegister={async () => ({ ok: true })} onOpenSetRegisterPassword={() => undefined} onLock={() => undefined} onAwardPoints={async () => ({ ok: true })} onResolveRedemption={() => undefined} onToggleDoublePoints={() => undefined} onOpenLedger={() => undefined} onSelectTransaction={() => undefined} /></div>
                  )}
                </div>
                <figcaption><span>02</span> La caja registra y actualiza los puntos</figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* ============================================================
            HOW IT WORKS + CLAIM-TO-PROOF ADJACENCY
            ============================================================ */}
        <section id="landing-flujo" className="scroll-mt-[128px] space-y-10">
          <div className="border-t border-black/[0.08] pt-10">
            <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[12.5px] font-medium text-[#5c5c61]">Puesta en marcha</p>
                <h2 className="mt-1 text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[30px]">
                  De cero a tu primer premio entregado en un día.
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
              {[
                {
                  num: '01.',
                  title: 'Elige tu giro y tu color',
                  desc: 'Define el rubro y el estilo de tu tarjeta. Puedes añadir tu logo con el plan Negocio.',
                },
                {
                  num: '02.',
                  title: 'Abre tu caja con contraseña',
                  desc: 'Tu equipo cobra normal, busca al cliente por código o número y suma los puntos con un clic.',
                },
                {
                  num: '03.',
                  title: 'Convierte visitas en hábito',
                  desc: 'Cada cliente sigue su progreso hacia el próximo regalo desde su celular y vuelve más seguido.',
                },
              ].map((step) => (
                <div key={step.num} className="space-y-2 border-t border-black/[0.08] pt-4">
                  <span className="font-mono text-[12.5px] font-semibold text-[#5c5c61] tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
                    {step.title}
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#5c5c61]">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>

        </section>

        {/* ============================================================
            PRICING PLANS
            ============================================================ */}
        <section id="landing-planes" className="scroll-mt-[128px] space-y-6">
          <div className="aura-pricing-header flex flex-col gap-5 border-b border-black/[0.08] pb-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[12.5px] font-medium text-[#5c5c61]">Planes y precios</p>
              <h2 className="mt-1 text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[30px]">
                Todos los planes para hacer crecer tu negocio.
              </h2>
              <p className="mt-2 max-w-[58ch] text-[14px] leading-relaxed text-[#5c5c61]">
                Comienza con una cuenta individual o elige herramientas para varios locales.
              </p>
            </div>

            <div className="aura-pricing-controls flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto lg:items-end">
              <div className="aura-pricing-audience w-full sm:w-[230px] lg:w-[245px]">
                <div
                  role="group"
                  aria-label="Tipo de cuenta"
                  className="grid min-h-[50px] grid-cols-2 items-center rounded-[13px] bg-black/[0.06] p-[3px]"
                >
                  {[
                    { id: 'individual' as const, label: 'Individual' },
                    { id: 'enterprise' as const, label: 'Empresarial' },
                  ].map((audience) => {
                    const isSelected = pricingAudience === audience.id;
                    return (
                      <button
                        key={audience.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setPricingAudience(audience.id)}
                        className={`min-h-[44px] cursor-pointer rounded-[10px] px-3 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6192e] ${
                          isSelected ? 'bg-white text-[#111113] shadow-sm' : 'text-[#5c5c61] hover:text-[#111113]'
                        }`}
                      >
                        {audience.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="aura-pricing-cycle flex min-h-[50px] items-center justify-center gap-3 rounded-full bg-black/[0.055] px-3 py-1 text-[12px] sm:w-auto lg:min-w-[245px]">
                <button
                  type="button"
                  aria-pressed={billingCycle === 'monthly'}
                  onClick={() => setBillingCycle('monthly')}
                  className={`min-h-[44px] rounded-full px-2.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6192e] ${
                    billingCycle === 'monthly' ? 'bg-white text-[#111113] shadow-sm' : 'text-[#5c5c61]'
                  }`}
                >
                  Mensual
                </button>
                <button
                  type="button"
                  aria-pressed={billingCycle === 'annual'}
                  onClick={() => setBillingCycle('annual')}
                  className={`min-h-[44px] rounded-full px-2.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6192e] ${
                    billingCycle === 'annual' ? 'bg-white text-[#111113] shadow-sm' : 'text-[#5c5c61]'
                  }`}
                >
                  Anual
                </button>
                <span className="whitespace-nowrap font-semibold text-[#b20c22]">
                  {pricingAudience === 'enterprise' && billingCycle === 'annual'
                    ? 'Ahorra hasta 17%'
                    : 'Sin permanencia'}
                </span>
              </div>
            </div>
          </div>

          <div
            role="region"
            aria-label={pricingAudience === 'individual' ? 'Planes individuales' : 'Planes empresariales'}
            className={`aura-pricing-cards grid grid-cols-1 items-stretch gap-5 ${
              pricingAudience === 'individual' ? 'lg:grid-cols-[minmax(0,520px)] lg:justify-center' : 'lg:grid-cols-2'
            }`}
          >
            {LANDING_PLANS.filter((plan) =>
              pricingAudience === 'individual' ? plan.id === 'inicial' : plan.id !== 'inicial',
            ).map((plan) => {
              const pricing = getPlanDisplayPrice(plan, billingCycle);
              const isFeatured = Boolean(plan.featured);

              return (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-[26px] p-6 ${
                    isFeatured ? 'brand-fill border border-white/15 shadow-lg' : 'surface-content'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3
                        className={`text-[20px] font-bold tracking-[-0.02em] ${
                          isFeatured ? 'text-white' : 'text-[#111113]'
                        }`}
                      >
                        {plan.name}
                      </h3>
                      {isFeatured && (
                        <span className="landing-promo-badge">
                          <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" />
                          Promoción
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1.5 text-[13.5px] leading-relaxed ${
                        isFeatured ? 'text-white/75' : 'text-[#5c5c61]'
                      }`}
                    >
                      {plan.tagline}
                    </p>

                    <div className="mt-5 flex items-baseline gap-1.5 tabular-nums">
                      <span
                        className={`text-[34px] font-bold tracking-[-0.03em] ${
                          isFeatured ? 'text-white' : 'text-[#111113]'
                        }`}
                      >
                        {pricing.priceText}
                      </span>
                      <span
                        className={`text-[13px] ${
                          isFeatured ? 'text-white/75' : 'text-[#5c5c61]'
                        }`}
                      >
                        {pricing.periodText}
                      </span>
                    </div>

                    {billingCycle === 'annual' && pricing.annualSavingsPen > 0 && (
                      <p
                        className={`mt-1 text-[12px] font-medium tabular-nums ${
                          isFeatured ? 'text-white/80' : 'text-[#3a3a3c]'
                        }`}
                      >
                        Ahorras S/ {pricing.annualSavingsPen} al año
                      </p>
                    )}

                    <ul
                      className={`mt-6 space-y-2.5 border-t pt-5 text-[13.5px] ${
                        isFeatured
                          ? 'border-white/15 text-white/90'
                          : 'border-black/[0.08] text-[#3a3a3c]'
                      }`}
                    >
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isFeatured ? 'text-white' : 'text-[#111113]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`mt-7 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold transition-all ${
                      isFeatured
                        ? 'bg-white text-[#111113] hover:bg-white/90'
                        : 'threeui-btn'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <section id="landing-preguntas" className="scroll-mt-[128px] grid grid-cols-1 gap-7 border-t border-black/[0.08] pt-9 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-[12.5px] font-medium text-[#5c5c61]">Preguntas frecuentes</p>
            <h2 className="mt-1 text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[30px]">
              Lo esencial antes de empezar.
            </h2>
          </div>
          <div className="divide-y divide-black/[0.08]">
            {[
              {
                question: '¿Qué es una tarjeta digital con QR?',
                answer: 'Es la tarjeta de fidelización de un cliente. Guarda sus puntos y visitas en el programa de ese negocio y permite consultar cuánto le falta para su próximo premio.',
              },
              {
                question: '¿Mis clientes deben descargar una aplicación?',
                answer: 'No. Pueden abrir su tarjeta desde el navegador del celular con el enlace o QR del negocio.',
              },
              {
                question: '¿La información de cada negocio se mezcla?',
                answer: 'No. Clientes, premios, movimientos y configuración se guardan asociados a su negocio y se mantienen separados de los demás.',
              },
              {
                question: '¿Puedo pasarme a un plan superior después?',
                answer: 'Sí. Envía una solicitud del plan que necesitas y se habilitarán sus funciones para tu negocio.',
              },
            ].map((item) => (
              <details key={item.question} className="landing-faq-item py-4">
                <summary className="cursor-pointer text-[15px] font-semibold text-[#111113] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e6192e]">
                  {item.question}
                </summary>
                <p className="mt-2 max-w-[66ch] text-[14px] leading-relaxed text-[#5c5c61]">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ============================================================
            COMMERCIAL DEMO & CONTACT FORM
            ============================================================ */}
        <section
          id="landing-contacto"
          className="surface-content scroll-mt-[84px] grid grid-cols-1 gap-8 rounded-[28px] p-6 sm:p-8 lg:grid-cols-12 lg:gap-10"
        >
          <div className="space-y-4 lg:col-span-5">
            <p className="text-[12.5px] font-medium text-[#5c5c61]">
              Implementación guiada
            </p>
            <h2 className="text-[26px] font-bold leading-[1.12] tracking-[-0.03em] text-[#111113] sm:text-[32px]">
              ¿Quieres verlo funcionando con el logo de tu negocio?
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#5c5c61]">
              Déjanos tus datos y te ayudamos a cargar tu catálogo de premios, colores y cajas, o
              crea tu cuenta ahora mismo en menos de dos minutos.
            </p>

            <div className="space-y-2 border-t border-black/[0.08] pt-4 text-[13.5px] text-[#3a3a3c]">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 shrink-0 text-[#111113]" aria-hidden="true" />
                <span>Puesta en marcha el mismo día</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#111113]" aria-hidden="true" />
                <span>Datos independientes y privados para cada local</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenOwnerRegister}
                className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-[13px] px-4 text-[13.5px] font-semibold text-[#111113]"
              >
                <span>Prefiero crear mi cuenta solo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            {leadSuccessMessage ? (
              <div
                role="status"
                className="surface-inset flex h-full flex-col justify-center rounded-[20px] p-6 sm:p-8"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                  Solicitud enviada
                </h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-[#3a3a3c]">
                  {leadSuccessMessage}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onOpenOwnerRegister}
                    className="threeui-btn inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-[14px] px-5 text-[14px] font-semibold"
                  >
                    <ThreeUIAnimatedText text="Crear mi negocio ahora" />
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeadSuccessMessage(null)}
                    className="btn-secondary inline-flex min-h-[46px] cursor-pointer items-center rounded-[14px] px-4 text-[13.5px] font-semibold"
                  >
                    Enviar otra consulta
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="lead-name"
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
                    >
                      Tu nombre *
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      value={leadName}
                      onChange={(e) => {
                        setLeadName(e.target.value);
                        if (leadError) setLeadError(null);
                      }}
                      placeholder="Nombre y apellido"
                      className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lead-business"
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
                    >
                      Nombre de tu local *
                    </label>
                    <input
                      id="lead-business"
                      type="text"
                      value={leadBusiness}
                      onChange={(e) => {
                        setLeadBusiness(e.target.value);
                        if (leadError) setLeadError(null);
                      }}
                      placeholder="Ej. Café Origen"
                      className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="lead-email"
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
                    >
                      Correo electrónico
                    </label>
                    <input
                      id="lead-email"
                      type="email"
                      value={leadEmail}
                      onChange={(e) => {
                        setLeadEmail(e.target.value);
                        if (leadError) setLeadError(null);
                      }}
                      placeholder="hola@tunegocio.com"
                      className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lead-phone"
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
                    >
                      WhatsApp
                    </label>
                    <input
                      id="lead-phone"
                      type="tel"
                      value={leadPhone}
                      onChange={(e) => {
                        setLeadPhone(e.target.value);
                        if (leadError) setLeadError(null);
                      }}
                      placeholder="+51 999 123 456"
                      className="ios-input mt-1.5 min-h-[46px] w-full rounded-[13px] px-3.5 text-[14.5px] tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="lead-type"
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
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
                      className="block text-[12px] font-semibold text-[#3a3a3c]"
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
                  <label
                    htmlFor="lead-notes"
                    className="block text-[12px] font-semibold text-[#3a3a3c]"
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

                {leadError && (
                  <p
                    role="alert"
                    className="rounded-[13px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800"
                  >
                    {leadError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="threeui-btn inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[15px] px-6 text-[15px] font-semibold disabled:opacity-60"
                >
                  <ThreeUIAnimatedText
                    text={leadSubmitting ? 'Enviando solicitud…' : 'Solicitar demo para mi local'}
                  />
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        </section>

        {/* ============================================================
            QUIET FOOTER
            ============================================================ */}
        <footer className="flex flex-col items-start justify-between gap-5 border-t border-black/[0.08] pt-7 text-[13px] text-[#5c5c61] sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="font-bold tracking-[-0.02em] text-[#111113]">AuraPuntos</p>
            <p>Sistema de fidelización y tarjetas digitales con QR para negocios locales.</p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onOpenOwnerRegister}
              className="cursor-pointer font-medium text-[#111113] hover:underline hover:underline-offset-4"
            >
              Crear negocio
            </button>
            <button
              type="button"
              onClick={onOpenOwnerLogin}
              className="cursor-pointer font-medium text-[#111113] hover:underline hover:underline-offset-4"
            >
              Ingresar al panel
            </button>
          </div>
        </footer>
      </main>

      <div className="landing-capture-stage" aria-hidden="true" inert>
        <div ref={cashierCaptureRef}>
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
  );
}
