import { maxLevel } from '../utils/rewardLevels';
import React, { useState } from 'react';
import { Gift, Pencil, Plus, Trash2 } from 'lucide-react';
import { LoyaltyState } from '../types/loyalty';
import { calculateRewardBudget, formatCurrency } from '../utils/loyaltyLogic';
import { getPlanDetails } from '../utils/plans';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface RewardsViewProps {
  state: LoyaltyState;
  onOpenNewRewardSheet: () => void;
  onOpenEditRewardSheet: (rewardId: string) => void;
  onToggleRewardActive: (rewardId: string, active: boolean) => void;
  onDeleteReward: (rewardId: string) => void;
}

export function RewardsView({
  state,
  onOpenNewRewardSheet,
  onOpenEditRewardSheet,
  onToggleRewardActive,
  onDeleteReward,
}: RewardsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const rewardLimit = getPlanDetails(state.config.plan).limits.rewards;
  const atRewardLimit = rewardLimit !== null && state.rewards.length >= rewardLimit;

  return (
    <div className="space-y-5">
      {/* Large Title Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div>
          <p className="text-[12px] font-medium text-[#6e6e73] tabular-nums">
            {state.rewards.filter((r) => r.active).length} activos · Reserva{' '}
            {state.config.rewardReservePercent}%
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[32px]">
            Premios
          </h1>
        </div>

        {/* SINGLE ThreeUI glossy primary CTA */}
        <button
          type="button"
          onClick={onOpenNewRewardSheet}
          disabled={atRewardLimit}
          title={atRewardLimit ? `Este plan permite hasta ${rewardLimit} premios.` : undefined}
          className="glass-tinted inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <ThreeUIAnimatedText text="Nuevo" />
        </button>
      </div>
      <p className="text-sm text-[var(--muted)]">
        Tus clientes avanzan hasta el nivel {maxLevel(state.config.plan)} con los puntos de sus compras.
        Al canjear conservan su nivel. Asigna un coste mayor a los premios de niveles superiores.
      </p>
      {atRewardLimit && <p className="text-sm text-zinc-700">Este plan permite hasta {rewardLimit} premios. Elimina uno para agregar otro.</p>}

      {/* Reward Cards Grid — Solid Content Layer */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[...state.rewards]
          .sort((a, b) => a.pointsCost - b.pointsCost)
          .map((rew, idx) => {
            const budget = calculateRewardBudget(
              rew.pointsCost,
              state.config.spendPerPoint,
              state.config.rewardReservePercent,
            );
            const confirming = confirmDeleteId === rew.id;
            return (
              <ScrollReveal key={rew.id} delayMs={Math.min(idx * 55, 220)} className="h-full">
                <article
                  className={`surface-content flex h-full flex-col overflow-hidden rounded-[22px] transition-opacity ${
                    rew.active ? 'opacity-100' : 'opacity-65'
                  }`}
                >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                  {rew.imageUrl ? (
                    <img
                      src={rew.imageUrl}
                      alt={rew.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-zinc-100 px-3 text-center text-[#6e6e73]">
                      <Gift className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
                      <span className="line-clamp-2 text-xs font-medium text-[#3a3a3c]">
                        {rew.name}
                      </span>
                    </div>
                  )}
                  <span className="glass-clear absolute right-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums">
                    {rew.pointsCost} pts
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-medium text-[#6e6e73]">
                    Nivel {rew.minimumLevel ?? 1} {(rew.minimumLevel ?? 1) > maxLevel(state.config.plan) && '· Fuera del plan'} {!rew.active ? '· Pausado' : ''}
                  </p>
                  <h2 className="mt-0.5 text-[15px] font-semibold text-[#111113]">
                    {rew.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#6e6e73]">
                    {rew.description}
                  </p>

                  <p className="mt-3 text-[11px] text-[#5c5c61] tabular-nums">
                    Meta {formatCurrency(budget.customerSpend, state.config.currencySymbol)} ·
                    Reserva {formatCurrency(budget.reservedBudget, state.config.currencySymbol)}
                  </p>

                  <div className="mt-auto border-t border-black/[0.075] pt-3.5">
                    {confirming ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#6e6e73]">
                          ¿Eliminar?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteReward(rew.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[42px] cursor-pointer rounded-[10px] bg-red-700 px-3 text-[12px] font-semibold text-white"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="btn-secondary min-h-[42px] cursor-pointer rounded-[10px] px-3 text-[12px] font-medium"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenEditRewardSheet(rew.id)}
                            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[12px] px-3 text-[12px] font-semibold text-[#111113]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleRewardActive(rew.id, !rew.active)}
                            className="btn-secondary min-h-[44px] cursor-pointer whitespace-nowrap rounded-[12px] px-3 text-[12px] font-semibold"
                          >
                            {rew.active ? 'Pausar' : 'Activar'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rew.id)}
                          aria-label={`Eliminar ${rew.name}`}
                          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                </article>
              </ScrollReveal>
            );
          })}
      </div>
    </div>
  );
}
