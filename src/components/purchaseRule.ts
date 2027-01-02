import type { BusinessConfig } from '../types/loyalty';
import { calculatePurchaseRewards, formatCurrency } from '../utils/loyaltyLogic';

export function purchaseRule(config: BusinessConfig) {
  const { points, xp } = calculatePurchaseRewards(config.spendPerPoint, config);
  const amount = formatCurrency(config.spendPerPoint, config.currencySymbol);
  return `${points} ${points === 1 ? 'punto' : 'puntos'} y ${xp} XP por cada ${amount}`;
}
