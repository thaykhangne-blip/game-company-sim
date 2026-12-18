// Read-only Live Operations visualizations. Draw exclusively from the existing
// weekly history, version analytics and operating pulse; no simulated backfill.
import { esc, $f, n } from './utils.js';
import { liveVersionAnalytics, playerMovementCounts } from './live-analytics.js';

const number = value => typeof value === 'number' && Number.isFinite(value) ? value : 0;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const percent = value => Math.round(number(value) * 10) / 10;
const count = value => n(Math.round(number(value)));
const cash = value => $f(Math.abs(number(value)));
const signedCash = value => (number(value) < 0 ? '−' : number(value) > 0 ? '+' : '') + cash(value);
const weeklyHistory = state => Array.isArray(state?.hist) ? state.hist.slice(-12) : [];
const moneyTone = value => value < 0 ? 'is-down' : value > 0 ? 'is-up' : '';

function weekChange(history, field) {
  if (history.length < 2) return null;
  const current = number(history.at(-1)?.[field]);
  const previous = number(history.at(-2)?.[field]);
  const change = current - previous;
  const text = previous > 0 ?
    (change > 0 ? '+' : '') + percent(change / previous * 100) + '%' :
    (change > 0 ? '+' : '') + (field === 'rev' ? cash(change) : count(change));
  return { change, text };
}
function miniLine(history, field) {
  if (history.length < 2) return '<span class="live-viz-no-history">Trend pending</span>';
  const values = history.map(row => Math.max(0, number(row?.[field])));
  const low = Math.min(...values), high = Math.max(...values);
  const range = Math.max(1, high - low);
  const points = values.map((value, index) =>
    (6 + index / (values.length - 1) * 138).toFixed(2) + ',' +
    (42 - (value - low) / range * 34).toFixed(2)).join(' ');
  return '<svg class="live-viz-sparkline" viewBox="0 0 150 50" aria-hidden="true">' +
    '<polyline points="' + points + '" fill="none" stroke="currentColor" stroke-width="3" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function heroTile(label, value, detail, history, field, tone, suffix = '') {
  const change = field ? weekChange(history, field) : null;
  return '<article class="live-viz-hero-tile live-viz-' + tone + '">' +
    '<span class="live-viz-tile-label">' + esc(label) + '</span>' +
    '<strong>' + esc(value) + '</strong>' +
    '<div class="live-viz-tile-trend">' +
      (field ? miniLine(history, field) : '<span class="live-viz-age-symbol" aria-hidden="true">◷</span>') +
      (change ? '<span class="live-viz-tile-annotation"><b class="' + moneyTone(change.change) +
        '">' + esc(change.text) + '</b><small> vs prior completed week</small></span>' : '') +
      '</div>' +
    '<small class="live-viz-tile-detail">' + esc(suffix || detail) + '</small></article>';
}
function liveOverviewMetrics(state, pressure) {
  const history = weeklyHistory(state);
  return '<div class="live-viz-hero-grid" aria-label="Live game key performance indicators">' +
    heroTile('Active players', count(state.mau), 'Current simulated audience', history, 'mau', 'audience') +
    heroTile('Satisfaction', Math.round(number(state.sat)) + '%',
      'Player happiness and retention', history, 'sat', 'satisfaction') +
    heroTile('Weekly sales', $f(number(state.lr)),
      'Last completed week · before costs', history, 'rev', 'revenue') +
    heroTile('Last substantial update', count(pressure.daysSinceSubstantial) + ' days',
      pressure.overdueDays > 0 ? 'New content is overdue' : 'Days since meaningful content',
      history, null, pressure.overdueDays > 0 ? 'stale' : 'fresh') +
    '</div>';
}

function liveTrendChart(state, field, label, format) {
  const history = weeklyHistory(state);
  const id = 'live-viz-' + field;
  if (!history.length) return '<article class="live-dashboard-chart live-viz-chart" data-live-trend="' +
    field + '"><h4>' + esc(label) + '</h4><div class="live-viz-chart-empty">' +
    'Weekly history will appear after the first completed week.</div></article>';
  const values = history.map(row => Math.max(0, number(row?.[field])));
  const maxVal = Math.max(...values);
  const low = field === 'rev' ? 0 : Math.max(0, Math.min(...values) -
    Math.max(1, (maxVal - Math.min(...values)) * .2));
  const high = field === 'sat' ? Math.min(100, Math.max(maxVal + 4, low + 8)) :
    Math.max(low + 1, maxVal * 1.12);
  const width = 600, left = 14, right = 14, top = 17, bottom = 205;
  const x = index => +(left + (history.length > 1 ? index / (history.length - 1) : .5) *
    (width - left - right)).toFixed(2);
  const y = value => +(bottom - (value - low) / (high - low) * (bottom - top)).toFixed(2);
  const plot = values.map((value, index) => (index ? 'L' : 'M') + x(index) + ',' + y(value)).join(' ');
  const area = plot + ' L' + x(values.length - 1) + ',' + bottom +
    ' L' + x(0) + ',' + bottom + ' Z';
  const firstWeek = Math.max(1, Math.floor(number(state?.d) / 7) - values.length + 1);
  const change = weekChange(history, field);
  const trend = change ? '<span class="live-viz-chart-delta ' + moneyTone(change.change) + '">' +
    esc(change.text) + ' vs previous week</span>' : '<span class="live-viz-chart-delta">' +
    'First tracked week</span>';
  const labels = [0, Math.floor((values.length - 1) / 2), values.length - 1]
    .filter((index, pos, all) => all.indexOf(index) === pos);
  return '<article class="live-dashboard-chart live-viz-chart" data-live-trend="' + field + '">' +
    '<div class="live-viz-chart-head"><div><h4>' + esc(label) + '</h4>' +
      '<small>Last ' + values.length + ' completed week' + (values.length === 1 ? '' : 's') +
      '</small></div><strong>' + esc(format(values.at(-1))) + '</strong></div>' +
    trend +
    '<svg class="live-viz-plot" viewBox="0 0 ' + width + ' 241" role="img" aria-label="' +
      esc(label + ' over ' + values.length + ' completed weeks') + '">' +
    '<defs><linearGradient id="' + id + '-fill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="currentColor" stop-opacity=".27"/>' +
      '<stop offset="100%" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
    [0, .5, 1].map(fraction => {
      const level = +(low + (high - low) * fraction).toFixed(2), py = y(level);
      return '<line class="live-viz-gridline" x1="' + left + '" x2="' + (width - right) +
        '" y1="' + py + '" y2="' + py + '"/>' +
        '<text class="live-viz-axis-value" x="' + left + '" y="' + (py - 4) + '">' +
        esc(format(level)) + '</text>';
    }).join('') +
    '<path class="live-viz-area" d="' + area + '" fill="url(#' + id + '-fill)"/>' +
    '<path class="live-viz-line" pathLength="1" d="' + plot + '" fill="none" ' +
      'stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>' +
    values.map((value, index) => '<circle class="live-viz-point' +
      (index === values.length - 1 ? ' is-latest' : '') +
      '" cx="' + x(index) + '" cy="' + y(value) + '" r="' +
      (index === values.length - 1 ? 5 : 3) + '"><title>' +
      'Week ' + (firstWeek + index) + ': ' + esc(format(value)) +
      '</title></circle>').join('') +
    labels.map(index => '<text class="live-viz-week-label" x="' + x(index) +
      '" y="232" text-anchor="' + (index === 0 ? 'start' : index === values.length - 1 ? 'end' : 'middle') +
      '">W' + (firstWeek + index) + '</text>').join('') + '</svg>' +
    '</article>';
}

function gauge(label, value, hint, key, tone = '') {
  const present = value !== null && Number.isFinite(value);
  const rounded = present ? clamp(Math.round(value), 0, 100) : null;
  const aria = present ? ' role="meter" aria-label="' + esc(label) +
    '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + rounded + '"' :
    ' role="img" aria-label="' + esc(label) + ': tracking not available"';
  return '<div class="live-viz-gauge-card" data-live-gauge="' + key + '">' +
    '<div class="live-viz-gauge-ring ' + tone + (present ? '' : ' is-pending') +
      '" style="--live-ring-value:' + (rounded ?? 0) + '%"' + aria + '>' +
      '<span><strong>' + (present ? rounded + '%' : '—') + '</strong></span></div>' +
    '<div><b>' + esc(label) + '</b><small>' + esc(hint) + '</small></div></div>';
}
function meter(label, value, maximum, hint, key, tone = '') {
  const bounded = clamp(number(value), 0, maximum);
  const level = maximum > 0 ? clamp(100 * bounded / maximum, 0, 100) : 0;
  return '<div class="live-viz-meter ' + tone + '" data-live-meter="' + key + '">' +
    '<div class="live-viz-meter-head"><b>' + esc(label) + '</b><strong>' +
      percent(value) + '%</strong></div>' +
    '<div class="live-viz-meter-track" role="meter" aria-label="' + esc(label) +
      '" aria-valuemin="0" aria-valuemax="' + maximum + '" aria-valuenow="' +
      percent(bounded) + '"><i data-motion-chart="live:overview:' + key +
      '" data-motion-axis="width" style="width:' + level.toFixed(2) + '%"></i></div>' +
    '<small>' + esc(hint) + '</small></div>';
}
function liveSustainabilityVisuals(state, lifecycle, fees) {
  const era = liveVersionAnalytics(state).at(-1);
  const survival = era?.days && era.retention !== null ? era.retention : null;
  return '<div class="live-viz-sustainability">' +
    '<div class="live-viz-gauges">' +
    gauge('Market reach', lifecycle.saturation * 100,
      'Share of estimated reachable players · ' + count(lifecycle.addressable) + ' potential',
      'reach') +
    gauge('Daily survival', survival,
      survival == null ? 'Awaiting tracked player-days' :
        'Share of at-risk players retained daily · v' + era.version,
      'survival', survival !== null && survival < 90 ? 'is-warning' : '') +
    '</div><div class="live-viz-meters">' +
    meter('Content fatigue', lifecycle.releaseFatigue * 100, 100,
      lifecycle.recentReleaseCycles + ' releases in the last 24 weeks', 'content-fatigue',
      lifecycle.releaseFatigue >= .18 ? 'is-warning' : '') +
    meter('Promotion fatigue', lifecycle.promotionFatigue * 100, 100,
      lifecycle.recentOffers + ' offers in the last 24 weeks', 'promotion-fatigue',
      lifecycle.promotionFatigue >= .14 ? 'is-warning' : '') +
    meter('Shop value', lifecycle.shopValueIndex * 100, 150,
      '100% = accessible standard pack value · bar scale to 150%', 'shop-value') +
    meter('Base spending', lifecycle.baseRevenueMultiplier * 100, 100,
      'Share of initial per-player demand', 'base-demand') +
    '</div></div>' +
    '<div class="live-viz-cost-strip">' +
      '<div><span>Weekly service cost</span><strong>' +
      esc($f(number(lifecycle.weeklyOperationsCost))) + '</strong><small>Before facilities</small></div>' +
      '<div><span>Distribution fees</span><strong>' +
      esc($f(number(fees))) + '</strong><small>This completed sales week</small></div>' +
      '<div><span>Current status</span><strong>' +
      esc(lifecycle.signal) + '</strong><small>Modeled operating pressure</small></div>' +
    '</div>';
}

function comparisonRow(label, amount, maximum, key, unit = 'money', negative = false) {
  const fraction = maximum > 0 ? clamp(100 * amount / maximum, 0, 100) : 0;
  return '<div class="live-viz-compare-row"><div><span>' + esc(label) +
    '</span><strong>' + esc(unit === 'money' ? cash(amount) : count(amount)) +
    '</strong></div><div class="live-viz-compare-track ' + (negative ? 'is-negative' : '') +
    '"><i data-motion-chart="live:overview:' + key + '" data-motion-axis="width" style="width:' +
    fraction.toFixed(2) + '%"></i></div></div>';
}
function livePulseVisuals(pulse) {
  const money = pulse.money;
  const players = pulse.players;
  const inflows = money ? Math.max(0, number(money.revenue + money.interest + money.refunds)) : 0;
  const outflows = money ? Math.max(0, number(money.expense)) : 0;
  const maxMoney = Math.max(1, inflows, outflows);
  const movement = playerMovementCounts(number(players?.gained), number(players?.returning), number(players?.lost));
  const maxPlayers = Math.max(1, movement.newPlayers, movement.returningPlayers, movement.lostPlayers);
  const hype = clamp(Math.round(number(pulse.marketing?.score)), 0, 100);
  const reserve = pulse.reserveWeeks;
  return '<div class="live-viz-pulse-grid">' +
    '<article class="live-viz-pulse-card" data-live-pulse="finance"><div class="live-viz-pulse-heading">' +
      '<div><h4>Cash flow</h4><small>Last ' + pulse.days + ' recorded days</small></div>' +
      '<strong class="' + (money ? moneyTone(money.profit) : '') + '">' +
        (money ? esc(signedCash(money.profit)) : '—') + '</strong></div>' +
    (money ?
      comparisonRow('Inflows', inflows, maxMoney, 'inflows') +
      comparisonRow('Operating costs', outflows, maxMoney, 'costs', 'money', true) +
      '<p class="live-viz-pulse-note">Net income includes recorded interest and refunds. ' +
        'Bars compare inflows against costs.</p>' :
      '<p class="live-viz-empty">Cash flow appears after seven days of recorded sales.</p>') +
    '</article>' +
    '<article class="live-viz-pulse-card" data-live-pulse="players"><div class="live-viz-pulse-heading">' +
      '<div><h4>Player movement</h4><small>' +
      (players ? 'Since version ' + esc(players.since) + ' · ' +
        (players.days ? players.days + (players.days===1?' day':' days') : 'Just released') :
        'Waiting for version tracking') + '</small></div>' +
      '<strong class="' + moneyTone(movement.net) + '">' +
      (players ? (movement.net > 0 ? '+' : '') + count(movement.net) : '—') + '</strong></div>' +
    (players ?
      comparisonRow('New', movement.newPlayers, maxPlayers, 'acquired', 'players') +
      (players.returning!==undefined ? comparisonRow('Returning', movement.returningPlayers, maxPlayers, 'returning', 'players') : '') +
      comparisonRow('Lost', movement.lostPlayers, maxPlayers, 'lost', 'players', true) :
      '<p class="live-viz-empty">New and lost players appear once their first live day is tracked.</p>') +
    '</article>' +
    '<article class="live-viz-pulse-card live-viz-short" data-live-pulse="hype">' +
      '<div class="live-viz-meter-head"><b>Public hype</b><strong>' + hype + ' / 100</strong></div>' +
      '<div class="live-viz-meter-track live-viz-hype-track" role="meter" aria-label="Public hype" ' +
      'aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + hype + '"><i ' +
      'data-motion-chart="live:overview:hype" data-motion-axis="width" style="width:' + hype + '%"></i></div>' +
      '<small>Decays without social posts and marketing campaigns.</small></article>' +
    '<article class="live-viz-pulse-card live-viz-short" data-live-pulse="reserve">' +
      '<div class="live-viz-meter-head"><b>Cash reserve</b><strong>' +
      (reserve == null ? '—' : esc(count(reserve) + ' weeks')) + '</strong></div>' +
      (reserve == null ? '<p class="live-viz-empty">Cost history not yet sufficient.</p>' :
      '<div class="live-viz-meter-track live-viz-reserve-track" role="meter" ' +
      'aria-label="Cash reserve against a 12 week reference" aria-valuemin="0" ' +
      'aria-valuemax="12" aria-valuenow="' + Math.min(12, reserve) + '"><i ' +
      'data-motion-chart="live:overview:reserve" data-motion-axis="width" style="width:' +
      (Math.min(12, reserve) / 12 * 100).toFixed(2) + '%"></i></div>') +
      '<small>Cost-only runway if sales stop · bar uses 12-week reference.</small></article></div>';
}
export { liveOverviewMetrics, liveTrendChart, liveSustainabilityVisuals, livePulseVisuals };
