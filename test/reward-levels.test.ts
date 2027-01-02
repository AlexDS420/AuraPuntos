import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE, getStarterRewardsForBusinessType, BUSINESS_TYPE_PRESETS } from '../src/data/seed.ts';
import { executeRealtimeAction } from '../src/utils/realtimeLogic.ts';
import { levelProgress, purchasePoints, LEVEL_TARGETS, rewardLevelError } from '../src/utils/rewardLevels.ts';
import { checkPlanAction } from '../server/planPolicy.ts';
import type { BusinessType, LoyaltyState } from '../src/types/loyalty.ts';

const member = { ...INITIAL_STATE.members[0], points: 200 };
const reward = { ...INITIAL_STATE.rewards[0], minimumLevel: 2 };
const trio = (minimumLevel: number) => [reward, { ...reward, id: 'b', name: 'Latte' }, { ...reward, id: 'c', name: 'Té' }]
  .map(item => ({ ...item, minimumLevel }));
const state: LoyaltyState = {
  ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' },
  members: [member], rewards: trio(2), redemptions: [], transactions: [],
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
  const downgraded = { ...state, transactions: [{ ...sale, pointsDelta: 500 }], rewards: trio(6) };
  assert.ok(checkPlanAction(downgraded, request));
  assert.equal(executeRealtimeAction(downgraded, request).ok, false);
  assert.equal(executeRealtimeAction({ ...downgraded, config: { ...state.config, plan: 'negocio' } }, request).ok, true);
});

test('catalog enforces minimum level and increasing costs on writes, incomplete levels stay unpublished', () => {
  for (const minimumLevel of [0, 1.5, 6, 11, NaN]) {
    assert.equal(executeRealtimeAction(state, { type: 'updateReward', rewardId: reward.id, updates: { minimumLevel } }).ok, false);
  }
  assert.equal(executeRealtimeAction(state, { type: 'addReward', reward: { ...reward, minimumLevel: 3 } }).ok, false);
  assert.equal(executeRealtimeAction(state, { type: 'addReward', reward: { ...reward, minimumLevel: 3, pointsCost: reward.pointsCost + 1 } }).ok, true);
  assert.equal(executeRealtimeAction({ ...state, rewards: [INITIAL_STATE.rewards[0]] }, request).ok, false);
  for (const type of Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[]) {
    const rewards = getStarterRewardsForBusinessType(type, 5, 5);
    for (const item of rewards) assert.equal(rewardLevelError({ ...state, rewards }, item, item.id), undefined, type);
  }
});

test('each member chooses once per business and level, even after catalog edits and plan changes', () => {
  const available = { ...state, transactions: [sale], rewards: [...trio(2), ...trio(1).map(r => ({
    ...r, id: 'lower-' + r.id, pointsCost: 10,
  }))] };
  const first = executeRealtimeAction(available, request);
  const second = { ...request, rewardId: 'b' };
  assert.equal(first.ok, true);
  assert.equal(executeRealtimeAction(first.nextState, second).ok, false);
  const resolve = { type: 'resolveRedemption' as const, requestId: first.nextState.redemptions[0].id };
  const rejected = executeRealtimeAction(first.nextState, { ...resolve, decision: 'rejected' });
  assert.equal(executeRealtimeAction(rejected.nextState, second).ok, true);
  const approved = executeRealtimeAction(first.nextState, { ...resolve, decision: 'approved' });
  assert.equal(approved.ok, true);
  assert.equal(executeRealtimeAction(approved.nextState, { ...request, rewardId: 'lower-b' }).ok, true);
  const reloaded = JSON.parse(JSON.stringify(approved.nextState)) as LoyaltyState;
  reloaded.config.plan = 'negocio';
  reloaded.rewards[0].id = 'replacement';
  assert.equal(executeRealtimeAction(reloaded, second).ok, false);
  assert.equal(executeRealtimeAction({ ...available, config: { ...available.config, businessId: 'other' } }, second).ok, true);
  const other = { ...member, id: 'other' };
  const shared = { ...reloaded, members: [member, other], transactions: [...reloaded.transactions, { ...sale, memberId: other.id }] };
  assert.equal(executeRealtimeAction(shared, { ...second, memberId: other.id }).ok, true);
});

test('only a complete trio is available, and duplicate names are rejected', () => {
  const available = { ...state, transactions: [sale] };
  for (const rewards of [trio(2).slice(0, 2), trio(2).map((r,i) => ({ ...r, active: i !== 2 }))]) {
    assert.equal(executeRealtimeAction({ ...available, rewards }, request).ok, false);
  }
  assert.equal(executeRealtimeAction(available, { type: 'updateReward', rewardId: 'b', updates: { name: ' TÉ ' } }).ok, false);
});

test('historical approvals are tied to their original level before a reward is removed', () => {
  const legacy = { ...state, transactions: [sale], redemptions: [{
    ...INITIAL_STATE.redemptions[0], memberId: member.id, rewardId: reward.id, status: 'approved' as const,
  }] };
  const removed = executeRealtimeAction(legacy, { type: 'deleteReward', rewardId: reward.id });
  assert.equal(removed.nextState.redemptions[0].minimumLevel, 2);
  const added = executeRealtimeAction(removed.nextState, { type: 'addReward', reward: { ...reward, name: 'Nuevo' } });
  assert.equal(added.ok, true);
  assert.equal(executeRealtimeAction(added.nextState, { ...request, rewardId: 'b' }).ok, false);
});

test('catalog changes cannot replace a chosen prize or increase its reserved price', () => {
  const first = executeRealtimeAction({ ...state, transactions: [sale] }, request);
  const edited = executeRealtimeAction(first.nextState, {
    type: 'updateReward', rewardId: reward.id, updates: { name: 'Otro premio', pointsCost: 50 },
  });
  assert.ok(edited.ok);
  const pending = edited.nextState.redemptions[0];
  assert.equal(pending.rewardName, reward.name);
  assert.equal(pending.pointsCost, reward.pointsCost);
  const delivered = executeRealtimeAction(edited.nextState, {
    type: 'resolveRedemption', requestId: pending.id, decision: 'approved',
  });
  assert.equal(delivered.nextState.members[0].points, member.points - reward.pointsCost);
});
