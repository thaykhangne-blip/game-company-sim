import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { $f } from '../src/utils.js';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { tick } from '../src/simulation.js';
import { financeScreen } from '../src/finance-ui.js';
import { financeAnalytics } from '../src/finance-analytics-ui.js';
import { financeLiveReport, financeBannerSalesSection, financeBannerSales, revenueLineChart } from '../src/finance-live-report.js';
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

test('Live Report waits until a day closes before displaying its release-day sales peak', t => {
  const { state } = gameFixture(t, 3);
  state.d = 1000; // Week 143, day 7: M12 D21
  state.finance = initialFinance(state);
  recordFinance(state, 80000, 'revenue', 'Base game sales');
  state.d = 1001; // Week 144, day 1: M12 D22, the release date
  recordFinance(state, 150000, 'revenue', 'Base game sales');

  state.ui.financeRevenueView = 'day';
  const original = JSON.stringify(state);
  const booked = financeRevenueSeries(state, 'day');
  assert.equal(booked.latest.start, 1001);
  assert.equal(booked.latest.value, 150000,
    'the real sales ledger still books revenue on the day of publication');

  const shown = financeRevenueSeries(state, 'day', { completedOnly: true });
  assert.equal(shown.latest.start, 1000);
  assert.equal(shown.latest.value, 80000);
  assert.equal(shown.peak.start, 1000);
  assert.ok(!shown.points.some(point => point.start === 1001),
    'opening-day receipts must not appear as completed before day 1001 has elapsed');
  assert.equal(financeRevenueSeries(state, 'month', { completedOnly: true }).total, 80000);
  assert.equal(financeRevenueSeries(state, 'year', { completedOnly: true }).total, 80000,
    'yearly totals must also exclude in-progress revenue without touching the ledger');

  let html = financeLiveReport(state);
  assert.match(html, /Latest completed day/);
  assert.match(html, /Only completed in-game days are shown/);
  assert.doesNotMatch(html, /M12 D22/);
  state.d = 1002; // The release day has now completed.
  const closed = financeRevenueSeries(state, 'day', { completedOnly: true });
  assert.equal(closed.latest.start, 1001);
  assert.equal(closed.latest.value, 150000);
  assert.equal(closed.peak.start, 1001);
  html = financeLiveReport(state);
  assert.match(html, /M12 D22/);
  assert.match(html, /150\.0K/);
  assert.equal(state.finance.revenueDays['1001'], 150000);
  assert.equal(state.finance.years['3'].revenue, 230000);
  state.d = 1001;
  assert.equal(JSON.stringify(state), original,
    'the display cutoff does not alter saved revenue, cash, or calendar records');
});

test('completed-only reports handle day zero and month/year transitions without future values', t => {
  const { state } = gameFixture(t, 3);
  state.d = 0;
  state.finance = initialFinance(state);
  const empty = financeRevenueSeries(state, 'day', { completedOnly: true });
  assert.deepEqual(empty.points, []);
  assert.equal(empty.latest, null);
  assert.equal(empty.total, 0);
  state.d = YEAR_DAYS - 1;
  recordFinance(state, 100, 'revenue', 'Base game sales');
  state.d = YEAR_DAYS;
  recordFinance(state, 500, 'revenue', 'Base game sales');
  const beforeYearClose = financeRevenueSeries(state, 'year', { completedOnly: true });
  assert.deepEqual(beforeYearClose.points.map(point => point.value), [100],
    'the next year is not a completed sales period on its first day');
  assert.equal(financeRevenueSeries(state, 'month', { completedOnly: true }).latest.start,
    YEAR_DAYS - MONTH_DAYS);
  assert.equal(financeRevenueSeries(state, 'day', { completedOnly: true }).latest.value, 100);
  state.d++;
  assert.deepEqual(financeRevenueSeries(state, 'year', { completedOnly: true }).points.map(p => p.value),
    [100, 500], 'after the day ends, the new-year revenue becomes visible');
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
  delete state.finance.gameSalesDays;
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
  const html = financeAnalytics(state);
  assert.match(html, /Sales by banner/);
  assert.match(html, /data-finance-banner-id="1"/);
  assert.match(html, /Past &amp; Proud/);
  assert.match(html, /data-finance-banner-id="4"/);
  assert.ok(html.includes('All banners</small><strong>' + $f(sales.total) + '</strong>'));
  assert.ok(html.includes('Today</small><strong>' + $f(sales.today) + '</strong>'));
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
  assert.doesNotMatch(html, /id="finance-banner-sales"/);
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
  assert.doesNotMatch(html, /id="finance-banner-sales"/, 'banner ranking belongs to Analytics');
  const booked = financeRevenueSeries(state, 'day').latest.value;
  assert.ok(booked > 0);
  const day = state.d;
  tick();
  assert.equal(state.d, day + 1);
  assert.ok(fields.get('#main').innerHTML.includes('Latest completed day</small><strong>' + $f(booked) + '</strong>'));
});


test('limited and weapon banner names include the featured roster member in Live Report', t => {
  const { state } = gameFixture(t);
  state.d = 70;
  state.items = [
    { id: 1, n: 'Virin', t: '5c', r: 5, done: 1 },
    { id: 2, n: 'Azure Blade', t: '5w', r: 5, done: 1 },
    { id: 3, n: 'Lady "Aurora" & Dawn', t: '5c', r: 5, done: 1 },
    { id: 4, n: 'Orin', t: '4c', r: 4, done: 1 }
  ];
  state.bans = [
    { id: 1, name: 'Limited Showcase', kind: 'limited', item: 1, pool: [1], s: 1, w: 4, rate: .8 },
    { id: 2, name: 'Arms of Glory', kind: 'weapon', item: 2, pool: [2], s: 8, w: 4, rate: .8 },
    { id: 3, name: 'Virin Feature', kind: 'limited', item: 1, pool: [1], s: 16, w: 4, rate: .8 },
    { id: 4, name: 'Permanent Wish', kind: 'standard', item: 4, pool: [4], s: 1, w: null, rate: .8 },
    { id: 5, name: 'Night Sky', kind: 'limited', item: 999, pool: [3], s: 21, w: 3, rate: .8 },
    { id: 6, name: 'Unannounced', kind: 'limited', item: 999, pool: [999], s: 26, w: 3, rate: .8 }
  ];
  state.gachaPulls = { byBanner: {
    1: { id: 1, name: 'Limited Showcase', kind: 'limited', revenue: 1500 },
    2: { id: 2, name: 'Arms of Glory', kind: 'weapon', revenue: 900 },
    3: { id: 3, name: 'Virin Feature', kind: 'limited', revenue: 600 }
  } };
  const before = JSON.stringify(state);
  const report = financeBannerSales(state);
  const byId = id => report.rows.find(row => row.id === id);
  assert.equal(byId(1).name, 'Limited Showcase · Virin');
  assert.equal(byId(2).name, 'Arms of Glory · Azure Blade');
  assert.equal(byId(3).name, 'Virin Feature', 'do not repeat a character already named');
  assert.equal(byId(4).name, 'Permanent Wish', 'permanent multi-character banners keep their name');
  assert.equal(byId(5).name, 'Night Sky · Lady "Aurora" & Dawn', 'fallback to the featured pool item');
  assert.equal(byId(6).name, 'Unannounced', 'do not invent missing featured item names');
  assert.equal(byId(1).revenue, 1500);
  assert.equal(byId(2).revenue, 900);
  assert.equal(report.total, 3000, 'display-only changes cannot double-count banner revenue');
  const html = financeBannerSalesSection(state);
  assert.match(html, /Limited Showcase · Virin/);
  assert.match(html, /Arms of Glory · Azure Blade/);
  assert.match(html, /Night Sky · Lady &quot;Aurora&quot; &amp; Dawn/);
  assert.equal(JSON.stringify(state), before, 'showing featured names never renames a saved banner');
});


test('expanded banner sales share one continuous table and retain ranking', t => {
  const { state } = gameFixture(t);
  state.d = 70;
  state.bans = Array.from({length: 24}, (_, index) => ({
    id:index + 1, kind:'limited', name:'Banner '+(index + 1),
    s:1, w:3, item:1, pool:[1], rate:.8,
    ...(index===15 ? {rerun:true,rerunOf:2} : {})
  }));
  state.gachaPulls = {byBanner:Object.fromEntries(state.bans.map(banner => [
    banner.id,{id:banner.id,kind:'limited',revenue:25000-banner.id*200}
  ]))};
  const analytics = financeAnalytics(state);
  assert.doesNotMatch(analytics, /Banner economics/);
  const html = analytics.match(/<section [^>]*id="finance-banner-sales"[^>]*>.*?<\/section>/s)[0];
  assert.equal((html.match(/<table [^>]*class="[^"]*\bfinance-banner-table\b[^"]*"/g)||[]).length,1,
    'expanding must not create a second table with repeated headings');
  assert.equal((html.match(/<thead>/g)||[]).length,1);
  assert.match(html, /<colgroup><col class="banner-col-name"><col class="banner-col-status"><col class="banner-col-today"><col class="banner-col-total"><\/colgroup>/,
    'both display modes share fixed-width column tracks');

  assert.equal((html.match(/data-finance-banner-id="/g)||[]).length,24);
  assert.equal((html.match(/class="finance-banner-extra" hidden/g)||[]).length,14);
  assert.match(html,/aria-controls="finance-banner-sales-table"/);
  assert.match(html,/Show all 24 banners · 14 more/);
  assert.match(html,/Rerun · Banner #16/);
  assert.ok(html.indexOf('data-finance-banner-id="10"') <
    html.indexOf('data-finance-banner-id="11"'), 'remaining rows continue the sorted ranking');
  assert.doesNotMatch(html,/finance-banner-more/);
});

test('Sales by banner exists only in Analytics and replaces Banner economics', t => {
  const { state } = gameFixture(t);
  state.ui.financeTab = 'live';
  const live = financeScreen();
  assert.doesNotMatch(live, /id="finance-banner-sales"/);
  state.ui.financeTab = 'analytics';
  const analytics = financeScreen();
  assert.match(analytics, /id="finance-banner-sales"/);
  assert.match(analytics, /Sales by banner/);
  assert.doesNotMatch(analytics, /Banner economics/);
});
