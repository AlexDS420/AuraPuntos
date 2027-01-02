import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE, getStarterRewardsForBusinessType, BUSINESS_TYPE_PRESETS } from '../src/data/seed.ts';
import { executeRealtimeAction } from '../src/utils/realtimeLogic.ts';
import { levelProgress, purchasePoints, rankName, LEVEL_TARGETS, rewardLevelError } from '../src/utils/rewardLevels.ts';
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
const sale = { ...INITIAL_STATE.transactions[0], memberId: member.id, type: 'earn' as const, pointsDelta: 50, xpDelta: 50 };
const request = { type: 'requestReward' as const, memberId: member.id, rewardId: reward.id };

test('purchase progress counts each member separately, excludes voids and cannot be bought with a manual adjustment', () => {
  const transactions = [
    { ...sale, pointsDelta: 19, xpDelta: 19 }, { ...sale, reversedById: 'void' },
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
  const downgraded = { ...state, transactions: [{ ...sale, pointsDelta: 500, xpDelta: 500 }], rewards: trio(6) };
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
  assert.equal(executeRealtimeAction(approved.nextState, { ...request, rewardId: 'lower-b' }).ok, false);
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

test('old purchases keep their rank without giving extra spendable points or retroactive popups', () => {
  const thresholds = [0,20,45,75,110,150,200,260,330,410];
  for (const [index, value] of thresholds.entries()) {
    const earned = purchasePoints([{ ...sale, xpDelta: undefined, pointsDelta: value }]).get(member.id) ?? 0;
    assert.equal(earned, LEVEL_TARGETS[index]);
    assert.equal(levelProgress(earned, 'negocio').level, index + 1);
  }
  assert.equal(new Set(thresholds.map((_, i) => rankName(i + 1))).size, 10);
});

test('crossing several ranks expires every skipped choice, keeps the balance and signals each rank', () => {
  const initial = {
    ...state, config: { ...state.config, spendPerPoint: 1, doublePointsActive: false },
    rewards: getStarterRewardsForBusinessType('Café', 1, 5),
  };
  const buy = (s: LoyaltyState, amount: number) =>
    executeRealtimeAction(s, { type: 'awardPoints', memberId: member.id, amount }).nextState;
  const claim = (s: LoyaltyState, level: number) => executeRealtimeAction(s, {
    ...request, rewardId: s.rewards.find(r => r.minimumLevel === level)!.id,
  });
  const first = buy(initial, 49);
  assert.deepEqual(first.transactions[0].levelUps, []);
  assert.ok(claim(first, 1).ok);
  const jumped = buy(first, 176);
  assert.deepEqual(jumped.transactions[0].levelUps, [2,3,4]);
  assert.equal(jumped.transactions[0].xpDelta, 176);
  assert.equal(jumped.members[0].points, member.points + 225);
  for (const level of [1,2,3]) assert.match(claim(jumped, level).error!, /venció/);
  const choice = claim(jumped, 4);
  assert.ok(choice.ok);
  assert.equal(claim(choice.nextState, 4).ok, false);
  const last = buy(jumped, 1600);
  assert.deepEqual(last.transactions[0].levelUps, [5]);
  assert.deepEqual(buy(last, 1).transactions[0].levelUps, []);
});

test('a timely request survives promotion, but rejection cannot reopen an expired choice', () => {
  const initial = { ...state, rewards: trio(1), config: { ...state.config, spendPerPoint: 1, doublePointsActive: false } };
  const pending = executeRealtimeAction(initial, request).nextState;
  const promoted = executeRealtimeAction(pending, { type: 'awardPoints', memberId: member.id, amount: 50 }).nextState;
  const resolve = { type: 'resolveRedemption' as const, requestId: pending.redemptions[0].id };
  const approval = executeRealtimeAction(promoted, { ...resolve, decision: 'approved' });
  assert.equal(approval.ok, true);
  assert.equal(purchasePoints(approval.nextState.transactions).get(member.id), 50);
  const rejection = executeRealtimeAction(promoted, { ...resolve, decision: 'rejected' });
  assert.equal(rejection.ok, true);
  assert.match(executeRealtimeAction(rejection.nextState, request).error!, /venció/);
});

test('voiding the purchase or lowering the plan never reopens an expired level', () => {
  const initial = { ...state, rewards: trio(1), config: { ...state.config, spendPerPoint: 1, doublePointsActive: false } };
  const buy = (s: LoyaltyState, amount: number) =>
    executeRealtimeAction(s, { type: 'awardPoints', memberId: member.id, amount }).nextState;
  const promoted = buy(initial, 50);
  const voided = executeRealtimeAction(promoted, { type: 'reverseTransaction', transactionId: promoted.transactions[0].id });
  assert.ok(voided.ok);
  assert.match(executeRealtimeAction(voided.nextState, request).error!, /venció/);
  const paid = buy({ ...initial, config: { ...initial.config, plan: 'negocio' }, rewards: trio(5) }, 500);
  assert.match(executeRealtimeAction({ ...paid, config: initial.config }, request).error!, /venció/);
});

test('Caja aplica bloques completos y respeta la XP independiente al duplicar puntos', () => {
  const initial = { ...state, config: { ...state.config, spendPerPoint: 1.1, doublePointsActive: true } };
  const buy = (s: LoyaltyState, amount: number) =>
    executeRealtimeAction(s, { type: 'awardPoints', memberId: member.id, amount });
  const legacy = buy(initial, 3.3).nextState;
  assert.equal(legacy.transactions[0].xpDelta, 6);
  const custom = executeRealtimeAction(legacy, { type: 'updateConfig',
    partial: { pointsPerBlock: 2, xpPerBlock: 15, spendPerPoint: 1.1 } }).nextState;
  assert.equal(buy(custom, 1.09).ok, false);
  const result = buy(custom, 4.39);
  assert.equal(result.ok, true);
  assert.equal(result.payload?.pointsEarned, 12);
  assert.equal(result.payload?.xpEarned, 45);
  assert.match(result.notifications[0].message, /12 puntos y 45 XP/);
  const { transactions, members } = result.nextState;
  assert.equal(members[0].points, member.points + 18);
  assert.equal(purchasePoints(transactions).get(member.id), 51);
  assert.deepEqual(transactions[0].levelUps, [2]);
  const reversed = executeRealtimeAction(result.nextState, { type: 'reverseTransaction', transactionId: transactions[0].id });
  assert.equal(purchasePoints(reversed.nextState.transactions).get(member.id), 6);
  assert.equal(reversed.nextState.members[0].points, member.points + 6);
});

test('Rechaza reglas no enteras y fuera del rango admitido sin alterar el negocio', () => {
  for (const key of ['pointsPerBlock', 'xpPerBlock']) {
    for (const value of [0, -1, 1.2, NaN, Infinity, 10001, null, '3']) {
      const result = executeRealtimeAction(state, { type: 'updateConfig', partial: { [key]: value } });
      assert.equal(result.ok, false);
      assert.equal(result.nextState, state);
    }
  }
});

for (const plan of ['negocio', 'multisucursal'] as const) {
  test(plan + ': regla personalizada, diez rangos y un único premio por nivel', () => {
    const ranks = ['Chispa', 'Bronce', 'Plata', 'Oro', 'Platino', 'Zafiro', 'Rubí', 'Esmeralda', 'Diamante', 'Leyenda'];
    const thresholds = [0, 50, 125, 225, 350, 500, 700, 950, 1250, 1600];
    const rewards = thresholds.flatMap((_, i) => trio(i + 1).map(r => ({
      ...r, id: r.id + '-' + i, pointsCost: i + 1, name: r.name + '-' + i,
    })));
    let current: LoyaltyState = {
      ...state, rewards, members: [{ ...member, points: 0 }],
      config: { ...state.config, plan, spendPerPoint: 2.5, pointsPerBlock: 3, xpPerBlock: 5, doublePointsActive: false },
    };
    let balance = 0;
    let xp = 0;
    for (const [i, threshold] of thresholds.entries()) {
      const level = i + 1;
      const blocks = i === 0 ? 1 : (threshold - xp) / 5;
      const receipt = executeRealtimeAction(current, { type: 'awardPoints', memberId: member.id, amount: blocks * 2.5 });
      assert.ok(receipt.ok);
      current = receipt.nextState;
      balance += blocks * 3;
      xp += blocks * 5;
      assert.deepEqual(current.transactions[0].levelUps, i === 0 ? [] : [level]);
      assert.equal(levelProgress(xp, plan).level, level);
      assert.equal(rankName(level), ranks[i]);
      const claim = executeRealtimeAction(current, { ...request, rewardId: rewards[i * 3].id });
      assert.ok(claim.ok, claim.error);
      const delivered = executeRealtimeAction(claim.nextState, {
        type: 'resolveRedemption', requestId: claim.nextState.redemptions[0].id, decision: 'approved',
      });
      assert.ok(delivered.ok, delivered.error);
      current = delivered.nextState;
      balance -= level;
      assert.equal(current.members[0].points, balance);
      assert.equal(purchasePoints(current.transactions).get(member.id), xp);
      assert.equal(executeRealtimeAction(current, { ...request, rewardId: rewards[i * 3 + 1].id }).ok, false);
    }
    assert.equal(xp, 1600);
    assert.equal(current.redemptions.length, 10);
  });
}
