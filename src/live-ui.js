import { runtime } from './state.js';
import { esc, $f, n } from './utils.js';
import { marketTrend } from './market-model.js';
import { currentGameVersion } from './releases.js';
import { previewReleaseVersion, pendingReleasePlan, canCommissionForRelease } from './release-planning.js';
import { activeBanners, bannerState } from './banners.js';
import { currentWeek, eventRows, eventSchedule } from './live-event-calendar.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { updatesScreen, updatePipeline, releasedUpdatesScreen, featureCards, eventPresetCards } from './updates-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { bannerScreen } from './banner-ui.js';
import { rerunDemandSignals } from './banner-demand.js';
import { qualityOverview } from './quality-ui.js';
import { marketingActivityScreen } from './marketing-activity-ui.js';
import { livePressure, SATISFACTION_GRACE_DAYS } from './live-pressure.js';
import { liveOperationsPressure } from './live-operations-balance.js';
import { operatingPulse } from './operating-pulse.js';
import { weeklyPlatformFees } from './platform-fees.js';
import { liveProjectReadiness, liveAttentionTabs } from './live-project-readiness.js';
import { eventCalendarScreen } from './live-events-ui.js';
import { livePromotionsScreen } from './live-promotions-ui.js';
import { bugFixingScreen } from './live-bugfixes-ui.js';
import { endgameScreen } from './live-endgame-ui.js';
import { selectDevelopmentTab, selectLiveTab } from './navigation.js';
import { liveRosterScreen, rosterCtl, stageView } from './ui.js';
import { rosterCard } from './roster-production-ui.js';
import { improvementQuote } from './development.js';
import { ASP } from './config.js';

const LIVE_TABS = [['overview', 'Overview'], ['releases', 'Release Planner'], ['bugfix', 'Bug Fixing'],
  ['features', 'Features'], ['roster', 'Roster'], ['improvements', 'Improvements'],
  ['cosmetics', 'Cosmetics'], ['events', 'Events'], ['endgame', 'End-game'], ['promotions', 'Promotion'], ['marketing', 'Marketing'], ['banners', 'Banners']];

// Match Development's group labels and order while keeping Live-specific tabs.
const LIVE_NAV_GROUPS = [
  ['Overview', ['overview']],
  ['Production', ['bugfix', 'features', 'improvements', 'endgame']],
  ['Content', ['roster', 'cosmetics']],
  ['Engagement', ['events', 'banners', 'promotions', 'marketing']],
  ['Release', ['releases']]
];

const LIVE_WORKFLOW_STEPS = Object.freeze({
  releases: ['Create an update', 'Add work in Edit package', 'Finish QA and release'],
  features: ['Choose new features', 'Include in Edit package', 'Develop and test'],
  roster: ['Create characters or weapons', 'Include in Edit package', 'Develop and test'],
  improvements: ['Choose improvements', 'Include in Edit package', 'Develop and test'],
  cosmetics: ['Create cosmetics', 'Include in Edit package', 'Develop and test'],
  events: ['Create events', 'Include in Edit package', 'Schedule after QA'],
  endgame: ['Choose a challenge', 'Include in your update', 'Develop and test'],
  promotions: ['Choose offers', 'Add to your update', 'Launch with the release'],
  marketing: ['Choose a campaign', 'Start production', 'Build hype each day'],
  banners: ['Choose a banner lineup', 'Link to your update', 'Launch after QA']
});
// Keep each workflow inside its category card, directly below its header.
// The Bug Fixing tab owns its own guide and is deliberately excluded.
function placeLiveWorkflowGuide(tab, body) {
  const guide = liveWorkflowGuide(tab);
  if (!guide) return body;
  const header = body.indexOf('class="workspace-header"');
  if (header !== -1) {
    const start = body.lastIndexOf('<div', header);
    const tags = /<\/?div\b[^>]*>/g;
    tags.lastIndex = start;
    let depth = 0, match;
    while ((match = tags.exec(body))) {
      depth += match[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        return body.slice(0, tags.lastIndex) + guide + body.slice(tags.lastIndex);
      }
    }
  }
  // Some specialized tabs use a heading instead of a workspace-header.
  const heading = /<h[23]\b[^>]*>[^<]*<\/h[23]>/i.exec(body);
  if (heading) {
    const end = heading.index + heading[0].length;
    return body.slice(0, end) + guide + body.slice(end);
  }
  return guide + body;
}
function liveWorkflowGuide(tab) {
  const steps = LIVE_WORKFLOW_STEPS[tab];
  return steps ? '<div class="bug-fixing-flow live-subtab-flow" data-live-workflow="' + tab +
    '" aria-label="' + esc(tab) + ' workflow steps">' +
    steps.map((step,index) => '<span><b>' + (index + 1) + '</b>' + esc(step) + '</span>').join('') +
    '</div>' : '';
}

const finite = n => typeof n === 'number' && Number.isFinite(n) ? n : 0;
const metric = (label, value, help = '') => '<div class="live-metric"><span>' + esc(label) +
  '</span><strong>' + value + '</strong>' +
  (help ? '<small>' + esc(help) + '</small>' : '') + '</div>';
function liveAlerts(state) {
  const signals = [], pressure = livePressure(state);
  if (pressure.overdueDays > 0) signals.push({ label: 'No significant update for ' + pressure.daysSinceSubstantial + ' days',
    detail: 'Players lose interest without fresh content.', route: 'features', priority: 'attention' });
  if (pressure.bugsReported > 0) signals.push({ label: pressure.bugsReported + ' reported issues remain open',
    detail: 'Fix reported bugs and add them to your next update.', route: 'bugfix', priority: 'attention' });
  if (pressure.controversies.length) signals.push({ label: 'Unpopular character combinations on banners',
    detail: pressure.controversies.map(item => item.name + ': ' + item.reason).join('; '),
    route: 'banners', priority: 'attention' });
  if (pressure.rivalPressure > 2) signals.push({ label: 'Competing releases are pulling players away',
    detail: 'Check rival releases and plan your next update.', route: 'releases', priority: 'attention' });
  const plans = (state.releasePlans || []).filter(plan => ['draft', 'qa', 'scheduled', 'ready'].includes(plan.status));
  const blocked = Object.entries(state.jobs || {}).filter(([key, job]) => {
    if (!key.startsWith('u:') || !Array.isArray(job?.stages) || job.prog >= job.need) return false;
    let end = 0;
    for (const stage of job.stages) {
      end += stage.need;
      if (job.prog < end - 1e-8) return !stage.approved;
    }
    return false;
  }).length;
  if (state.sat < 50) signals.push({
    label: 'Player satisfaction is low', detail: 'Consider a quality patch or a gameplay improvement.',
    route: 'improvements', priority: 'attention'
  });
  if (blocked) signals.push({
    label: 'A project needs your decision', detail: blocked + ' projects need your approval.',
    route: 'features', priority: 'attention'
  });
  if (!plans.length) signals.push({
    label: 'No active release plan', detail: 'Create your next update in Release Planner.',
    route: 'releases', priority: 'info'
  });
  if ((state.research?.points || 0) >= 20) signals.push({
    label: 'Research points are available', detail: 'Unlock new content options in HR → Research.',
    route: 'research', priority: 'info'
  });
  return signals;
}
function historyChart(state, field, label, format) {
  const history = (state.hist || []).slice(-12);
  if (!history.length) return '<div class="live-dashboard-chart"><h4>' + esc(label) +
    '</h4><p class="mu">Your weekly trends will appear here.</p></div>';
  const values = history.map(row => Math.max(0, finite(row[field])));
  const maximum = Math.max(1, ...values);
  const bars = values.map((value, index) =>
    '<div class="live-chart-column"><div class="live-chart-bar">' +
    '<i data-motion-chart="live:' + field + ':week:' +
    (Math.floor(state.d / 7) - history.length + index + 1) +
    '" data-motion-axis="height" style="height:' + Math.max(2, Math.round(value / maximum * 100)) +
    '%" title="' + esc(format(value)) + '"></i></div><small>W' +
    (Math.max(1, Math.floor(state.d / 7) - history.length + index + 1)) + '</small></div>').join('');
  return '<div class="live-dashboard-chart"><h4>' + esc(label) + '</h4>' +
    '<div class="live-players-chart" role="img" aria-label="' + esc(label) +
    ' for the previous ' + history.length + ' weeks">' + bars + '</div></div>';
}

// The Overview is the live-service calendar, combining current/published
// activity across versions. The dedicated tabs remain scoped to the update
// currently being planned; unfinished future commissions never appear here.
function liveOverviewCalendar(state) {
  const now = currentWeek(state);
  const weekNumbers = Array.from({ length: 8 }, (_, index) => now + index);
  const events = eventRows(state).flatMap(row => {
    if (row.plan.status !== 'published' || !row.update.done) return [];
    const start = eventSchedule(state,row.update.id).start;
    if (!Number.isSafeInteger(start) || start + row.duration <= now) return [];
    return [{ name: row.update.name, start, end: start + row.duration,
      kind: row.category === 'flagship' ? 'Flagship event' : 'Event' }];
  });
  const banners = (state.bans || []).flatMap(banner => {
    const owner = (state.releasePlans || []).find(plan =>
      plan.id === (banner.releasePlanId || banner.planningPlanId));
    if (owner && owner.status !== 'published') return [];
    if (!['active','scheduled'].includes(bannerState(state,banner))) return [];
    return [{ name: banner.name || 'Banner #' + banner.id, start: banner.s,
      end: banner.w == null ? Infinity : banner.s + banner.w,
      kind: banner.kind === 'standard' ? 'Standard banner' : 'Banner' }];
  });
  const chips = (rows,week,type) => {
    const active = rows.filter(row => row.start <= week && week < row.end);
    return '<div class="live-calendar-lane" data-live-lane="' + type + '">' +
      '<small class="live-calendar-lane-label">' + (type === 'events' ? 'EVENTS' : 'BANNERS') +
      '</small>' + (active.length ? active.slice(0,3).map(row =>
        '<div class="live-calendar-chip live-calendar-chip-' + type +
        '" title="' + esc(row.name + ' · ' + row.kind) + '">' +
        '<b>' + esc(row.name) + '</b><small>' + esc(row.kind) +
        (row.start === week ? ' · Starts' : '') + '</small></div>').join('') +
        (active.length > 3 ? '<small class="mu">+' + (active.length - 3) +
        ' more</small>' : '') : '<small class="mu live-calendar-none">—</small>') +
      '</div>';
  };
  return '<section class="c live-overview-calendar" aria-label="Combined live events and banners calendar">' +
    '<div class="workspace-header"><div><h3>Live calendar</h3>' +
    '<p class="mu">Current and upcoming events and banners across published versions · ' +
    'Week ' + now + '–' + (now+7) + '</p></div>' +
    '<div class="workspace-actions"><button class="bt" onclick="selectLiveTab(\'events\')">' +
    'Plan Events</button><button class="bt" onclick="selectLiveTab(\'banners\')">' +
    'Plan Banners</button></div></div>' +
    '<div class="live-calendar-summary"><span><b>' + events.length +
    '</b> current/upcoming events</span><span><b>' + banners.length +
    '</b> current/upcoming banners</span></div>' +
    '<div class="live-calendar-scroll" tabindex="0" aria-label="Scroll to see eight weeks of live events and banners">' +
    '<div class="live-calendar-grid" role="list">' + weekNumbers.map(week =>
      '<div class="live-calendar-week' + (week === now ? ' is-current' : '') +
      '" role="listitem" data-live-calendar-week="' + week + '">' +
      '<div class="live-calendar-week-heading"><strong>Week ' + week + '</strong>' +
      (week === now ? '<small>Current</small>' : '') + '</div>' +
      chips(events,week,'events') + chips(banners,week,'banners') + '</div>').join('') +
    '</div></div>' +
    '<p class="mu live-calendar-footnote">Only released events and live or scheduled banners appear here. ' +
    'Use the Events or Banners tab to plan the current update.</p></section>';
}


function operatingPulseScreen(state) {
  const pulse = operatingPulse(state);
  const movement = pulse.players?.net;
  return '<section class="c live-operations-health" data-simulation-pulse="true">' +
    '<div class="workspace-header"><div><h3>Studio check-in</h3>' +
    '<p class="mu">Money, players and what needs attention.</p></div>' +
    '<span class="research-status">' +
      (pulse.days >= 7 ? pulse.days + ' recorded days' : 'Gathering data') +
    '</span></div>' +
    '<div class="live-stat-grid">' +
      metric('Net income', pulse.money ? $f(pulse.money.profit) : '—',
        'Income minus recorded costs; last ' + pulse.days + ' tracked days') +
      metric('Player movement', movement == null ? '—' :
        (movement > 0 ? '+' : '') + n(Math.round(movement)),
        pulse.players ? 'New minus lost since version ' + pulse.players.since : 'Available after live tracking') +
      metric('Public hype', Math.round(pulse.marketing.score) + '/100',
        'Fades without Social posts or campaigns') +
      metric('Cash reserve', pulse.reserveWeeks == null ? '—' : pulse.reserveWeeks + ' weeks',
        'How long cash covers recent costs if sales stop') +
    '</div><div class="live-priority-list">' +
      pulse.signals.map(signal => '<div class="live-alert" data-simulation-signal="' +
        esc(signal.area) + '"><div><b>' + esc(signal.title) + '</b><p class="mu">' +
        esc(signal.detail) + '</p></div>' +
        '<button type="button" class="bt" onclick="' +
          (signal.area === 'finance' ? "selectTab('finance')" :
            "selectLiveTab('" + signal.area + "')") + '">' +
          esc(signal.action) + '</button></div>').join('') +
    '</div></section>';
}

function liveOverview(state) {
  const version = currentGameVersion(state), pressure = livePressure(state),
    lifecycle = liveOperationsPressure(state);
  const planned = pendingReleasePlan(state);
  const alerts = liveAlerts(state).filter(alert => alert.priority === 'attention').slice(0, 3);
  return '<section class="c live-command-hero"><div class="workspace-header"><div>' +
    '<h3>Overview · ' + esc(state.g?.n || 'Your game') + '</h3>' +
    '<p class="mu">Version ' + esc(version) + ' · Players, revenue and feedback.</p></div>' +
    '<div class="workspace-actions"><span class="live-status">● Live</span>' +
    (planned ? '<span class="mu">Update in planning: ' + esc(planned.name) + '</span>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'releases\')">Continue planned update</button>' :
      '<button type="button" class="bt on" onclick="openNewLiveUpdate()">+ Create new update</button>') +
    '</div></div>' +
    '<div class="live-stat-grid">' +
    metric('Active players', n(state.mau), 'Current simulated audience') +
    metric('Satisfaction', Math.round(finite(state.sat)) + '%', 'Controls retention and spending') +
    metric('Weekly sales', $f(finite(state.lr)), 'Revenue before costs') +
    metric('Last substantial update', pressure.daysSinceSubstantial + ' days', pressure.overdueDays ? 'Fresh content is overdue' : 'Time since a meaningful release') +
    '</div></section>' +
    '<section class="c live-operations-health" data-live-operations-health="true">' +
      '<div class="workspace-header"><div><h3>Live-service sustainability</h3>' +
      '<p class="mu">Long-term revenue depends on retained players, release variety and manageable overhead.</p></div>' +
      '<span class="research-status">' + esc(lifecycle.signal) + '</span></div>' +
      '<div class="live-stat-grid">' +
        metric('Market reach',Math.round(lifecycle.saturation*100) + '%','Of estimated reachable audience') +
        metric('Content fatigue',Math.round(lifecycle.releaseFatigue*100) + '%',
          lifecycle.recentReleaseCycles + ' in the last 24 weeks · ' + lifecycle.releaseCycles + ' total') +
        metric('Shop value',Math.round(lifecycle.shopValueIndex*100) + '%','Compared with accessible standard pack value') +
        metric('Promotion fatigue',Math.round(lifecycle.promotionFatigue*100) + '%',
          lifecycle.recentOffers + ' offers in the last 24 weeks') +
        metric('Base spending',Math.round(lifecycle.baseRevenueMultiplier*100) + '%','Of initial per-player demand') +
        metric('Weekly service cost',$f(lifecycle.weeklyOperationsCost),'Support and maintenance, before facilities') +
        metric('Distribution fees',$f(weeklyPlatformFees(state)),'22% blended fee on recorded game sales this week') +
      '</div><p class="mu">' + esc(lifecycle.advice) + '</p></section>' +
    operatingPulseScreen(state) +
    liveOverviewCalendar(state) +
    '<section class="c"><div class="workspace-header"><div><h3>Live performance</h3>' +
    '<p class="mu">Your last 12 weeks.</p></div>' +
    '<button type="button" class="bt" onclick="selectTab(\'finance\')">Detailed finances</button></div>' +
    '<div class="live-dashboard-charts">' +
    historyChart(state, 'mau', 'Active players', value => Math.round(value).toLocaleString()) +
    historyChart(state, 'rev', 'Weekly revenue', value => $f(value)) +
    '</div></section>' +
    '<section class="c"><div class="workspace-header"><h3>Next actions</h3>' +
    '<span class="research-status">' + pressure.bugsReported + ' known bugs</span></div>' +
    (alerts.length ? '<div class="live-priority-list">' + alerts.map(alert =>
      '<div class="live-alert"><div><b>' + esc(alert.label) + '</b>' +
      '<p class="mu">' + esc(alert.detail) + '</p></div>' +
      '<button class="bt" onclick="' + (alert.route === 'research' ? "selectTrainingTab('research')" :
        "selectLiveTab('" + alert.route + "')") + '">Open</button></div>').join('') + '</div>' :
      '<p class="ok">All clear for now.</p>') +
    '<div class="workspace-actions">' +
    '<button class="bt on" onclick="selectLiveTab(\'releases\')">Open Release Planner</button>' +
    '<button class="bt" onclick="selectLiveTab(\'roster\')">Manage roster</button>' +
    '</div></section>';
}

function playerHealth(state) {
  const pressure = livePressure(state);
  const history = (state.hist || []).slice(-12);
  const ratings = (state.reviews || []).filter(review => Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5);
  const average = ratings.length ? (ratings.reduce((sum, review) => sum + review.rating, 0) / ratings.length).toFixed(1) : '—';
  const max = Math.max(1, ...history.map(row => finite(row.mau)));
  const complaints = Object.entries(state.cmp || {})
    .filter(([, total]) => Number.isFinite(total)).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return '<section class="c workspace-panel"><h3>Player health</h3>' +
    '<div class="live-stat-grid">' +
    metric('Active players', n(state.mau)) +
    metric('Satisfaction', Math.round(state.sat) + '%') +
    metric('Satisfaction trend', pressure.daysSinceUpdate <= SATISFACTION_GRACE_DAYS ? 'Stable' : 'Slow decay',
      pressure.daysSinceUpdate <= SATISFACTION_GRACE_DAYS ?
        'Protected for the first six weeks after each update' :
        'Gentle decline resumes until the next published update') +
    metric('App Store rating', average + ' / 5', ratings.length + ' saved simulated reviews') +
    metric('Community posts', String((state.posts || []).length)) +
    metric('Last meaningful update', pressure.daysSinceUpdate + ' days ago', 'Staleness starts after six weeks (42 days)') +
    metric('Unresolved bugs', String(pressure.bugsOpen), pressure.bugsReported + ' discovered by players') +
    metric('Rival pressure', pressure.rivalPressure.toFixed(1) + ' / 8', 'Recent competing releases and market taste') +
    metric('Character backlash', String(pressure.controversies.length), 'Unpopular featured kit combinations') +
    '</div>' +
    (pressure.controversies.length ? '<h4>Character controversies</h4>' +
      pressure.controversies.map(item => '<p class="mu"><b>' + esc(item.name) + '</b>: ' + esc(item.reason) + '</p>').join('') : '') +
    (pressure.bugsReported ? '<p class="mu">Unfixed bugs can hurt player satisfaction and sales.</p>' : '') +
    '<h4>Recent player population</h4>' +
    (history.length ? '<div class="live-players-chart" role="img" aria-label="Simulated player population in the last ' +
      history.length + ' saved weeks">' + history.map((row, index) =>
      '<div class="live-chart-column"><div class="live-chart-bar"><i data-motion-chart="health:players:week:' +
      (Math.floor(state.d / 7) - history.length + index + 1) +
      '" data-motion-axis="height" style="height:' +
      Math.round(finite(row.mau) / max * 100) + '%"></i></div><small>W' +
      (Math.floor(state.d / 7) - history.length + index + 1) + '</small></div>').join('') +
      '</div>' : '<p class="mu">Weekly audience history appears after enough time passes.</p>') +
    '<h4>Player complaints by area</h4>' +
    (complaints.length ? '<div class="live-complaint-list">' +
      complaints.map(([area, total]) => '<div class="finance-pair"><span>' +
        esc(area) + '</span><b>' + Math.round(total) + ' mentions</b></div>').join('') +
      '</div>' : '<p class="ok">No major complaints have been recorded.</p>') +
    '<div class="workspace-actions"><button class="bt" onclick="selectSocialTab(\'reviews\')">Read reviews</button>' +
    '<button class="bt" onclick="selectSocialTab(\'media\')">Open community timeline</button>' +
    '<button class="bt" onclick="selectLiveTab(\'features\')">Develop a quality patch</button></div></section>' +
    qualityOverview();
}
function liveProjectDashboard(state) {
  const plans = (state.releasePlans || []).filter(plan => !['published', 'cancelled'].includes(plan.status));
  const focused = plans.find(plan => plan.id === state.ui?.activeReleasePlanId);
  const plan = focused || plans[0];
  const board = liveProjectReadiness(state);
  const version = plan ? previewReleaseVersion(state, plan.contentKeys || [], plan.updateKind, plan.versionBump) : null;
  const rings = board.tiles.map(tile => {
    const needsAction = !!(tile.pending || tile.scopeMissing?.length);
    const percent = Math.max(0, Math.min(100, tile.percent));
    return '<button type="button" class="readiness-circle-tile' +
      (needsAction ? ' has-pending' : tile.complete ? ' is-complete' : tile.optional ? ' is-optional' : '') +
      '" style="--readiness-progress:' + percent + '%" data-live-readiness="' + tile.id +
      '" data-readiness-percent="' + percent + '" onclick="' +
      (tile.id === 'qa' ? 'openLiveProject(\'qa\')' : 'selectLiveTab(\'' + tile.id + '\')') +
      '" aria-label="' + esc(tile.label + ': ' + percent + '% ready. ' + tile.status +
        (tile.scopeMissing?.length ? '; missing requirements: ' + tile.scopeMissing.map(rule =>
          rule.label + ' ' + rule.count + '/' + rule.minimum).join(', ') : '') +
        '. Open ' + tile.label) + '">' +
      '<span class="readiness-circle-ring" aria-hidden="true"><span class="readiness-circle-inner"><b>' +
      tile.count + '</b><small class="readiness-circle-pct">' + percent + '%</small></span></span>' +
      '<span class="readiness-circle-name">' + tile.icon + ' ' + esc(tile.label) + '</span>' +
      '<span class="readiness-circle-status">' + esc(tile.status) +
      (tile.scopeMissing?.length ? ' · Requirements missing' : '') + '</span>' +
      (needsAction ? '<span class="readiness-circle-alert" aria-hidden="true">!</span>' : '') +
      '</button>';
  }).join('');
  return '<section class="c readiness-dashboard live-release-readiness" aria-label="Live production readiness">' +
    '<div class="workspace-header readiness-heading"><div><small class="live-next-eyebrow">' +
    (plan ? 'NEXT VERSION' : 'LIVE OPERATIONS') + '</small>' +
    '<h3>Production readiness' + (plan ? ' · v' + esc(version) : '') + '</h3>' +
    '<p class="mu">' + (plan ? '<b>' + esc(plan.name) + '</b> · ' +
      (plan.updateKind === 'major' ? 'Major update' : plan.updateKind === 'hotfix' ? 'Small hotfix' :
        'Update') + '. ' : '') +
    '' +
    'Select a circle to see what needs work.</p>' +
    '</div><div class="readiness-overall"><strong>' + board.active +
    '</strong><small>active item' + (board.active === 1 ? '' : 's') + '</small>' +
    (board.actions ? '<small class="bad">' + board.actions + ' area' +
      (board.actions === 1 ? '' : 's') + ' needs action</small>' : '') +
    '</div></div><div class="readiness-circle-grid">' + rings + '</div>' +
    (board.actions ? '<p class="bad readiness-design-note">! ' + board.actions +
      ' area' + (board.actions === 1 ? '' : 's') +
      ' need attention. Check the highlighted circles.</p>' : '') +
    '</section>';
}

function projectProgressRow(item) {
  const action = ['features','events','cosmetics'].includes(item.category) ? 'update' :
    item.category === 'roster' ? 'roster' : item.category === 'improvements' ? 'aspect' :
      item.type === 'banner' ? 'banner' : 'qa';
  const argument = action === 'aspect' ? "'" + item.area + "'" : "''";
  return '<button type="button" class="live-work-row" data-live-work-key="' + esc(item.key) +
    '" onclick="openLiveProject(\'' + action + '\',' + (item.id || 0) + ',' + argument +
    ')" aria-label="' + esc(item.name + ', ' + item.percent + '% complete. ' + item.status) + '">' +
    '<span class="live-work-row-head"><b>' + esc(item.name) +
    '</b><span>' + item.percent + '%</span></span><span class="live-work-bar" role="progressbar" ' +
    'aria-valuenow="' + item.percent + '" aria-valuemin="0" aria-valuemax="100">' +
    '<i style="width:' + item.percent + '%"></i></span>' +
    '<small class="' + (item.pending ? 'bad' : 'mu') + '">' + esc(item.status) + '</small></button>';
}

// Put the full production checklist next to its progress meter instead of
// forcing a jump to a second production panel at the bottom of the page.
function liveUpdateProgressCard(state, entry) {
  const update = (state.updates || []).find(item => item.id === entry.id);
  if (!update) return projectProgressRow(entry);
  const job = state.jobs?.['u:' + update.id];
  const stages = job?.stages || update.production?.stages;
  const pending = !!entry.pending;
  return '<details class="live-work-progress-card" data-live-work-key="' + esc(entry.key) +
    '" data-live-project-detail="' + update.id + '" data-detail-key="live:update:' + update.id +
    '"' + (pending ? ' open' : '') + '><summary class="live-work-progress-summary">' +
    '<span class="live-work-row-head"><b>' + esc(entry.name) + '</b><span>' + entry.percent + '%</span></span>' +
    '<span class="live-work-bar" role="progressbar" aria-valuenow="' + entry.percent +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + entry.percent + '%"></i></span>' +
    '<small class="' + (pending ? 'bad' : 'mu') + '">' + esc(entry.status) + '</small>' +
    '<span class="live-work-progress-hint">Choose the next step</span></summary>' +
    '<div class="live-work-progress-stages">' + (stages ? stageView(job || {
      ...update.production, prog: update.production.need, designGroup: 'update:' + update.type
    }, 'update:' + update.id) : '<p class="mu">Production stages are unavailable.</p>') +
    '</div></details>';
}

// Development → Events and Live Operations → Events share the same workspace.
// Before launch, an event belongs to the original game release, not a live
// update plan; its production and QA must still finish before it can run.
function eventWorkspace(state) {
  const prelaunch = state.ph !== 3;
  const items = (state.updates || []).filter(update => update.launchEvent === true);
  const launchEntries = items.map(update => {
    const job = state.jobs?.['u:' + update.id];
    const stage = job?.stages?.find((stage,index,stages) =>
      job.prog < stages.slice(0,index+1).reduce((sum,part) => sum + part.need,0) - 1e-8);
    const percent = update.done ? 100 : job?.need ? Math.min(100,Math.round(job.prog / job.need * 100)) : 0;
    return { id:update.id, key:'launch-event:' + update.id, name:update.name,
      percent, pending:!!stage && !stage.approved,
      status:update.done ? 'Ready for launch · QA passed' :
        stage && !stage.approved ? 'Needs stage approval' :
          percent === 100 ? 'Awaiting QA result' : 'In production' };
  });
  const active = pendingReleasePlan(state);
  const entries = prelaunch ? launchEntries :
    liveProjectReadiness(state).groups.events.filter(entry => {
      const update = state.updates?.find(candidate => candidate.id === entry.id);
      return !!active && !!update && !update.done &&
        (update.commissionPlanId === active.id ||
          active.contentKeys?.includes('u:' + update.id));
    });
  const canCommission = canCommissionForRelease(state,'event');
  const drawer = prelaunch ? (canCommission ?
    '<details class="dashboard-drawer live-new-projects dev-event-commission" data-detail-key="dev:new-events">' +
    '<summary>Commission content · Events</summary>' +
    '' +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    eventPresetCards() + '</details>' : '') :
    updatesScreen({ includePlans:false, compact:true, embedded:true, types:['event'], includeFeatures:false });
  return '<section class="c live-content-workspace" data-live-category="events"' +
    (prelaunch ? ' data-development-events="launch"' : '') + '>' +
    '<div class="workspace-header"><div><h3>Events</h3>' +
    '<p class="mu">' + (prelaunch ?
      state.ph === 2 ? 'Choose dates for your launch events.' :
      'Create events for launch.' :
      'Choose an event to create.') +
    '</p></div>' + (prelaunch && !canCommission ? '' : '<button type="button" class="bt on" onclick="openLiveProject(\'commission\',0,\'event\')"' +
    (canCommission ? '' : ' disabled') + '>+ Commission event</button>') + '</div>' +
    eventCalendarScreen(state) +
    (entries.length ? '<div class="live-work-list">' +
      entries.map(entry => liveUpdateProgressCard(state,entry)).join('') +
      '</div>' : '<p class="mu">' + (prelaunch ? 'No launch events commissioned yet.' :
        'No events in this update yet.') + '</p>') +
    drawer + '</section>';
}
function liveContentWorkspace(state, category) {
  if (category === 'events') return eventWorkspace(state);
  const isEvent = category === 'events', isCosmetic = category === 'cosmetics';
  const active = liveProjectReadiness(state).groups[category].filter(entry => entry.type !== 'banner');
  const title = isEvent ? 'Events' : isCosmetic ? 'Cosmetics' : 'New Features';
  const action = isEvent ? 'event' : isCosmetic ? 'cosmetic' : 'feature';
  const canCommission = canCommissionForRelease(state,action);
  return '<section class="c live-content-workspace" data-live-category="' + category + '">' +
    '<div class="workspace-header"><div><h3>' + title + '</h3><p class="mu">' +
    (isEvent ? 'Choose a ready-made event format. No stage configuration required.' :
      isCosmetic ? 'Create outfits, weapon skins and profile designs.' :
      'Create fixes, story chapters and new game features.') +
    '</p></div>' + (isCosmetic ?
      '<button type="button" class="bt on" onclick="openLiveProject(\'commission\',0,\'cosmetic\')"' +
      (canCommission ? '' : ' disabled') + '>+ Commission cosmetic</button>' : '') + '</div>' +
    (isEvent ? eventCalendarScreen(state) : '') +
    (active.length ? '<div class="live-work-list">' + active.map(entry => liveUpdateProgressCard(state, entry)).join('') +
      '</div>' : '<p class="mu">Nothing in production yet.</p>') +
    (!isCosmetic ? featureCards() : '') +
    (isCosmetic ? updatesScreen({ includePlans: false, compact: true, embedded: true,
      types: ['cosmetic'], includeFeatures: false }) : '') +
    (isCosmetic ? (() => {
      const published = (state.updates || []).filter(update =>
        update.type === 'cosmetic' && update.done).slice().reverse();
      return published.length ? '<details class="workspace-panel live-cosmetics-history">' +
        '<summary>Released cosmetics (' + published.length + ')</summary>' +
        published.slice(0,6).map(update =>
          '<p class="mu">✓ ' + esc(update.name) + ' · ' + esc(update.completed || 'Released') + '</p>').join('') +
        (published.length > 6 ? '<p class="mu">+' + (published.length-6) +
          ' older items in the release history.</p>' : '') + '</details>' : '';
    })() : '') + '</section>';
}

function liveImprovementsScreen(state) {
  const jobs = liveProjectReadiness(state).groups.improvements;
  return '<section class="c live-improvement-screen" data-live-category="improvements">' +
    '<div class="workspace-header"><div><h3>Improvements</h3>' +
    '<p class="mu">Improve your game with targeted upgrades.</p>' +
    '</div></div>' +
    (jobs.length ? '<div class="live-work-list">' + jobs.map(entry => {
      const job = state.jobs?.['i:' + entry.area];
      return '<details class="live-work-progress-card" data-live-work-key="' + esc(entry.key) +
        '" data-detail-key="live:improvement:' + esc(entry.area) + '"' + (entry.pending ? ' open' : '') +
        '><summary class="live-work-progress-summary"><span class="live-work-row-head"><b>' +
        esc(entry.name) + '</b><span>' + entry.percent + '%</span></span><span class="live-work-bar" ' +
        'role="progressbar" aria-valuenow="' + entry.percent + '" aria-valuemin="0" aria-valuemax="100">' +
        '<i style="width:' + entry.percent + '%"></i></span><small class="' + (entry.pending ? 'bad' : 'mu') +
        '">' + esc(entry.status) + '</small><span class="live-work-progress-hint">Choose the next step</span>' +
        '</summary><div class="live-work-progress-stages">' + (job ? stageView(job, 'improve:' + entry.area) : '') +
        '</div></details>';
    }).join('') + '</div>' : '') +
    '<div class="live-improvement-list">' + ASP.map(([key, name, icon]) => {
      const job = state.jobs?.['i:' + key], quote = improvementQuote(state, key);
      const quality = state.q?.[key];
      const value = Number.isFinite(quality) ? quality : 0;
      return '<section class="live-improvement-card" data-live-improvement="' + key + '">' +
        '<div class="workspace-header"><div><b>' + icon + ' ' + esc(name) + '</b>' +
        '<p class="mu">Current quality: ' + value.toFixed(1) + ' / 5</p></div>' +
        (job ? '<span class="research-status">In production</span>' : quote && value < 5 ?
          '<button type="button" class="bt on" onclick="improve(\'' + key + '\')"' +
          (!canCommissionForRelease(state,'improvement') || state.cash < quote.cost ? ' disabled' : '') + '>Develop · ' + $f(quote.cost) + '</button>' :
          '<small class="ok">Maximum quality</small>') + '</div>' +
        (job ? '<p class="mu">Choose steps in the progress card above.</p>' : '') + '</section>';
    }).join('') + '</div></section>';
}

// Compatibility helper for the old card and progress actions. They now route to
// dedicated Live tabs, except QA which now lives inside Release Planner.
function openLiveProject(action, id = 0, type = '') {
  const reduced = !!runtime.S?.settings?.reducedMotion;
  const jump = selector => {
    const node = document.querySelector?.(selector);
    if (!node) return false;
    if ('open' in node) node.open = true;
    node.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    return true;
  };
  if (action === 'category') {
    const category = ({ updates: 'features', characters: 'roster', weapons: 'roster', bugfix: 'bugfix' })[type] || type;
    if (!['features', 'roster', 'improvements', 'cosmetics', 'events', 'endgame', 'banners', 'qa', 'releases', 'bugfix', 'marketing'].includes(category)) return false;
    if (category === 'qa') return openLiveProject('qa');
    selectLiveTab(category);
    return true;
  }
  if (action === 'qa') {
    selectLiveTab('releases');
    return jump('[data-release-plan-qa]') || true;
  }
  if (action === 'banner') { selectLiveTab('banners'); return true; }
  if (action === 'aspect') {
    if (!ASP.some(([key]) => key === type)) return false;
    selectLiveTab('improvements');
    return jump('[data-live-improvement="' + type + '"]');
  }
  if (action === 'roster' || action === 'commission-roster') {
    selectLiveTab('roster');
    if (action === 'roster') return jump('[data-live-roster-id="' + id + '"]');
    return jump('.roster-commission-list');
  }
  if (action === 'commission') {
    if (runtime.S.ph !== 3 && type === 'event') {
      selectDevelopmentTab('events');
      const drawer = document.querySelector?.('details[data-detail-key="dev:new-events"]');
      if (drawer) drawer.open = true;
      return jump('.dev-event-commission') || !!drawer;
    }
    if (!['patch', 'event', 'chapter', 'feature', 'cosmetic'].includes(type)) return false;
    // Legacy shortcuts now jump to the catalog instead of reopening the
    // removed Quality patch / Story chapter commission drawer.
    if (['patch', 'chapter', 'feature'].includes(type)) {
      selectLiveTab('features');
      const selector = type === 'patch' ? '[data-live-feature="quality-patch"]' :
        type === 'chapter' ? '[data-live-feature="story-chapter"]' : '.live-feature-catalog';
      return jump(selector) || true;
    }
    selectLiveTab(type === 'event' ? 'events' : 'cosmetics');
    const drawer = document.querySelector?.('details[data-detail-key="live:new-updates"]');
    if (drawer) drawer.open = true;
    return jump('[data-live-project-type="' + type + '"]') || !!drawer;
  }
  if (action === 'update') {
    if (!Number.isSafeInteger(id) || id <= 0) return false;
    const update = (runtime.S.updates || []).find(item => item.id === id);
    if (!update) return false;
    selectLiveTab(update.type === 'event' ? 'events' : update.type === 'cosmetic' ? 'cosmetics' : 'features');
    return jump('[data-live-project-detail="' + id + '"]');
  }
  return false;
}

function liveScreen() {
  const state = runtime.S, selected = LIVE_TABS.some(([id]) => id === state.ui?.liveTab) ?
    state.ui.liveTab : 'overview';
  const attention = liveAttentionTabs(state);
  const rerunRequests = state.ph === 3 ? rerunDemandSignals(state).length : 0;
  const links = new Map(LIVE_TABS.map(([id, name]) => {
    const reasons = attention[id] || [], reason = reasons.join(' · ');
    return [id, { name, reasons,
      button: '<button type="button" class="bt subnav-button ' +
        (selected === id ? 'on' : '') + '" ' + (selected === id ? 'aria-current="page" ' : '') +
        (reason ? 'aria-label="' + esc(name + ': ' + reason) + '" title="' + esc(reason) + '" ' : '') +
        'onclick="selectLiveTab(' + String.fromCharCode(39) + id + String.fromCharCode(39) + ')">' + esc(name) +
        (reasons.length ? '<span class="pending-design-mark" aria-hidden="true">!</span>' : '') +
        (id === 'banners' && rerunRequests ?
          '<span class="banner-demand-nav" title="Players are asking for reruns" aria-label="Rerun requests">💬</span>' : '') +
        '</button>' }];
  }));
  const nav = '<nav class="subnav grouped-subnav" aria-label="Live operations sections">' +
    LIVE_NAV_GROUPS.map(([name, ids]) => {
      // Keep Overview as the direct entry. Release is a consistent group menu
      // in both Development and Live Operations, even with one Live destination.
      if (ids.length === 1 && ids[0] === 'overview') return links.get(ids[0]).button;
      const active = ids.includes(selected);
      const warnings = ids.filter(id => links.get(id)?.reasons.length);
      const current = active ? links.get(selected)?.name : '';
      return '<details class="subnav-dropdown" name="workspace-nav-menu">' +
        '<summary class="bt subnav-button' + (active ? ' on' : '') + '" ' +
        'aria-label="' + esc(name + (current ? ', ' + current : '') +
          (warnings.length ? ', ' + warnings.length + ' areas need attention' : '')) + '">' +
        esc(name) + (current ? '<small> · ' + esc(current) + '</small>' : '') +
        (warnings.length ? '<span class="pending-design-mark" aria-hidden="true">!</span>' : '') +
        '<svg class="subnav-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" ' +
        'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary>' +
        '<div class="subnav-dropdown-menu" role="group" aria-label="' + esc(name) + ' sections">' +
        ids.map(id => links.get(id).button).join('') + '</div></details>';
    }).join('') + '</nav>';
  const header = '<header class="workspace-header"><div><h2>🎮 Live Operations</h2>' +
    '' + '</div>' +
    '<span class="workspace-phase">' + (state.ph === 3 ? 'Live' : 'Unlocks on launch') + '</span></header>';
  if (state.ph !== 3) return header + nav +
    '<section class="c empty-state"><h3>Live operations begins after launch</h3>' +
    '<p>Launch your game to unlock Live Operations.</p>' +
    '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'overview\')">Go to launch readiness</button></section>';
  const body = selected === 'releases' ? liveProjectDashboard(state) + releasePlannerScreen() :
    selected === 'bugfix' ? bugFixingScreen(state) :
    selected === 'features' ? liveContentWorkspace(state, 'features') :
    selected === 'roster' ? liveRosterScreen() :
    selected === 'improvements' ? liveImprovementsScreen(state) :
    selected === 'events' ? liveContentWorkspace(state, 'events') :
    selected === 'endgame' ? endgameScreen(state) :
    selected === 'promotions' ? livePromotionsScreen(state) :
     selected === 'marketing' ? marketingActivityScreen(state) :
    selected === 'cosmetics' ? liveContentWorkspace(state, 'cosmetics') :
    selected === 'banners' ? bannerScreen() :
    liveOverview(state);
  return header + nav + '<div class="live-screen" id="live-' + selected + '">' +
    (['bugfix', 'banners'].includes(selected) ? body : placeLiveWorkflowGuide(selected, body)) + '</div>';
}

export { eventWorkspace, LIVE_TABS, liveAlerts, liveOverview, playerHealth, liveProjectDashboard, openLiveProject, liveScreen };
