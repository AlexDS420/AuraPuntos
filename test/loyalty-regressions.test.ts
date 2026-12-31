import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STATE } from '../src/data/seed.ts';
import {
  adjustMemberPoints,
  awardPurchasePoints,
  createLimitedPromotion,
  generateCsvContent,
  generateMemberCode,
  reservePromotionQuota,
  reverseTransaction,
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
