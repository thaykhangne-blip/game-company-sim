import { consumeReserve, unreservedCash } from './company-resources.js';
// Persistent accounting for a fictional game studio. Cash is still the source
// of truth; finance records explain movements rather than replacing gameplay.
const YEAR_DAYS = 336; // 12 in-game months × 28 days; each month is four weeks.
const MONTH_DAYS = 28;
const WEEKS_PER_YEAR = YEAR_DAYS / 7;
const SAVINGS_APR = 0.02;
const LEDGER_LIMIT = 1500;
// One rolling in-game year plus a month of daily totals. Yearly totals are
// retained separately for the full simulation history.
const REVENUE_HISTORY_DAYS = YEAR_DAYS + MONTH_DAYS;
const CATEGORIES = [
  'Base game sales', 'Gacha purchases', 'Payroll', 'Servers', 'Game development',
  'Content development', 'Roster production', 'Staff recruitment', 'Staff training',
  'Staff benefits', 'Staff promotion', 'Staff development', 'Staff retention', 'Employee bonuses',
  'Facilities', 'Live service operations', 'Platform fees', 'Launch marketing', 'Live marketing', 'Banner planning', 'Research & QA',
  'Refunds', 'Interest', 'Savings transfers', 'Other income', 'Other expenses'
];
const money = amount => Math.round((amount + Number.EPSILON) * 100) / 100;
const valid = n => typeof n === 'number' && Number.isFinite(n);
const nonnegative = n => valid(n) && n >= 0;
const dayValid = n => Number.isSafeInteger(n) && n >= 0;
const record = x => !!x && typeof x === 'object' && !Array.isArray(x);
const moneyKind = new Set(['revenue', 'expense', 'refund', 'interest', 'transfer']);
const dayYear = day => Math.floor(Math.max(0, day) / YEAR_DAYS) + 1;
const dayMonth = day => Math.floor(Math.max(0, day % YEAR_DAYS) / MONTH_DAYS) + 1;
const gameDate = day => 'Year ' + dayYear(day) + ', Month ' + dayMonth(day) +
  ', Day ' + (Math.floor(day % MONTH_DAYS) + 1);
const emptyYear = () => ({ revenue: 0, expense: 0, refunds: 0, interest: 0, categories: {} });
function initialFinance(state, startingBalance = state?.cash ?? 0) {
  return { version: 1, sinceDay: dayValid(state?.d) ? state.d : 0,
    lastBalance: valid(startingBalance) ? startingBalance : 0, savings: 0, id: 0,
    entries: [], years: {}, revenueDays: {}, revenueHistorySinceDay:
      dayValid(state?.d) ? state.d : 0 };
}
function pruneRevenueDays(finance, day) {
  const oldest = Math.max(0, day - REVENUE_HISTORY_DAYS + 1);
  finance.revenueHistorySinceDay = Math.max(finance.revenueHistorySinceDay, oldest);
  for (const key of Object.keys(finance.revenueDays)) {
    if (+key < oldest) {
      delete finance.revenueDays[key];
      if (finance.gameSalesDays) delete finance.gameSalesDays[key];
    }
  }
}
function migrateFinance(state) {
  if (!record(state.finance)) state.finance = initialFinance(state);
  const finance = state.finance;
  if (!record(finance.revenueDays)) {
    // A pre-chart save only has its retained transaction ledger. Earlier
    // daily history must not be reconstructed from the annual total.
    const entries = finance.entries || [];
    const oldest = entries.length ? Math.min(...entries.map(entry => entry.day)) : state.d;
    const coverage = entries.length >= LEDGER_LIMIT ? Math.min(state.d, oldest + 1) : finance.sinceDay;
    finance.revenueHistorySinceDay = Math.max(0, coverage);
    finance.revenueDays = {};
    for (const entry of entries) {
      if (entry.kind !== 'revenue' || entry.day < finance.revenueHistorySinceDay) continue;
      const key = String(entry.day);
      finance.revenueDays[key] = money((finance.revenueDays[key] || 0) + entry.amount);
    }
  }
  if (state.otherGame && !finance.gameSalesDays) finance.gameSalesDays = gameSalesHistory(finance);
  pruneRevenueDays(finance, state.d);
  return finance;
}
// Rankings count gross game purchases, independently of studio income,
// refunds and transfers. A year can outlive the rolling transaction log.
const isGameSale = category => category === 'Base game sales' || category === 'Gacha purchases';
// A busy two-game studio can exhaust the transaction log in less than a
// year. Retain the split for the same rolling window as daily revenue.
function addDailyIncome(days, day, gameId, category, amount) {
  const row = days[day] ||= {1:0, 2:0, other:0};
  const key = isGameSale(category) ? (gameId === 2 ? 2 : 1) : 'other';
  row[key] = money(row[key] + amount);
}
export function gameSalesHistory(finance = {}) {
  if (finance.gameSalesDays) return finance.gameSalesDays;
  const days = {};
  // Before expansion, sales have no gameId and belong to the original game.
  // Missing ledger entries remain unattributed instead of inflating game 1.
  for (const entry of finance.entries || []) {
    if (entry.kind === 'revenue' && entry.amount > 0 && finance.revenueDays?.[entry.day] > 0)
      addDailyIncome(days, entry.day, entry.gameId, entry.category, entry.amount);
  }
  // Keep old saves loadable even if their ledger disagrees with the
  // recorded daily total. Such a day has no reliable project split.
  for (const [day, row] of Object.entries(days))
    if (money(row[1]+row[2]+row.other) > finance.revenueDays[day]) delete days[day];
  return days;
}

export function annualGameSales(state, year) {
  const totals = state?.finance?.years?.[year];
  const revenue = money((totals?.categories?.['Base game sales'] || 0) +
    (totals?.categories?.['Gacha purchases'] || 0));
  if (!revenue || !state.otherGame) return { revenue, byGame: {1:revenue, 2:0} };
  if (totals.gameSales) return { revenue, byGame: totals.gameSales };
  // Older saves tagged transactions only after the second project began.
  const second = state.gameId === 2 ? state : state.otherGame;
  const launch = second.releases?.find(release => release.type === 'launch')?.day ??
    (second.launchPublishedWeek ? (second.launchPublishedWeek-1)*7 : second.market?.startDay);
  if (second.ph !== 3 || launch >= year * YEAR_DAYS) return { revenue, byGame: {1:revenue, 2:0} };
  const entries = state.finance.entries || [];
  const byGame = {1:0, 2:0};
  for (const entry of entries) {
    if (dayYear(entry.day) !== Number(year) || entry.kind !== 'revenue' || !isGameSale(entry.category)) continue;
    const id = entry.gameId === 2 ? 2 : 1;
    byGame[id] = money(byGame[id] + entry.amount);
  }
  // If the ledger covers game 2's entire run, all earlier sales belong to
  // game 1. Otherwise keep only verified amounts and flag the gap in the UI.
  if (entries.length < LEDGER_LIMIT || entries.at(-1)?.day < launch)
    byGame[1] = money(revenue - byGame[2]);
  return { revenue, byGame };
}

export function restoreGameSales(state) {
  if (!state.otherGame) return;
  for (const [year, totals] of Object.entries(state.finance.years)) {
    if (!totals.gameSales) totals.gameSales = annualGameSales(state, year).byGame;
  }
}

function validFinanceState(state) {
  const f = state?.finance;
  if (f == null) return true; // Existing games created before accounting.
  if (!record(f) || f.version !== 1 || !dayValid(f.sinceDay) ||
      f.sinceDay > state.d || !valid(f.lastBalance) || !nonnegative(f.savings) ||
      !dayValid(f.id) || !Array.isArray(f.entries) || f.entries.length > LEDGER_LIMIT ||
      !record(f.years) || Object.keys(f.years).length > 250) return false;
  // Both fields are optional together for older saves; migration fills them in.
  if (f.revenueDays != null || f.revenueHistorySinceDay != null) {
    if (!record(f.revenueDays) || !dayValid(f.revenueHistorySinceDay) ||
        f.revenueHistorySinceDay > state.d ||
        Object.keys(f.revenueDays).length > REVENUE_HISTORY_DAYS) return false;
    if (!Object.entries(f.revenueDays).every(([day, amount]) =>
      /^(0|[1-9][0-9]*)$/.test(day) && Number.isSafeInteger(Number(day)) &&
      Number(day) >= f.revenueHistorySinceDay && Number(day) <= state.d &&
      nonnegative(amount))) return false;
  }
  if (f.gameSalesDays !== undefined && (!record(f.gameSalesDays) ||
      Object.keys(f.gameSalesDays).length > REVENUE_HISTORY_DAYS ||
      !Object.entries(f.gameSalesDays).every(([day, row]) =>
        Object.hasOwn(f.revenueDays || {}, day) && record(row) && Object.keys(row).length === 3 &&
        nonnegative(row[1]) && nonnegative(row[2]) && nonnegative(row.other) &&
        money(row[1]+row[2]+row.other) <= f.revenueDays[day] + .01))) return false;
  if (!f.entries.every(e => record(e) && dayValid(e.id) && e.id > 0 && e.id <= f.id &&
      dayValid(e.day) && e.day <= state.d && valid(e.amount) && e.amount !== 0 &&
      moneyKind.has(e.kind) && CATEGORIES.includes(e.category) && typeof e.note === 'string' &&
      e.note.length <= 120)) return false;
  return Object.entries(f.years).every(([year, item]) =>
    /^[1-9]\d{0,7}$/.test(year) && record(item) &&
    ['revenue', 'expense', 'refunds', 'interest'].every(k => nonnegative(item[k])) &&
    (item.gameSales === undefined || record(item.gameSales) && Object.keys(item.gameSales).length === 2 &&
      nonnegative(item.gameSales[1]) && nonnegative(item.gameSales[2]) &&
      money(item.gameSales[1] + item.gameSales[2]) <= item.revenue + .01) &&
    record(item.categories) && Object.keys(item.categories).length <= CATEGORIES.length &&
    Object.entries(item.categories).every(([name, total]) =>
      CATEGORIES.includes(name) && valid(total)));
}
function append(state, amount, kind, category, note = '', day = state.d) {
  const f = migrateFinance(state);
  pruneRevenueDays(f, state.d);
  if (!valid(amount) || Math.abs(amount) < .005 || !moneyKind.has(kind) ||
      !CATEGORIES.includes(category)) return null;
  const rounded = money(amount);
  const year = String(dayYear(day));
  const totals = f.years[year] ||= emptyYear();
  if (kind === 'revenue') {
    if (state.otherGame && isGameSale(category)) {
      totals.gameSales ||= annualGameSales(state, year).byGame;
      const id = state.gameId;
      totals.gameSales[id] = money(totals.gameSales[id] + rounded);
    }
    // Keep daily attribution for single-title studios too; otherwise a
    // busy ledger can forget non-game revenue before an annual report.
    f.gameSalesDays ||= gameSalesHistory(f);
    addDailyIncome(f.gameSalesDays, day, state.gameId, category, rounded);
    totals.revenue = money(totals.revenue + rounded);
    f.revenueDays[String(day)] = money((f.revenueDays[String(day)] || 0) + rounded);
  }
  if (kind === 'expense') totals.expense = money(totals.expense - rounded);
  if (kind === 'refund') totals.refunds = money(totals.refunds + rounded);
  if (kind === 'interest') totals.interest = money(totals.interest + rounded);
  if (kind !== 'transfer') totals.categories[category] = money((totals.categories[category] || 0) + rounded);
  const entry = { id: ++f.id, day, kind, category, amount: rounded,
    note: String(note || category).slice(0, 120) };
  if (state.gameId && kind!=='interest' && kind!=='transfer') entry.gameId = state.gameId;
  f.entries.unshift(entry);
  if (f.entries.length > LEDGER_LIMIT) f.entries.length = LEDGER_LIMIT;
  return entry;
}
// Called after the balance movement. Drift represents unclassified transactions
// that occurred before this recorded change, not another copy of the same sale.
function recordFinance(state, amount, kind, category, note = '') {
  if (!valid(amount) || Math.abs(amount) < .005) return null;
  if (kind === 'expense') consumeReserve(state,'cash',-amount);
  if (!record(state.finance)) state.finance = initialFinance(state, state.cash - (kind === 'interest' ? 0 : amount));
  const f = state.finance;
  const delta = kind === 'interest' ? 0 : amount;
  const drift = money(state.cash - f.lastBalance - delta);
  if (Math.abs(drift) >= .005) {
    append(state, drift, drift > 0 ? 'revenue' : 'expense',
      drift > 0 ? 'Other income' : 'Other expenses', 'Uncategorized studio cash movement');
  }
  const entry = append(state, amount, kind, category, note);
  f.lastBalance = state.cash;
  return entry;
}
function reconcileFinance(state) {
  if (!record(state?.finance)) return false;
  const diff = money(state.cash - state.finance.lastBalance);
  if (Math.abs(diff) < .005) return false;
  recordFinance(state, diff, diff > 0 ? 'revenue' : 'expense',
    diff > 0 ? 'Other income' : 'Other expenses', 'Uncategorized studio cash movement');
  return true;
}
function reserveTransfer(state, amount, direction) {
  if (!state?.g || !valid(amount) || amount <= 0 || !['deposit', 'withdraw'].includes(direction))
    return { ok: false, error: 'Enter a positive amount and choose deposit or withdrawal.' };
  if (!record(state.finance)) migrateFinance(state);
  const value = money(amount);
  if (value <= 0) return { ok: false, error: 'Minimum transfer is $0.01.' };
  if (direction === 'deposit' && unreservedCash(state) < value)
    return { ok: false, error: 'Not enough operating cash to move into savings.' };
  if (direction === 'withdraw' && state.finance.savings < value)
    return { ok: false, error: 'Not enough money in savings.' };
  if (direction === 'deposit') { state.cash -= value; state.finance.savings = money(state.finance.savings + value); }
  else { state.cash += value; state.finance.savings = money(state.finance.savings - value); }
  recordFinance(state, direction === 'deposit' ? -value : value, 'transfer', 'Savings transfers',
    direction === 'deposit' ? 'Moved cash into savings' : 'Moved savings into operating cash');
  return { ok: true, amount: value, direction };
}
function accrueFinanceInterest(state) {
  const f = migrateFinance(state);
  const interest = money(f.savings * SAVINGS_APR / WEEKS_PER_YEAR);
  if (interest < .01) return 0;
  f.savings = money(f.savings + interest);
  recordFinance(state, interest, 'interest', 'Interest', 'Weekly interest on studio savings');
  return interest;
}
function financeYear(state, year) {
  const f = state?.finance;
  const value = record(f?.years?.[String(year)]) ? f.years[String(year)] : emptyYear();
  return { ...value, profit: money(value.revenue + value.interest + value.refunds - value.expense) };
}
function financeLifetime(state) {
  const f = state?.finance || initialFinance(state);
  const total = emptyYear();
  for (const y of Object.values(f.years)) {
    total.revenue = money(total.revenue + y.revenue);
    total.expense = money(total.expense + y.expense);
    total.refunds = money(total.refunds + y.refunds);
    total.interest = money(total.interest + y.interest);
    for (const [name, amount] of Object.entries(y.categories)) {
      total.categories[name] = money((total.categories[name] || 0) + amount);
    }
  }
  return { ...total, profit: money(total.revenue + total.interest + total.refunds - total.expense) };
}
function financeRevenueSeries(state, period = 'day', { completedOnly = false } = {}) {
  const scale = ['day', 'month', 'year'].includes(period) ? period : 'day';
  const stateDay = Number.isSafeInteger(state?.d) && state.d >= 0 ? state.d : 0;
  // Each game tick enters a new day and immediately simulates that day's
  // transactions. The Live Report must not show those opening-day receipts as
  // an already completed daily result. In particular, a release-day peak
  // should first appear once the release day has elapsed, not while its
  // publication dialog is still visible.
  const currentDay = completedOnly ? stateDay - 1 : stateDay;
  const finance = state?.finance;
  const oldest = Math.max(0, finance?.revenueHistorySinceDay ?? finance?.sinceDay ?? stateDay);
  if (currentDay < 0) return { period: scale, points: [], total: 0,
    latest: null, peak: null, hasPartial: false, coverageDay: oldest };
  const days = finance?.revenueDays || {};
  const slots = scale === 'day' ? Math.min(28, currentDay + 1) :
    scale === 'month' ? Math.min(12, Math.floor(currentDay / MONTH_DAYS) + 1) :
      Math.min(8, dayYear(currentDay));
  const points = [];
  const lastBucket = scale === 'day' ? currentDay :
    scale === 'month' ? Math.floor(currentDay / MONTH_DAYS) : dayYear(currentDay) - 1;
  for (let i = slots - 1; i >= 0; i--) {
    const bucket = lastBucket - i;
    const start = scale === 'day' ? bucket :
      scale === 'month' ? bucket * MONTH_DAYS : bucket * YEAR_DAYS;
    const end = Math.min(currentDay, scale === 'day' ? start :
      start + (scale === 'month' ? MONTH_DAYS : YEAR_DAYS) - 1);
    const label = scale === 'day' ? 'M' + dayMonth(start) + ' D' + (start % MONTH_DAYS + 1) :
      scale === 'month' ? 'Y' + dayYear(start) + ' M' + dayMonth(start) :
        'Year ' + dayYear(start);
    const fullLabel = scale === 'day' ? gameDate(start) :
      scale === 'month' ? 'Year ' + dayYear(start) + ', Month ' + dayMonth(start) :
        'Year ' + dayYear(start);
    const known = scale === 'year' || end >= oldest;
    let revenue = null;
    if (known) {
      if (scale === 'year') {
        revenue = financeYear(state, dayYear(start)).revenue;
        // Year totals are retained beyond the rolling daily history. For the
        // in-progress year only, exclude today's booked receipts without
        // changing the financial ledger or earlier yearly totals.
        if (completedOnly && dayYear(stateDay) === dayYear(start)) {
          const today = Number.isFinite(days[String(stateDay)]) ? days[String(stateDay)] :
            (Array.isArray(finance?.entries) ? finance.entries : [])
              .filter(entry => entry.day === stateDay && entry.kind === 'revenue')
              .reduce((sum, entry) => sum + entry.amount, 0);
          revenue = money(Math.max(0, revenue - today));
        }
      } else {
        revenue = 0;
        for (let day = Math.max(start, oldest); day <= end; day++)
          revenue = money(revenue + (days[String(day)] || 0));
      }
    }
    points.push({ label, fullLabel, start, end, value: revenue,
      partial: scale !== 'year' && start < oldest && known });
  }
  const visible = points.filter(point => point.value !== null);
  return {
    period: scale, points, total: money(visible.reduce((sum, point) => sum + point.value, 0)),
    latest: points.at(-1) || null, peak: visible.reduce((top, point) =>
      !top || point.value > top.value ? point : top, null),
    hasPartial: points.some(point => point.partial || point.value === null),
    coverageDay: oldest
  };
}
function financePeriod(state, from, to) {
  const totals = emptyYear();
  for (const entry of state?.finance?.entries || []) {
    if (entry.day < from || entry.day > to || entry.kind === 'transfer') continue;
    if (entry.kind === 'revenue') totals.revenue += entry.amount;
    if (entry.kind === 'expense') totals.expense -= entry.amount;
    if (entry.kind === 'interest') totals.interest += entry.amount;
    if (entry.kind === 'refund') totals.refunds += entry.amount;
    totals.categories[entry.category] = (totals.categories[entry.category] || 0) + entry.amount;
  }
  return { ...totals, profit: money(totals.revenue + totals.interest + totals.refunds - totals.expense) };
}
export { YEAR_DAYS, MONTH_DAYS, WEEKS_PER_YEAR, SAVINGS_APR, LEDGER_LIMIT, REVENUE_HISTORY_DAYS,
  CATEGORIES, dayYear, dayMonth, gameDate, initialFinance, migrateFinance,
  validFinanceState, recordFinance, reconcileFinance, reserveTransfer,
  accrueFinanceInterest, financeYear, financeLifetime, financePeriod, financeRevenueSeries };
