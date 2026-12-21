import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { tick, setSpeed, presentPendingSalesReports } from '../src/simulation.js';
import { mc, modal } from '../src/ui.js';
import { YEAR_DAYS, MONTH_DAYS } from '../src/finance-model.js';
import {
  queueCompletedSalesReports, acknowledgeSalesReport, hasPendingSalesReports,
  currentSalesReport, validSalesReportsState
} from '../src/sales-reports.js';
import { salesReportMarkup, reportTitle, salesReportChart } from '../src/sales-report-ui.js';

function seedDailySales(state, endDay, price = 10) {
  state.d = endDay;
  state.finance.revenueHistorySinceDay = 0;
  state.finance.revenueDays = Object.fromEntries(
    Array.from({ length: endDay }, (_, i) => [String(i), price]));
}

test('weekly report: exactly seven real daily sales bars and no cash side effects', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, 7, 12);
  const cash = state.cash;
  const results = queueCompletedSalesReports(state);
  assert.deepEqual(results.map(item => item.kind), ['week']);
  assert.equal(results[0].total, 84);
  assert.equal(results[0].averageDay, 12);
  assert.deepEqual(results[0].points.map(item => item.value), Array(7).fill(12));
  assert.equal(results[0].points[0].label, 'Day 1');
  assert.equal(state.cash, cash);
  assert.equal(validSalesReportsState(state), true);
  assert.deepEqual(queueCompletedSalesReports(state), [], 'the same week cannot create two dialogs');
  assert.match(salesReportMarkup(results[0]), /Weekly sales report/);
  assert.match(salesReportChart(results[0]), /<svg/);
  assert.match(salesReportChart(results[0]), /Day 7/);
  assert.match(reportTitle(results[0]), /Week 1/);
});

test('sales change direction uses progressively stronger red or green for larger percentage swings', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, 7, 10);
  const report = queueCompletedSalesReports(state)[0];
  const markup = (total, previousTotal) =>
    salesReportMarkup({ ...report, total, previousTotal });
  const strength = html => Number(html.match(/--sales-change-intensity:(\d+)%/)?.[1]);

  const minorFall = markup(99, 100);
  const majorFall = markup(25, 100);
  const minorRise = markup(101, 100);
  const majorRise = markup(175, 100);
  assert.match(minorFall, /class="sales-report-comparison is-down"/);
  assert.match(majorFall, /▼/);
  assert.ok(strength(majorFall) > strength(minorFall),
    'larger percentage declines should be more intensely red');
  assert.match(minorRise, /class="sales-report-comparison is-up"/);
  assert.match(majorRise, /▲/);
  assert.ok(strength(majorRise) > strength(minorRise),
    'larger percentage increases should be more intensely green');
  assert.equal(strength(markup(10, 0)), 100,
    'growth from zero uses the maximum green intensity without dividing by zero');
  assert.match(markup(100, 100), /class="sales-report-comparison">No change<\/strong>/);
  assert.match(markup(100, null), /class="sales-report-comparison">First recorded week<\/strong>/);
});

test('month-end shows monthly only, not weekly, with four weekly chart bars', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, MONTH_DAYS, 20);
  const results = queueCompletedSalesReports(state);
  assert.deepEqual(results.map(item => item.kind), ['month']);
  assert.equal(results[0].total, 560);
  assert.deepEqual(results[0].points.map(item => item.value), [140, 140, 140, 140]);
  assert.match(salesReportMarkup(results[0]), /Monthly sales report/);
  assert.doesNotMatch(salesReportMarkup(results[0]), /Weekly sales report/);
  assert.equal(results[0].points.at(-1).label, 'Week 4');
  assert.equal(validSalesReportsState(state), true);
});

test('year-end shows yearly only, not monthly or weekly, with 12 monthly bars', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, YEAR_DAYS, 8);
  const results = queueCompletedSalesReports(state);
  assert.deepEqual(results.map(item => item.kind), ['year']);
  assert.equal(results[0].total, YEAR_DAYS * 8);
  assert.equal(results[0].points.length, 12);
  assert.deepEqual(results[0].points.map(item => item.value), Array(12).fill(28 * 8));
  assert.match(salesReportMarkup(results[0]), /Yearly sales report/);
  assert.match(reportTitle(results[0]), /Year 1/);
  assert.equal(state.salesReports.pending.length, 1,
    'only the highest-priority report requires acknowledgement');
  assert.equal(state.salesReports.lastTotals.week, 7 * 8,
    'the suppressed week still updates comparisons');
  assert.equal(state.salesReports.lastTotals.month, MONTH_DAYS * 8,
    'the suppressed month still updates comparisons');
  const acknowledged = acknowledgeSalesReport(state);
  assert.equal(acknowledged.more, false);
  assert.equal(hasPendingSalesReports(state), false);
  assert.equal(validSalesReportsState(state), true);
});

test('reports use tracked sales only and mark older missing days as partial', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, 14, 10);
  state.finance.revenueHistorySinceDay = 10;
  const report = queueCompletedSalesReports(state)[0];
  assert.equal(report.kind, 'week');
  assert.equal(report.total, 40);
  assert.deepEqual(report.points.map(p => p.value), [0, 0, 0, 10, 10, 10, 10]);
  assert.equal(report.partial, true);
  assert.match(salesReportMarkup(report), /older daily records are unavailable/);
});

test('unacknowledged report survives a real save/load and blocks time until OK', t => {
  const { state, fields } = gameFixture(t, 3);
  seedDailySales(state, 28, 19);
  queueCompletedSalesReports(state);
  state.salesReports.resumeSpeed = 1;
  const backup = JSON.stringify(state);
  assert.equal(load(backup), true);
  assert.equal(currentSalesReport(runtime.S).kind, 'month');
  assert.equal(runtime.S.salesReports.resumeSpeed, 1);
  assert.equal(validSalesReportsState(runtime.S), true);
  assert.equal(setSpeed(1), false);
  assert.equal(runtime.speed, 0);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#md').innerHTML, /data-sales-period="month"/);
  assert.match(fields.get('#md').innerHTML, /Sales performance/);
  assert.match(fields.get('#md').innerHTML, /onclick="mc\(0\)">OK/);
  assert.equal(runtime.S.cash, state.cash, 'displaying a sales report never credits sales twice');
  mc(0);
  assert.equal(hasPendingSalesReports(runtime.S), false);
  assert.equal(runtime.modalOpen, false);
  assert.equal(runtime.speed, 1, 'OK restores the 1x speed that was active before the report');
  setSpeed(0);
});

test('a running game pauses at the next full week and will not tick through an unacknowledged report', t => {
  const { state, fields } = gameFixture(t, 3);
  state.d = 76;
  state.finance.revenueHistorySinceDay = 70;
  state.finance.revenueDays = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [String(70 + i), 5]));
  const oldSet = globalThis.setInterval, oldClear = globalThis.clearInterval;
  globalThis.setInterval = () => ({ stub: true });
  globalThis.clearInterval = () => {};
  try {
    assert.equal(setSpeed(2), true);
    tick();
    assert.equal(state.d, 77);
    assert.equal(runtime.speed, 0);
    assert.equal(runtime.timer, null);
    assert.equal(state.salesReports.pending.length, 1);
    assert.equal(state.salesReports.pending[0].kind, 'week');
    assert.equal(state.salesReports.resumeSpeed, 2);
    assert.equal(runtime.modalOpen, true);
    assert.match(fields.get('#md').innerHTML, /Weekly sales report/);
    tick();
    assert.equal(state.d, 77, 'time cannot advance while a sales result is open');
    mc(0);
    assert.equal(state.salesReports.pending.length, 0);
    assert.equal(runtime.speed, 2, 'OK resumes the previous 3x clock');
    assert.equal(runtime.modalOpen, false);
  } finally {
    setSpeed(0);
    globalThis.setInterval = oldSet;
    globalThis.clearInterval = oldClear;
  }
});

test('old saves can omit reports, while invalid report queues are rejected safely', t => {
  const { state } = gameFixture(t, 3);
  delete state.salesReports;
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.salesReports.pending, []);
  const broken = structuredClone(runtime.S);
  broken.salesReports.pending = [{ kind: 'year', endDay: 14 }];
  assert.equal(validSalesReportsState(broken), false);
  assert.equal(load(JSON.stringify(broken)), false);
});

test('weekly changes compare with the actual preceding week after a suppressed month-end report', t => {
  const { state } = gameFixture(t, 3);
  seedDailySales(state, 21, 10);
  const beforeMonth = queueCompletedSalesReports(state)[0];
  assert.equal(beforeMonth.kind, 'week');
  assert.equal(beforeMonth.total, 70);
  acknowledgeSalesReport(state);
  seedDailySales(state, 28, 10);
  for(let day=21;day<28;day++) state.finance.revenueDays[String(day)] = 20;
  const month = queueCompletedSalesReports(state)[0];
  assert.equal(month.kind, 'month');
  assert.equal(state.salesReports.lastTotals.week, 140);
  acknowledgeSalesReport(state);
  seedDailySales(state, 35, 10);
  for(let day=28;day<35;day++) state.finance.revenueDays[String(day)] = 30;
  const weekAfterMonth = queueCompletedSalesReports(state)[0];
  assert.equal(weekAfterMonth.kind, 'week');
  assert.equal(weekAfterMonth.total, 210);
  assert.equal(weekAfterMonth.previousTotal, 140);
});

test('a queued report waits for a release result dialog to close', t => {
  const { state, fields } = gameFixture(t, 3);
  seedDailySales(state, 28, 14);
  queueCompletedSalesReports(state);
  modal('Release results', '<p>Version published</p>', [['Continue', () => {}]]);
  assert.equal(presentPendingSalesReports(), false, 'the report never overwrites a release result');
  assert.match(fields.get('#md').innerHTML, /Version published/);
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#md').innerHTML, /Monthly sales report/);
  mc(0);
  assert.equal(hasPendingSalesReports(state), false);
  assert.equal(runtime.modalOpen, false);
});

test('period reports are limited to the live game and completed weeks', t => {
  const { state } = gameFixture(t, 1);
  seedDailySales(state, 28, 6);
  assert.deepEqual(queueCompletedSalesReports(state), []);
  state.ph = 3;
  state.d = 27;
  assert.deepEqual(queueCompletedSalesReports(state), []);
  assert.equal(state.salesReports.pending.length, 0);
});

test('year boundary matches Finance and a legacy pending report keeps its original range', t => {
  const { state } = gameFixture(t);
  state.d = 336;
  state.finance.revenueHistorySinceDay = 0;
  state.finance.revenueDays = {0: 10, 335: 20, 336: 900};
  const legacy = {
    id:'week:329', kind:'week', startDay:323, endDay:329, total:70,
    averageDay:10, previousTotal:null, partial:false,
    points:Array.from({length:7},(_,i)=>({label:'Day '+(i+1),value:10,partial:false}))
  };
  state.salesReports = {version:1,lastCapturedDay:329,resumeSpeed:0,
    lastTotals:{week:70,month:100,year:200},pending:[legacy]};
  assert.equal(validSalesReportsState(state),true);
  assert.deepEqual(acknowledgeSalesReport(state).report,legacy);
  const [report] = queueCompletedSalesReports(state);
  assert.equal(report.startDay,0);
  assert.equal(report.total,30);
  assert.equal(report.previousTotal,null);
  assert.equal(validSalesReportsState(state),true);
});
