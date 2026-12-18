import { financeRevenueSeries } from './finance-model.js';
import { bannerState } from './banners.js';
import { displayBannerName } from './banner-labels.js';
import { esc, $f } from './utils.js';

const VIEWS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year']];
let bannerListExpanded = false;
let bannerListAnimation = null;

// Keep rows visible while collapsing; only hide them after the height animation
// finishes. Pin the wrapper height before expanding to avoid a one-frame jump.
function toggleFinanceBannerList() {
  const section = document.getElementById('finance-banner-sales');
  const wrapper = section?.querySelector('.finance-banner-table-scroll');
  const table = section?.querySelector('#finance-banner-sales-table');
  const control = section?.querySelector('.finance-banner-list-toggle');
  if (!wrapper || !table || !control) return false;
  if (bannerListAnimation) {
    bannerListAnimation.finish();
    bannerListAnimation = null;
  }
  const extra = [...section.querySelectorAll('.finance-banner-extra')];
  const expanding = !bannerListExpanded;
  const before = wrapper.getBoundingClientRect().height;
  bannerListExpanded = expanding;
  control.setAttribute('aria-expanded', String(expanding));
  control.textContent = expanding ? 'Show top 10 only' : control.dataset.collapsedLabel;
  const reducedMotion = document.documentElement?.getAttribute('data-reduced-motion') === 'true' ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Collapse must keep the extra rows rendered until the wrapper has finished
  // shrinking; expanding first reveals rows inside a height-pinned wrapper.
  if (!expanding && !reducedMotion && typeof wrapper.animate === 'function') {
    const expandedHeight = wrapper.getBoundingClientRect().height;
    for (const row of extra) row.hidden = true;
    const collapsedHeight = table.getBoundingClientRect().height + 2;
    for (const row of extra) row.hidden = false;
    if (Math.abs(expandedHeight - collapsedHeight) > 1) {
      wrapper.style.height = expandedHeight + 'px';
      wrapper.style.overflow = 'hidden';
      const animation = wrapper.animate(
        [{height:expandedHeight + 'px'}, {height:collapsedHeight + 'px'}],
        {duration:320, easing:'cubic-bezier(.22, 1, .36, 1)', fill:'forwards'}
      );
      bannerListAnimation = animation;
      const finish = () => {
        if (bannerListAnimation !== animation) return;
        for (const row of extra) row.hidden = true;
        animation.cancel();
        bannerListAnimation = null;
        wrapper.style.height = '';
        wrapper.style.overflow = '';
      };
      animation.onfinish = finish;
      return true;
    }
  }
  // Expansion and reduced-motion use the same state without forcing a rerender.
  wrapper.style.height = before + 'px';
  wrapper.style.overflow = 'hidden';
  for (const row of extra) row.hidden = !expanding;
  const after = table.getBoundingClientRect().height + 2;
  if (reducedMotion || typeof wrapper.animate !== 'function' || Math.abs(before - after) <= 1) {
    wrapper.style.height = '';
    wrapper.style.overflow = '';
    return true;
  }
  const animation = wrapper.animate(
    [{height:before + 'px'}, {height:after + 'px'}],
    {duration:320, easing:'cubic-bezier(.22, 1, .36, 1)', fill:'forwards'}
  );
  bannerListAnimation = animation;
  animation.onfinish = () => {
    if (bannerListAnimation !== animation) return;
    animation.cancel();
    bannerListAnimation = null;
    wrapper.style.height = '';
    wrapper.style.overflow = '';
  };
  return true;
}

const round = value => Math.round(value * 100) / 100;
const pct = value => Number(value.toFixed(2));
const fmt = value => $f(Number.isFinite(value) ? value : 0);

function financeBannerSales(state) {
  // These are weighted, simulated paid currency/ticket purchases attributable
  // to each banner. Never add them to Finance's revenue a second time.
  const totals = Object.values(state?.gachaPulls?.byBanner || {});
  const byId = new Map(totals.filter(row => Number.isSafeInteger(row?.id) && row.id > 0)
    .map(row => [row.id, row]));
  const latest = state?.gachaPulls?.lastReport?.day === state.d ?
    state.gachaPulls.lastReport.byBanner || [] : [];
  const today = new Map(latest.map(row => [row.id, row.revenue || 0]));
  const ids = new Set();
  const rows = (state?.bans || []).filter(banner => Number.isSafeInteger(banner?.id) && banner.id > 0)
    .map(banner => {
      ids.add(banner.id);
      const total = byId.get(banner.id);
      return {
        id: banner.id, name: displayBannerName(state, banner, total?.name),
        kind: banner.kind || total?.kind || 'limited',
        rerun: banner.rerun === true || Number.isSafeInteger(banner.rerunOf) && banner.rerunOf > 0,
        status: bannerState(state, banner),
        revenue: round(Math.max(0, total?.revenue || 0)),
        today: round(Math.max(0, today.get(banner.id) || 0))
      };
    });
  for (const row of totals) {
    if (ids.has(row.id) || !Number.isSafeInteger(row.id) || row.id <= 0 ||
        !Number.isFinite(row.revenue) || row.revenue <= 0) continue;
    rows.push({ id: row.id, name: row.name || 'Banner #' + row.id,
      kind: row.kind || 'limited', rerun: row.rerun === true || Number.isSafeInteger(row.rerunOf) && row.rerunOf > 0,
      status: 'archived', revenue: round(row.revenue), today: 0 });
  }
  rows.sort((a, b) => b.revenue - a.revenue || a.id - b.id);
  const sum = round(rows.reduce((value, row) => value + row.revenue, 0));
  return { rows, total: sum, today: round(rows.reduce((value, row) => value + row.today, 0)),
    recordedSince: state?.gachaPulls?.startedDay ?? null };
}
function niceMaximum(value) {
  if (!(value > 0)) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const step = [1, 2, 2.5, 5, 10].find(n => n * power >= value) || 10;
  return step * power;
}
function revenueLineChart(series) {
  const points = series.points, width = 920, height = 278;
  const left = 78, right = 22, top = 18, bottom = 39;
  const graphWidth = width - left - right, graphHeight = height - top - bottom;
  const known = points.filter(point => point.value !== null);
  const max = niceMaximum(Math.max(0, ...known.map(point => point.value)));
  const x = index => pct(left + (points.length > 1 ? index / (points.length - 1) : .5) * graphWidth);
  const y = value => pct(top + (1 - Math.max(0, value) / max) * graphHeight);
  const baseline = y(0);
  const runs = [];
  let current = [];
  points.forEach((point, index) => {
    if (point.value == null) {
      if (current.length) runs.push(current);
      current = [];
    } else current.push({ index, ...point });
  });
  if (current.length) runs.push(current);
  const line = run => run.map((point, i) =>
    (i === 0 ? 'M' : 'L') + x(point.index) + ',' + y(point.value)).join(' ');
  const area = run => line(run) + ' L' + x(run.at(-1).index) + ',' + baseline +
    ' L' + x(run[0].index) + ',' + baseline + ' Z';
  // Every day has a hoverable value, even when labels are abbreviated.
  const markers = points.map((point, index) => ({ ...point, index }))
    .filter(point => point.value != null);
  const labels = points.map((point, index) => ({ ...point, index }))
    .filter((point, index) => index === 0 || index === points.length - 1 ||
      index % Math.max(1, Math.ceil((points.length - 1) / 5)) === 0);
  return '<div class="finance-chart-scroll"><svg class="finance-revenue-svg" viewBox="0 0 ' +
    width + ' ' + height + '" role="img" aria-label="' +
    esc('Revenue by ' + series.period + ', ' + points.length +
      ' periods. Latest: ' + fmt(series.latest?.value || 0) + '.') + '">' +
    '<defs><linearGradient id="finance-revenue-fill" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#8aa4ff" stop-opacity=".26"/>' +
    '<stop offset="100%" stop-color="#8aa4ff" stop-opacity="0"/></linearGradient></defs>' +
    Array.from({ length: 5 }, (_, tick) => {
      const value = max * (4 - tick) / 4;
      const py = y(value);
      return '<line class="finance-chart-grid" x1="' + left + '" x2="' +
        (width - right) + '" y1="' + py + '" y2="' + py + '"/>' +
        '<text class="finance-chart-y-label" x="' + (left - 12) + '" y="' +
        (py + 4) + '" text-anchor="end">' + esc(fmt(value)) + '</text>';
    }).join('') +
    runs.map(run => '<path class="finance-chart-area" d="' + area(run) +
      '" fill="url(#finance-revenue-fill)"/>').join('') +
    runs.map(run => '<path class="finance-chart-line" d="' + line(run) +
      '" stroke-width="3" fill="none"/>').join('') +
    markers.map(point => '<circle class="finance-chart-point" cx="' + x(point.index) +
      '" cy="' + y(point.value) + '" r="4.5"><title>' +
      esc(point.fullLabel + ': ' + fmt(point.value) +
        (point.partial ? ' (partial history)' : '')) + '</title></circle>').join('') +
    labels.map(point => '<text class="finance-chart-x-label" x="' + x(point.index) +
      '" y="' + (height - 11) + '" text-anchor="middle">' +
      esc(point.label) + '</text>').join('') +
    '</svg></div>';
}
function bannerSalesTable(rows, maxBanner, status) {
  return '<div class="finance-table-scroll finance-banner-table-scroll"><table id="finance-banner-sales-table" class="finance-table finance-banner-table">' +
    '<colgroup><col class="banner-col-name"><col class="banner-col-status"><col class="banner-col-today"><col class="banner-col-total"></colgroup>' +
    '<thead><tr><th>Banner</th><th>Status</th><th>Today</th><th>Total sales</th></tr></thead><tbody>' +
    rows.map((row, index) => '<tr data-finance-banner-id="' + row.id + '"' +
      (index >= 10 ? ' class="finance-banner-extra"' + (bannerListExpanded ? '' : ' hidden') : '') +
      '><td><strong>' + esc(row.name) + '</strong><small>' +
      esc(row.kind) + (row.rerun ? ' · Rerun' : '') + ' · Banner #' + row.id +
      '</small><div class="finance-banner-bar">' +
      '<i data-motion-chart="finance:banner:' + row.id + '" data-motion-axis="width" style="width:' +
      Math.round(100 * row.revenue / maxBanner) + '%"></i></div></td>' +
      '<td><span class="finance-banner-status is-' + esc(row.status) + '">' +
      esc(status[row.status] || 'Unavailable') + '</span></td>' +
      '<td>' + fmt(row.today) + '</td><td class="finance-banner-total">' +
      fmt(row.revenue) + '</td></tr>').join('') + '</tbody></table></div>';
}
function financeBannerSalesSection(state) {
  const banners = financeBannerSales(state);
  const status = { active: 'Active', scheduled: 'Scheduled', ended: 'Ended',
    invalid: 'Unavailable', archived: 'Archived' };
  const maxBanner = Math.max(1, ...banners.rows.map(row => row.revenue));
  return '<section class="c workspace-panel finance-banner-sales" id="finance-banner-sales">' +
    '<div class="workspace-header"><div><h3>Sales by banner</h3>' +
    '</div>' +
    '<span class="research-status">' + banners.rows.length + ' banners tracked</span></div>' +
    '<div class="finance-live-kpis finance-banner-kpis"><div><small>All banners</small><strong>' +
    fmt(banners.total) + '</strong></div><div><small>Today</small><strong>' +
    fmt(banners.today) + '</strong></div></div>' +
    (banners.rows.length ? bannerSalesTable(banners.rows, maxBanner, status) +
      (banners.rows.length > 10 ? '<button type="button" class="finance-banner-list-toggle" ' +
        'data-collapsed-label="Show all ' + banners.rows.length + ' banners · ' + (banners.rows.length - 10) +
        ' more" aria-expanded="' + bannerListExpanded + '" aria-controls="finance-banner-sales-table" ' +
        'onclick="toggleFinanceBannerList()">' + (bannerListExpanded ? 'Show top 10 only' :
          'Show all ' + banners.rows.length + ' banners · ' + (banners.rows.length - 10) + ' more') +
        '</button>' : '') :
      '<p class="mu">No banners yet. Banner sales will appear here after players make paid pulls.</p>') +
    (banners.recordedSince != null ? '<p class="finance-chart-note">Tracked since day ' +
      (banners.recordedSince + 1) + '.</p>' : '') + '</section>';
}
// Both views close each sales day at the same time, including on release day.
function revenueReportBody(series, totalLabel) {
  const { period, latest, peak } = series;
  return '<div class="finance-live-kpis">' +
    '<div><small>' + (period === 'day' ? 'Latest completed day' : 'Latest ' + esc(period)) + '</small><strong>' +
    (latest?.value == null ? '—' : fmt(latest.value)) + '</strong></div>' +
    '<div><small>' + esc(totalLabel) + '</small><strong>' + fmt(series.total) + '</strong></div>' +
    '<div><small>Peak ' + esc(period) + '</small><strong>' + (peak ? fmt(peak.value) : '—') +
    '</strong></div></div>' +
    revenueLineChart(series);
}
function financeLiveReport(state) {
  const period = VIEWS.some(([id]) => state.ui?.financeRevenueView === id) ?
    state.ui.financeRevenueView : 'day';
  // Today's sales are booked when the game clock enters the day. The chart
  // reports only completed days so publication-day peaks never appear early.
  const series = financeRevenueSeries(state, period, { completedOnly: true });
  return '<section class="c workspace-panel finance-live-report" id="finance-live-report">' +
    '<div class="workspace-header"><div><h3>'+(state.otherGame ? 'Studio revenue trends' : 'Revenue trends')+'</h3>' +
    '</div>' +
    '<div class="finance-period-controls" role="group" aria-label="Revenue chart period">' +
    VIEWS.map(([id, name]) => '<button type="button" class="bt ' +
      (period === id ? 'on' : '') + '" aria-pressed="' + (period === id) +
      '" onclick="setFinanceRevenueView(\'' + id + '\')">' + name + '</button>').join('') +
    '</div></div>' +
    revenueReportBody(series, 'Visible-period revenue') +
    '<details class="finance-chart-note"><summary>Chart notes</summary><p>' +
    'Gross sales include banners and exclude interest, refunds and costs. Only completed in-game days are shown.' +
    (series.hasPartial ? ' Some older periods have partial data.' : '') +
    '</p></details></section>';
}
function financeDailyReport(state) {
  // The CEO chart follows the selected title. Finance and the end-of-week
  // report still use the consolidated ledger for both games.
  let source=state;
  if (state.gameId) {
    const revenueDays={};
    for (const row of state.finance.entries) {
      if (row.day>=state.d-28 && row.kind==='revenue' && (row.gameId??1)===state.gameId)
        revenueDays[row.day]=(revenueDays[row.day]||0)+row.amount;
    }
    source={...state,finance:{...state.finance,revenueDays}};
  }
  const series = financeRevenueSeries(source, 'day', { completedOnly: true });
  const days = series.points.filter(point => point.value != null).length;
  return '<article class="live-dashboard-chart ceo-live-daily-report" id="ceo-live-daily-report" data-live-trend="daily-revenue">' +
    '<div class="live-viz-chart-head"><div><h4>Live daily report</h4>' +
    (days ? '<small>Gross revenue · Last ' + days + ' completed day' + (days === 1 ? '' : 's') + '</small>' : '') +
    '</div></div>' + (days ? revenueReportBody(series, 'Total revenue') :
      '<p class="mu">Revenue will appear after the first recorded day ends.</p>') + '</article>';
}
export { VIEWS, financeBannerSales, financeBannerSalesSection, revenueLineChart,
  financeLiveReport, financeDailyReport, toggleFinanceBannerList };
