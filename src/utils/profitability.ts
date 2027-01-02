import type { LoyaltyState, Profitability } from '../types/loyalty.ts';
import { maxLevel } from './rewardLevels.ts';

export function activePrizes({ rewards, config }: Pick<LoyaltyState, 'rewards' | 'config'>) {
  return rewards.filter(r => r.active && (r.minimumLevel ?? 1) <= maxLevel(config.plan))
    .sort((a,b) => (a.minimumLevel ?? 1) - (b.minimumLevel ?? 1));
}

function validMoney(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 99999999 && Math.round(value * 100) / 100 === value;
}

type Recommendation = { error: string } | {
  error?: never;
  profitability: Profitability;
  spendPerPoint: number;
  rewardReservePercent: number;
  margin: number;
  budget: number;
  limitingReward: string;
};

export function recommendRate(state: LoyaltyState, input: Profitability): Recommendation {
  const rewards = activePrizes(state);
  if (!rewards.length) return { error: 'Activa un premio para calcular la regla de Caja.' };
  if (!input || !validMoney(input.ticket) || !validMoney(input.variableCost) ||
      input.ticket <= input.variableCost) {
    return { error: 'El ticket debe superar el costo variable. Usa hasta dos decimales.' };
  }
  const { ticket, variableCost, marginPercent, costs } = input;
  if (!Number.isInteger(marginPercent) || marginPercent < 1 || marginPercent > 100) {
    return { error: 'Elige entre 1 y 100 % del margen, sin decimales.' };
  }
  if (!costs || typeof costs !== 'object' || Array.isArray(costs) ||
      Object.keys(costs).some(id => !rewards.some(r => r.id === id))) {
    return { error: 'Revisa los costos de todos los premios activos.' };
  }

  const ticketCents = BigInt(Math.round(ticket * 100));
  const marginCents = ticketCents - BigInt(Math.round(variableCost * 100));
  let rateCents = 0n;
  let limitingReward = '';
  // Round up in cents. Even with 2× and full redemption of the most
  // expensive point, the expected reward cost fits the margin allocation.
  for (const reward of rewards) {
    const cost = costs[reward.id];
    if (!validMoney(cost) || cost <= 0 || !Number.isSafeInteger(reward.pointsCost) || reward.pointsCost < 1) {
      return { error: 'Ingresa un costo positivo y hasta dos decimales para ' + reward.name + '.' };
    }
    const numerator = 2n * BigInt(state.config.pointsPerBlock ?? 1) * BigInt(Math.round(cost * 100)) * ticketCents * 100n;
    const denominator = BigInt(reward.pointsCost) * marginCents * BigInt(marginPercent);
    const required = (numerator + denominator - 1n) / denominator;
    if (required > rateCents) {
      limitingReward = reward.name;
      rateCents = required;
    }
  }
  if (rateCents > 9999999900n) return { error: 'La regla supera el límite de Caja. Revisa costos y puntos.' };
  // Paused and temporarily out-of-plan rewards keep their private cost.
  const preserved = Object.fromEntries(state.rewards.flatMap(({ id }) => {
    const previous = state.config.profitability?.costs[id];
    return previous ? [[id, previous]] : [];
  }));
  const margin = Number(marginCents) / 100;
  return {
    profitability: { ticket, variableCost, marginPercent, costs: { ...preserved, ...costs } },
    spendPerPoint: Math.max(1, Number(rateCents) / 100),
    rewardReservePercent: Math.floor(Number(marginCents) * marginPercent * 100 / Number(ticketCents)) / 100,
    margin, budget: margin * marginPercent / 100, limitingReward,
  };
}

export function needsRateReview(state: LoyaltyState) {
  if (!state.config.profitability) return false;
  const saved = state.config.profitability;
  const costs = Object.fromEntries(activePrizes(state).map(({ id }) => [id, saved.costs[id]]));
  const result = recommendRate(state, { ...saved, costs });
  return 'error' in result || result.spendPerPoint !== state.config.spendPerPoint ||
    result.rewardReservePercent !== state.config.rewardReservePercent;
}
