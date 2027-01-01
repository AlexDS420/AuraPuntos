import type { LoyaltyState, Reward, Transaction } from '../types/loyalty.ts';

// Lifetime purchase points are independent of spendable balance. Read the ledger
// so existing members, voided sales and plan changes require no data migration.
export const LEVEL_TARGETS = [0, 20, 45, 75, 110, 150, 200, 260, 330, 410] as const;

export function maxLevel(plan: LoyaltyState['config']['plan']) {
  return plan === 'negocio' || plan === 'multisucursal' ? LEVEL_TARGETS.length : 5;
}

// Old catalogs allowed several rewards at the same level, or no level.
// Preserve ids, prices, display order and valid gaps. Never use the current
// plan cap here: levels 6–10 must survive a temporary downgrade.
export function normalizeRewardLevels(rewards: Reward[]): Reward[] {
  const occupied = new Set<number>();
  if (rewards.every(({ minimumLevel: level }) => {
    if (!level || !Number.isInteger(level) || level < 1 || level > LEVEL_TARGETS.length || occupied.has(level)) return false;
    occupied.add(level);
    return true;
  })) return rewards;

  const result = rewards.slice();
  // Repeated level 5 in a legacy Inicial catalog must not create level 6.
  const ceiling = rewards.reduce((highest, { minimumLevel = 1 }) =>
    Number.isInteger(minimumLevel) && minimumLevel <= LEVEL_TARGETS.length
      ? Math.max(highest, minimumLevel) : highest, Math.max(maxLevel('inicial'), rewards.length));
  let previous = 0;
  rewards.map((reward, index) => ({ reward, index }))
    .sort((a, b) => a.reward.pointsCost - b.reward.pointsCost)
    .forEach(({ reward, index }, rank) => {
      const highest = ceiling - (rewards.length - rank - 1);
      const requested = Number.isInteger(reward.minimumLevel) ? reward.minimumLevel! : 1;
      const minimumLevel = Math.max(previous + 1, Math.min(highest, requested));
      result[index] = { ...reward, minimumLevel };
      previous = minimumLevel;
    });
  return result;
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
  const rewards = normalizeRewardLevels(state.rewards);
  const level = reward.minimumLevel === undefined
    ? rewards.find(other => other.id === id)?.minimumLevel ?? 1
    : reward.minimumLevel;
  const limit = maxLevel(state.config.plan);
  if (!Number.isInteger(level) || level < 1 || level > limit) {
    return `Elige un nivel del 1 al ${limit} para este plan.`;
  }
  let lower: Reward | undefined;
  let upper: Reward | undefined;
  for (const other of rewards) {
    if (other.id === id) continue;
    const otherLevel = other.minimumLevel ?? 1;
    if (otherLevel === level) {
      return `Ya hay un premio en el nivel ${level}. Edita ese premio o elige otro nivel.`;
    }
    if (otherLevel < level && (!lower || other.pointsCost > lower.pointsCost)) lower = other;
    if (otherLevel > level && (!upper || other.pointsCost < upper.pointsCost)) upper = other;
  }
  if (upper && (lower?.pointsCost ?? 0) + 1 >= upper.pointsCost) {
    return 'No hay un valor disponible para este nivel. Ajusta los puntos de los niveles vecinos.';
  }
  if (lower && lower.pointsCost >= reward.pointsCost) {
    return `Elige más de ${lower.pointsCost} puntos para superar el premio de nivel ${lower.minimumLevel}.`;
  }
  if (upper && upper.pointsCost <= reward.pointsCost) {
    return `Elige menos de ${upper.pointsCost} puntos para mantener el premio de nivel ${upper.minimumLevel} por encima.`;
  }
}
