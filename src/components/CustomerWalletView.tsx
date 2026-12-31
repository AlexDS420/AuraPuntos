import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Gift,
  History,
  LogOut,
  MapPin,
  Pencil,
  QrCode,
  SearchX,
  Store,
  UserRound,
  Zap,
} from 'lucide-react';
import { getBusinessTypePreset } from '../data/seed';
import { CustomerBusinessMembership, LoyaltyState } from '../types/loyalty';
import { buildCardUrl, findMemberByCardCode, formatRelativeDate, getNextRewardProgress } from '../utils/loyaltyLogic';
import { normalizeAccentColor } from '../utils/paletteLogic';
import { buildUnifiedMovements } from '../utils/realtimeLogic';
import { getPlanDetails } from '../utils/plans';
import { CustomerAuthSheet, OwnerAuthSuccessPayload } from './CustomerAuthSheet';
import { CustomerProfileSheet } from './CustomerProfileSheet';
import { CustomerPromotionsSection } from './CustomerPromotionsSection';
import { BUSINESS_ICONS, LiquidCard } from './LiquidCard';
import { QrCodeSvg } from './QrCodeSvg';
import { RewardCard } from './RewardCard';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './ThreeUIButtonContent';

type CustomerSectionId = 'tarjeta' | 'qr' | 'premios' | 'historial';
type HistoryFilter = 'all' | 'points' | 'rewards';

interface CustomerWalletViewProps {
  state: LoyaltyState;
  businessId: string;
  openLogin?: boolean;
  mode: 'guest' | 'card' | 'register';
  memberCode?: string;
  onToggleCheckIn: (memberId: string, checkedIn: boolean) => void;
  onRequestReward: (memberId: string, rewardId: string) => void;
  onLoginCustomer: (
    phone: string,
    password: string,
  ) => Promise<{ ok: boolean; cardCode?: string; error?: string; notFound?: boolean; needsPassword?: boolean }>;
  onRegisterCustomer: (input: {
    name: string;
    phone: string;
    password?: string;
    email?: string;
    birthday?: string;
    whatsappOptIn: boolean;
  }) => Promise<{ ok: boolean; cardCode?: string; error?: string }>;
  onGoogleCustomerAuthenticated?: (payload: {
    cardCode: string;
    token: string;
    isNew?: boolean;
    memberName?: string;
    state?: LoyaltyState;
  }) => void;
  onUpdateOwnProfile?: (
    memberId: string,
    updates: {
      name: string;
      phone: string;
      email?: string;
      avatarUrl?: string | null;
      whatsappOptIn: boolean;
    },
  ) => Promise<{ ok: boolean; error?: string }>;
  onChangeOwnPassword?: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onOwnerAuthenticated?: (payload: OwnerAuthSuccessPayload) => void;
  onReservePromotion: (
    promoId: string,
    input: { memberId?: string; memberName: string; phone: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  onCopyText: (text: string, label: string) => void;
  onSwitchToCard: (code: string) => void;
  onSwitchToGuest: () => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  memberships?: CustomerBusinessMembership[];
  membershipsLoading?: boolean;
  onSwitchBusiness?: (
    businessId: string,
    cardCode: string,
    businessName?: string,
  ) => void;
}

export function CustomerWalletView({
  state,
  businessId,
  openLogin,
  mode,
  memberCode,
  onToggleCheckIn,
  onRequestReward,
  onLoginCustomer,
  onRegisterCustomer,
  onGoogleCustomerAuthenticated,
  onUpdateOwnProfile,
  onChangeOwnPassword,
  onOwnerAuthenticated,
  onReservePromotion,
  onCopyText,
  onSwitchToCard,
  onSwitchToGuest,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  memberships,
  membershipsLoading = false,
  onSwitchBusiness,
}: CustomerWalletViewProps) {
  const [authSheetOpen, setAuthSheetOpen] = useState(Boolean(openLogin));
  useEffect(() => { if (openLogin) setAuthSheetOpen(true); }, [openLogin]);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [activeSection, setActiveSection] = useState<CustomerSectionId>('tarjeta');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [copiedCode, setCopiedCode] = useState(false);
  const manualScrollUntilRef = useRef<number>(0);
  const copyTimerRef = useRef<number | null>(null);

  const businessPreset = getBusinessTypePreset(state.config.type);
  const BusinessIcon = BUSINESS_ICONS[businessPreset.icon] ?? Store;
  const businessLabel =
    state.config.type === 'Otro tipo de negocio' && state.config.customBusinessType?.trim()
      ? state.config.customBusinessType.trim()
      : state.config.type;

  const member =
    mode === 'card'
      ? findMemberByCardCode(state.members, memberCode)
      : undefined;

  const activePromos = state.promotions.filter((p) => p.active);
  const activeRewards = useMemo(
    () =>
      [...state.rewards]
        .filter((r) => r.active)
        .sort((a, b) => a.pointsCost - b.pointsCost),
    [state.rewards],
  );
  const firstReward = activeRewards[0];
  const isCardPanel = mode === 'card' && Boolean(member);

  const openAuth = (targetMode: 'login' | 'register') => {
    setAuthInitialMode(targetMode);
    setAuthSheetOpen(true);
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyMemberCode = (code: string) => {
    onCopyText(code, 'Código de socio');
    setCopiedCode(true);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const scrollToSection = useCallback((sectionId: CustomerSectionId) => {
    setActiveSection(sectionId);
    manualScrollUntilRef.current = Date.now() + 1000;
    const el = document.getElementById(`cliente-${sectionId}`);
    if (!el) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  useEffect(() => {
    if (!isCardPanel) return;
    let rafId = 0;

    const updateActiveFromScroll = () => {
      rafId = 0;
      if (Date.now() < manualScrollUntilRef.current) return;

      const ids: CustomerSectionId[] = ['tarjeta', 'qr', 'premios', 'historial'];
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;
      const premiosTop =
        document.getElementById('cliente-premios')?.getBoundingClientRect().top ?? 999;
      if (nearBottom && premiosTop < 64) {
        setActiveSection('historial');
        return;
      }

      const anchorY = 104;
      let bestId: CustomerSectionId = 'tarjeta';
      let bestDist = Number.POSITIVE_INFINITY;

      for (const id of ids) {
        const el = document.getElementById(`cliente-${id}`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const dist = Math.abs(rect.top - anchorY);
        if (rect.top <= anchorY + 80 && dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      }
      setActiveSection(bestId);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateActiveFromScroll);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isCardPanel]);

  const footerSections: Array<{
    id: CustomerSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = useMemo(() => {
    const unlockedCount = member
      ? getNextRewardProgress(member.points, state.rewards).unlockedCount
      : 0;
    return [
      { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
      { id: 'qr', label: 'Mi QR', icon: QrCode },
      {
        id: 'premios',
        label: 'Premios',
        icon: Gift,
        badge: unlockedCount,
      },
      { id: 'historial', label: 'Historial', icon: History },
    ];
  }, [member, state.rewards]);

  const renderHeader = (rightSlot?: React.ReactNode, centerNav?: React.ReactNode) => (
    <>
      <div className="scroll-edge-top no-print" aria-hidden="true" />
      <header className="no-print pointer-events-none sticky top-0 z-40 px-3 pt-[max(0.45rem,env(safe-area-inset-top))] sm:px-6 sm:pt-3">
        <div className="threeui-header-bar pointer-events-auto mx-auto flex h-[48px] max-w-[1040px] items-center justify-between gap-4 rounded-full px-4 sm:h-[56px] sm:px-5">
          {/* Zone 1: Brand mark */}
          <button
            type="button"
            onClick={() => {
              if (isCardPanel) {
                scrollToSection('tarjeta');
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="inline-flex min-w-0 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-[16px] font-bold tracking-[-0.03em] sm:text-[17px]"
            style={{ color: 'var(--brand-fill-ink)' }}
          >
            {state.config.logoUrl ? (
              <img
                src={state.config.logoUrl}
                alt={state.config.name}
                className="h-7 w-7 shrink-0 rounded-full border object-cover sm:h-8 sm:w-8"
                style={{ borderColor: 'var(--brand-fill-border)' }}
              />
            ) : (
              <ThreeUISparkleIcon lit className="h-[18px] w-[18px] sm:h-[20px] sm:w-[20px]" />
            )}
            <span className="max-w-[150px] truncate sm:max-w-[200px]">
              <ThreeUIAnimatedText text={state.config.logoUrl ? state.config.name : 'AuraPuntos'} />
            </span>
          </button>

          {/* Zone 2: Clean single-line typography nav (desktop only) */}
          {centerNav && <div className="hidden items-center gap-6 md:flex">{centerNav}</div>}

          {/* Zone 3: Primary action */}
          {rightSlot ?? (
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="brand-header-ctrl inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold transition-all sm:min-h-[38px]"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </header>
    </>
  );

  // Invalid card code deep link -> graceful empty state
  if (mode === 'card' && !member) {
    return (
      <div className="min-h-screen pb-14">
        {renderHeader(undefined)}

        <main className="mx-auto max-w-md px-4 py-14">
          <div className="surface-content rounded-[28px] p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-black/[0.06] text-[#3a3a3c]">
              <SearchX className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-[#111113]">
              Tarjeta no encontrada
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5c5c61]">
              El código <span className="font-mono font-semibold text-[#111113]">{memberCode || '—'}</span> no existe
              o fue dado de baja.
            </p>
            <button
              type="button"
              onClick={() => openAuth('register')}
              className="glass-tinted mt-6 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-5 text-[14.5px] font-semibold"
            >
              <ThreeUISparkleIcon className="h-4 w-4" />
              <ThreeUIAnimatedText text="Guarda tu cuenta" />
            </button>
          </div>
        </main>

        <CustomerAuthSheet
          open={authSheetOpen}
          businessId={businessId}
          initialMode={authInitialMode}
          businessName={state.config.name}
          allowGoogleRegistration={getPlanDetails(state.config.plan).features.customerGoogle}
          allowWhatsApp={getPlanDetails(state.config.plan).features.whatsApp}
          onClose={() => setAuthSheetOpen(false)}
          onLogin={onLoginCustomer}
          onRegister={onRegisterCustomer}
          onGoogleCustomerAuthenticated={onGoogleCustomerAuthenticated}
          onAuthenticated={onSwitchToCard}
          onOwnerAuthenticated={onOwnerAuthenticated}
        />
      </div>
    );
  }

  // ============================================================
  // FIRST-TIME GUEST LANDING (Responsive 1040px Editorial Split)
  // ============================================================
  if (mode === 'guest' || mode === 'register' || !member) {
    const guestCenterNav = (
      <nav aria-label="Explorar programa" className="flex items-center gap-6">
        {activePromos.length > 0 && (
          <a
            href="#invitado-promociones"
            className="whitespace-nowrap text-[13px] font-medium transition-opacity hover:opacity-100"
            style={{ color: 'var(--brand-fill-ink-muted)' }}
          >
            Promociones
          </a>
        )}
        <a
          href="#invitado-premios"
          className="whitespace-nowrap text-[13px] font-medium transition-opacity hover:opacity-100"
          style={{ color: 'var(--brand-fill-ink-muted)' }}
        >
          Premios
        </a>
        <a
          href="#invitado-pasos"
          className="whitespace-nowrap text-[13px] font-medium transition-opacity hover:opacity-100"
          style={{ color: 'var(--brand-fill-ink-muted)' }}
        >
          Cómo funciona
        </a>
      </nav>
    );

    const previewTargetCost = firstReward?.pointsCost ?? 30;
    const previewProgressPct = Math.min(
      100,
      Math.max(8, Math.round((Math.max(0, state.config.welcomePoints) / Math.max(1, previewTargetCost)) * 100)),
    );

    return (
      <div className="min-h-screen">
        {renderHeader(undefined, guestCenterNav)}

        <main className="view-enter mx-auto max-w-[1040px] space-y-12 px-4 pb-20 pt-6 sm:px-6 sm:pt-10 lg:space-y-16 lg:pt-12">
          {/* Editorial Split Hero */}
          <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy & Primary Action */}
            <div className="space-y-6 lg:col-span-7">
              <div className="space-y-3">
                <p className="text-[13px] font-medium text-[#5c5c61]">
                  {state.config.name} · {businessLabel}
                </p>
                <h1 className="max-w-[18ch] text-[clamp(2.15rem,4.4vw,3.35rem)] font-bold leading-[1.06] tracking-[-0.035em] text-[#111113]">
                  Cada compra suma. Esto es lo que te llevas.
                </h1>
                <p className="max-w-[52ch] text-[15.5px] leading-relaxed text-[#5c5c61] sm:text-[16.5px]">
                  {businessPreset.registerPrompt} Acumula puntos en cada visita y canjéalos
                  en caja sin descargar aplicaciones ni guardar tickets.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openAuth(mode === 'register' ? 'register' : 'login')}
                  className="threeui-btn inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-6 text-[14.5px] font-semibold"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  <ThreeUIAnimatedText text="Entra con tu cuenta" />
                </button>
                <a
                  href="#invitado-premios"
                  className="btn-secondary inline-flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold"
                >
                  <span>Ver premios</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              {/* Clean unboxed 3-stat strip separated by hairline */}
              <dl className="grid grid-cols-3 gap-4 border-t border-black/[0.08] pt-5 sm:gap-6">
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Ganas</dt>
                  <dd className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-[#111113] tabular-nums sm:text-[19px]">
                    {state.config.currencySymbol} {state.config.spendPerPoint} = 1 pt
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Bienvenida</dt>
                  <dd className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-[#111113] tabular-nums sm:text-[19px]">
                    +{state.config.welcomePoints} pts
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Catálogo</dt>
                  <dd className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-[#111113] tabular-nums sm:text-[19px]">
                    {activeRewards.length} {activeRewards.length === 1 ? 'premio' : 'premios'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Right: Tactile AuraPuntos Pass Preview matching LiquidCard silhouette */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto w-full max-w-[420px] pb-[28px]">
                {/* Peeking reward drawer */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-0 mx-auto flex h-[140px] w-[95%] translate-y-[24px] items-end justify-center gap-1.5 rounded-[28px] px-4 pb-[9px]"
                  style={{
                    backgroundColor: 'var(--brand-card-drawer-bg)',
                    color: 'var(--brand-card-drawer-text)',
                  }}
                >
                  <Zap className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                  <span className="truncate text-[12px] font-semibold tracking-[-0.015em]">
                    +{state.config.welcomePoints} pts de regalo al crear tu tarjeta
                  </span>
                </div>

                {/* Primary pass face */}
                <div
                  onClick={() => openAuth('register')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openAuth('register');
                    }
                  }}
                  aria-label={`Crear mi tarjeta de puntos en ${state.config.name}`}
                  className="brand-fill relative z-10 cursor-pointer overflow-hidden rounded-[28px] border p-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 sm:p-6"
                  style={{
                    borderColor: 'var(--brand-fill-border)',
                    boxShadow:
                      '0px 1px 2px rgba(0,0,0,0.16), 0px 10px 24px -6px rgba(0,0,0,0.18), 0px 26px 46px -14px rgba(0,0,0,0.22)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="text-[12.5px] font-medium"
                      style={{ color: 'var(--brand-fill-ink-soft)' }}
                    >
                      Tarjeta digital
                    </span>
                    <span
                      className="font-mono text-[11.5px] tabular-nums"
                      style={{ color: 'var(--brand-fill-ink-muted)' }}
                    >
                      AP-NUEVA
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[18px] border"
                        style={{
                          backgroundColor: 'var(--brand-fill-tile)',
                          borderColor: 'var(--brand-fill-tile-border)',
                          color: 'var(--brand-fill-ink)',
                        }}
                      >
                        {state.config.logoUrl ? (
                          <img
                            src={state.config.logoUrl}
                            alt={`Logo de ${state.config.name}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <BusinessIcon className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className="truncate text-[17px] font-semibold tracking-[-0.02em]"
                          style={{ color: 'var(--brand-fill-ink)' }}
                        >
                          {state.config.name}
                        </p>
                        <p
                          className="truncate text-[12px]"
                          style={{ color: 'var(--brand-fill-ink-muted)' }}
                        >
                          {businessLabel}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className="text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums"
                        style={{ color: 'var(--brand-fill-ink)' }}
                      >
                        {state.config.welcomePoints}
                      </p>
                      <p
                        className="mt-1 text-[11px] font-medium"
                        style={{ color: 'var(--brand-fill-ink-muted)' }}
                      >
                        pts iniciales
                      </p>
                    </div>
                  </div>

                  {/* Progress indicator preview */}
                  <div
                    className="mt-5 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--brand-fill-tile)' }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${previewProgressPct}%`,
                        backgroundColor: 'var(--brand-fill-ink)',
                      }}
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div
                      className="rounded-[16px] border px-3.5 py-2.5"
                      style={{
                        backgroundColor: 'var(--brand-fill-tile)',
                        borderColor: 'var(--brand-fill-tile-border)',
                      }}
                    >
                      <p
                        className="text-[10.5px]"
                        style={{ color: 'var(--brand-fill-ink-muted)' }}
                      >
                        Primera meta
                      </p>
                      <p
                        className="mt-0.5 truncate text-[12.5px] font-semibold"
                        style={{ color: 'var(--brand-fill-ink)' }}
                      >
                        {firstReward?.name ?? 'Premios en caja'}
                      </p>
                    </div>
                    <div
                      className="rounded-[16px] border px-3.5 py-2.5"
                      style={{
                        backgroundColor: 'var(--brand-fill-tile)',
                        borderColor: 'var(--brand-fill-tile-border)',
                      }}
                    >
                      <p
                        className="text-[10.5px]"
                        style={{ color: 'var(--brand-fill-ink-muted)' }}
                      >
                        Regalo de inicio
                      </p>
                      <p
                        className="mt-0.5 truncate font-mono text-[12.5px] font-semibold tabular-nums"
                        style={{ color: 'var(--brand-fill-ink)' }}
                      >
                        +{state.config.welcomePoints} pts gratis
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Active Limited-Quota Promotions */}
          {activePromos.length > 0 && (
            <div id="invitado-promociones" className="scroll-mt-[84px]">
              <CustomerPromotionsSection
                variant="guest"
                promotions={activePromos}
                onReserveGuest={() => openAuth('register')}
              />
            </div>
          )}

          {/* Editorial Rewards Showcase */}
          <section id="invitado-premios" className="scroll-mt-[84px] space-y-5">
            <div className="flex flex-col gap-1 border-b border-black/[0.08] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[25px]">
                  Premios disponibles
                </h2>
                <p className="text-[13.5px] text-[#5c5c61]">
                  Canjea tus puntos por cualquiera de estos beneficios directo en mostrador.
                </p>
              </div>
              <p className="shrink-0 text-[12.5px] font-medium text-[#5c5c61] tabular-nums">
                {activeRewards.length} {activeRewards.length === 1 ? 'beneficio' : 'beneficios'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
              {activeRewards.map((reward) => (
                <article
                  key={reward.id}
                  onClick={() => openAuth('register')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openAuth('register');
                    }
                  }}
                  className="surface-content group flex h-full cursor-pointer flex-col overflow-hidden rounded-[22px] transition-shadow duration-200 hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.16)]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden">
                    {reward.imageUrl ? (
                      <img
                        src={reward.imageUrl}
                        alt={reward.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="brand-fill relative flex h-full w-full items-center justify-center p-4">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-35"
                          style={{
                            background:
                              'linear-gradient(0deg, var(--brand-glow-after-main) 0%, transparent 100%)',
                          }}
                        />
                        <span
                          className="relative z-10 flex h-12 w-12 items-center justify-center rounded-[16px] border"
                          style={{
                            backgroundColor: 'var(--brand-fill-tile)',
                            borderColor: 'var(--brand-fill-tile-border)',
                            color: 'var(--brand-fill-ink)',
                          }}
                        >
                          <BusinessIcon className="h-5 w-5" />
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#5c5c61]">
                      <span className="truncate">{reward.levelLabel}</span>
                      <span className="shrink-0 font-mono font-semibold text-[#111113] tabular-nums">
                        {reward.pointsCost} pts
                      </span>
                    </div>
                    <h3 className="mt-1 text-[15px] font-semibold leading-snug tracking-[-0.015em] text-[#111113] sm:text-[15.5px]">
                      {reward.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-[#5c5c61]">
                      {reward.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Editorial Hairline-Ruled 3-Step Journey (No stacked box clutter) */}
          <section
            id="invitado-pasos"
            className="scroll-mt-[84px] border-t border-black/[0.08] pt-8"
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-10">
              {[
                {
                  num: '01',
                  title: 'Escaneas en caja',
                  desc: 'Abre tu tarjeta desde el cartel QR del mostrador en segundos.',
                },
                {
                  num: '02',
                  title: 'Pagas como siempre',
                  desc: 'El equipo suma tus puntos al instante con tu número o código.',
                },
                {
                  num: '03',
                  title: 'Canjeas ahí mismo',
                  desc: 'Cuando llegues a la meta, solicita tu premio directo desde tu celular.',
                },
              ].map((step) => (
                <div key={step.num} className="space-y-2">
                  <span className="font-mono text-[12.5px] font-semibold text-[#5c5c61] tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#111113]">
                    {step.title}
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[#5c5c61]">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Quiet Privacy & Footer */}
          <footer className="flex flex-col items-start justify-between gap-4 border-t border-black/[0.08] pt-6 text-[12.5px] text-[#5c5c61] sm:flex-row sm:items-center">
            <p className="max-w-[58ch] leading-relaxed">
              {state.config.name} solo ve tu nombre y tus compras en este local. Puntos gestionados
              con AuraPuntos.
            </p>
            {state.config.locationUrl && (
              <a
                href={state.config.locationUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold text-[#111113]"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Cómo llegar
              </a>
            )}
          </footer>
        </main>

        <CustomerAuthSheet
          open={authSheetOpen}
          businessId={businessId}
          initialMode={authInitialMode}
          businessName={state.config.name}
          allowGoogleRegistration={getPlanDetails(state.config.plan).features.customerGoogle}
          allowWhatsApp={getPlanDetails(state.config.plan).features.whatsApp}
          onClose={() => setAuthSheetOpen(false)}
          onLogin={onLoginCustomer}
          onRegister={onRegisterCustomer}
          onGoogleCustomerAuthenticated={onGoogleCustomerAuthenticated}
          onAuthenticated={onSwitchToCard}
          onOwnerAuthenticated={onOwnerAuthenticated}
        />
      </div>
    );
  }

  // ============================================================
  // SIGNED-IN CUSTOMER WALLET VIEW (Balanced 1040px Editorial)
  // ============================================================
  const memberPending = state.redemptions.filter(
    (r) => r.memberId === member.id && r.status === 'pending',
  );
  const allMemberHistory = buildUnifiedMovements(state, { memberId: member.id }).slice(0, 24);
  const filteredHistory = allMemberHistory.filter((item) => {
    if (historyFilter === 'all') return true;
    if (historyFilter === 'rewards') {
      return (
        item.pointsDelta === null ||
        item.statusTag === 'redeemed' ||
        item.statusTag === 'pending' ||
        item.statusTag === 'reserved' ||
        item.typeLabel.toLowerCase().includes('canje') ||
        item.typeLabel.toLowerCase().includes('promo')
      );
    }
    return item.pointsDelta !== null && item.pointsDelta !== 0;
  });

  const qrPayload = buildCardUrl(
    state.config.qrBaseUrl,
    member.code,
    state.config.businessId,
  );
  const rewardProgress = getNextRewardProgress(member.points, state.rewards);
  const activeFooterIndex = Math.max(
    0,
    footerSections.findIndex((s) => s.id === activeSection),
  );

  const memberCenterNav = (
    <nav aria-label="Secciones de tu tarjeta" className="flex items-center gap-6">
      {footerSections.map((section) => {
        const active = activeSection === section.id;
        return (
          <button
            key={section.id}
            type="button"
            onClick={() => scrollToSection(section.id)}
            aria-current={active ? 'location' : undefined}
            className="cursor-pointer whitespace-nowrap text-[13px] transition-opacity hover:opacity-100"
            style={{
              color: active ? 'var(--brand-fill-ink)' : 'var(--brand-fill-ink-muted)',
              fontWeight: active ? 600 : 500,
              textDecoration: active ? 'underline' : 'none',
              textUnderlineOffset: '6px',
            }}
          >
            {section.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen">
      {renderHeader(
        <div className="flex items-center gap-1.5">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Notificaciones${unreadNotificationsCount > 0 ? `, ${unreadNotificationsCount} sin leer` : ''}`}
              className="brand-header-ctrl relative inline-flex min-h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all sm:min-h-[38px] sm:w-[38px]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="accent-solid absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] font-bold leading-none tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToGuest}
            className="brand-header-ctrl inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold transition-all"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Salir
          </button>
        </div>,
        memberCenterNav,
      )}

      <div className="scroll-edge-bottom no-print md:hidden" aria-hidden="true" />

      <main className="view-enter mx-auto max-w-[1040px] space-y-10 px-4 pb-[98px] pt-5 sm:px-6 sm:pt-7 md:pb-16">
        {/* Clean Greeting Header */}
        <header className="flex items-center justify-between gap-4 border-b border-black/[0.08] pb-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <button
              type="button"
              onClick={() => onUpdateOwnProfile && setProfileSheetOpen(true)}
              aria-label="Editar mi perfil"
              className={`brand-fill relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-[15px] font-bold transition-transform sm:h-14 sm:w-14 ${
                onUpdateOwnProfile ? 'cursor-pointer hover:scale-[1.03]' : ''
              }`}
            >
              {member.avatarUrl ? (
                <img
                  src={member.avatarUrl}
                  alt={member.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>
                  {member.name
                    .split(/\s+/)
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-[#5c5c61]">
                <span className="truncate font-medium">
                  {state.config.name} · {businessLabel}
                </span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyMemberCode(member.code)}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[12px] font-semibold text-[#111113] tabular-nums hover:opacity-75"
                  aria-label={`Copiar mi código ${member.code}`}
                >
                  <span>{copiedCode ? 'Copiado' : member.code}</span>
                  {copiedCode ? (
                    <Check className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#5c5c61]" aria-hidden="true" />
                  )}
                </button>
              </div>
              <h1 className="mt-0.5 truncate text-[25px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[30px]">
                {member.name}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {memberships && memberships.length > 1 && (
              <button
                type="button"
                onClick={() => setProfileSheetOpen(true)}
                className="btn-secondary hidden min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold text-[#111113] sm:inline-flex"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Negocios ({memberships.length})</span>
              </button>
            )}
            {onUpdateOwnProfile && (
              <button
                type="button"
                onClick={() => setProfileSheetOpen(true)}
                className="btn-secondary inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold text-[#111113]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Mi perfil</span>
                <span className="sm:hidden">
                  {memberships && memberships.length > 1
                    ? `Perfil (${memberships.length})`
                    : 'Perfil'}
                </span>
              </button>
            )}
          </div>
        </header>

        {getPlanDetails(state.config.plan).features.whatsApp && member.googleAuth && !member.phone && onUpdateOwnProfile && (
          <div className="surface-content flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-5 py-3.5 text-[13px] text-[#1d1d1f]">
            <span>Agrega tu WhatsApp para recibir avisos cuando ganes puntos o premios.</span>
            <button
              type="button"
              onClick={() => setProfileSheetOpen(true)}
              className="accent-solid min-h-[40px] shrink-0 cursor-pointer rounded-full px-4 text-[12.5px] font-semibold"
            >
              Completar perfil
            </button>
          </div>
        )}

        {/* Balanced 12-Col Hero Grid: Card + Check-In | Matched-Height QR Counter Pass */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12 lg:gap-6">
          <section
            id="cliente-tarjeta"
            aria-label="Tu tarjeta de puntos"
            className="flex scroll-mt-[72px] flex-col justify-between gap-4 sm:scroll-mt-[84px] lg:col-span-7"
          >
            <LiquidCard config={state.config} member={member} rewards={state.rewards} />

            {/* Clean Check-In Strip + Unboxed Inline Metrics */}
            <div className="surface-content rounded-[22px] p-5">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[15.5px] font-semibold text-[#111113]">
                    {member.checkedIn ? 'Estás en la fila de caja' : '¿Vas a pagar ahora?'}
                  </p>
                  <p className="mt-0.5 text-[13px] text-[#5c5c61]">
                    {member.checkedIn
                      ? 'El equipo ya ve tu nombre en el mostrador.'
                      : 'Avisa en caja para sumar puntos en esta compra.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleCheckIn(member.id, !member.checkedIn)}
                  className={`inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold ${
                    member.checkedIn ? 'btn-secondary text-[#111113]' : 'glass-tinted'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {member.checkedIn ? (
                    <span>Salir de caja</span>
                  ) : (
                    <ThreeUIAnimatedText text="Estoy en la caja" />
                  )}
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-black/[0.07] pt-4 tabular-nums">
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Tus puntos</dt>
                  <dd className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                    {member.points}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Visitas</dt>
                  <dd className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                    {member.visits}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#5c5c61]">Premios listos</dt>
                  <dd className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                    {rewardProgress.unlockedCount}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section
            id="cliente-qr"
            aria-label="Tu código QR"
            className="flex scroll-mt-[72px] flex-col sm:scroll-mt-[84px] lg:col-span-5"
          >
            <div className="surface-content flex flex-1 flex-col items-center justify-center rounded-[26px] p-6 text-center">
              <p className="text-[12.5px] font-medium text-[#5c5c61]">Presenta en mostrador</p>
              <p className="mt-0.5 font-mono text-[16px] font-bold tracking-wide text-[#111113] tabular-nums">
                {member.code}
              </p>

              <div className="my-5 rounded-[20px] border border-black/[0.06] bg-white p-3.5 shadow-[0_6px_18px_-10px_rgba(0,0,0,0.12)]">
                <QrCodeSvg value={qrPayload} size={172} label={`QR de ${member.name}`} />
              </div>

              <p className="max-w-[26ch] text-[12.5px] leading-relaxed text-[#5c5c61]">
                El equipo puede escanear este código o buscar tu número al pagar.
              </p>

              <button
                type="button"
                onClick={() => onCopyText(qrPayload, 'Enlace de tu tarjeta')}
                className="btn-secondary mt-5 inline-flex min-h-[44px] w-full max-w-[240px] cursor-pointer items-center justify-center gap-2 rounded-[13px] px-4 text-[13px] font-semibold"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copiar enlace de tarjeta
              </button>
            </div>
          </section>
        </div>

        {/* Active Limited Promotions */}
        {activePromos.length > 0 && (
          <CustomerPromotionsSection
            variant="member"
            promotions={activePromos}
            reservations={state.promoReservations}
            memberId={member.id}
            memberPhone={member.phone}
            onReserveMember={(promoId) =>
              onReservePromotion(promoId, {
                memberId: member.id,
                memberName: member.name,
                phone: member.phone,
              })
            }
          />
        )}

        {/* Rewards Section */}
        <section
          id="cliente-premios"
          aria-label="Premios disponibles"
          className="scroll-mt-[72px] space-y-5 sm:scroll-mt-[84px]"
        >
          <div className="flex flex-col gap-1 border-b border-black/[0.08] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[25px]">
                Premios disponibles
              </h2>
              <p className="text-[13.5px] text-[#5c5c61]">
                {rewardProgress.unlockedCount > 0
                  ? `Tienes ${rewardProgress.unlockedCount} ${
                      rewardProgress.unlockedCount === 1 ? 'premio listo' : 'premios listos'
                    } para solicitar ahora.`
                  : rewardProgress.targetReward
                  ? `Te faltan ${rewardProgress.pointsMissing} pts para ${rewardProgress.targetReward.name}.`
                  : 'Sigue sumando puntos para desbloquear premios.'}
              </p>
            </div>
            <p className="shrink-0 text-[12.5px] font-medium text-[#5c5c61] tabular-nums">
              {rewardProgress.unlockedCount} de {activeRewards.length} desbloqueados
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {activeRewards.map((reward) => (
              <RewardCard
                key={reward.id}
                reward={reward}
                memberPoints={member.points}
                hasPending={memberPending.some((r) => r.rewardId === reward.id)}
                onRequest={(rewardId) => onRequestReward(member.id, rewardId)}
              />
            ))}
          </div>
        </section>

        {/* Member History Ledger with Interactive Filter Tabs */}
        <section
          id="cliente-historial"
          aria-label="Tus movimientos"
          className="scroll-mt-[72px] space-y-4 sm:scroll-mt-[84px]"
        >
          <div className="flex flex-col gap-3 border-b border-black/[0.08] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111113] sm:text-[25px]">
                Tus movimientos
              </h2>
              <p className="text-[13.5px] text-[#5c5c61]">
                Historial de compras, puntos ganados y premios canjeados.
              </p>
            </div>

            <div
              className="inline-flex self-start rounded-[12px] bg-black/[0.05] p-1 sm:self-auto"
              role="tablist"
              aria-label="Filtrar movimientos"
            >
              {[
                { id: 'all' as HistoryFilter, label: 'Todos' },
                { id: 'points' as HistoryFilter, label: 'Puntos' },
                { id: 'rewards' as HistoryFilter, label: 'Canjes' },
              ].map((tab) => {
                const active = historyFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHistoryFilter(tab.id)}
                    className={`min-h-[36px] cursor-pointer whitespace-nowrap rounded-[9px] px-3.5 text-[12.5px] font-semibold transition-all ${
                      active
                        ? 'bg-white text-[#111113] shadow-sm'
                        : 'text-[#5c5c61] hover:text-[#111113]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="surface-content overflow-hidden rounded-[22px]">
            {filteredHistory.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-[14px] font-medium text-[#111113]">
                  {historyFilter === 'all'
                    ? 'Aún no tienes movimientos registrados.'
                    : 'No hay movimientos en esta categoría.'}
                </p>
                <p className="mt-1 text-[12.5px] text-[#5c5c61]">
                  {historyFilter === 'all'
                    ? 'Cuando realices una compra o canje aparecerá aquí al instante.'
                    : 'Prueba seleccionando "Todos" para ver el historial completo.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-black/[0.07]">
                {filteredHistory.map((item) => {
                  const isPendingLike =
                    item.statusTag === 'pending' || item.statusTag === 'reserved';
                  const isRewardLike =
                    item.pointsDelta === null ||
                    item.statusTag === 'redeemed' ||
                    item.statusTag === 'reserved';
                  const statusSuffix =
                    item.statusTag === 'pending'
                      ? 'Pendiente'
                      : item.statusTag === 'reserved'
                      ? 'Reservado'
                      : item.statusTag === 'reversed'
                      ? 'Anulado'
                      : null;

                  return (
                    <li
                      key={item.id}
                      className={`flex min-h-[62px] items-center justify-between gap-4 px-4 py-3 sm:px-5 ${
                        item.statusTag === 'reversed' ? 'opacity-55' : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#3a3a3c]"
                          aria-hidden="true"
                        >
                          {isPendingLike ? (
                            <Clock3 className="h-4 w-4" />
                          ) : isRewardLike ? (
                            <Gift className="h-4 w-4" />
                          ) : (
                            <ArrowDownLeft className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-[#111113]">
                            {item.note}
                          </p>
                          <p className="mt-0.5 text-[12px] text-[#5c5c61]">
                            <span>{item.typeLabel}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{formatRelativeDate(item.createdAt)}</span>
                            {statusSuffix && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-[#111113]">
                                  {statusSuffix}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 font-mono text-[13px] font-bold tabular-nums ${
                          item.pointsDelta === null || item.pointsDelta < 0
                            ? 'text-[#5c5c61]'
                            : 'text-[#111113]'
                        }`}
                      >
                        {item.pointsDelta === null
                          ? item.statusTag === 'rejected'
                            ? 'Rechazado'
                            : item.statusTag === 'redeemed'
                            ? 'Entregado'
                            : 'En espera'
                          : `${item.pointsDelta >= 0 ? `+${item.pointsDelta}` : item.pointsDelta} pts`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Quiet Footer */}
        {state.config.locationUrl && (
          <div className="flex justify-center pt-2">
            <a
              href={state.config.locationUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-[13px] font-semibold text-[#111113]"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Cómo llegar a {state.config.name}
            </a>
          </div>
        )}
      </main>

      {/* Mobile-Only Thumb-Zone Bottom Navigation (<= 15% sticky height cap) */}
      <footer className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] md:hidden">
        <nav
          aria-label="Secciones de tu tarjeta"
          className="glass-regular glass-refract pointer-events-auto relative grid h-[56px] w-full max-w-[404px] items-center rounded-full px-1.5"
          style={{ gridTemplateColumns: `repeat(${footerSections.length}, minmax(0, 1fr))` }}
        >
          <span
            aria-hidden="true"
            className="threeui-active-pill pointer-events-none absolute bottom-[4px] top-[4px] rounded-full transition-all duration-300 ease-out"
            style={{
              width: `calc((100% - 12px) / ${footerSections.length})`,
              left: '6px',
              transform: `translateX(${activeFooterIndex * 100}%)`,
            }}
          />

          {footerSections.map((section) => {
            const Icon = section.icon;
            const active = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                aria-current={active ? 'location' : undefined}
                className={`relative z-10 flex h-full min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full transition-colors ${
                  active ? '' : 'btn-inactive-hover text-[#5c5c61]'
                }`}
                style={active ? { color: 'var(--brand-fill-ink)' } : undefined}
              >
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  {typeof section.badge === 'number' && section.badge > 0 && (
                    <span
                      className={`absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none tabular-nums ${
                        active ? 'accent-solid' : 'brand-fill'
                      }`}
                      aria-label={`${section.badge} disponibles`}
                    >
                      {section.badge}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold leading-tight tracking-tight">
                  {section.label}
                </span>
              </button>
            );
          })}
        </nav>
      </footer>

      {onUpdateOwnProfile && (
        <CustomerProfileSheet
          open={profileSheetOpen}
          member={member}
          businessId={businessId}
          businessName={state.config.name}
          allowWhatsApp={getPlanDetails(state.config.plan).features.whatsApp}
          businessType={businessLabel}
          businessIcon={businessPreset.icon}
          businessLogoUrl={state.config.logoUrl}
          accentColor={normalizeAccentColor(state.config.accentColor)}
          aspectMode={state.config.aspectMode === 'color' ? 'color' : 'dark'}
          unlockedRewardsCount={rewardProgress.unlockedCount}
          memberships={memberships}
          membershipsLoading={membershipsLoading}
          onSwitchBusiness={onSwitchBusiness}
          onClose={() => setProfileSheetOpen(false)}
          onSave={(updates) => onUpdateOwnProfile(member.id, updates)}
          onChangePassword={onChangeOwnPassword ?? (async () => ({ ok: false, error: 'No se pudo cambiar la contraseña.' }))}
        />
      )}
    </div>
  );
}
