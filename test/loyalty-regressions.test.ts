import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STATE, getStarterRewardsForBusinessType } from '../src/data/seed.ts';
import {
  adjustMemberPoints,
  awardPurchasePoints,
  calculatePointsForPurchase,
  createLimitedPromotion,
  createRedemptionRequest,
  formatCurrency,
  generateCsvContent,
  generateMemberCode,
  reservePromotionQuota,
  resolveRedemptionRequest,
  reverseTransaction,
  updateRewardInState,
} from '../src/utils/loyaltyLogic.ts';

test('cashier records the exact soles and cents after a sale and its reversal', () => {
  const member = INITIAL_STATE.members[0];
  const sale = awardPurchasePoints(INITIAL_STATE, member.id, 12.50);
  assert.equal(sale.error, undefined);
  const transaction = sale.nextState.transactions[0];
  assert.equal(transaction.amountSpent, 12.50);
  assert.equal(sale.nextState.members[0].totalSpent, member.totalSpent + 12.50);
  const reversal = reverseTransaction(sale.nextState, transaction.id);
  assert.equal(reversal.nextState.transactions[0].amountSpent, -12.50);
  assert.equal(reversal.nextState.members[0].totalSpent, member.totalSpent);
  assert.equal(reversal.nextState.members[0].totalEarned, member.totalEarned);
});

test('cashier displays cents, awarding full points at decimal thresholds', () => {
  assert.equal(formatCurrency(12.50), 'S/ 12.50');
  assert.equal(formatCurrency(-1024.01), '-S/ 1,024.01');
  assert.equal(formatCurrency(1500), 'S/ 1,500');
  assert.equal(calculatePointsForPurchase(3.30, 1.10, false), 3);
  assert.equal(calculatePointsForPurchase(3.30, 1.10, true), 6);
  assert.equal(calculatePointsForPurchase(3.29, 1.10, false), 2);
  assert.equal(calculatePointsForPurchase(Number.MAX_VALUE, 1, true), 0);
});

test('a reversal cannot silently recover fewer points than the original credit', () => {
  const member = INITIAL_STATE.members[0];
  const credited = adjustMemberPoints(INITIAL_STATE, member.id, 10, 'Cortesía');
  const spent = adjustMemberPoints(credited.nextState, member.id, -35, 'Corrección');
  const creditId = credited.nextState.transactions[0].id;
  const reversal = reverseTransaction(spent.nextState, creditId);
  assert.ok(reversal.error);
  assert.equal(reversal.nextState, spent.nextState);
  const undoDebit = reverseTransaction(spent.nextState, spent.nextState.transactions[0].id);
  const undoCredit = reverseTransaction(undoDebit.nextState, creditId);
  assert.equal(undoCredit.error, undefined);
  assert.equal(undoCredit.nextState.members[0].points, member.points);
  assert.equal(undoCredit.nextState.members[0].totalEarned, member.totalEarned);
});

test('a pending redemption reserves points against adjustments, reversals and reward price changes', () => {
  const member = INITIAL_STATE.members[0];
  const credited = adjustMemberPoints(INITIAL_STATE, member.id, 5, 'Cortesía');
  const rewardId = 'rew-cappuccino';
  const pending = createRedemptionRequest({ ...credited.nextState, redemptions: [], rewards: getStarterRewardsForBusinessType('Café', 5, 5) }, member.id, rewardId);
  assert.ok(pending.request);
  const state = pending.nextState;
  assert.equal(adjustMemberPoints(state, member.id, -3, 'Corrección').nextState, state);
  assert.equal(reverseTransaction(state, credited.nextState.transactions[0].id).nextState, state);
  assert.equal(updateRewardInState(state, rewardId, { pointsCost: 40 }).nextState, state);
  const changed = adjustMemberPoints(state, member.id, -2, 'Corrección');
  assert.equal(changed.appliedDelta, -2);
  const approved = resolveRedemptionRequest(changed.nextState, pending.request.id, 'approved');
  assert.equal(approved.nextState.members[0].points, 0);
  const refunded = reverseTransaction(approved.nextState, approved.nextState.transactions[0].id);
  assert.equal(refunded.nextState.members[0].points, 30);
  assert.equal(refunded.nextState.members[0].totalEarned, member.totalEarned + 5);
});

test('two point adjustments in the same millisecond have different movement IDs', (t) => {
  t.mock.method(Date, 'now', () => 1798596000000);
  const member = INITIAL_STATE.members[0];
  const first = adjustMemberPoints(INITIAL_STATE, member.id, 1, 'Compra previa');
  const second = adjustMemberPoints(first.nextState, member.id, 2, 'Puntos adicionales');
  assert.notEqual(first.nextState.transactions[0].id, second.nextState.transactions[0].id);
});

test('a verified member without a phone can reserve a promotion once', () => {
  const member = { ...INITIAL_STATE.members[0], phone: '', googleAuth: true };
  const state = { ...INITIAL_STATE, members: [member] };
  const created = createLimitedPromotion(state, { title: 'Regalo del mes', rewardName: 'Café', totalQuota: 2 });
  assert.ok(created.promo);
  const input = { memberId: member.id, memberName: member.name, phone: '' };
  const first = reservePromotionQuota(created.nextState, created.promo.id, input);
  assert.equal(first.error, undefined);
  assert.equal(first.reservation?.memberId, member.id);
  const second = reservePromotionQuota(first.nextState, created.promo.id, input);
  assert.match(second.error ?? '', /Ya reservaste/);
  assert.equal(second.nextState, first.nextState);
});

test('membership numbers keep growing past 10,000 existing cards', () => {
  const member = INITIAL_STATE.members[0];
  const members = Array.from({ length: 10_000 }, (_, i) => {
    const suffix = String(i).padStart(4, '0');
    return { ...member, code: `AP-${suffix}`, cardLastFour: suffix };
  });
  assert.match(generateMemberCode(members), /^AP-\d{5,}$/);
});

test('CSV preserves a plus-prefixed international phone as text', () => {
  const member = { ...INITIAL_STATE.members[0], phone: '+51 955 111 222' };
  const csv = generateCsvContent([member]);
  assert.ok(csv.includes("'+51 955 111 222"));
});
