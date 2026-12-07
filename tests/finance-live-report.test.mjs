import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { tick } from '../src/simulation.js';
import { financeScreen } from '../src/finance-ui.js';
import { financeLiveReport, financeBannerSales, revenueLineChart } from '../src/finance-live-report.js';
import { YEAR_DAYS, MONTH_DAYS, REVENUE_HISTORY_DAYS, initialFinance,
  recordFinance, financeRevenueSeries, financeYear, validFinanceState } from '../src/finance-model.js';

function sale(state, day, amount, kind = 'revenue') {
  state.d = day;
  state.cash += kind === 'revenue' ? amount : -amount;
  const entry = recordFinance(state, kind === 'revenue' ? amount : -amount,
    kind, kind === 'revenue' ? 'Gacha purchases' : 'Payroll');
  assert.ok(entry, 'finance transaction was recorded');
}

test('daily, monthly and yearly charts follow real recorded revenue, not balances or spending', t => {
  const { state } = gameFixture(t);
  state.d = 70;
  state.finance = initialFinance(state);
  sale(state, 70, 145);
  sale(state, 70, 55);
  sale(state, 71, 80);
  sale(state, 71, 200, 'expense');
  sale(state, 84, 120);
  const daily = financeRevenueSeries(state, 'day');
  assert.equal(daily.period, 'day');
  assert.equal(daily.points.length, 28);
  assert.equal(daily.latest.value, 120);
  assert.equal(daily.points.find(point => point.start === 70).value, 200);
  assert.equal(daily.total, 400);
  assert.equal(daily.peak.value, 200);
  const months = financeRevenueSeries(state, 'month');
  assert.equal(months.latest.value, 120);
  assert.equal(months.points.find(point => point.start === 56).value, 280);
  assert.equal(months.total, 400);
  assert.equal(months.hasPartial, true, 'the first tracked month was only partially recorded');
  const years = financeRevenueSeries(state, 'year');
  assert.equal(years.latest.value, financeYear(state, 1).revenue);
  assert.equal(years.latest.value, 400);
  assert.match(revenueLineChart(daily), /class="finance-chart-line"/);
  assert.match(revenueLineChart(daily), /finance-chart-point/);
  assert.match(revenueLineChart(daily), /Year 1, Month 3, Day 15/);
  assert.equal(validFinanceState(state), true);
});

test('daily graph history stays bounded but exact completed yearly totals remain visible', t => {
  const { state } = gameFixture(t);
  state.d = 0;
  state.finance = initialFinance(state);
  for (let day = 0; day <= YEAR_DAYS + 40; day++) sale(state, day, 2);
  assert.equal(state.finance.revenueHistorySinceDay,
    state.d - REVENUE_HISTORY_DAYS + 1);
  assert.ok(Object.keys(state.finance.revenueDays).length <= REVENUE_HISTORY_DAYS);
  assert.equal(financeYear(state, 1).revenue, YEAR_DAYS * 2);
  assert.equal(financeYear(state, 2).revenue, 41 * 2);
  const byYear = financeRevenueSeries(state, 'year');
  assert.deepEqual(byYear.points.map(point => point.value), [YEAR_DAYS * 2, 41 * 2]);
  assert.equal(validFinanceState(state), true);
  assert.equal(load(JSON.stringify(state)), true, 'bounded chart data survives a real save');
  assert.equal(financeRevenueSeries(runtime.S, 'year').points[0].value, YEAR_DAYS * 2);
});

test('old saves migrate from available ledger entries without inventing earlier daily amounts', t => {
  const { state } = gameFixture(t);
  state.d = 70;
  state.finance = initialFinance(state);
  sale(state, 70, 50);
  sale(state, 71, 75);
  delete state.finance.revenueDays;
  delete state.finance.revenueHistorySinceDay;
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.finance.revenueDays['70'], 50);
  assert.equal(runtime.S.finance.revenueDays['71'], 75);
  assert.equal(financeRevenueSeries(runtime.S, 'day').latest.value, 75);
  assert.equal(financeRevenueSeries(runtime.S, 'day').points[0].value, null,
    'old saves must not invent unknown daily sales before tracked ledger coverage');
  assert.equal(financeRevenueSeries(runtime.S, 'year').latest.value, 125);
  const invalid = structuredClone(runtime.S);
  invalid.finance.revenueDays['72'] = Infinity;
  assert.equal(load(JSON.stringify(invalid)), false);
  const badDay = structuredClone(runtime.S);
  badDay.finance.revenueDays['999'] = 30;
  assert.equal(load(JSON.stringify(badDay)), false);
});

test('banner lifetime sales include active, ended and archived banners, not operating revenue twice', t => {
  const { state } = gameFixture(t);
  state.d = 70;
  state.bans = [
    { id: 1, kind: 'limited', name: 'Past & Proud', s: 1, w: 3, item: 1, pool: [1], rate: .8 },
    { id: 2, kind: 'limited', name: 'Current Spotlight', s: 9, w: 5, item: 2, pool: [2], rate: .8 },
    { id: 3, kind: 'limited', name: 'Future', s: 20, w: 2, item: 3, pool: [3], rate: .8 }
  ];
  state.gachaPulls = {
    startedDay: 3, lastReport: { day: 70, byBanner: [{ id: 2, revenue: 80 }] },
    byBanner: {
      1: { id: 1, name: 'Past & Proud', kind: 'limited', revenue: 1300 },
      2: { id: 2, name: 'Current Spotlight', kind: 'limited', revenue: 750 },
      4: { id: 4, name: 'Archived Feature', kind: 'limited', revenue: 100 }
    }
  };
  const before = JSON.stringify(state);
  const sales = financeBannerSales(state);
  assert.equal(sales.total, 2150);
  assert.equal(sales.today, 80);
  assert.deepEqual(sales.rows.map(row => row.id), [1, 2, 4, 3]);
  assert.equal(sales.rows[0].status, 'ended');
  assert.equal(sales.rows[1].status, 'active');
  assert.equal(sales.rows[2].status, 'archived');
  assert.equal(sales.rows[3].status, 'scheduled');
  assert.equal(sales.rows[3].revenue, 0);
  const html = financeLiveReport(state);
  assert.match(html, /Sales by banner/);
  assert.match(html, /data-finance-banner-id="1"/);
  assert.match(html, /Past &amp; Proud/);
  assert.match(html, /data-finance-banner-id="4"/);
  assert.match(html, /Lifetime paid pull purchases/);
  assert.match(html, /already included in total game revenue/);
  assert.equal(JSON.stringify(state), before, 'rendering banners cannot change funds or earnings');
  state.d++;
  assert.equal(financeBannerSales(state).today, 0, 'yesterday’s sales do not count as today’s');
});

test('Finance Live Report exposes Day, Month and Year controls and separate banner earnings', t => {
  const { state } = gameFixture(t);
  state.ui.financeTab = 'live';
  state.ui.financeRevenueView = 'month';
  const html = financeScreen();
  assert.match(html, /Live Report/);
  assert.match(html, /aria-label="Revenue chart period"/);
  assert.match(html, /setFinanceRevenueView\('day'\)/);
  assert.match(html, /setFinanceRevenueView\('month'\)/);
  assert.match(html, /setFinanceRevenueView\('year'\)/);
  assert.match(html, /id="finance-live-report"/);
  assert.match(html, /id="finance-banner-sales"/);
  assert.match(html, /class="finance-revenue-svg"/);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
});

test('game clock refreshes Finance Live Report on every day, not just weekly turns', t => {
  const { state, fields } = gameFixture(t);
  state.ui.tab = 'finance';
  state.ui.financeTab = 'live';
  state.ui.financeRevenueView = 'day';
  runtime.tab = 'finance';
  const before = state.d;
  tick();
  assert.equal(state.d, before + 1);
  const html = fields.get('#main').innerHTML;
  assert.match(html, /id="finance-live-report"/);
  assert.match(html, /id="finance-banner-sales"/);
  assert.ok(financeRevenueSeries(state, 'day').latest.value > 0);
  const day = state.d;
  tick();
  assert.equal(state.d, day + 1);
  assert.match(fields.get('#main').innerHTML, new RegExp('Latest day'));
});
