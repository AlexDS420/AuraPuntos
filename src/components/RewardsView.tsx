import { rankName, levelWindow, maxLevel, REWARDS_PER_LEVEL, publishedRewards } from '../utils/rewardLevels';
import React, { useState } from 'react';
import { Calculator, Gift, Pencil, Plus, Trash2 } from 'lucide-react';
import { LoyaltyState } from '../types/loyalty';
import { calculateRewardBudget, formatCurrency } from '../utils/loyaltyLogic';
import { needsRateReview } from '../utils/profitability';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface RewardsViewProps {
  state: LoyaltyState;
  onOpenCalculator: () => void;
  onOpenNewRewardSheet: (level: number) => void;
  onOpenEditRewardSheet: (rewardId: string) => void;
  onToggleRewardActive: (rewardId: string, active: boolean) => void;
  onDeleteReward: (rewardId: string) => void;
}

export function RewardsView({
  state,
  onOpenCalculator,
  onOpenNewRewardSheet,
  onOpenEditRewardSheet,
  onToggleRewardActive,
  onDeleteReward,
}: RewardsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const rewardLimit = maxLevel(state.config.plan);
  const levels = Array.from({ length: rewardLimit }, (_, index) => index + 1);
  const prizes = (level: number) => state.rewards.filter(r => (r.minimumLevel ?? 1) === level);
  const available = levels.filter(level => prizes(level).length < REWARDS_PER_LEVEL);
  const published = publishedRewards(state.rewards).filter(r => (r.minimumLevel ?? 1) <= rewardLimit);
  const atRewardLimit = available.length === 0;

  return (
    <div className="space-y-5">
      {/* Large Title Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div>
          <p className="text-[12px] font-medium text-[#6e6e73] tabular-nums">
            {published.length / REWARDS_PER_LEVEL} de {rewardLimit} niveles publicados
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[32px]">
            Premios
          </h1>
        </div>

        {/* SINGLE ThreeUI glossy primary CTA */}
        <button
          type="button"
          onClick={() => onOpenNewRewardSheet(available[0])}
          disabled={atRewardLimit}
          title={atRewardLimit ? `Este plan permite hasta ${rewardLimit * REWARDS_PER_LEVEL} premios.` : undefined}
          className="glass-tinted inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <ThreeUIAnimatedText text="Nuevo" />
        </button>
      </div>
      <div className="surface-content space-y-3 rounded-[22px] p-4">
        <p className="text-sm leading-relaxed">
          Cada nivel se publica con tres premios activos. Cada cliente elige uno mientras esté en ese nivel. Al subir, las opciones sin solicitar vencen. En Ajustes puedes definir los puntos y la experiencia por compra. Si pausas o eliminas un premio, el nivel se oculta hasta que vuelvas a tener los tres activos.
        </p>
        {atRewardLimit ? (
          <p className="text-sm font-semibold">Todos los espacios están ocupados. Puedes editar o reactivar premios.</p>
        ) : (
          <div role="group" aria-label="Niveles disponibles" className="flex flex-wrap gap-2">
            {available.map((level) => (
              <button
                type="button"
                key={level}
                onClick={() => onOpenNewRewardSheet(level)}
                aria-label={`Crear premio para nivel ${level}`}
                className="btn-secondary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nivel {level} · {prizes(level).length}/{REWARDS_PER_LEVEL}
              </button>
            ))}
          </div>
        )}
        <button type="button" onClick={onOpenCalculator}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-left text-sm font-semibold text-[var(--ink)]">
          <Calculator size={16} aria-hidden="true" />
          <span className="underline underline-offset-4">
            {needsRateReview(state) ? 'Revisar costos en Ajustes' : 'Calcular rentabilidad'}
          </span>
        </button>
      </div>

      {levels.map(level => {
        const options = prizes(level);
        if (!options.length) return null;
        const missing = REWARDS_PER_LEVEL - options.filter(r => r.active).length;
        return <section key={level} className="space-y-3" aria-label={`Nivel ${level}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Nivel {level} · {rankName(level)}</h2>
            <span role="status" className="text-sm text-[var(--muted)]">
              {missing ? `Sin publicar · ${missing === 1 ? 'Falta 1 premio activo' : 'Faltan ' + missing + ' premios activos'}` : 'Publicado · 3 opciones'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {options.map((rew, idx) => {
            const budget = calculateRewardBudget(
              rew.pointsCost,
              state.config.spendPerPoint,
              state.config.rewardReservePercent,
              state.config.pointsPerBlock,
            );
            const confirming = confirmDeleteId === rew.id;
            return (
              <ScrollReveal key={rew.id} delayMs={Math.min(idx * 55, 220)} className="h-full min-w-0">
                <article
                  className="surface-content flex h-full flex-col overflow-hidden rounded-[22px] [overflow-wrap:anywhere]"
                >
                <div className="relative w-full overflow-hidden bg-zinc-100">
                  {rew.imageUrl ? (
                    <img
                      src={rew.imageUrl}
                      alt="" width={400} height={300}
                      referrerPolicy="no-referrer"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex min-h-32 flex-col items-start justify-end gap-2 p-4">
                      <Gift className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
                      <span className="text-xs font-medium text-[var(--muted)]">
                        {levelWindow(level, state.config.plan)}
                      </span>
                    </div>
                  )}
                  <span className="glass-clear absolute right-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums">
                    {rew.pointsCost} pts
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-medium text-[#6e6e73]">
                    Nivel {level} {level > rewardLimit && '· Fuera del plan'} {!rew.active ? '· Pausado' : ''}
                  </p>
                  <h3 className="mt-0.5 text-[15px] font-semibold text-[#111113]">
                    {rew.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#6e6e73]">
                    {rew.description}
                  </p>

                  <p className="my-3 text-xs text-[#5c5c61] tabular-nums">
                    Meta {formatCurrency(budget.customerSpend, state.config.currencySymbol)} ·
                    Reserva {formatCurrency(budget.reservedBudget, state.config.currencySymbol)}
                  </p>

                  <div className="mt-auto border-t border-[var(--content-hairline)] pt-3.5">
                    {confirming ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#6e6e73]">
                          ¿Eliminar?
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteReward(rew.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] cursor-pointer rounded-[10px] bg-red-700 px-3 text-[12px] font-semibold text-white"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="btn-secondary min-h-[44px] cursor-pointer rounded-[10px] px-3 text-[12px] font-medium"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Editar ${rew.name}`}
                            onClick={() => onOpenEditRewardSheet(rew.id)}
                            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[12px] px-3 text-[12px] font-semibold text-[#111113]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`${rew.active ? 'Pausar' : 'Activar'} ${rew.name}`}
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
        </section>;
      })}
    </div>
  );
}
