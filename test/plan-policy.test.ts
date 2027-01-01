import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlanAction, checkPlanResult, projectPlanState, summarizeBranchSales } from '../server/planPolicy.ts';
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

test('every plan caps the reward catalog at four and preserves pre-existing rows after downgrade', () => {
  const rewards = Array.from({ length: 5 }, (_, i) => ({ ...INITIAL_STATE.rewards[0], id: `qa-${i}` }));
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' }, rewards };
  assert.equal(checkPlanResult(state, { ...state, rewards: rewards.slice(1) }), undefined);
  assert.equal(checkPlanResult(state, { ...state, rewards }), undefined);
  const initialCap = checkPlanResult(state, { ...state, rewards: [...rewards, { ...rewards[0], id: 'qa-6' }] });
  assert.equal(initialCap?.requiredPlan, undefined);
  assert.match(initialCap?.error ?? '', /hasta cuatro premios/);
  const paid = { ...state, config: { ...state.config, plan: 'negocio' as const }, rewards: rewards.slice(0, 4) };
  assert.equal(checkPlanResult(paid, { ...paid, rewards: [...paid.rewards, { ...paid.rewards[0], id: 'qa-7' }] })?.error.includes('cuatro'), true);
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
  const reward = INITIAL_STATE.rewards[0];
  const state: LoyaltyState = {
    ...INITIAL_STATE,
    config: { ...INITIAL_STATE.config, plan: 'inicial', logoUrl: 'https://example.test/logo.png' },
    members: Array.from({ length: 55 }, (_, index) => ({ ...member, id: `member-${index}` })),
    branches: [branch, { ...branch, id: 'branch-extra' }],
    registers: [register, { ...register, id: 'register-extra' }],
    staffMembers: [{ id: 'staff-extra', name: 'QA', role: 'Cajero', pin: '1234', active: true }],
    rewards: Array.from({ length: 5 }, (_, index) => ({ ...reward, id: `reward-${index}` })),
    promotions: [{ id: 'promo-extra', title: 'Promo', rewardName: 'Café', totalQuota: 2, reservedCount: 0, redeemedCount: 0, active: true, createdAt: '2026-01-01' }],
    promoReservations: [{ id: 'reservation-extra', promoId: 'promo-extra', memberName: 'QA', phone: '999888777', code: 'CP-100', status: 'reserved', createdAt: '2026-01-01' }],
  };
  const projection = projectPlanState(state, { role: 'owner' });
  assert.equal(projection.members.length, 50);
  assert.equal(projection.rewards.length, 4);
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
  assert.equal(getPlanDetails('inicial').limits.rewards, 4);
  assert.equal(getPlanDetails('negocio').limits.rewards, 4);
  assert.equal(getPlanDetails('multisucursal').limits.rewards, 4);
  assert.equal(getPlanDetails('negocio').features.team, false);
  assert.equal(getPlanDetails('multisucursal').features.team, true);
});

test('the three plans expose only their configured quotas and features', () => {
  const initial = getPlanDetails('inicial');
  const negocio = getPlanDetails('negocio');
  const multi = getPlanDetails('multisucursal');
  assert.deepEqual(initial.limits, { members: 50, rewards: 4, branches: 1, registers: 1 });
  assert.deepEqual(negocio.limits, { members: null, rewards: 4, branches: 1, registers: 1 });
  assert.deepEqual(multi.limits, { members: null, rewards: 4, branches: null, registers: null });
  assert.equal(initial.features.promotions, false);
  assert.equal(negocio.features.promotions, true);
  assert.equal(negocio.features.customerGoogle, true);
  assert.equal(negocio.features.liveAlerts, true);
  assert.equal(multi.features.csv, true);
  assert.equal(multi.features.team, true);
});
