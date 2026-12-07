import { runtime } from './state.js';
import { inlineAdvisor } from './advisor-ui.js';
import { esc, $f } from './utils.js';
import { YEAR_DAYS, MONTH_DAYS, SAVINGS_APR, dayYear, gameDate,
  financeYear, financeLifetime, financePeriod } from './finance-model.js';

const FINANCE_TABS = [['overview', 'Overview'], ['ledger', 'Transactions'], ['annual', 'Annual reports']];
const safe = value => Number.isFinite(value) ? value : 0;
const fmt = value => $f(safe(value));
const signed = value => (value >= 0 ? '+' : '−') + $f(Math.abs(value));
const label = (text, value, sub = '') => '<div class="finance-stat"><small>' + esc(text) +
  '</small><strong class="' + (value < 0 ? 'finance-negative' : '') + '">' +
  fmt(value) + '</strong>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
function financeSummary(state) {
  const year = dayYear(state.d), annual = financeYear(state, year);
  const month = financePeriod(state, Math.floor(state.d / MONTH_DAYS) * MONTH_DAYS, state.d);
  const lifetime = financeLifetime(state);
  const since = state.finance?.sinceDay || 0;
  const savings = safe(state.finance?.savings);
  return '<section class="finance-hero c"><div class="workspace-header"><div><h3>Studio finances</h3>' +
    '<p class="mu">See where your money comes from, where it goes, and whether the studio is profitable.</p></div>' +
    '<span class="research-status">Year ' + year + ' · Month ' + (Math.floor(state.d % YEAR_DAYS / MONTH_DAYS) + 1) +
    '</span></div><div class="finance-metric-grid">' +
    label('Available cash', state.cash, 'Spendable for game production') +
    label('Savings reserve', savings, 'Earns weekly interest') +
    label('This year revenue', annual.revenue, 'Game income, excluding savings interest') +
    label('This year expenses', annual.expense, 'Payroll, servers and investment') +
    label('This year profit / loss', annual.profit, annual.profit >= 0 ? 'Net profit' : 'Operating loss') +
    label('Interest earned', annual.interest, 'Paid into savings, not operating cash') +
    '</div><p class="finance-disclaimer">All figures are part of this fictional studio simulation. ' +
    'Detailed transaction tracking started on ' + esc(gameDate(since)) +
    '; earlier imported saves do not invent missing financial records.</p></section>' +
    '<div class="finance-summary-columns"><section class="c workspace-panel"><h3>This month</h3>' +
    '<div class="finance-pair"><span>Game sales</span><b>' + fmt(month.revenue) +
    '</b></div><div class="finance-pair"><span>Expenses</span><b>' +
    fmt(month.expense) + '</b></div><div class="finance-pair"><span>Refunds</span><b>' +
    fmt(month.refunds) + '</b></div><div class="finance-pair"><span>Interest earned</span><b>' +
    fmt(month.interest) + '</b></div><div class="finance-pair finance-net"><span>Net income / loss</span><b class="' +
    (month.profit < 0 ? 'finance-negative' : 'ok') + '">' + signed(month.profit) +
    '</b></div></section><section class="c workspace-panel"><h3>Lifetime totals</h3>' +
    '<div class="finance-pair"><span>Game revenue</span><b>' + fmt(lifetime.revenue) +
    '</b></div><div class="finance-pair"><span>Studio expenses</span><b>' +
    fmt(lifetime.expense) + '</b></div><div class="finance-pair"><span>Refunds</span><b>' +
    fmt(lifetime.refunds) + '</b></div><div class="finance-pair"><span>Bank interest</span><b>' +
    fmt(lifetime.interest) + '</b></div><div class="finance-pair finance-net"><span>Net result</span><b class="' +
    (lifetime.profit < 0 ? 'finance-negative' : 'ok') + '">' + signed(lifetime.profit) +
    '</b></div></section></div>' +
    financeSources(annual) + financeSavings(state);
}
function financeSources(annual) {
  const categoryEntries = Object.entries(annual.categories || {})
    .filter(([, amount]) => Math.abs(amount) > .005)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const maximum = Math.max(1, ...categoryEntries.map(([, value]) => Math.abs(value)));
  return '<section class="c workspace-panel"><h3>Where the money goes (this year)</h3>' +
    '<p class="mu">Sales and purchases count as revenue. Payroll, production, servers and marketing count as costs. Savings transfers are not profit or loss.</p>' +
    (categoryEntries.length ? '<div class="finance-breakdown">' +
      categoryEntries.map(([name, amount]) => '<div class="finance-breakdown-row"><div><b>' +
        esc(name) + '</b><span class="' + (amount < 0 ? 'finance-negative' : 'ok') + '">' +
        signed(amount) + '</span></div><div class="finance-bar" role="meter" aria-label="' +
        esc(name) + ' financial share" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        Math.round(Math.abs(amount) / maximum * 100) + '"><i class="' +
        (amount < 0 ? 'finance-cost-fill' : 'finance-income-fill') +
        '" style="width:' + Math.round(Math.abs(amount) / maximum * 100) + '%"></i></div></div>').join('') +
      '</div>' : '<p class="mu">No recorded income or expenses in this year yet.</p>') +
    '</section>';
}
function financeSavings(state) {
  const reserve = safe(state.finance?.savings);
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Savings &amp; interest</h3>' +
    '<p class="mu">Keep spare cash in a studio savings reserve and earn interest every game week.</p></div>' +
    '<span class="research-status">' + (SAVINGS_APR * 100) + '% annual rate</span></div>' +
    '<div class="finance-pair"><span>Money in reserve</span><b>' + fmt(reserve) +
    '</b></div><div class="finance-pair"><span>Estimated next weekly interest</span><b>' +
    fmt(reserve * SAVINGS_APR / (YEAR_DAYS / 7)) +
    '</b></div>' + inlineAdvisor('savings') + '<div class="finance-savings-form">' +
    '<label for="finance-amount">Transfer amount ($)</label><input id="finance-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 50000" ' +
    (state.g ? '' : 'disabled ') + '>' +
    '<div class="workspace-actions"><button type="button" class="bt on" onclick="transferStudioSavings(\'deposit\')"' +
      (!state.g ? ' disabled' : '') + '>Deposit to savings</button>' +
    '<button type="button" class="bt" onclick="transferStudioSavings(\'withdraw\')"' +
      (!state.g || reserve <= 0 ? ' disabled' : '') + '>Withdraw</button></div></div>' +
    (state.ui?.financeError ? '<p class="bad" role="alert">' + esc(state.ui.financeError) + '</p>' : '') +
    (state.ui?.financeMessage ? '<p class="ok" role="status">' + esc(state.ui.financeMessage) + '</p>' : '') +
    '<p class="mu">Transfers only move money between operating cash and savings. Savings earn simple weekly interest and remain available to withdraw; they do not increase studio sales or market rankings.</p></section>';
}
function financeLedger(state) {
  const rows = (state.finance?.entries || []).slice(0, 150);
  const selected = Number.isSafeInteger(state.ui?.financeLedgerYear) ?
    state.ui.financeLedgerYear : dayYear(state.d);
  const available = [...new Set([dayYear(state.d), ...rows.map(row => dayYear(row.day))])]
    .sort((a, b) => b - a);
  const filtered = selected === 0 ? rows : rows.filter(row => dayYear(row.day) === selected);
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Transactions</h3>' +
    '<p class="mu">Each sale, payment, refund, reserve transfer and interest credit appears in the ledger.</p></div>' +
    '<label for="finance-ledger-year">Period <select id="finance-ledger-year" onchange="setFinanceLedgerYear(Number(this.value))">' +
    '<option value="0"' + (selected === 0 ? ' selected' : '') + '>Recent (all years)</option>' +
    available.map(year => '<option value="' + year + '"' + (selected === year ? ' selected' : '') +
    '>Year ' + year + '</option>').join('') + '</select></label></div>' +
    '<div class="finance-table-scroll"><table class="finance-table"><thead><tr><th>In-game date</th><th>Type</th>' +
    '<th>Details</th><th>Amount</th></tr></thead><tbody>' +
    (filtered.length ? filtered.map(row => '<tr><td>' + esc(gameDate(row.day)) +
      '</td><td>' + esc(row.category) + '</td><td>' + esc(row.note) + '</td><td class="' +
      (row.amount < 0 ? 'finance-negative' : 'ok') + '">' + signed(row.amount) + '</td></tr>').join('') :
      '<tr><td colspan="4">No transactions for this period.</td></tr>') +
    '</tbody></table></div><p class="mu">Showing at most the 150 most recent transactions. ' +
    'Annual totals stay available even after older ledger entries roll off.</p></section>';
}
function financeAnnual(state) {
  const years = Object.keys(state.finance?.years || {}).map(Number);
  years.push(dayYear(state.d));
  const available = [...new Set(years)].sort((a, b) => b - a);
  const rows = available.map(year => ({ year, ...financeYear(state, year) }));
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Annual financial reports</h3>' +
    '<p class="mu">Compare game revenue, operating costs, interest and profit for every recorded studio year.</p></div>' +
    '<button type="button" class="bt" onclick="selectMarketTab(\'ranking\')">Compare studio rankings</button></div>' +
    '<div class="finance-table-scroll"><table class="finance-table"><thead><tr>' +
    '<th>Year</th><th>Game revenue</th><th>Expenses</th><th>Refunds</th><th>Interest</th><th>Net profit / loss</th>' +
    '</tr></thead><tbody>' + rows.map(row => '<tr><th>Year ' + row.year +
      (row.year === dayYear(state.d) ? ' (in progress)' : '') + '</th><td>' + fmt(row.revenue) +
      '</td><td>' + fmt(row.expense) + '</td><td>' + fmt(row.refunds) +
      '</td><td>' + fmt(row.interest) + '</td><td class="' +
      (row.profit < 0 ? 'finance-negative' : 'ok') + '">' + signed(row.profit) +
      '</td></tr>').join('') + '</tbody></table></div>' +
    '<p class="finance-disclaimer">Only game sales count toward Market → Rankings. Interest is credited to your savings, and reserve transfers are excluded from profit. Older saved games start accounting when first migrated to this version.</p></section>';
}
function financeScreen() {
  const state = runtime.S;
  const selected = FINANCE_TABS.some(([id]) => id === state.ui?.financeTab) ?
    state.ui.financeTab : 'overview';
  const nav = '<nav class="subnav" aria-label="Finance sections">' +
    FINANCE_TABS.map(([id, name]) => '<button type="button" class="bt subnav-button ' +
      (selected === id ? 'on' : '') + '" ' + (selected === id ? 'aria-current="page" ' : '') +
      'onclick="selectFinanceTab(\'' + id + '\')">' + name + '</button>').join('') + '</nav>';
  return '<header class="workspace-header"><div><h2>💵 Finance</h2>' +
    '<p class="mu">Revenue, costs, profit, losses and interest — all in one place.</p></div></header>' +
    nav + '<div class="finance-screen">' +
    (selected === 'ledger' ? financeLedger(state) :
      selected === 'annual' ? financeAnnual(state) : financeSummary(state)) + '</div>';
}
export { FINANCE_TABS, financeScreen, financeSummary, financeLedger, financeAnnual };
