// Persistent accounting for a fictional game studio. Cash is still the source
// of truth; finance records explain movements rather than replacing gameplay.
const YEAR_DAYS = 336; // 12 in-game months × 28 days; each month is four weeks.
const MONTH_DAYS = 28;
const WEEKS_PER_YEAR = YEAR_DAYS / 7;
const SAVINGS_APR = 0.02;
const LEDGER_LIMIT = 1500;
const CATEGORIES = [
  'Base game sales', 'Gacha purchases', 'Payroll', 'Servers', 'Game development',
  'Content development', 'Roster production', 'Staff recruitment', 'Staff training',
  'Facilities', 'Launch marketing', 'Live marketing', 'Banner planning', 'Research & QA',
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
    entries: [], years: {} };
}
function migrateFinance(state) {
  if (!record(state.finance)) state.finance = initialFinance(state);
  return state.finance;
}
function validFinanceState(state) {
  const f = state?.finance;
  if (f == null) return true; // Existing games created before accounting.
  if (!record(f) || f.version !== 1 || !dayValid(f.sinceDay) ||
      f.sinceDay > state.d || !valid(f.lastBalance) || !nonnegative(f.savings) ||
      !dayValid(f.id) || !Array.isArray(f.entries) || f.entries.length > LEDGER_LIMIT ||
      !record(f.years) || Object.keys(f.years).length > 250) return false;
  if (!f.entries.every(e => record(e) && dayValid(e.id) && e.id > 0 && e.id <= f.id &&
      dayValid(e.day) && e.day <= state.d && valid(e.amount) && e.amount !== 0 &&
      moneyKind.has(e.kind) && CATEGORIES.includes(e.category) && typeof e.note === 'string' &&
      e.note.length <= 120)) return false;
  return Object.entries(f.years).every(([year, item]) =>
    /^[1-9]\d{0,7}$/.test(year) && record(item) &&
    ['revenue', 'expense', 'refunds', 'interest'].every(k => nonnegative(item[k])) &&
    record(item.categories) && Object.keys(item.categories).length <= CATEGORIES.length &&
    Object.entries(item.categories).every(([name, total]) =>
      CATEGORIES.includes(name) && valid(total)));
}
function append(state, amount, kind, category, note = '', day = state.d) {
  const f = migrateFinance(state);
  if (!valid(amount) || Math.abs(amount) < .005 || !moneyKind.has(kind) ||
      !CATEGORIES.includes(category)) return null;
  const rounded = money(amount);
  const year = String(dayYear(day));
  const totals = f.years[year] ||= emptyYear();
  if (kind === 'revenue') totals.revenue = money(totals.revenue + rounded);
  if (kind === 'expense') totals.expense = money(totals.expense - rounded);
  if (kind === 'refund') totals.refunds = money(totals.refunds + rounded);
  if (kind === 'interest') totals.interest = money(totals.interest + rounded);
  if (kind !== 'transfer') totals.categories[category] = money((totals.categories[category] || 0) + rounded);
  const entry = { id: ++f.id, day, kind, category, amount: rounded,
    note: String(note || category).slice(0, 120) };
  f.entries.unshift(entry);
  if (f.entries.length > LEDGER_LIMIT) f.entries.length = LEDGER_LIMIT;
  return entry;
}
// Called after the balance movement. Drift represents unclassified transactions
// that occurred before this recorded change, not another copy of the same sale.
function recordFinance(state, amount, kind, category, note = '') {
  if (!valid(amount) || Math.abs(amount) < .005) return null;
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
  if (direction === 'deposit' && state.cash < value)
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
export { YEAR_DAYS, MONTH_DAYS, WEEKS_PER_YEAR, SAVINGS_APR, LEDGER_LIMIT,
  CATEGORIES, dayYear, dayMonth, gameDate, initialFinance, migrateFinance,
  validFinanceState, recordFinance, reconcileFinance, reserveTransfer,
  accrueFinanceInterest, financeYear, financeLifetime, financePeriod };
