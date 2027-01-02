import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE } from '../src/data/seed.ts';
import { needsRateReview, recommendRate } from '../src/utils/profitability.ts';
import { executeRealtimeAction } from '../src/utils/realtimeLogic.ts';
import { calculatePointsForPurchase } from '../src/utils/loyaltyLogic.ts';

const rewards = [20, 75].map((pointsCost, i) => ({
  ...INITIAL_STATE.rewards[i], active: true, id: String(i), minimumLevel: i + 1, pointsCost,
}));
const state = { ...INITIAL_STATE, rewards };
const input = { ticket: 50, variableCost: 35, marginPercent: 10, costs: { 0: 2, 1: 6 } };

test('La regla redondea al céntimo superior y cubre 2× con el mayor costo por punto', () => {
  const result = recommendRate(state, input);
  if ('error' in result) assert.fail(result.error);
  assert.equal(result.spendPerPoint, 6.67);
  assert.equal(result.limitingReward, rewards[0].name);
  assert.equal(result.budget, 1.5);
  assert.equal(calculatePointsForPurchase(6.66, result.spendPerPoint, true), 0);
  for (const amount of [6.67, 19.99, 50, 99.99, 10000]) {
    const points = calculatePointsForPurchase(amount, result.spendPerPoint, true);
    assert.ok(points * 0.10 <= amount * 0.03);
  }
});

test('Un céntimo de margen conserva el límite, y entradas incompletas o inválidas no se guardan', () => {
  const tiny = recommendRate(state, { ...input, ticket: 1, variableCost: 0.99, marginPercent: 1 });
  if ('error' in tiny) assert.fail(tiny.error);
  assert.equal(tiny.spendPerPoint, 2000);
  for (const bad of [{ costs: {} as Record<string, number> }, { costs: { 0: 2, 1: 0 } }, { ticket: 35 }, { ticket: 40.001 },
    { variableCost: -1 }, { marginPercent: 0 }, { marginPercent: 101 }, { marginPercent: NaN }]) {
    const profitability = { ...input, ...bad };
    const res = executeRealtimeAction(state, { type: 'updateConfig', partial: { profitability } });
    assert.equal(res.ok, false);
    assert.equal(res.nextState, state);
  }
});

test('El cambio de catálogo pide revisión y bajar de plan conserva los costos ocultos', () => {
  const withSix = { ...state, config: { ...state.config, plan: 'negocio' as const },
    rewards: [...rewards, { ...rewards[1], id: '6', minimumLevel: 6, pointsCost: 100 }] };
  const profitability = { ...input, costs: { ...input.costs, 6: 20 } };
  const { nextState } = executeRealtimeAction(withSix, { type: 'updateConfig', partial: { profitability } });
  assert.equal(needsRateReview(nextState), false);
  const lower = { ...nextState, config: { ...nextState.config, plan: 'inicial' as const } };
  assert.equal(needsRateReview(lower), true);
  const saved = executeRealtimeAction(lower, { type: 'updateConfig', partial: { profitability: input } });
  assert.equal(needsRateReview(saved.nextState), false);
  assert.equal(saved.nextState.config.profitability?.costs[6], 20);
  assert.equal(needsRateReview({ ...saved.nextState, config: { ...saved.nextState.config, plan: 'negocio' } }), true);
});

test('Rentabilidad cubre los puntos por bloque con 2× y conserva la experiencia configurada', () => {
  const result = executeRealtimeAction(state, { type: 'updateConfig',
    partial: { pointsPerBlock: 3, xpPerBlock: 7, profitability: input } });
  assert.ok(result.ok);
  const { config } = result.nextState;
  assert.equal(config.spendPerPoint, 20);
  assert.equal(config.pointsPerBlock, 3);
  assert.equal(config.xpPerBlock, 7);
  assert.equal(needsRateReview(result.nextState), false);
  assert.equal(needsRateReview({ ...state, config: { ...config, pointsPerBlock: 4 } }), true);
});
