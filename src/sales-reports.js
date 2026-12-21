// Completed live-game sales snapshots. Reports never invent revenue or adjust cash.
import { YEAR_DAYS, MONTH_DAYS, gameSalesHistory } from './finance-model.js';

const DAYS_PER_WEEK = 7;
// On overlapping boundaries, show only the highest-order report.
// Year end supersedes month end, and month end supersedes week end.
const PERIODS = Object.freeze([
  { kind: 'week', days: DAYS_PER_WEEK, points: 7, bucketDays: 1, heading: 'Weekly sales report' },
  { kind: 'month', days: MONTH_DAYS, points: 4, bucketDays: DAYS_PER_WEEK, heading: 'Monthly sales report' },
  { kind: 'year', days: YEAR_DAYS, points: 12, bucketDays: MONTH_DAYS, heading: 'Yearly sales report' }
]);
const money = value => Math.round((value + Number.EPSILON) * 100) / 100;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validAmount = value => typeof value === 'number' && Number.isFinite(value) &&
  value >= 0 && value <= 1e15;
const integer = n => Number.isSafeInteger(n) && n >= 0;

function initialSalesReports() {
  return { version: 1, lastCapturedDay: null, resumeSpeed: 0,
    lastTotals: { week: null, month: null, year: null }, pending: [] };
}
function migrateSalesReports(state) {
  if (!record(state.salesReports)) state.salesReports = initialSalesReports();
  return state.salesReports;
}
function validSalesReportsState(state) {
  const reports = state?.salesReports;
  if (reports == null) return true; // Saves made before the reports feature.
  if (!record(reports) || reports.version !== 1 ||
      !(reports.lastCapturedDay === null || integer(reports.lastCapturedDay) &&
        reports.lastCapturedDay <= state.d) ||
      ![0, 1, 2].includes(reports.resumeSpeed) ||
      (reports.calendarAligned !== undefined && reports.calendarAligned !== true) ||
      !record(reports.lastTotals) || !PERIODS.every(period =>
        reports.lastTotals[period.kind] === null || validAmount(reports.lastTotals[period.kind])) ||
      !Array.isArray(reports.pending) || reports.pending.length > 1) return false;
  const ids = new Set();
  return reports.pending.every(item => {
    const period = PERIODS.find(period => period.kind === item?.kind);
    if (!period || typeof item.id !== 'string' || item.id.length > 40 ||
        ids.has(item.id) || !integer(item.endDay) || item.endDay > state.d ||
        item.endDay % period.days !== 0 || !integer(item.startDay) ||
        (item.calendarAligned !== undefined && item.calendarAligned !== true) ||
        item.endDay - item.startDay + (item.calendarAligned ? 0 : 1) !== period.days ||
        !validAmount(item.total) || !validAmount(item.averageDay) ||
        !(item.previousTotal === null || validAmount(item.previousTotal)) ||
        typeof item.partial !== 'boolean' || !Array.isArray(item.points) ||
        item.points.length !== period.points || !item.points.every(point =>
          record(point) && typeof point.label === 'string' && point.label.length <= 24 &&
          validAmount(point.value) && typeof point.partial === 'boolean')) return false;
    ids.add(item.id);
    return true;
  });
}
function hasPendingSalesReports(state) {
  return !!state?.salesReports?.pending?.length;
}
function currentSalesReport(state) {
  return state?.salesReports?.pending?.[0] || null;
}
// Resolve a saved report against its exact day range, including reports
// already awaiting OK in a legacy save. No second copy of the chart is saved.
export function reportGames(state, report) {
  if (!state?.otherGame) return [];
  const period = PERIODS.find(p => p.kind === report.kind);
  const history = gameSalesHistory(state.finance);
  const games = [state, state.otherGame].sort((a,b) => a.gameId-b.gameId)
    .map(game => {
      const points = report.points.map((_, i) => {
        const start = report.startDay + i * period.bucketDays;
        let sales = 0;
        for (let day = start; day < start + period.bucketDays; day++)
          sales += history[day]?.[game.gameId] || 0;
        return money(sales);
      });
      return {id:game.gameId, name:game.g.n, live:game.ph === 3, points,
        total:money(points.reduce((sum, value) => sum + value, 0))};
    });
  const remaining = report.points.map((point, i) =>
    Math.max(0, money(point.value - games[0].points[i] - games[1].points[i])));
  if (remaining.some(Boolean)) games.push({id:0, name:'Unattributed', points:remaining,
    total:money(remaining.reduce((sum, value) => sum + value, 0))});
  return games;
}

function capturePeriod(state, period, endDay, history) {
  // The clock has entered endDay; Finance uses zero-based calendar days.
  // Today's transactions belong to the next period, not the completed one.
  const startDay = endDay - period.days;
  const finance = state.finance;
  const salesByDay = finance?.revenueDays || {};
  const trackedFrom = Number.isSafeInteger(finance?.revenueHistorySinceDay) ?
    finance.revenueHistorySinceDay : state.d;
  const points = [];
  let total = 0;
  for (let i = 0; i < period.points; i++) {
    const from = startDay + i * period.bucketDays;
    const to = from + period.bucketDays - 1;
    let sales = 0;
    for (let day = Math.max(from, trackedFrom); day <= to; day++) {
      const value = salesByDay[String(day)];
      if (validAmount(value)) sales += Math.max(0, value - (history[day]?.other || 0));
    }
    sales = money(sales);
    total += sales;
    const label = period.kind === 'week' ? 'Day ' + (i + 1) :
      period.kind === 'month' ? 'Week ' + (i + 1) : 'Month ' + (i + 1);
    points.push({ label, value: sales, partial: from < trackedFrom });
  }
  total = money(total);
  const reportState = migrateSalesReports(state);
  const previousTotal = reportState.lastTotals[period.kind];
  return { calendarAligned: true, id: period.kind + ':' + endDay, kind: period.kind, startDay, endDay,
    total, averageDay: money(total / period.days), previousTotal,
    partial: startDay < trackedFrom, points };
}
function queueCompletedSalesReports(state) {
  if (!state || (state.ph !== 3 && state.otherGame?.ph !== 3) || !integer(state.d) ||
      !state.d || state.d % DAYS_PER_WEEK !== 0) return [];
  const reports = migrateSalesReports(state);
  if (reports.lastCapturedDay === state.d) return [];
  if (reports.pending.length) return [];
  // Update comparison baselines for every completed period, even when its
  // smaller dialog is superseded. "vs previous week/month" then stays exact.
  // Legacy snapshots retain their original ranges and comparisons. Start a
  // fresh comparison baseline when the calendar convention changes.
  if (!reports.calendarAligned) {
    reports.lastTotals = { week: null, month: null, year: null };
    reports.calendarAligned = true;
  }
  const history = gameSalesHistory(state.finance);
  const completed = PERIODS.filter(period => state.d % period.days === 0)
    .map(period => capturePeriod(state, period, state.d, history));
  if (!completed.length) return [];
  const highest = completed.at(-1); // year > month > week
  reports.pending.push(highest);
  reports.lastCapturedDay = state.d;
  for (const item of completed) reports.lastTotals[item.kind] = item.total;
  return [highest];
}
function rememberSalesReportSpeed(state, speed) {
  const reports = migrateSalesReports(state);
  if (hasPendingSalesReports(state) && [1, 2].includes(speed) && !reports.resumeSpeed)
    reports.resumeSpeed = speed;
}
function acknowledgeSalesReport(state) {
  if (!hasPendingSalesReports(state)) return null;
  const reports = state.salesReports;
  const report = reports.pending.shift();
  const resumeSpeed = reports.pending.length ? 0 : reports.resumeSpeed;
  if (!reports.pending.length) reports.resumeSpeed = 0;
  return { report, resumeSpeed, more: reports.pending.length > 0 };
}
export { PERIODS, initialSalesReports, migrateSalesReports, validSalesReportsState,
  hasPendingSalesReports, currentSalesReport, queueCompletedSalesReports,
  rememberSalesReportSpeed, acknowledgeSalesReport };
