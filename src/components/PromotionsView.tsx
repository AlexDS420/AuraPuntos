import React, { useState } from 'react';
import {
  ArrowRight,
  Cake,
  CheckCircle2,
  Copy,
  Gift,
  Heart,
  MessageCircle,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  BusinessConfig,
  LoyaltyState,
  MemberSegmentFilter,
} from '../types/loyalty';
import {
  buildCustomerPortalUrl,
  buildPromoUrl,
  getPromotionRemaining,
} from '../utils/loyaltyLogic';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface PromotionsViewProps {
  state: LoyaltyState;
  onOpenNewPromoSheet: () => void;
  onTogglePromoActive: (promoId: string, active: boolean) => void;
  onRedeemReservation: (reservationId: string) => void;
  onUpdateConfig: (partial: Partial<BusinessConfig>) => void;
  onCopyText: (text: string, label: string) => void;
  onNavigateMembersSegment: (segment: MemberSegmentFilter) => void;
  onNavigateRewards: () => void;
}

type PromoTab = 'promociones' | 'referidos';

export function PromotionsView({
  state,
  onOpenNewPromoSheet,
  onTogglePromoActive,
  onRedeemReservation,
  onUpdateConfig,
  onCopyText,
  onNavigateMembersSegment,
  onNavigateRewards,
}: PromotionsViewProps) {
  const [tab, setTab] = useState<PromoTab>('promociones');

  const activePromos = state.promotions.filter((p) => p.active);
  const pastPromos = state.promotions.filter((p) => !p.active);
  const pendingReservations = state.promoReservations.filter(
    (r) => r.status === 'reserved',
  );
  const inviterPts = state.config.referralInviterPoints ?? 10;
  const friendPts = state.config.referralFriendPoints ?? 5;
  const referralBaseUrl = buildCustomerPortalUrl(
    state.config.qrBaseUrl,
    state.config.businessId,
  );

  const sharePromoWhatsApp = (promoId: string, title: string, remaining: number, unlimited: boolean) => {
    const url = buildPromoUrl(
      state.config.qrBaseUrl,
      promoId,
      state.config.businessId,
    );
    const quotaText = unlimited ? 'Hay cupos ilimitados' : `Quedan ${remaining} cupos disponibles`;
    const text = `🎁 ¡${title} en ${state.config.name}! ${quotaText}. Reserva el tuyo aquí: ${url}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-col gap-3 px-0.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[34px]">
            Promociones
          </h1>
          <p className="mt-0.5 text-[13px] font-medium text-[#5c5c61]">
            Formas de traer gente y de que vuelva.
          </p>
        </div>

        <div className="sm:w-[250px]">
          <GlassSegmentedControl
            ariaLabel="Secciones de promociones"
            fullWidth
            value={tab}
            onChange={setTab}
            options={[
              { id: 'promociones', label: 'Promociones' },
              { id: 'referidos', label: 'Referidos' },
            ]}
          />
        </div>
      </div>

      {tab === 'promociones' && (
        <div className="space-y-7">
          {/* Regalo con cupo hero */}
          <ScrollReveal>
            <section className="space-y-4">
              <div className="max-w-xl space-y-2">
                <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#111113]">
                  Regalo con cupo
                </h2>
                <p className="text-[14px] leading-relaxed text-[#5c5c61]">
                  Los primeros que vengan se llevan algo. Lo anuncias en una historia, se retira en
                  la caja y aquí ves cuántos lo retiraron.
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenNewPromoSheet}
                className="glass-tinted inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full px-5 text-[14px] font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <ThreeUIAnimatedText text="Crear regalo con cupo" />
              </button>

              {/* Active promo cards */}
              <div className="space-y-3 pt-1">
                {activePromos.length === 0 ? (
                  <div className="surface-content rounded-[22px] p-6 text-center text-sm text-[#5c5c61]">
                    No tienes regalos con cupo activos en este momento. Crea uno para atraer visitas
                    esta semana.
                  </div>
                ) : (
                  activePromos.map((promo) => {
                    const remaining = getPromotionRemaining(promo);
                    const used = promo.reservedCount + promo.redeemedCount;
                    const unlimited = promo.totalQuota === null;
                    const progressPct = unlimited ? 0 : Math.min(
                      100,
                      promo.totalQuota !== null && promo.totalQuota > 0 ? Math.round((used / promo.totalQuota) * 100) : 0,
                    );
                    const promoUrl = buildPromoUrl(
                      state.config.qrBaseUrl,
                      promo.id,
                      state.config.businessId,
                    );

                    return (
                      <article
                        key={promo.id}
                        className="surface-content flex flex-col gap-4 rounded-[24px] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <div className="brand-icon-box flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[16px]">
                            {promo.imageUrl ? (
                              <img
                                src={promo.imageUrl}
                                alt={promo.title}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Gift className="h-6 w-6" aria-hidden="true" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-[16px] font-bold text-[#111113]">
                                {promo.title}
                              </h3>
                              <span className="accent-tint-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                                  aria-hidden="true"
                                />
                                Activa
                              </span>
                            </div>

                            <p className="text-[12.5px] text-[#5c5c61] tabular-nums">
                              {unlimited ? 'Cupo ilimitado' : `Quedan ${remaining} de ${promo.totalQuota}`} · {promo.reservedCount}{' '}
                              reservaron · {promo.redeemedCount} ya lo retiraron
                            </p>

                            {!unlimited && <div className="h-1.5 max-w-[260px] overflow-hidden rounded-full bg-black/[0.08]">
                              <div className="brand-bar h-full rounded-full transition-all duration-300" style={{ width: `${progressPct}%` }} />
                            </div>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <button
                            type="button"
                            onClick={() => onCopyText(promoUrl, 'Enlace de promoción')}
                            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copiar enlace
                          </button>

                          <button
                            type="button"
                            onClick={() => sharePromoWhatsApp(promo.id, promo.title, remaining, unlimited)}
                            className="threeui-btn threeui-btn--active inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Compartir
                          </button>

                          <button
                            type="button"
                            onClick={() => onTogglePromoActive(promo.id, false)}
                            className="btn-inactive-hover inline-flex min-h-[44px] cursor-pointer items-center rounded-full px-3.5 text-[13px] font-semibold text-[#111113]"
                          >
                            Terminarla
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}

                {pastPromos.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <p className="px-1 text-[12px] font-semibold text-[#5c5c61]">
                      Terminadas
                    </p>
                    {pastPromos.map((promo) => (
                      <article
                        key={promo.id}
                        className="surface-content flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-4 opacity-80"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[#111113]">
                            {promo.title}
                          </p>
                          <p className="text-[12px] text-[#5c5c61] tabular-nums">
                            {promo.redeemedCount} retiraron · {promo.reservedCount} reservaron
                            {promo.totalQuota !== null ? ` de ${promo.totalQuota}` : ' · Cupo ilimitado'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTogglePromoActive(promo.id, true)}
                          className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3.5 text-[12px] font-semibold text-[#111113]"
                        >
                          Reactivar
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </ScrollReveal>

          {/* Pending reservations ready to hand over */}
          {pendingReservations.length > 0 && (
            <ScrollReveal delayMs={40}>
              <section className="space-y-2.5">
                <h2 className="px-0.5 text-[16px] font-bold tracking-[-0.015em] text-[#111113]">
                  Cupos reservados por entregar ({pendingReservations.length})
                </h2>
                <div className="surface-content divide-y divide-black/[0.075] overflow-hidden rounded-[22px]">
                  {pendingReservations.map((res) => {
                    const promo = state.promotions.find((p) => p.id === res.promoId);
                    return (
                      <div
                        key={res.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[#111113]">
                            {res.memberName}{' '}
                            <span className="font-mono text-[12px] font-medium text-[#5c5c61]">
                              {res.code}
                            </span>
                          </p>
                          <p className="truncate text-[12px] text-[#5c5c61]">
                            {promo?.rewardName ?? 'Regalo con cupo'} · {res.phone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRedeemReservation(res.id)}
                          className="btn-secondary inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold text-[#111113]"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Entregar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </ScrollReveal>
          )}

          {/* Otras formas de traer gente — 2×2 playbooks */}
          <ScrollReveal delayMs={70}>
            <section className="space-y-3">
              <h2 className="px-0.5 text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
                Otras formas de traer gente
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTab('referidos')}
                  className="surface-content btn-inactive-hover flex min-h-[88px] cursor-pointer items-start justify-between gap-3 rounded-[20px] p-4 text-left sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#111113]">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#111113]">
                        Trae a un amigo
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#5c5c61]">
                        Tus clientes invitan y ganan los dos.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold text-[#111113]">
                    En Referidos
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateMembersSegment('at_risk')}
                  className="surface-content btn-inactive-hover flex min-h-[88px] cursor-pointer items-start justify-between gap-3 rounded-[20px] p-4 text-left sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#111113]">
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#111113]">
                        Regalo para que vuelva
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#5c5c61]">
                        Recupera a quien dejó de venir.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold text-[#111113]">
                    Desde la ficha
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateMembersSegment('regulars')}
                  className="surface-content btn-inactive-hover flex min-h-[88px] cursor-pointer items-start justify-between gap-3 rounded-[20px] p-4 text-left sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#111113]">
                      <Heart className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#111113]">
                        Para los de siempre
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#5c5c61]">
                        Un detalle solo para quien ya te compra.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold text-[#111113]">
                    Desde la ficha
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onNavigateRewards}
                  className="surface-content btn-inactive-hover flex min-h-[88px] cursor-pointer items-start justify-between gap-3 rounded-[20px] p-4 text-left sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#111113]">
                      <Cake className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#111113]">
                        Bienvenida y cumpleaños
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#5c5c61]">
                        Regalos que salen solos, todo el año.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold text-[#111113]">
                    En Premios
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </section>
          </ScrollReveal>
        </div>
      )}

      {tab === 'referidos' && (
        <ScrollReveal>
          <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <div className="surface-content space-y-5 rounded-[24px] p-5 sm:p-6 lg:col-span-7">
              <div>
                <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#111113]">
                  Programa trae a un amigo
                </h2>
                <p className="mt-1 text-[13.5px] text-[#5c5c61]">
                  Cuando un cliente nuevo se registra con el código de un amigo, ambos reciben puntos
                  automáticamente.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ref-inviter-pts"
                    className="block text-xs font-medium text-[#3a3a3c]"
                  >
                    Puntos para quien invita
                  </label>
                  <input
                    id="ref-inviter-pts"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={200}
                    value={inviterPts}
                    onChange={(e) =>
                      onUpdateConfig({
                        referralInviterPoints: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[16px] font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ref-friend-pts"
                    className="block text-xs font-medium text-[#3a3a3c]"
                  >
                    Puntos extra para el amigo nuevo
                  </label>
                  <input
                    id="ref-friend-pts"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={200}
                    value={friendPts}
                    onChange={(e) =>
                      onUpdateConfig({
                        referralFriendPoints: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[16px] font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="surface-inset flex flex-col gap-3 rounded-[18px] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#111113]">
                    Enlace general de invitación
                  </p>
                  <p className="truncate font-mono text-[12px] text-[#5c5c61]">
                    {referralBaseUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(referralBaseUrl, 'Enlace de invitación')}
                  className="btn-secondary inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copiar
                </button>
              </div>
            </div>

            <div className="surface-content space-y-3 rounded-[24px] p-5 sm:p-6 lg:col-span-5">
              <h3 className="text-[15px] font-bold text-[#111113]">Cómo se explica al cliente</h3>
              <div className="surface-inset rounded-[18px] p-4 text-[13.5px] leading-relaxed text-[#1d1d1f]">
                Comparte tu código de tarjeta en {state.config.name}: cuando tu amigo se registre,
                él suma <strong>+{friendPts + state.config.welcomePoints} pts</strong> (incluye
                bienvenida) y tú recibes <strong>+{inviterPts} pts</strong> directos en tu tarjeta.
              </div>
              <p className="text-[12px] text-[#5c5c61]">
                Clientes referidos registrados:{' '}
                <strong className="text-[#111113] tabular-nums">
                  {state.members.filter((m) => Boolean(m.referredByCode)).length}
                </strong>
              </p>
            </div>
          </section>
        </ScrollReveal>
      )}
    </div>
  );
}
