import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlanAction, checkPlanResult, projectPlanState } from '../server/planPolicy.ts';
import { INITIAL_STATE } from '../src/data/seed.ts';
import type { LoyaltyState } from '../src/types/loyalty.ts';
import type { RealtimeAction } from '../src/utils/realtimeLogic.ts';
import { getPlanDetails, isBusinessPlanId } from '../src/utils/plans.ts';

test('Inicial admits the 150th customer and rejects the 151st; Negocio removes the limit', () => {
  const member = INITIAL_STATE.members[0];
  const members = Array.from({ length: 150 }, (_, i) => ({ ...member, id: `qa-${i}` }));
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' }, members };
  const register: RealtimeAction = { type: 'registerMember', input: { name: 'Cliente QA', phone: '999777666', whatsappOptIn: false } };
  assert.equal(checkPlanAction({ ...state, members: members.slice(1) }, register), undefined);
  assert.equal(checkPlanAction(state, register)?.requiredPlan, 'negocio');
  assert.equal(checkPlanAction({ ...state, config: { ...state.config, plan: 'negocio' } }, register), undefined);
});

test('a downgrade preserves existing rewards but Inicial cannot add to a list already over quota', () => {
  const rewards = Array.from({ length: 5 }, (_, i) => ({ ...INITIAL_STATE.rewards[0], id: `qa-${i}` }));
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial' }, rewards };
  assert.equal(checkPlanResult(state, { ...state, rewards: rewards.slice(1) }), undefined);
  assert.equal(checkPlanResult(state, { ...state, rewards }), undefined);
  assert.equal(checkPlanResult(state, { ...state, rewards: [...rewards, { ...rewards[0], id: 'qa-6' }] })?.requiredPlan, 'negocio');
});

test('public data omits legacy logo when downgraded and plan names are recognized explicitly', () => {
  const state: LoyaltyState = { ...INITIAL_STATE, config: { ...INITIAL_STATE.config, plan: 'inicial', logoUrl: 'https://example.test/logo.png' } };
  const projection = projectPlanState(state);
  assert.equal(projection.config.logoUrl, undefined);
  assert.equal(projection.members.length, 0);
  assert.equal(state.config.logoUrl, 'https://example.test/logo.png');
  assert.equal(isBusinessPlanId('toString'), false);
  assert.equal(getPlanDetails('negocio').features.team, false);
  assert.equal(getPlanDetails('multisucursal').features.team, true);
});
