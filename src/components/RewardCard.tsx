import React, { useState } from 'react';
import { Gift } from 'lucide-react';
import { Reward } from '../types/loyalty';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface RewardCardProps {
  reward: Reward;
  memberPoints: number;
  hasPending: boolean;
  onRequest?: (rewardId: string) => void;
  actionLabel?: string;
}

export function RewardCard({
  reward,
  memberPoints,
  hasPending,
  onRequest,
  actionLabel = 'Solicitar premio',
}: RewardCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const canAfford = memberPoints >= reward.pointsCost;
  const missing = Math.max(0, reward.pointsCost - memberPoints);
  const pct = Math.min(100, Math.round((Math.max(0, memberPoints) / reward.pointsCost) * 100));

  return (
    <article className="surface-content group flex h-full flex-col overflow-hidden rounded-[22px] transition-shadow duration-200 hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.16)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f2f2f7]">
        {reward.imageUrl && !imgFailed ? (
          <img
            src={reward.imageUrl}
            alt={reward.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center bg-[#f4f4f6] p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-[16px] ${
                  canAfford ? 'brand-fill shadow-sm' : 'bg-white text-[#3a3a3c] shadow-sm'
                }`}
              >
                <Gift className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
              </span>
              <span className="max-w-[180px] truncate text-[12px] font-medium text-[#5c5c61]">
                {reward.name}
              </span>
            </div>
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

        <h3 className="mt-1 text-[15.5px] font-semibold leading-snug tracking-[-0.015em] text-[#111113]">
          {reward.name}
        </h3>

        <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#5c5c61]">
          {reward.description}
        </p>

        <div className="mt-auto space-y-3 border-t border-black/[0.06] pt-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
              <span className={canAfford ? 'font-semibold text-[#111113]' : 'text-[#5c5c61]'}>
                {hasPending
                  ? 'Solicitud en caja'
                  : canAfford
                  ? 'Listo para canjear'
                  : `Faltan ${missing} ${missing === 1 ? 'punto' : 'puntos'}`}
              </span>
              <span className="text-[#5c5c61]">{pct}%</span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.075]"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progreso para ${reward.name}`}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(canAfford ? 100 : pct, pct > 0 ? 4 : 0)}%`,
                  backgroundColor: canAfford ? 'var(--brand-fill-base)' : '#8e8e93',
                }}
              />
            </div>
          </div>

          {onRequest && (
            <button
              type="button"
              disabled={!canAfford || hasPending}
              onClick={() => onRequest(reward.id)}
              className={`inline-flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-[13px] px-4 text-[13.5px] font-semibold transition-colors ${
                canAfford && !hasPending
                  ? 'btn-ink cursor-pointer'
                  : 'cursor-not-allowed bg-black/[0.055] text-[#5c5c61]'
              }`}
            >
              {hasPending ? (
                <span>En espera de caja</span>
              ) : canAfford ? (
                <ThreeUIAnimatedText text={actionLabel} />
              ) : (
                <span>Faltan {missing} pts</span>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
