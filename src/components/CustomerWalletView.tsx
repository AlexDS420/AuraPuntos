import { BottomSheet } from './BottomSheet';
import { LevelUp } from './LevelUp';
import { maxLevel, publishedRewards, rankName } from '../utils/rewardLevels';
import { AgencySignature } from './AgencySignature';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Gift,
  History,
  Link2,
  LogOut,
  MapPin,
  Pencil,
  QrCode,
  SearchX,
  Store,
  UserRound,
} from 'lucide-react';
import { getBusinessTypePreset } from '../data/seed';
import { CustomerBusinessMembership, LoyaltyState } from '../types/loyalty';
import { buildCardUrl, findMemberByCardCode, formatRelativeDate } from '../utils/loyaltyLogic';
import { normalizeAccentColor } from '../utils/paletteLogic';
import { buildUnifiedMovements } from '../utils/realtimeLogic';
import { getPlanDetails } from '../utils/plans';
import { CustomerAuthSheet } from './CustomerAuthSheet';
import { CustomerProfileSheet } from './CustomerProfileSheet';
import { CustomerPromotionsSection } from './CustomerPromotionsSection';
import { BUSINESS_ICONS } from './LiquidCard';
import { customerPassDetails, DashboardPass } from './DashboardPass';
import { ThemeSwitch } from './ThemeSwitch';
import './wallet.css';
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
  onToggleCheckIn: (memberId: string, checkedIn: boolean) => Promise<void>;
  onRequestReward: (memberId: string, rewardId: string) => Promise<void>;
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
  onReservePromotion: (
    promoId: string,
    input: { memberId?: string; memberName: string; phone: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  onCopyText: (text: string, label: string) => void;
  onSwitchToCard: (code: string) => void;
  loggingOut?: boolean;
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
  onReservePromotion,
  onCopyText,
  onSwitchToCard,
  loggingOut,
  onSwitchToGuest,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  memberships,
  membershipsLoading = false,
  onSwitchBusiness,
}: CustomerWalletViewProps) {
  const [authSheetOpen, setAuthSheetOpen] = useState(Boolean(openLogin) || mode === 'register');
  useEffect(() => { if (openLogin) setAuthSheetOpen(true); }, [openLogin]);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>(mode === 'register' ? 'register' : 'login');
  const [activeSection, setActiveSection] = useState<CustomerSectionId>('tarjeta');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [checkingIn, setCheckingIn] = useState(false);
  const [choice, setChoice] = useState<LoyaltyState['rewards'][number]>();
  const [requestingReward, setRequestingReward] = useState<string>();
  const [scrolled, setScrolled] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(24);
  const manualScrollUntilRef = useRef<number>(0);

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
      publishedRewards(state.rewards)
        .filter((r) => r.active && (r.minimumLevel ?? 1) <= maxLevel(state.config.plan))
        .sort((a, b) => a.pointsCost - b.pointsCost),
    [state.rewards, state.config.plan],
  );
  const isCardPanel = mode === 'card' && Boolean(member);

  const { passProps, highest, progress, rewardProgress, availablePoints, reservedPoints, pendingIds, claimed } =
    customerPassDetails(state, member);
  const { targetReward, pointsMissing } = rewardProgress;
  const levels = [...new Set([...activeRewards.map(r => r.minimumLevel ?? 1), ...claimed])]
    .filter(level => level <= progress.limit).sort((a, b) => (a === progress.level ? -1 : b === progress.level ? 1 : a - b));
  const selection = highest === progress.level && choice && activeRewards.find(r => r.id === choice.id &&
    r.pointsCost === choice.pointsCost && r.minimumLevel === choice.minimumLevel &&
    r.name === choice.name && !claimed.has(r.minimumLevel ?? 1) &&
    progress.level === (r.minimumLevel ?? 1) && availablePoints >= r.pointsCost);

  const openAuth = (targetMode: 'login' | 'register') => {
    setAuthInitialMode(targetMode);
    setAuthSheetOpen(true);
  };

  useEffect(() => {
    setHistoryFilter('all');
    setHistoryLimit(24);
    setActiveSection('tarjeta');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [member?.id]);

  const scrollToSection = useCallback((sectionId: CustomerSectionId) => {
    setActiveSection(sectionId);
    manualScrollUntilRef.current = Date.now() + 1000;
    const el = document.getElementById(`cliente-${sectionId}`);
    if (!el) return;
    el.focus({ preventScroll: true });
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  useEffect(() => {
    let rafId = 0;

    const updateActiveFromScroll = () => {
      rafId = 0;
      setScrolled(window.scrollY > 20);
      if (!isCardPanel || Date.now() < manualScrollUntilRef.current) return;

      const ids: CustomerSectionId[] = ['tarjeta', 'qr', 'premios', 'historial'];
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;
      if (nearBottom && window.scrollY > 0) {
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
        if (id === 'qr' && window.matchMedia('(min-width: 900px)').matches) continue;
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
  }> = [
    { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
    { id: 'qr', label: 'Mi QR', icon: QrCode },
    { id: 'premios', label: 'Premios', icon: Gift, badge: rewardProgress.unlockedCount },
    { id: 'historial', label: 'Historial', icon: History },
  ];

  const pass = (
    <DashboardPass
      {...passProps}
      onTicketClick={member
        ? () => scrollToSection(!targetReward && reservedPoints ? 'historial' : 'premios')
        : () => openAuth('register')}
      caption={member
        ? <>
            Nivel {progress.level} · {rankName(progress.level)} · {reservedPoints > 0
              ? `${member.points} en total · ${reservedPoints} en espera de caja`
              : `${member.visits} ${member.visits === 1 ? 'visita' : 'visitas'}`}
            {state.config.doublePointsActive && ' · Puntos dobles'}
          </>
        : availablePoints > 0
          ? `${availablePoints} ${availablePoints === 1 ? 'punto' : 'puntos'} de bienvenida`
          : 'Tu tarjeta digital'}
    />
  );

  const renderHeader = (rightSlot?: React.ReactNode, centerNav?: React.ReactNode) => (
    <header className="wallet-header no-print" data-scrolled={scrolled}>
      <button type="button" className="wallet-business" title={state.config.name}
        onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
        {state.config.logoUrl
          ? <img src={state.config.logoUrl} alt="" width="38" height="38" />
          : <span className="ap-mark" aria-hidden="true"><BusinessIcon /></span>}
        <span>{state.config.name}</span>
      </button>
      {centerNav}
      <div className="wallet-actions">
        <ThemeSwitch />
        {rightSlot ?? (
          <button type="button" onClick={() => openAuth('login')} className="wallet-control">
            <UserRound size={16} aria-hidden="true" />Entrar
          </button>
        )}
      </div>
    </header>
  );

  // Invalid card code deep link -> graceful empty state
  if (mode === 'card' && !member) {
    return (
      <div className="wallet min-h-screen pb-14">
        {renderHeader(undefined)}

        <main className="mx-auto max-w-md px-4 py-14">
          <div className="surface-content rounded-[28px] p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--soft)] text-[var(--ink)]">
              <SearchX className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-[var(--ink)]">
              Tarjeta no encontrada
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              El código <span className="font-mono font-semibold text-[var(--ink)]">{memberCode || '—'}</span> no existe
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
          {!authSheetOpen && <AgencySignature />}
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
        />
      </div>
    );
  }

  // ============================================================
  // FIRST-TIME GUEST LANDING
  // ============================================================
  if (mode === 'guest' || mode === 'register' || !member) {
    const guestCenterNav = (
      <nav aria-label="Explorar programa" className="wallet-links">
        {activePromos.length > 0 && <a href="#invitado-promociones">Promociones</a>}
        <a href="#invitado-premios">Premios</a>
        <a href="#invitado-pasos">Cómo funciona</a>
      </nav>
    );

    return (
      <div className="wallet wallet-guest">
        {renderHeader(undefined, guestCenterNav)}
        <main className="wallet-main">
          <section className="wallet-overview">
            {pass}
            <div className="ap-auth-sheet">
              <div className="ap-auth-heading">
                <div>
                  <h1>Tu tarjeta de {state.config.name}</h1>
                  <p>{businessPreset.registerPrompt}</p>
                </div>
              </div>
              <p className="wallet-earn">
                Gana {state.config.doublePointsActive ? '2 puntos' : '1 punto'} por cada {state.config.currencySymbol} {state.config.spendPerPoint} de compra.
              </p>
              <div className="wallet-start">
                <button type="button" onClick={() => openAuth('register')} className="ap-auth-next">
                  Crear mi tarjeta <ArrowRight size={18} aria-hidden="true" />
                </button>
                <a href="#invitado-premios" className="ap-auth-back">Ver premios</a>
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
            <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--ink)] sm:text-[25px]">
                  Premios disponibles
                </h2>
                <p className="text-[13.5px] text-[var(--muted)]">
                  Elige uno de tres premios mientras estés en ese nivel. Al subir, vence la elección anterior.
                </p>
              </div>
              <p className="shrink-0 text-[12.5px] font-medium text-[var(--muted)] tabular-nums">
                {activeRewards.length} {activeRewards.length === 1 ? 'beneficio' : 'beneficios'}
              </p>
            </div>

            {activeRewards.length === 0 && <p role="status">El negocio todavía no ha publicado premios.</p>}
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
              {activeRewards.map((reward) => (
                <button
                  type="button"
                  key={reward.id}
                  aria-label={`Crear mi tarjeta para conseguir ${reward.name} por ${reward.pointsCost} puntos`}
                  onClick={() => openAuth('register')}
                  className="surface-content group flex h-full text-left cursor-pointer flex-col overflow-hidden rounded-[22px] transition-shadow duration-200 hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.16)]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden">
                    {reward.imageUrl ? (
                      <img
                        src={reward.imageUrl}
                        width="480" height="360" loading="lazy"
                        alt=""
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
                    <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[var(--muted)]">
                      <span className="truncate">Nivel {reward.minimumLevel ?? 1}</span>
                      <span className="shrink-0 font-mono font-semibold text-[var(--ink)] tabular-nums">
                        {reward.pointsCost} pts
                      </span>
                    </div>
                    <h3 className="mt-1 text-[15px] font-semibold leading-snug tracking-[-0.015em] text-[var(--ink)] sm:text-[15.5px]">
                      {reward.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-[var(--muted)]">
                      {reward.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Editorial Hairline-Ruled 3-Step Journey (No stacked box clutter) */}
          <section
            id="invitado-pasos"
            className="scroll-mt-[84px] border-t border-[var(--line)] pt-8"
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
                  <span className="font-mono text-[12.5px] font-semibold text-[var(--muted)] tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    {step.title}
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Quiet Privacy & Footer */}
          <footer className="flex flex-col items-start justify-between gap-4 border-t border-[var(--line)] pt-6 text-[12.5px] text-[var(--muted)] sm:flex-row sm:items-center">
            <p className="max-w-[58ch] leading-relaxed">
              Programa de puntos de {state.config.name} gestionado con AuraPuntos.
            </p>
            {state.config.locationUrl && (
              <a
                href={state.config.locationUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold text-[var(--ink)]"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Cómo llegar
              </a>
            )}
          </footer>
          {!authSheetOpen && <AgencySignature />}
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
        />
      </div>
    );
  }

  // ============================================================
  // SIGNED-IN CUSTOMER WALLET VIEW
  // ============================================================
  const allMemberHistory = buildUnifiedMovements(state, { memberId: member.id });
  const filteredHistory = allMemberHistory.filter((item) => {
    if (historyFilter === 'all') return true;
    if (historyFilter === 'rewards') return item.txType === 'redeem';
    return item.pointsDelta !== null && item.pointsDelta !== 0;
  });

  const qrPayload = buildCardUrl(
    state.config.qrBaseUrl,
    member.code,
    state.config.businessId,
  );
  const activeFooterIndex = Math.max(
    0,
    footerSections.findIndex((s) => s.id === activeSection),
  );

  const memberCenterNav = (
    <nav aria-label="Secciones de tu tarjeta" className="wallet-links">
      {footerSections.map(({ id, label }) => (
        <button key={id} type="button" onClick={() => scrollToSection(id)}
          aria-current={activeSection === id ? 'location' : undefined}>{label}</button>
      ))}
    </nav>
  );

  return (
    <div className="wallet">
      <LevelUp key={JSON.stringify([businessId, member.id])} businessId={businessId} memberId={member.id}
        level={progress.level} transactions={state.transactions} paused={profileSheetOpen || Boolean(choice)}
        onView={() => scrollToSection('premios')} />
      {renderHeader(
        <>
          {onOpenNotifications && (
            <button type="button" onClick={onOpenNotifications} className="wallet-control wallet-icon"
              aria-label={`Notificaciones${unreadNotificationsCount ? `, ${unreadNotificationsCount} sin leer` : ''}`}>
              <Bell size={18} aria-hidden="true" />
              {unreadNotificationsCount > 0 && <span className="wallet-badge">{unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}</span>}
            </button>
          )}
          <button type="button" disabled={loggingOut} aria-busy={loggingOut} onClick={onSwitchToGuest} aria-label="Salir" className="wallet-control wallet-exit">
            <LogOut size={16} aria-hidden="true" /><span>Salir</span>
          </button>
        </>,
        memberCenterNav,
      )}
      <main className="wallet-main">
        <div className="wallet-overview">
          <section id="cliente-tarjeta" aria-label="Tu tarjeta de puntos" tabIndex={-1}>
            {pass}
          </section>
          <section id="cliente-qr" className="ap-auth-sheet" aria-label="Tu código QR" tabIndex={-1}>
            <header className="ap-auth-heading wallet-greeting">
              <div>
                <h1 title={member.name}>Hola, {member.name.trim().split(/\s+/)[0]}</h1>
                <p role="status">{member.checkedIn ? 'Estás en la fila de caja.' : 'Mi tarjeta digital'}</p>
              </div>
              {onUpdateOwnProfile && (
                <button type="button" className="wallet-control wallet-profile" aria-label="Mi perfil" aria-haspopup="dialog"
                  onClick={(event) => {
                    // WebKit does not focus a tapped button before opening the dialog.
                    event.currentTarget.focus({ preventScroll: true });
                    setProfileSheetOpen(true);
                  }}>
                  {member.avatarUrl
                    ? <img src={member.avatarUrl} alt="" width="32" height="32" referrerPolicy="no-referrer" />
                    : <Pencil size={16} aria-hidden="true" />}
                  Mi perfil{memberships && memberships.length > 1 && ` (${memberships.length})`}
                </button>
              )}
            </header>

            <div className="wallet-qr">
              <QrCodeSvg value={qrPayload} size={164} label={`QR de ${member.name}`} />
              <div>
                <h2>Mi QR</h2>
                <p>Muéstralo en caja o indica tu código.</p>
                <button type="button" onClick={() => onCopyText(member.code, 'Código de socio')}
                  className="wallet-code" aria-label={`Copiar mi código ${member.code}`}>
                  {member.code} <Copy size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="wallet-tools">
              <div className="wallet-checkin">
                <button type="button" disabled={checkingIn} className={member.checkedIn ? 'ap-auth-back' : 'ap-auth-next'}
                  onClick={async () => {
                    setCheckingIn(true);
                    try { await onToggleCheckIn(member.id, !member.checkedIn); }
                    finally { setCheckingIn(false); }
                  }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  {checkingIn ? 'Actualizando…' : member.checkedIn ? 'Salir de caja' : 'Estoy en la caja'}
                </button>
              </div>
              <button type="button" className={member.checkedIn ? 'ap-auth-next' : 'ap-auth-back'}
                aria-label="Copiar enlace de tarjeta" title="Copiar enlace de tarjeta"
                onClick={() => onCopyText(qrPayload, 'Enlace de tu tarjeta')}>
                <Link2 size={19} aria-hidden="true" /> <span>Copiar enlace de tarjeta</span>
              </button>
            </div>
            {getPlanDetails(state.config.plan).features.whatsApp && member.googleAuth && !member.phone && onUpdateOwnProfile && (
              <button type="button" onClick={() => setProfileSheetOpen(true)} className="wallet-control">
                Agrega tu WhatsApp para recibir avisos de puntos y premios
              </button>
            )}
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
          id="cliente-premios" tabIndex={-1}
          aria-label="Premios disponibles"
          className="scroll-mt-[72px] space-y-5 sm:scroll-mt-[84px]"
        >
          <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--ink)] sm:text-[25px]">
                Premios disponibles
              </h2>
              <p className="text-[13.5px] text-[var(--muted)]">
                {rewardProgress.unlockedCount > 0
                  ? rewardProgress.unlockedCount === 1
                    ? 'Tienes un premio listo para solicitar.'
                    : `Puedes elegir entre ${rewardProgress.unlockedCount} premios.`
                  : rewardProgress.targetReward
                  ? `Te ${pointsMissing === 1 ? 'falta 1 punto' : `faltan ${pointsMissing} puntos`} para ${rewardProgress.targetReward.name}.`
                  : reservedPoints ? 'Tus solicitudes están en espera de caja.'
                  : claimed.has(progress.level) ? 'Ya elegiste tu premio de este nivel.'
                  : highest > progress.level ? 'La elección de este nivel ya venció.'
                  : activeRewards.length ? 'No hay premios publicados para tu nivel actual.'
                  : 'El negocio todavía no ha publicado premios.'}
              </p>
            </div>
            <p className="shrink-0 text-[12.5px] font-medium text-[var(--muted)] tabular-nums">
              {availablePoints} pts de saldo disponible
            </p>
          </div>

          <div className="surface-content space-y-2 rounded-[22px] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-1 text-[var(--ink)]">
              <strong className="text-lg">{rankName(progress.level)} · Nivel {progress.level} de {progress.limit}</strong>
              <span className="text-sm tabular-nums">{progress.earned} XP</span>
            </div>
            <div role="progressbar" aria-label="Progreso de nivel" aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round(progress.fraction * 100)}
              className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
              <div className="h-full origin-left rounded-full bg-[var(--brand)] motion-safe:transition-transform motion-safe:duration-300"
                style={{ transform: `scaleX(${progress.fraction})` }} />
            </div>
            <p className="text-sm text-[var(--muted)]">
              {progress.next ? `Suma ${progress.next - progress.earned} XP para llegar a ${rankName(progress.level + 1)}.` : 'Alcanzaste el nivel máximo de este programa.'}
              {' '}Cada punto ganado por compras suma 1 XP. Al canjear conservas tu experiencia.
            </p>
          </div>

          <p className="text-sm text-[var(--muted)]">
            Elige un solo premio de tu nivel actual. Al subir, vence la opción de elegir en los niveles anteriores.
          </p>
          {levels.map(level => {
            const taken = claimed.has(level);
            const request = taken && state.redemptions.find(r =>
              r.memberId === member.id && r.status !== 'rejected' &&
              (r.minimumLevel ?? state.rewards.find(item => item.id === r.rewardId)?.minimumLevel) === level);
            return (
              <section key={level} className="space-y-3" aria-label={`Nivel ${level}`}>
                <h3 className="text-lg font-semibold">Nivel {level} · {rankName(level)}</h3>
                {taken ? (
                  <div role="status" className="surface-content flex items-center gap-3 rounded-[22px] p-4">
                    <CheckCircle2 className="size-6 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                    <div>
                      <strong>{request ? request.rewardName : 'Premio elegido'}</strong>
                      <p className="text-sm text-[var(--muted)]">
                        {request && request.status === 'pending' ? 'En espera de caja' : 'Premio canjeado'}
                        {request && ` · ${request.pointsCost} pts`}
                      </p>
                    </div>
                  </div>
                ) : level < highest ? (
                  <p className="text-sm text-[var(--muted)]">Elección vencida al subir de nivel.</p>
                ) : (
                  <div className="wallet-rewards grid grid-cols-1 gap-3 md:grid-cols-3">
                    {activeRewards.filter(r => (r.minimumLevel ?? 1) === level).map(reward => (
                      <RewardCard
                        key={reward.id}
                        reward={reward}
                        memberLevel={progress.level}
                        memberPoints={availablePoints}
                        hasPending={pendingIds.has(reward.id)}
                        requestingReward={requestingReward}
                        onRequest={() => setChoice(reward)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {choice && <BottomSheet open title="Confirmar premio" onClose={() => setChoice(undefined)}>
            {selection ? (
              <div className="space-y-4">
                <strong className="block text-lg">{selection.name} · {selection.pointsCost} pts</strong>
                <p>Al confirmar, reservas este premio y ya no podrás elegir otro del nivel {selection.minimumLevel}. Te quedarán {availablePoints - selection.pointsCost} puntos disponibles.</p>
                <button type="button" className="ap-auth-next w-full" disabled={!!requestingReward}
                  onClick={async () => {
                    if (requestingReward) return;
                    setRequestingReward(selection.id);
                    try { await onRequestReward(member.id, selection.id); }
                    finally { setChoice(undefined); setRequestingReward(undefined); }
                  }}>
                  {requestingReward ? 'Solicitando…' : 'Confirmar elección'}
                </button>
              </div>
            ) : !requestingReward && <p role="alert">La disponibilidad cambió. Revisa tu saldo y las opciones del nivel.</p>}
            <button type="button" className="ap-auth-back mt-3 w-full" disabled={!!requestingReward}
              onClick={() => setChoice(undefined)}>Volver a premios</button>
          </BottomSheet>}
        </section>

        {/* Member History Ledger with Interactive Filter Tabs */}
        <section
          id="cliente-historial" tabIndex={-1}
          onFocus={(event) => {
            if (event.target !== event.currentTarget) return;
            setActiveSection('historial');
            setHistoryFilter('all');
            setHistoryLimit(24);
            manualScrollUntilRef.current = Date.now() + 1000;
          }}
          aria-label="Tus movimientos"
          className="scroll-mt-[72px] space-y-4 sm:scroll-mt-[84px]"
        >
          <div className="flex flex-col gap-3 border-b border-[var(--line)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--ink)] sm:text-[25px]">
                Tus movimientos
              </h2>
              <p className="text-[13.5px] text-[var(--muted)]">
                Historial de compras, puntos ganados y premios canjeados.
              </p>
            </div>

            <div
              className="inline-flex self-start rounded-[12px] bg-[var(--soft)] p-1 sm:self-auto"
              role="group"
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
                    aria-pressed={active}
                    onClick={() => { setHistoryFilter(tab.id); setHistoryLimit(24); }}
                    className={`min-h-[36px] cursor-pointer whitespace-nowrap rounded-[9px] px-3.5 text-[12.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--panel)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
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
                <p className="text-[14px] font-medium text-[var(--ink)]">
                  {historyFilter === 'all'
                    ? 'Aún no tienes movimientos registrados.'
                    : 'No hay movimientos en esta categoría.'}
                </p>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  {historyFilter === 'all'
                    ? 'Cuando realices una compra o canje aparecerá aquí al instante.'
                    : 'Selecciona "Todos" para ver el historial completo.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {filteredHistory.slice(0, historyLimit).map((item) => {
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
                      className="flex min-h-[62px] items-center justify-between gap-4 px-4 py-3 sm:px-5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--soft)] text-[var(--ink)]"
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
                          <p className="text-[14px] font-medium text-[var(--ink)]">
                            {item.note}
                          </p>
                          <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                            <span>{item.typeLabel}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{formatRelativeDate(item.createdAt)}</span>
                            {statusSuffix && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-[var(--ink)]">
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
                            ? 'text-[var(--muted)]'
                            : 'text-[var(--ink)]'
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
          {filteredHistory.length > historyLimit && (
            <button type="button" className="wallet-control" onClick={() => setHistoryLimit(historyLimit + 24)}>
              Ver más movimientos
            </button>
          )}
        </section>

        {/* Quiet Footer */}
        {state.config.locationUrl && (
          <div className="flex justify-center pt-2">
            <a
              href={state.config.locationUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-[13px] font-semibold text-[var(--ink)]"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Cómo llegar a {state.config.name}
            </a>
          </div>
        )}
        <AgencySignature />
      </main>

      {/* Mobile-Only Thumb-Zone Bottom Navigation (<= 15% sticky height cap) */}
      <footer className="wallet-footer no-print">
        <nav
          aria-label="Secciones de tu tarjeta"
          className="relative grid h-[60px] w-full max-w-[404px] items-center rounded-full px-1.5"
          style={{ gridTemplateColumns: `repeat(${footerSections.length}, minmax(0, 1fr))` }}
        >
          <span
            aria-hidden="true"
            className="wallet-pill pointer-events-none absolute bottom-[4px] top-[4px] rounded-full"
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
                  active ? '' : 'btn-inactive-hover text-[var(--muted)]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  {typeof section.badge === 'number' && section.badge > 0 && (
                    <span
                      className="wallet-badge"
                      aria-label={`${section.badge} disponibles`}
                    >
                      {section.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-semibold leading-tight tracking-tight">
                  {section.label}
                </span>
              </button>
            );
          })}
        </nav>
      </footer>

      {onUpdateOwnProfile && profileSheetOpen && (
        <CustomerProfileSheet
          key={member.id}
          open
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
