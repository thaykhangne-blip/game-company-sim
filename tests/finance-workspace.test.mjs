import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { YEAR_DAYS, dayYear, dayMonth, gameDate, SAVINGS_APR,
  recordFinance, reserveTransfer, accrueFinanceInterest, reconcileFinance,
  financeYear, financeLifetime, financePeriod, validFinanceState } from '../src/finance-model.js';
import { financeScreen } from '../src/finance-ui.js';

test('Finance ledger reports sales, spending, refunds and separate reserve interest without double counting', t => {
  const { state } = gameFixture(t, 3);
  const start = state.cash;
  state.d = 70;
  state.cash += 4500;
  recordFinance(state, 4000, 'revenue', 'Base game sales', 'Game income');
  // A multi-category receipt should normally be booked as separate movements.
  // Any uncategorized difference is reconciled transparently and only once.
  assert.equal(state.finance.entries[0].category, 'Base game sales');
  assert.equal(reconcileFinance(state), false);
  state.cash -= 1400;
  recordFinance(state, -1400, 'expense', 'Payroll', 'Studio salaries');
  state.cash += 200;
  recordFinance(state, 200, 'refund', 'Refunds', 'Cancelled commission');
  const year = financeYear(state, 1);
  assert.equal(year.revenue, 4500);
  assert.equal(year.expense, 1400);
  assert.equal(year.refunds, 200);
  assert.equal(year.profit, 3300);
  const count = state.finance.entries.length;
  assert.equal(reconcileFinance(state), false);
  assert.equal(state.finance.entries.length, count);
  assert.equal(state.cash, start + 3300);
  assert.equal(validFinanceState(state), true);
});

test('money transfers do not inflate profit and savings earn real weekly interest', t => {
  const { state } = gameFixture(t, 3);
  const opening = state.cash;
  assert.equal(reserveTransfer(state, -2, 'deposit').ok, false);
  assert.equal(reserveTransfer(state, opening + 1, 'deposit').ok, false);
  assert.equal(reserveTransfer(state, 240000, 'deposit').ok, true);
  assert.equal(state.finance.savings, 240000);
  assert.equal(state.cash, opening - 240000);
  assert.equal(financeLifetime(state).profit, 0);
  const interest = accrueFinanceInterest(state);
  assert.equal(interest, Math.round(240000 * SAVINGS_APR / 48 * 100) / 100);
  assert.equal(financeYear(state, dayYear(state.d)).interest, interest);
  assert.equal(state.finance.savings, 240000 + interest);
  assert.equal(state.cash, opening - 240000, 'earned interest stays in savings');
  assert.equal(financeLifetime(state).profit, interest);
  assert.equal(reserveTransfer(state, 240000 + interest + 1, 'withdraw').ok, false);
  assert.equal(reserveTransfer(state, 20000, 'withdraw').ok, true);
  assert.equal(state.cash, opening - 220000);
  assert.equal(financeLifetime(state).revenue, 0);
  assert.equal(financeLifetime(state).profit, interest);
  assert.match(financeScreen(), /Savings &amp; interest/);
  assert.match(financeScreen(), /Interest earned/);
});

test('annual financial reports track in-game years and preserve totals when ledger is capped', t => {
  const { state } = gameFixture(t, 3);
  state.d = YEAR_DAYS - 1;
  state.cash += 100;
  recordFinance(state, 100, 'revenue', 'Base game sales');
  state.d = YEAR_DAYS;
  state.cash += 200;
  recordFinance(state, 200, 'revenue', 'Gacha purchases');
  assert.equal(financeYear(state, 1).revenue, 100);
  assert.equal(financeYear(state, 2).revenue, 200);
  assert.equal(dayMonth(YEAR_DAYS), 1);
  assert.match(gameDate(YEAR_DAYS), /Year 2, Month 1, Day 1/);
  const before = structuredClone(state);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.finance.years['1'].revenue, 100);
  assert.equal(runtime.S.finance.years['2'].revenue, 200);
  assert.equal(runtime.S.finance.savings, before.finance.savings);
  const invalid = structuredClone(runtime.S);
  invalid.finance.savings = -25;
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.equal(runtime.S.finance.savings, 0);
});

test('old saves import with transparent tracking start instead of fake past sales', t => {
  const { state } = gameFixture(t, 3);
  delete state.finance;
  delete state.market;
  const priorCash = state.cash;
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.cash, priorCash);
  assert.equal(runtime.S.finance.sinceDay, 70);
  assert.equal(financeLifetime(runtime.S).revenue, 0);
  assert.equal(financeLifetime(runtime.S).expense, 0);
  assert.equal(runtime.S.market.lastDay, 70);
  assert.ok(financeScreen().includes('Transactions recorded since ' + gameDate(70)));
});
