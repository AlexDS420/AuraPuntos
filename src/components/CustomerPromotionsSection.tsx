import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Gift } from 'lucide-react';
import { LimitedPromotion, PromoReservation } from '../types/loyalty';
import { getPromotionRemaining } from '../utils/loyaltyLogic';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface CustomerPromotionsSectionProps {
  variant: 'guest' | 'member';
  promotions: LimitedPromotion[];
  reservations?: PromoReservation[];
  memberId?: string;
  memberPhone?: string;
  onReserveGuest?: () => void;
  onReserveMember?: (promoId: string) => Promise<{ ok: boolean; error?: string }>;
}

function PromotionMediaBanner({
  promo,
  remaining,
  isReserved,
  redeemed,
  featured,
}: {
  promo: LimitedPromotion;
  remaining: number;
  isReserved: boolean;
  redeemed: boolean;
  featured: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(promo.imageUrl && !imgFailed);

  const statusText = redeemed ? 'Beneficio retirado' : isReserved
    ? 'Cupo reservado'
    : promo.totalQuota === null
    ? 'Cupo ilimitado'
    : remaining <= 0
    ? 'Agotado'
    : remaining === 1
    ? 'Último cupo'
    : `${remaining} disponibles`;

  return (
    <div
      className={`relative overflow-hidden ${
        featured
          ? 'aspect-[16/9] w-full md:aspect-auto md:min-h-[248px] md:w-[44%] md:shrink-0'
          : 'aspect-[16/9] w-full'
      }`}
    >
      {showImage ? (
        <>
          <img
            src={promo.imageUrl} width="480" height="270" loading="lazy"
            alt={promo.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(17,17,19,0.06) 24%, rgba(17,17,19,0.78) 100%)',
            }}
          />
          <div className="pointer-events-none absolute inset-x-4 bottom-3.5 flex items-center justify-between gap-2 text-white">
            <span className="truncate text-[12.5px] font-semibold tracking-[-0.01em] drop-shadow-sm">
              {promo.rewardName}
            </span>
            <span className="shrink-0 text-[11.5px] font-medium text-white/85 tabular-nums">
              {statusText}
            </span>
          </div>
        </>
      ) : (
        <div className="brand-fill relative flex h-full w-full flex-col justify-between p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-20 blur-3xl"
            style={{ backgroundColor: 'var(--brand-fill-ink)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 opacity-40"
            style={{
              background:
                'linear-gradient(0deg, var(--brand-glow-after-main) 0%, transparent 100%)',
            }}
          />

          <div
            className="relative z-10 flex items-center justify-between gap-2 text-[12px] font-medium tabular-nums"
            style={{ color: 'var(--brand-fill-ink-soft)' }}
          >
            <span>Beneficio especial</span>
            <span>{statusText}</span>
          </div>

          <div className="relative z-10 flex flex-1 items-center py-4">
            <div className="flex items-center gap-3.5">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border"
                style={{
                  backgroundColor: 'var(--brand-fill-tile)',
                  borderColor: 'var(--brand-fill-tile-border)',
                  color: 'var(--brand-fill-ink)',
                }}
              >
                <Gift className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
              </span>
              <p
                className="line-clamp-2 text-[20px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[22px]"
                style={{ color: 'var(--brand-fill-ink)' }}
              >
                {promo.rewardName}
              </p>
            </div>
          </div>

          <div
            className="relative z-10 h-px w-full opacity-20"
            style={{ backgroundColor: 'var(--brand-fill-ink)' }}
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}

export function CustomerPromotionsSection({
  variant,
  promotions,
  reservations = [],
  memberId,
  memberPhone = '',
  onReserveGuest,
  onReserveMember,
}: CustomerPromotionsSectionProps) {
  const [reserving, setReserving] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);

  async function reserve(promoId: string) {
    if (!onReserveMember || reserving) return;
    setReserving(promoId);
    setFailure(null);
    try {
      const result = await onReserveMember(promoId);
      if (!result.ok) setFailure({ id: promoId, message: result.error ?? 'No se pudo reservar el cupo.' });
    } catch {
      setFailure({ id: promoId, message: 'Revisa tu conexión y vuelve a intentar la reserva.' });
    } finally {
      setReserving(null);
    }
  }

  if (promotions.length === 0) return null;

  const isFeaturedSingle = promotions.length === 1;
  const memberPhoneDigits = memberPhone.replace(/[^\d]/g, '');

  const gridClass = isFeaturedSingle
    ? 'space-y-4'
    : 'grid grid-cols-1 gap-4 md:grid-cols-2';

  const countLabel =
    promotions.length === 1 ? '1 activa' : `${promotions.length} activas`;
  const allUnlimited = promotions.every((promo) => promo.totalQuota === null);

  return (
    <section
      id={variant === 'member' ? 'cliente-promociones' : undefined}
      aria-labelledby={`promos-heading-${variant}`}
      className="scroll-mt-[72px] space-y-4 sm:scroll-mt-[84px]"
    >
      {/* Editorial Section Header (unboxed metadata, no decorative dots or all-caps) */}
      <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2
            id={`promos-heading-${variant}`}
            className="text-[22px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--ink)] sm:text-[25px]"
          >
            Promociones especiales
          </h2>
          <p className="max-w-[56ch] text-[13.5px] leading-snug text-[var(--muted)]">
            Reserva tu beneficio antes de que se agoten los cupos y preséntalo en caja.
          </p>
        </div>
        <p className="shrink-0 text-[12.5px] font-medium text-[var(--muted)] tabular-nums">
          {allUnlimited ? 'Cupos ilimitados' : 'Cupos con reserva'} · {countLabel}
        </p>
      </div>

      {/* Promotion Cards */}
      <div className={gridClass}>
        {promotions.map((promo) => {
          const remaining = getPromotionRemaining(promo);
          const unlimited = promo.totalQuota === null;
          const total = promo.totalQuota === null ? 0 : Math.max(1, promo.totalQuota);
          const used = unlimited ? 0 : Math.min(total, promo.reservedCount + promo.redeemedCount);
          const claimedPercent = unlimited ? 0 : Math.round((used / total) * 100);
          const soldOut = remaining <= 0;

          const reservation =
            variant === 'member'
              ? reservations.find(
                  (r) =>
                    r.promoId === promo.id &&
                    (r.memberId === memberId ||
                      (memberPhoneDigits.length >= 7 &&
                        r.phone.replace(/[^\d]/g, '') === memberPhoneDigits)),
                )
              : undefined;

          const isReserved = Boolean(reservation);

          return (
            <article
              key={promo.id}
              className={`surface-content group flex overflow-hidden rounded-[24px] transition-shadow duration-300 hover:shadow-[0_14px_32px_-16px_rgba(0,0,0,0.18)] ${
                isFeaturedSingle ? 'flex-col md:flex-row' : 'h-full flex-col'
              }`}
            >
              <PromotionMediaBanner
                promo={promo}
                remaining={remaining}
                isReserved={isReserved}
                redeemed={reservation?.status === 'redeemed'}
                featured={isFeaturedSingle}
              />

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <p className="text-[12.5px] font-medium text-[var(--muted)]">
                  Incluye · <span className="font-semibold text-[var(--ink)]">{promo.rewardName}</span>
                </p>

                <h3 className="mt-1.5 text-[19px] font-bold leading-[1.2] tracking-[-0.025em] text-[var(--ink)] sm:text-[21px]">
                  {promo.title}
                </h3>

                {promo.description?.trim() && (
                  <p className="mt-2 max-w-[54ch] text-[13.5px] leading-relaxed text-[var(--muted)]">
                    {promo.description.trim()}
                  </p>
                )}

                <div className="mt-auto space-y-4 pt-5">
                  {/* Clean hairline-divided Quota Readout */}
                  <div className="space-y-2 border-t border-[var(--line)] pt-3.5">
                    <div className="flex items-center justify-between gap-2 text-[12.5px] tabular-nums">
                      <span className="font-semibold text-[var(--ink)]">
                        {unlimited
                          ? 'Cupo ilimitado'
                          : soldOut
                          ? 'Sin cupos disponibles'
                          : `Quedan ${remaining} de ${promo.totalQuota} cupos`}
                      </span>
                      {!unlimited && <span className="text-[var(--muted)]">{claimedPercent}% reclamados</span>}
                    </div>
                    {!unlimited && <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--soft)]"
                      role="progressbar"
                      aria-valuenow={claimedPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Cupos reclamados de ${promo.title}`}
                    >
                      <div
                        className="brand-bar h-full rounded-full transition-colors duration-500"
                        style={{
                          width: `${soldOut ? 100 : Math.max(4, claimedPercent)}%`,
                        }}
                      />
                    </div>}
                  </div>

                  {/* Unboxed reservation readout inside card (no nested bordered card!) */}
                  {isReserved && reservation && (
                    <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-[13px]">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-[var(--ink)]">
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {reservation.status === 'redeemed'
                            ? 'Beneficio retirado'
                            : 'Tu código de reserva'}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[13px] font-bold tracking-wide text-[var(--ink)] tabular-nums">
                        {reservation.code}
                      </span>
                    </div>
                  )}

                  {failure?.id === promo.id && <p role="alert" className="text-sm text-[var(--danger)]">{failure.message}</p>}
                  {variant === 'guest' ? (
                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={onReserveGuest}
                      className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold sm:w-auto sm:self-start ${
                        soldOut
                          ? 'cursor-not-allowed bg-[var(--soft)] text-[var(--muted)]'
                          : 'threeui-btn cursor-pointer'
                      }`}
                    >
                      {soldOut ? (
                        <span>Cupos agotados</span>
                      ) : (
                        <>
                          <ThreeUIAnimatedText text="Reservar mi cupo" />
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!onReserveMember || isReserved || soldOut || !!reserving}
                      onClick={() => reserve(promo.id)}
                      className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold sm:w-auto sm:self-start ${
                        isReserved || soldOut
                          ? 'cursor-not-allowed bg-[var(--soft)] text-[var(--muted)]'
                          : 'threeui-btn cursor-pointer'
                      }`}
                    >
                      {reserving === promo.id ? <span>Reservando…</span> : isReserved ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>{reservation?.status === 'redeemed' ? 'Beneficio retirado' : 'Cupo reservado'}</span>
                        </>
                      ) : soldOut ? (
                        <span>Cupos agotados</span>
                      ) : (
                        <>
                          <ThreeUIAnimatedText text="Reservar mi cupo" />
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
