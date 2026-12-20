import { modal } from './ui.js';
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { PERIODS, reportGames } from './sales-reports.js';
import { YEAR_DAYS, MONTH_DAYS } from './finance-model.js';

const periodName = kind => PERIODS.find(period => period.kind === kind)?.heading || 'Sales report';
function reportTitle(report) {
  const completed = report.endDay - 1;
  const year = Math.floor(completed / YEAR_DAYS) + 1;
  const month = Math.floor(completed % YEAR_DAYS / MONTH_DAYS) + 1;
  const week = Math.floor(completed / 7) + 1;
  return report.kind === 'week' ? 'Week ' + week + ' · Year ' + year :
    report.kind === 'month' ? 'Month ' + month + ' · Year ' + year : 'Year ' + year;
}
function gameBreakdown(games, total) {
  if (!games.length) return '';
  return '<ul class="sales-by-game" aria-label="Sales by game">' + games.map(game => {
    const share = total ? (100 * game.total / total).toFixed(1) + '%' : '—';
    return '<li data-sales-game="' + game.id + '"><span>' + esc(game.name) + '</span>' +
      (game.live === false ? '<small class="sales-prelaunch">In development</small>' :
        '<strong>' + $f(game.total) + '</strong><small>' + share + '</small>') + '</li>';
  }).join('') + '</ul>';
}

const axisAmount = new Intl.NumberFormat('en-US', {
  style:'currency', currency:'USD', notation:'compact', maximumFractionDigits:1
});
function salesReportChart(report, games = []) {
  const rows = report.points;
  const max = Math.max(1, ...rows.map(row => row.value));
  const left = 92, width = 660, inner = width - left - 10;
  const top = 18, height = 158, bottom = top + height;
  const step = inner / rows.length;
  const barWidth = Math.min(48, step * .6);
  const chart = rows.map((row, index) => {
    const size = row.value ? Math.max(3, row.value / max * height) : 0;
    const x = left + index * step + (step - barWidth) / 2;
    const color = row.partial ? ' is-partial' : '';
    let y = bottom;
    const rect = (height, game) => {
      y -= height;
      return '<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) +
        '" width="' + barWidth.toFixed(2) + '" height="' + height.toFixed(2) + '"' +
        (game ? ' data-sales-game="' + game.id + '"' : ' rx="5"') + '/>';
    };
    const bars = games.length ? games.map(game => game.points[index] && row.value ?
      rect(size * game.points[index] / row.value, game) : '').join('') : rect(size);
    const detail = games.filter(game => game.live !== false)
      .map(game => '\n' + game.name + ' · ' + $f(game.points[index])).join('');
    return '<g class="sales-report-bar' + color + '"><title>' +
      esc(row.label + ' · ' + $f(row.value) + (row.partial ? ' (partial sales history)' : '') + detail) +
      '</title>' + bars + '<text x="' + (x + barWidth / 2).toFixed(2) +
      '" y="' + (bottom + 26) + '" text-anchor="middle"><tspan class="report-full-label">' +
      esc(row.label) + '</tspan><tspan class="report-short-label">' + (index+1) + '</tspan></text></g>';
  }).join('');
  return '<div class="sales-report-chart-scroll"><svg class="sales-report-chart" ' +
    'viewBox="0 0 660 218" role="img" aria-label="' +
    esc(periodName(report.kind) + ', recorded sales from ' + report.points.length + ' intervals') +
    '"><title>' + esc('Sales by ' + (report.kind === 'week' ? 'day' :
      report.kind === 'month' ? 'week' : 'month')) + '</title>' +
    [0, .5, 1].map(fraction => {
      const y = bottom - fraction * height;
      return '<line class="sales-report-grid" x1="' + left + '" y1="' + y +
        '" x2="653" y2="' + y + '"/><text class="sales-report-axis" x="84" y="' +
        (y + 4) + '" text-anchor="end">' + esc(axisAmount.format(max * fraction)) + '</text>';
    }).join('') + chart + '</svg></div>';
}
function salesReportMarkup(report, remaining = 1, state = runtime.S) {
  if (!report || !PERIODS.some(period => period.kind === report.kind)) return '';
  const games = reportGames(state, report);
  const previous = report.previousTotal;
  const difference = previous === null ? 'First recorded ' + report.kind :
    report.total === previous ? 'No change' :
      (report.total > previous ? '▲\uFE0E ' : '▼\uFE0E ') +
      $f(Math.abs(report.total - previous)) + ' vs. previous ' + report.kind;
  const hasChange = previous !== null && report.total !== previous;
  const comparisonClass = hasChange ? (report.total > previous ? ' is-up' : ' is-down') : '';
  // Use relative change, not absolute dollars: a 50% swing should have
  // stronger color than a 1% swing even for very different game sizes.
  const changeRate = previous > 0 ? Math.abs(report.total - previous) / previous : 1;
  const intensity = Math.round(40 + 60 * Math.min(changeRate, 1));
  const comparisonStyle = hasChange ? ' style="--sales-change-intensity:' + intensity + '%"' : '';
  return '<section class="sales-report-screen" data-sales-period="' + esc(report.kind) +
    '" data-sales-end-day="' + report.endDay + '">' +
    '<div class="sales-report-hero"><span class="sales-report-kicker">' +
    esc(reportTitle(report)) + '</span><h3>' + esc(periodName(report.kind)) + '</h3></div>' +
    '<div class="sales-report-metrics">' +
    '<div><small>' + (games.length ? 'Studio sales' : 'Gross game sales') + '</small><strong>' + $f(report.total) + '</strong></div>' +
    '<div><small>Average per day</small><strong>' + $f(report.averageDay) + '</strong></div>' +
    '<div><small>Change</small><strong class="sales-report-comparison' + comparisonClass + '"' +
    comparisonStyle + '>' + esc(difference) + '</strong></div>' +
    '</div><div class="sales-report-chart-wrap"><div class="sales-report-chart-title">' +
    '<b>' + (games.length ? 'Sales by game' : 'Sales performance') + '</b><small>' +
    (report.kind === 'week' ? 'Daily' : report.kind === 'month' ? 'Weekly' : 'Monthly') +
    ' revenue</small></div>' + gameBreakdown(games, report.total) + salesReportChart(report, games) + '</div>' +
    '<p class="sales-report-note">Includes base game sales and paid gacha purchases.' +
    (games.some(game => game.id === 0) ? ' Some older revenue has no game breakdown.' : '') +
    (report.partial ? ' Some older daily records are unavailable. Totals show only tracked sales.' : '') +
    '</p>' + (remaining > 1 ?
      '<p class="sales-report-remaining">' + (remaining - 1) +
      ' more completed-period report' + (remaining === 2 ? '' : 's') +
      ' to review after this one.</p>' : '') + '</section>';
}
function showSalesReport(state, acknowledge) {
  if (runtime.S !== state || runtime.modalOpen ||
      !state?.salesReports?.pending?.length || typeof acknowledge !== 'function') return false;
  const report = state.salesReports.pending[0];
  modal(state.otherGame ? '📊 Studio sales report' : '📊 Sales report', salesReportMarkup(report, state.salesReports.pending.length, state),
    [['OK', acknowledge]], 'sales-report-dialog');
  return true;
}
export { reportTitle, salesReportChart, salesReportMarkup, showSalesReport };
