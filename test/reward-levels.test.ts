import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE, getStarterRewardsForBusinessType, BUSINESS_TYPE_PRESETS } from '../src/data/seed.ts';
import { executeRealtimeAction } from '../src/utils/realtimeLogic.ts';
import { levelProgress, purchasePoints, LEVEL_TARGETS, rewardLevelError } from '../src/utils/rewardLevels.ts';
import { checkPlanAction } from '../server/planPolicy.ts';
import type { BusinessType, LoyaltyState } from '../src/types/loyalty.ts';

const member = { ...INITIAL_STATE.members[0], points: 200 };
const reward = { ...INITIAL_STATE.rewards[0], minimumLevel: 2 };
const state: LoyaltyState = {
  ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' },
  members: [member], rewards: [reward], redemptions: [], transactions: [],
};
const sale = { ...INITIAL_STATE.transactions[0], memberId: member.id, type: 'earn' as const, pointsDelta: 20 };
const request = { type: 'requestReward' as const, memberId: member.id, rewardId: reward.id };

test('purchase progress counts each member separately, excludes voids and cannot be bought with a manual adjustment', () => {
  const transactions = [
    { ...sale, pointsDelta: 19 }, { ...sale, reversedById: 'void' },
    { ...sale, memberId: 'other' }, { ...sale, type: 'adjust' as const },
    { ...sale, type: 'welcome' as const },
  ];
  assert.equal(purchasePoints(transactions).get(member.id), 19);
  const locked = { ...state, transactions };
  assert.equal(executeRealtimeAction(locked, request).ok, false);
  const available = { ...state, transactions: [sale] };
  const order = executeRealtimeAction(available, request);
  assert.equal(order.ok, true);
  const result = executeRealtimeAction(order.nextState, {
    type: 'resolveRedemption', requestId: order.nextState.redemptions[0].id, decision: 'approved',
  });
  assert.equal(result.ok, true);
  assert.equal(result.nextState.members[0].points, member.points - reward.pointsCost);
  assert.equal(levelProgress(purchasePoints(result.nextState.transactions).get(member.id)!, state.config.plan).level, 2);
});

test('each threshold is inclusive and plan changes preserve earned progress', () => {
  for (const plan of ['inicial','negocio','multisucursal'] as const) {
    const limit = plan === 'inicial' ? 5 : 10;
    LEVEL_TARGETS.forEach((target, i) => {
      const p = levelProgress(target, plan);
      assert.equal(p.level, Math.min(i+1, limit));
      assert.equal(p.fraction, p.level === limit ? 1 : 0);
      if (target) assert.equal(levelProgress(target-1, plan).level, Math.min(i, limit));
    });
  }
  const downgraded = { ...state, transactions: [{ ...sale, pointsDelta: 500 }], rewards: [{ ...reward, minimumLevel: 6 }] };
  assert.ok(checkPlanAction(downgraded, request));
  assert.equal(executeRealtimeAction(downgraded, request).ok, false);
  assert.equal(executeRealtimeAction({ ...downgraded, config: { ...state.config, plan: 'negocio' } }, request).ok, true);
});

test('catalog enforces minimum level and increasing costs on writes, legacy rewards remain available', () => {
  for (const minimumLevel of [0, 1.5, 6, 11, NaN]) {
    assert.equal(executeRealtimeAction(state, { type: 'updateReward', rewardId: reward.id, updates: { minimumLevel } }).ok, false);
  }
  assert.equal(executeRealtimeAction(state, { type: 'addReward', reward: { ...reward, minimumLevel: 3 } }).ok, false);
  assert.equal(executeRealtimeAction(state, { type: 'addReward', reward: { ...reward, minimumLevel: 3, pointsCost: reward.pointsCost + 1 } }).ok, true);
  assert.equal(executeRealtimeAction({ ...state, rewards: [INITIAL_STATE.rewards[0]] }, request).ok, true);
  for (const type of Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[]) {
    const rewards = getStarterRewardsForBusinessType(type, 5, 5);
    for (const item of rewards) assert.equal(rewardLevelError({ ...state, rewards }, item, item.id), undefined, type);
  }
});
