import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlanAction, checkPlanResult, projectPlanState, summarizeBranchSales } from '../server/planPolicy.ts';
import { normalizeRewardLevels } from '../src/utils/rewardLevels.ts';
import { executeRealtimeAction } from '../src/utils/realtimeLogic.ts';
import { INITIAL_STATE } from '../src/data/seed.ts';
import type { LoyaltyState } from '../src/types/loyalty.ts';
import type { RealtimeAction } from '../src/utils/realtimeLogic.ts';
import { getPlanDetails, isBusinessPlanId } from '../src/utils/plans.ts';

test('branch totals preserve unassigned sales, cents and points but exclude reversed sales', () => {
  const sale = INITIAL_STATE.transactions.find((item) => item.type === 'earn')!;
  const branch = INITIAL_STATE.branches[0];
  const report = summarizeBranchSales([branch], [
    { ...sale, branchId: undefined, amountSpent: 12.10, pointsDelta: 2 },
    { ...sale, branchId: 'previous-branch', amountSpent: 8.20, pointsDelta: 1 },
    { ...sale, branchId: 'previous-branch', reversedById: 'tx-reversal' },
    { ...sale, branchId: branch.id, amountSpent: 5.30, pointsDelta: 1 },
  ]);
  assert.equal(report.unassignedSales, 2);
  assert.deepEqual(report.unassigned, { sales: 2, spend: 20.30, points: 3 });
  assert.equal(report.branches[0].sales, 1);
  assert.equal(report.branches[0].spend, 5.30);
});

test('Inicial admits the 50th customer and rejects the 51st; Negocio removes the limit', () => {
  const member = INITIAL_STATE.members[0];
  const members = Array.from({ length: 50 }, (_, i) => ({ ...member, id: `qa-${i}` }));
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' }, members };
  const register: RealtimeAction = { type: 'registerMember', input: { name: 'Cliente QA', phone: '999777666', whatsappOptIn: false } };
  assert.equal(checkPlanAction({ ...state, members: members.slice(1) }, register), undefined);
  assert.equal(checkPlanAction(state, register)?.requiredPlan, 'negocio');
  assert.equal(checkPlanAction({ ...state, config: { ...state.config, plan: 'negocio' } }, register), undefined);
});

const catalog = Array.from({ length: 10 }, (_, i) => ({
  ...INITIAL_STATE.rewards[0], id: `qa-${i}`, minimumLevel: i + 1, pointsCost: (i + 1) * 10,
}));

test('each plan allows exactly three rewards per level, including inactive rewards', () => {
  for (const plan of ['inicial', 'negocio', 'multisucursal'] as const) {
    const limit = plan === 'inicial' ? 5 : 10;
    const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan }, rewards: [] };
    for (const reward of catalog.slice(0, limit)) {
      const action = { type: 'addReward', reward } as const;
      assert.equal(checkPlanAction(state, action), undefined);
      const next = { ...state, rewards: [...state.rewards, reward] };
      assert.equal(checkPlanResult(state, next), undefined);
      state.rewards = next.rewards;
    }
    const extra = { ...catalog[0], id: 'extra', minimumLevel: limit + 1, pointsCost: 110 };
    assert.ok(checkPlanAction(state, { type: 'addReward', reward: extra }));
    assert.match(checkPlanResult(state, { ...state, rewards: [...state.rewards, extra] })!.error, /nivel/);
    state.rewards[0] = { ...state.rewards[0], active: false };
    const duplicate = { ...catalog[0], id: 'extra', name: 'Alternativa', pointsCost: 11 };
    for (const item of catalog.slice(0, limit)) {
      for (const n of [2,3]) {
        const alt = { ...item, name: 'Opción ' + n, id: item.id + '-' + n };
        const next = { ...state, rewards: [...state.rewards, alt] };
        assert.equal(checkPlanResult(state, next), undefined);
        state.rewards = next.rewards;
      }
    }
    assert.equal(state.rewards.length, limit * 3);
    assert.equal(executeRealtimeAction(state, { type: 'addReward', reward: duplicate }).ok, false);
    assert.equal(executeRealtimeAction(state, { type: 'updateReward', rewardId: catalog[1].id, updates: { minimumLevel: 1 } }).ok, false);
    assert.ok(checkPlanResult(state, { ...state, rewards: [...state.rewards, duplicate] }));
    assert.equal(executeRealtimeAction(state, { type: 'updateReward', rewardId: catalog[0].id, updates: { pointsCost: 11 } }).ok, true);
  }
});

test('downgrade protects hidden rewards and allows filling vacant lower levels', () => {
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' }, rewards: catalog.slice(1).reverse() };
  assert.deepEqual(projectPlanState(state, { role: 'owner' }).rewards.map(r => r.minimumLevel), [5,4,3,2]);
  const hidden = catalog[5];
  assert.ok(checkPlanAction(state, { type: 'deleteReward', rewardId: hidden.id }));
  assert.ok(checkPlanAction(state, { type: 'toggleRewardActive', rewardId: hidden.id, active: false }));
  assert.ok(checkPlanAction(state, { type: 'updateReward', rewardId: hidden.id, updates: { minimumLevel: 1 } }));
  assert.ok(checkPlanResult(state, { ...state, rewards: catalog.slice(0, 4) }));
  const filled = { ...state, rewards: catalog };
  assert.equal(checkPlanResult(state, filled), undefined);
  filled.config.plan = 'negocio';
  assert.deepEqual(projectPlanState(filled, { role: 'owner' }).rewards, catalog);
});

test('legacy duplicate and absent levels migrate by cost without changing ids, prices or order', () => {
  const old = [catalog[2], catalog[0], catalog[1]].map((r, i) => ({ ...r, minimumLevel: i ? 1 : undefined }));
  const migrated = normalizeRewardLevels(old);
  assert.deepEqual(migrated, [catalog[2], catalog[0], catalog[1]]);
  assert.equal(normalizeRewardLevels(migrated), migrated);
  assert.deepEqual(old.map(r => r.minimumLevel), [undefined, 1, 1]);
  const repeated = catalog.slice(0, 2).map(item => ({ ...item, minimumLevel: 5 }));
  assert.deepEqual(normalizeRewardLevels(repeated).map(r => r.minimumLevel), [5, 5]);
  const sparse = [catalog[0], catalog[9]];
  assert.equal(normalizeRewardLevels(sparse), sparse);
});

test('Multi-sucursal is the only plan that permits a promotion without a quota', () => {
  const action: RealtimeAction = { type: 'createPromo', input: { title: 'Promo QA', rewardName: 'Café', totalQuota: null } };
  const negocio = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'negocio' as const } };
  const multi = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'multisucursal' as const } };
  assert.equal(checkPlanAction(negocio, action)?.requiredPlan, 'multisucursal');
  assert.equal(checkPlanAction(multi, action), undefined);
  assert.equal(checkPlanAction(multi, { ...action, input: { ...action.input, totalQuota: 10 } }), undefined);
});

test('Inicial projection hides state beyond its plan caps without altering stored tenant state', () => {
  const member = INITIAL_STATE.members[0];
  const branch = INITIAL_STATE.branches[0];
  const register = INITIAL_STATE.registers[0];
  const state: LoyaltyState = {
    ...INITIAL_STATE,
    config: { ...INITIAL_STATE.config, plan: 'inicial', logoUrl: 'https://example.test/logo.png' },
    members: Array.from({ length: 55 }, (_, index) => ({ ...member, id: `member-${index}` })),
    branches: [branch, { ...branch, id: 'branch-extra' }],
    registers: [register, { ...register, id: 'register-extra' }],
    staffMembers: [{ id: 'staff-extra', name: 'QA', role: 'Cajero', pin: '1234', active: true }],
    rewards: catalog,
    promotions: [{ id: 'promo-extra', title: 'Promo', rewardName: 'Café', totalQuota: 2, reservedCount: 0, redeemedCount: 0, active: true, createdAt: '2026-01-01' }],
    promoReservations: [{ id: 'reservation-extra', promoId: 'promo-extra', memberName: 'QA', phone: '999888777', code: 'CP-100', status: 'reserved', createdAt: '2026-01-01' }],
  };
  const projection = projectPlanState(state, { role: 'owner' });
  assert.equal(projection.members.length, 50);
  assert.equal(projection.rewards.length, 5);
  assert.equal(projection.branches.length, 1);
  assert.equal(projection.registers.length, 1);
  assert.equal(projection.staffMembers.length, 0);
  assert.equal(projection.promotions.length, 0);
  assert.equal(projection.promoReservations.length, 0);
  assert.equal(state.members.length, 55);
  assert.equal(state.promotions.length, 1);
  const customerProjection = projectPlanState(state, { role: 'customer', memberId: 'member-54' });
  assert.equal(customerProjection.members.length, 1);
  assert.equal(customerProjection.members[0].id, 'member-54');
});

test('public data omits legacy logo when downgraded and plan names are recognized explicitly', () => {
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial', logoUrl: 'https://example.test/logo.png' } };
  const projection = projectPlanState(state);
  assert.equal(projection.config.logoUrl, undefined);
  assert.equal(projection.members.length, 0);
  assert.equal(state.config.logoUrl, 'https://example.test/logo.png');
  assert.equal(isBusinessPlanId('toString'), false);
  assert.equal(getPlanDetails('inicial').limits.members, 50);
  assert.equal(getPlanDetails('inicial').limits.rewards, 5);
  assert.equal(getPlanDetails('negocio').limits.rewards, 10);
  assert.equal(getPlanDetails('multisucursal').limits.rewards, 10);
  assert.equal(getPlanDetails('negocio').features.team, false);
  assert.equal(getPlanDetails('multisucursal').features.team, true);
});

test('the three plans expose only their configured quotas and features', () => {
  const initial = getPlanDetails('inicial');
  const negocio = getPlanDetails('negocio');
  const multi = getPlanDetails('multisucursal');
  assert.deepEqual(initial.limits, { members: 50, rewards: 5, branches: 1, registers: 1 });
  assert.deepEqual(negocio.limits, { members: null, rewards: 10, branches: 1, registers: 1 });
  assert.deepEqual(multi.limits, { members: null, rewards: 10, branches: null, registers: null });
  assert.equal(initial.features.promotions, false);
  assert.equal(negocio.features.promotions, true);
  assert.equal(negocio.features.customerGoogle, true);
  assert.equal(negocio.features.liveAlerts, true);
  assert.equal(multi.features.csv, true);
  assert.equal(multi.features.team, true);
});
