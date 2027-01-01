import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STATE } from '../src/data/seed.ts';
import type { Transaction } from '../src/types/loyalty.ts';
import {
  computeDailySalesSeries,
  computeDashboardMetrics,
  localDay,
  monthlyActivity,
  parsePurchaseAmount,
} from '../src/utils/loyaltyLogic.ts';

const december = new Date(2026, 11, 31, 23, 59);
const january = new Date(2027, 0, 1, 0, 1);
const sale = (id: string, date: Date, amount: number, overrides: Partial<Transaction> = {}): Transaction => ({
  ...INITIAL_STATE.transactions[0],
  id,
  type: 'earn',
  memberId: 'one',
  createdAt: date.toISOString(),
  amountSpent: amount,
  pointsDelta: 2,
  ...overrides,
});

const transactions = [
  sale('a', december, 12.20),
  sale('b', december, 12.21),
  sale('c', december, 31.20, { reversedById: 'd' }),
  sale('d', december, -31.20, { type: 'reversal', pointsDelta: -6 }),
  sale('e', december, 0, { type: 'redeem', pointsDelta: -15 }),
  sale('f', december, 0, { type: 'redeem', pointsDelta: -10, reversedById: 'g' }),
  sale('g', december, 0, { type: 'reversal', pointsDelta: 10 }),
  sale('h', january, 11.11, { memberId: 'two' }),
];

test('cashier accepts amounts in soles with up to two decimal digits', () => {
  for (const value of ['12.50', '12,50', ' 12,5 ']) assert.equal(parsePurchaseAmount(value), 12.5);
  assert.equal(parsePurchaseAmount('13'), 13);
  for (const invalid of ['', '-12', '+4', '1e2', '12.345', '12,3.4', '1000000000000000', 'Infinity']) {
    assert.equal(parsePurchaseAmount(invalid), 0);
  }
});

test('daily sales respect local midnight, exclude voids and count unique customers', () => {
  assert.equal(localDay(december), '2026-12-31');
  const state = { ...INITIAL_STATE, transactions };
  const result = computeDashboardMetrics(state, '2026-12-31');
  assert.equal(result.todaySales, 24.41);
  assert.equal(result.todayPurchases, 2);
  assert.equal(result.todayCustomers, 1);
  assert.equal(result.todayPointsIssued, 4);
  assert.equal(result.approvedRedemptions, 1);
  assert.equal(computeDashboardMetrics(state, '2027-01-01').todaySales, 11.11);
  assert.equal(computeDashboardMetrics({ ...state, transactions: transactions.slice(0, 2) }).averageTicket, 12.21);
  assert.deepEqual(computeDailySalesSeries(transactions, december)[30], { day: 31, total: 24.41, isBest: true });
  assert.deepEqual(computeDailySalesSeries(transactions, january)[0], { day: 1, total: 11.11, isBest: true });
});

test('monthly summaries roll over the year and compute repeat purchases from completed sales', () => {
  const months = monthlyActivity([...transactions, sale('i', january, 19.99)], january);
  assert.equal(months.length, 4);
  assert.deepEqual(months.map(m => m.avgTicket), [0, 0, 12.21, 15.55]);
  assert.deepEqual(months.map(m => m.redemptions), [0, 0, 1, 0]);
  assert.deepEqual(months.map(m => m.repeatRate), [0, 0, 100, 0]);
});
