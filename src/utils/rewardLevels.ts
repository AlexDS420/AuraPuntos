import type { LoyaltyState, Reward, Transaction } from '../types/loyalty.ts';

// Lifetime purchase points are independent of spendable balance. Read the ledger
// so existing members, voided sales and plan changes require no data migration.
export const LEVEL_TARGETS = [0, 20, 45, 75, 110, 150, 200, 260, 330, 410] as const;

export function maxLevel(plan: LoyaltyState['config']['plan']) {
  return plan === 'negocio' || plan === 'multisucursal' ? LEVEL_TARGETS.length : 5;
}

export function purchasePoints(transactions: Transaction[]) {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === 'earn' && !tx.reversedById && tx.pointsDelta > 0) {
      totals.set(tx.memberId, (totals.get(tx.memberId) ?? 0) + tx.pointsDelta);
    }
  }
  return totals;
}

export function levelProgress(earned: number, plan: LoyaltyState['config']['plan']) {
  const limit = maxLevel(plan);
  let level = 1;
  while (level < limit && earned >= LEVEL_TARGETS[level]) level++;
  const next = level < limit ? LEVEL_TARGETS[level] : undefined;
  const start = LEVEL_TARGETS[level - 1];
  return { level, limit, earned, next, fraction: next ? (earned - start) / (next - start) : 1 };
}

export function rewardLevelError(state: LoyaltyState, reward: Pick<Reward, 'minimumLevel' | 'pointsCost'>, id?: string) {
  const level = reward.minimumLevel === undefined ? 1 : reward.minimumLevel;
  const limit = maxLevel(state.config.plan);
  if (!Number.isInteger(level) || level < 1 || level > limit) {
    return `Elige un nivel del 1 al ${limit} para este plan.`;
  }
  for (const other of state.rewards) {
    if (other.id === id) continue;
    const otherLevel = other.minimumLevel ?? 1;
    if (otherLevel < level && other.pointsCost >= reward.pointsCost) {
      return `Elige más de ${other.pointsCost} puntos para superar el premio de nivel ${otherLevel}.`;
    }
    if (otherLevel > level && other.pointsCost <= reward.pointsCost) {
      return `Elige menos de ${other.pointsCost} puntos para mantener el premio de nivel ${otherLevel} por encima.`;
    }
  }
}
