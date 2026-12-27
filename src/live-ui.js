import { chooseFeatureArea } from './feature-area-ui.js';
import { orderFeature } from './feature-orders-ui.js';
import { isFeatureUpdate } from './feature-production.js';
import { aspectScore, plannedAspectFeatures } from './aspect-features.js';
import { updateSetupView } from './update-setup-ui.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { checkpointReady } from './release-scope.js';
import { postProduction, scopeLocked } from './production-phase.js';
import { aspectQualityLoss, releasePolish } from './update-timing.js';
import { projectCash, projectResearch } from './company-resources.js';
import { ringState, ringGroups, phaseLabels } from './release-workspace-ui.js';
import { configureDesignPlan } from './design-plan-ui.js';
import { pendingLiveDesign } from './pending-decision.js';
import { runtime } from './state.js';
import { esc, $f, n } from './utils.js';
import { uiIcon } from './ui-icons.js';
import { marketTrend } from './market-model.js';
import { currentGameVersion } from './releases.js';
import { previewReleaseVersion, pendingReleasePlan, canCommissionForRelease } from './release-planning.js';
import { activeBanners, bannerState } from './banners.js';
import { displayBannerName } from './banner-labels.js';
import { MAX_SCHEDULE_AHEAD, currentWeek, eventRows, eventSchedule } from './live-event-calendar.js';
import { schedulePage, scheduleWindow } from './schedule-calendar.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { updatesScreen, updatePipeline, releasedUpdatesScreen, featureCards, eventPresetCards } from './updates-ui.js';
import { livePlannerActions, livePlannerContext, releasePlannerScreen } from './release-planning-ui.js';
import { bannerScreen } from './banner-ui.js';
import { rerunDemandSignals } from './banner-demand.js';
import { qualityOverview } from './quality-ui.js';
import { marketingActivityScreen } from './marketing-activity-ui.js';
import { livePressure, SATISFACTION_GRACE_DAYS } from './live-pressure.js';
import { liveOperationsPressure } from './live-operations-balance.js';
import { operatingPulse } from './operating-pulse.js';
import { liveOverviewMetrics, liveTrendChart, liveSustainabilityVisuals, livePulseVisuals } from './live-overview-visuals.js';
import { weeklyPlatformFees } from './platform-fees.js';
import { liveProjectReadiness, liveAttentionTabs } from './live-project-readiness.js';
import { managerForRing } from './manager-release-commission.js';
import { eventCalendarScreen } from './live-events-ui.js';
import { livePromotionsScreen } from './live-promotions-ui.js';
import { bugFixingScreen } from './live-bugfixes-ui.js';
import { endgameScreen } from './live-endgame-ui.js';
import { selectDevelopmentTab, selectLiveTab } from './navigation.js';
import { executiveWorkspace } from './executive-directives-ui.js';
import { liveRosterScreen, rosterCtl, stageView } from './ui.js';
import { rosterCard } from './roster-production-ui.js';
import { improvementQuote } from './development.js';
import { ASP } from './config.js';
import { financeDailyReport } from './finance-live-report.js';

import { LIVE_TABS, projectWorkspaceNav, releaseTiming } from './project-workspace-nav.js';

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
  if (projectResearch(state) >= 20) signals.push({
    label: 'Research points are available', detail: 'Unlock new content options in R&D Lab → Research.',
    route: 'research', priority: 'info'
  });
  return signals;
}
// CEO Office keeps a rolling calendar of published live activity. Its initial
// window is the current week; the controls shift it one week at a time.
function liveOverviewCalendarPage(state) {
  const now = currentWeek(state);
  const page = schedulePage(state, 'ceo-live-calendar', null);
  const range = scheduleWindow(now, null, page.week);
  const lastWeek = range.startWeek + 7;
  return { ...range, page, now, lastWeek, hasNext: lastWeek < now + MAX_SCHEDULE_AHEAD };
}
function liveOverviewCalendar(state) {
  const { now, startWeek, lastWeek, hasPrevious, hasNext } = liveOverviewCalendarPage(state);
  const weekNumbers = Array.from({ length: 8 }, (_, index) => startWeek + index);
  const events = eventRows(state).flatMap(row => {
    if (row.plan.status !== 'published' || !row.update.done) return [];
    const start = eventSchedule(state,row.update.id).start;
    if (!Number.isSafeInteger(start) || start > lastWeek || start + row.duration <= startWeek) return [];
    return [{ name: row.update.name, start, end: start + row.duration,
      kind: row.category === 'flagship' ? 'Flagship event' : 'Event' }];
  });
  const banners = (state.bans || []).flatMap(banner => {
    const owner = (state.releasePlans || []).find(plan =>
      plan.id === (banner.releasePlanId || banner.planningPlanId));
    if (owner && owner.status !== 'published') return [];
    if (!['active','scheduled','ended'].includes(bannerState(state,banner))) return [];
    const end = banner.w == null ? Infinity : banner.s + banner.w;
    if (banner.s > lastWeek || end <= startWeek) return [];
    return [{ name: displayBannerName(state, banner), start: banner.s, end,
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
    '<p class="mu">Events and banners · Week ' + startWeek + '–' + lastWeek + '</p></div>' +
    '<div class="workspace-actions live-calendar-week-controls">' +
    '<button type="button" class="bt" onclick="moveLiveOverviewCalendar(-1)"' +
    (hasPrevious ? '' : ' disabled') + ' aria-label="Previous week">' + uiIcon('left') + 'Previous week</button>' +
    '<button type="button" class="bt" onclick="moveLiveOverviewCalendar(1)"' +
    (hasNext ? '' : ' disabled') + ' aria-label="Next week">Next week' + uiIcon('right') + '</button>' +
    '</div></div>' +
    '<div class="live-calendar-summary"><span><b>' + events.length +
    '</b> events in view</span><span><b>' + banners.length +
    '</b> banners in view</span></div>' +
    '<div class="live-calendar-scroll" tabindex="0" aria-label="Scroll to see eight weeks of live events and banners">' +
    '<div class="live-calendar-grid" role="list">' + weekNumbers.map(week =>
      '<div class="live-calendar-week' + (week === now ? ' is-current' : '') +
      '" role="listitem" data-live-calendar-week="' + week + '">' +
      '<div class="live-calendar-week-heading"><strong>Week ' + week + '</strong>' +
      (week === now ? '<small>Current</small>' : '') + '</div>' +
      chips(events,week,'events') + chips(banners,week,'banners') + '</div>').join('') +
    '</div></div>' +
    '</section>';
}
function moveLiveOverviewCalendar(offset) {
  if (offset !== -1 && offset !== 1) return false;
  const view = liveOverviewCalendarPage(runtime.S);
  if (offset < 0 && !view.hasPrevious || offset > 0 && !view.hasNext) return false;
  view.page.week = view.startWeek + offset;
  R();
  return true;
}

function operatingPulseScreen(state) {
  const pulse = operatingPulse(state);
  return '<section class="c live-operations-health" data-simulation-pulse="true">' +
    '<div class="workspace-header"><div><h3>Studio check-in</h3>' +
    '</div>' +
    '<span class="research-status">' +
      (pulse.days >= 7 ? pulse.days + ' recorded days' : 'Gathering data') +
    '</span></div>' +
    livePulseVisuals(pulse) +
    '<div class="live-priority-list">' +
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
    '<p class="mu">Version ' + esc(version) + '</p></div>' +
    '<div class="workspace-actions"><span class="live-status">● Live</span>' +
    (planned ? '<span class="mu">Update in planning: ' + esc(planned.name) + '</span>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'releases\')">Continue planned update</button>' : '') +
    '</div></div>' +
    liveOverviewMetrics(state, pressure) +
    '</section>' +
    '<section class="c live-viz-performance"><div class="workspace-header"><div><h3>Live performance</h3>' +
    '</div>' +
    '<button type="button" class="bt" onclick="selectTab(\'finance\')">Detailed finances</button></div>' +
    '<div class="live-dashboard-charts">' +
      liveTrendChart(state, 'mau', 'Active players', value => n(Math.round(value))) +
      liveTrendChart(state, 'rev', 'Weekly revenue', value => $f(value)) +
      liveTrendChart(state, 'sat', 'Player satisfaction', value => Math.round(value) + '%') +
      financeDailyReport(state) +
    '</div></section>' +
    '<section class="c live-operations-health" data-live-operations-health="true">' +
      '<div class="workspace-header"><div><h3>Live-service sustainability</h3>' +
      '</div>' +
      '</div>' +
      liveSustainabilityVisuals(state, lifecycle, weeklyPlatformFees(state)) +
      '<p class="mu">' + esc(lifecycle.advice) + '</p></section>' +
    operatingPulseScreen(state) +
    '<section class="c"><div class="workspace-header"><h3>Next actions</h3>' +
    '<span class="research-status">' + pressure.bugsReported + ' known bugs</span></div>' +
    (alerts.length ? '<div class="live-priority-list">' + alerts.map(alert =>
      '<div class="live-alert"><div><b>' + esc(alert.label) + '</b>' +
      '<p class="mu">' + esc(alert.detail) + '</p></div>' +
      '<button class="bt" onclick="' + (alert.route === 'research' ? "selectTab('research')" :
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
    '' +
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
    '<button class="bt" onclick="openLiveProject(\'commission\',0,\'patch\')">Develop a quality patch</button></div></section>' +
    qualityOverview();
}
function updatePhase(state,plan) {
  if (scopeLocked(plan)) return 2;
  return plan && isExecutiveAuthorized(state,plan) && checkpointReady(plan) ? 1 : 0;
}
function focusedProject(state) {
  const plans = (state.releasePlans || []).filter(plan => !['published', 'cancelled'].includes(plan.status));
  const plan = plans.find(plan => plan.id === state.ui?.activeReleasePlanId) || plans[0];
  return { plans, plan, phase:updatePhase(state, plan) };
}
function liveProjectDashboard(state,board=liveProjectReadiness(state),context=null,project=focusedProject(state)) {
  const { plans, plan, phase } = project;
  const version = plan ? previewReleaseVersion(state, plan.contentKeys || [], plan.updateKind, plan.versionBump) : null;
  if(!context && plans.length===1)context=livePlannerContext(state,plan,board);
  const rings = ringGroups(board.tiles,phase,tile => {
    const needsAction = !!(tile.pending || tile.scopeMissing?.length);
    const label=LIVE_TABS.find(([key])=>key===tile.id)?.[1] || tile.label;
    const locked=!!context && (tile.id==='qa' && !tile.count ||
      tile.id==='banners' && !context.ready.qaPassed);
    const status=locked && tile.id==='banners'?'After QA':tile.status;
    const mode=ringState(tile,context?.action,locked,tile.complete,tile.percent>0 ||
      board.groups[tile.id]?.some(job=>!job.pending && (job.percent>0 || tile.id!=='qa' || plan?.status==='qa')));
    const percent = Math.max(0, Math.min(100, tile.percent));
    const owner = plan ? managerForRing(state,tile.id) : null;
    return '<button type="button" class="readiness-circle-tile' +
      (needsAction ? ' has-pending' : tile.complete ? ' is-complete' : tile.optional ? ' is-optional' : '') +
      '" style="--readiness-progress:' + percent + '%" data-live-readiness="' + tile.id +
      '" data-ring-state="'+mode+'" data-readiness-percent="' + percent + '" '+(locked?'disabled ':'')+'onclick="' +
      (tile.id === 'qa' ? 'openLiveProject(\'qa\')' :
        tile.id==='banners' && context?.ready.bannerChoice===null ? "focusReleaseSection('schedule')" :
        'selectLiveTab(\'' + tile.id + '\')') +
      '" aria-label="' + esc(tile.label + ': ' + percent + '% ready. ' + status +
        (tile.scopeMissing?.length ? '; missing requirements: ' + tile.scopeMissing.map(rule =>
          rule.label + ' ' + rule.count + '/' + rule.minimum).join(', ') : '') +
        (locked?'':'. Open ' + label)) + '">' +
      '<span class="readiness-circle-ring" aria-hidden="true"><span class="readiness-circle-inner"><b>' +
      tile.count + '</b><small class="readiness-circle-pct">' + percent + '%</small></span></span>' +
      '<span class="readiness-circle-name">' + tile.icon + ' ' + esc(label) + '</span>' +
      '<span class="readiness-circle-status">' + esc(status) +
      (tile.scopeMissing?.length && tile.id!=='events' ? ' · Requirements missing' : '') + '</span>' +
      (owner?'<small class="readiness-circle-owner" data-ring-owner="' +
      esc(owner.department) + '">Assigned · ' + esc(owner.name) + '</small>':'') +
      (needsAction ? '<span class="readiness-circle-alert" aria-hidden="true">!</span>' : '') +
      '</button>';
  });
  return '<section class="c readiness-dashboard live-release-readiness" aria-label="Live production readiness">' +
    '<div class="workspace-header readiness-heading"><div><small class="live-next-eyebrow">' +
    (plan ? 'NEXT VERSION' : 'LIVE OPERATIONS') + '</small>' +
    '<h3>Production readiness' + (plan ? ' · v' + esc(version) : '') + '</h3>' +
    '</div>' + (plan?releaseTiming(state,plan):'') +
    (board.active || board.actions ? '<div class="readiness-overall"><strong>' + board.active +
    '</strong><small>active item' + (board.active === 1 ? '' : 's') + '</small>' +
    (board.actions ? '<small class="bad">' + board.actions + ' area' +
      (board.actions === 1 ? ' needs' : 's need') + ' action</small>' : '') +
    '</div>':'')+'</div>'+(plans.length===1?livePlannerActions(state,plan,board.featureQuote,context):'')+
    '<div class="readiness-circle-scroll" tabindex="0" role="region" ' +
    'aria-label="Production readiness categories">' +
    '<div class="readiness-circle-grid">' + rings + '</div></div>' +
    (context?updateSetupView(state,plan,context.ready):'')+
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
  const scheduling = postProduction(state);
  const drawer = scheduling ? '' : prelaunch ? (canCommission ?
    '<details class="dashboard-drawer live-new-projects dev-event-commission" data-detail-key="dev:new-events">' +
    '<summary>Commission content · Events</summary>' +
    '' +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    eventPresetCards() + '</details>' : '') :
    updatesScreen({ includePlans:false, compact:true, embedded:true, types:['event'], includeFeatures:false });
  return '<section class="c live-content-workspace" data-live-category="events"' +
    (prelaunch ? ' data-development-events="launch"' : '') + '>' +
    '<div class="workspace-header"><div><h3>Events</h3>' +
    '</div>' + (scheduling || prelaunch && !canCommission ? '' : '<button type="button" class="bt on" onclick="openLiveProject(\'commission\',0,\'event\')"' +
    (canCommission ? '' : ' disabled') + '>+ Commission event</button>') + '</div>' +
    eventCalendarScreen(state) +
    (entries.length ? '<div class="live-work-list">' +
      entries.map(entry => liveUpdateProgressCard(state,entry)).join('') +
      '</div>' : '') +
    drawer + '</section>';
}
function liveContentWorkspace(state, category) {
  if (category === 'events') return eventWorkspace(state);
  if (category === 'features')
    return '<section class="c live-content-workspace" data-live-category="features">'+featureCards()+'</section>';
  const active = liveProjectReadiness(state).groups.cosmetics;
  const published = (state.updates || []).filter(update => update.type === 'cosmetic' && update.done).reverse();
  const canCommission = canCommissionForRelease(state,'cosmetic');
  return '<section class="c live-content-workspace" data-live-category="cosmetics">' +
    '<div class="workspace-header"><h3>Cosmetics</h3>' + (!postProduction(state) ?
      '<button type="button" class="bt on" onclick="openLiveProject(\'commission\',0,\'cosmetic\')"' +
      (canCommission ? '' : ' disabled') + '>+ Commission cosmetic</button>' : '') + '</div>' +
    (active.length ? '<div class="live-work-list">' + active.map(entry => liveUpdateProgressCard(state, entry)).join('') +
      '</div>' : '<p class="mu">Nothing in production yet.</p>') +
    (!postProduction(state) ? updatesScreen({ includePlans: false, compact: true, embedded: true,
      types: ['cosmetic'], includeFeatures: false }) : '') +
    (published.length ? '<details class="workspace-panel live-cosmetics-history">' +
      '<summary>Released cosmetics (' + published.length + ')</summary>' +
      published.slice(0,6).map(update =>
        '<p class="mu">✓ ' + esc(update.name) + ' · ' + esc(update.completed || 'Released') + '</p>').join('') +
      (published.length > 6 ? '<p class="mu">+' + (published.length-6) +
        ' older items in the release history.</p>' : '') + '</details>' : '')+'</section>';
}

function liveImprovementsScreen(state) {
  const plan=pendingReleasePlan(state);
  const forecast=Number.isSafeInteger(plan?.createdWeek) && Number.isSafeInteger(plan.minimumReleaseWeek) ?
    releasePolish(state,plan) : null;
  const jobs = liveProjectReadiness(state).groups.improvements;
  return '<section class="c live-improvement-screen" data-live-category="improvements">' +
    '<div class="workspace-header"><div><h3>Improvements</h3>' +
    '<p class="mu">Launch features set starting quality. New features and improvements increase it on release. Higher polish reduces the loss afterward.</p>' +
    (forecast ? '<p data-quality-forecast>Forecast · '+forecast.score+'/100 polish · −'+
      aspectQualityLoss(forecast.score).toFixed(1)+' quality per area after release</p>' : '') +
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
      const additions=plannedAspectFeatures(state,plan,key);
      const base=Math.min(5,value+Number(!!plan?.contentKeys?.some(id=>id.startsWith('improvement:'+key+':'))));
      const gain=aspectScore(base,additions)-base;
      return '<section class="live-improvement-card" data-live-improvement="' + key + '">' +
        '<div class="workspace-header"><div><b>' + icon + ' ' + esc(name) + '</b>' +
        '<p class="mu">Current quality: ' + value.toFixed(2) + ' / 5</p>'+
        (additions.length?'<small class="ok">Packaged features · +'+gain.toFixed(2)+' before maintenance</small>':'')+'</div>' +
        (job ? '<span class="research-status">In production</span>' : quote && value < 5 && !scopeLocked(plan) ?
          '<button type="button" class="bt on" onclick="improve(\'' + key + '\')"' +
          (!canCommissionForRelease(state,'improvement') || projectCash(state) < quote.cost ? ' disabled' : '') + '>Develop · ' + $f(quote.cost) + '</button>' :
          '<small class="mu">'+(value<5?'Production closed':'Maximum quality')+'</small>') + '</div>' +
        '</section>';
    }).join('') + '</div></section>';
}

// Compatibility helper for the old card and progress actions. They now route to
// dedicated Live tabs, except QA which now lives inside Release Planner.
function showFeatureArea(area) {
  runtime.S.ui.featureArea=area;
}

function openLiveProject(action, id = 0, type = '') {
  if ((action==='commission' || action==='commission-roster') && postProduction(runtime.S)) return false;
  if(action==='pending'){
    const task=pendingLiveDesign(runtime.S);
    if(!task)return false;
    if (configureDesignPlan(task.key)) return true;
    const [kind,value]=task.key.split(':');
    if(kind==='i')return openLiveProject('aspect',0,value);
    return openLiveProject(kind==='r'?'roster':'update',Number(value));
  }
  const reduced = !!runtime.S?.settings?.reducedMotion;
  const jump = selector => {
    const node = document.querySelector?.(selector);
    if (!node) return false;
    const group=node.closest?.('[data-feature-group]');
    if(group?.hidden)chooseFeatureArea(group.dataset.featureGroup);
    // Commissions can sit inside a feature group and a tier panel.
    for(let panel=node.closest?.('details');panel;panel=panel.parentElement?.closest('details')){
      panel.open=true;
    }
    if ('open' in node) node.open = true;
    node.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    return true;
  };
  if (action === 'category') {
    const category = ({ updates: 'features', characters: 'roster', weapons: 'roster', bugfix: 'bugfix' })[type] || type;
    if (!['features', 'roster', 'improvements', 'cosmetics', 'events', 'endgame', 'banners', 'qa', 'releases', 'bugfix', 'promotions', 'marketing'].includes(category)) return false;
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
      if(runtime.S.ui.tab!=='dev' || runtime.S.ui.devTab!=='events') selectDevelopmentTab('events');
      const drawer = document.querySelector?.('details[data-detail-key="dev:new-events"]');
      if (drawer) drawer.open = true;
      return jump('.dev-event-commission') || !!drawer;
    }
    if (!['patch', 'event', 'chapter', 'feature', 'cosmetic'].includes(type)) return false;
    // Legacy shortcuts now jump to the catalog instead of reopening the
    // removed Quality patch / Story chapter commission drawer.
    if (['patch', 'chapter', 'feature'].includes(type)) {
      if(type!=='feature')showFeatureArea(type==='patch'?'tech':'story');
      selectLiveTab('features');
      const selector = type === 'patch' ? '[data-live-feature="quality-patch"]' :
        type === 'chapter' ? '[data-live-feature="story-chapter"]' : '.live-feature-catalog';
      return jump(selector) || true;
    }
    const destination=type === 'event' ? 'events' : 'cosmetics';
    if(runtime.S.ui.tab!=='live' || runtime.S.ui.liveTab!==destination) selectLiveTab(destination);
    const drawer = document.querySelector?.('details[data-detail-key="live:new-updates"]');
    if (drawer) drawer.open = true;
    return jump('[data-live-project-type="' + type + '"]') || !!drawer;
  }
  if (action === 'update') {
    if (!Number.isSafeInteger(id) || id <= 0) return false;
    const update = (runtime.S.updates || []).find(item => item.id === id);
    if (!update) return false;
    if(isFeatureUpdate(update.type))showFeatureArea(orderFeature(update).group);
    selectLiveTab(update.type === 'event' ? 'events' : update.type === 'cosmetic' ? 'cosmetics' : 'features');
    return jump('[data-live-project-detail="' + id + '"]');
  }
  return false;
}

function liveScreen() {
  const state = runtime.S, selected = LIVE_TABS.some(([id]) => id === state.ui?.liveTab) ?
    state.ui.liveTab : 'brief';
  const board = state.ph===3 ? liveProjectReadiness(state) : null;
  const attention = liveAttentionTabs(state,board);
  const rerunRequests = state.ph === 3 ? rerunDemandSignals(state).length : 0;
  const active = pendingReleasePlan(state);
  const project = focusedProject(state);
  const marker = state.ph === 3 ? ' data-production-project="update-' + esc(String(project.plan?.id ?? 'idle')) +
    '" data-production-phase="' + project.phase + '"' : '';
  const single=active && board?.readinessById.size===1;
  const context=selected==='releases' && single ? {...livePlannerContext(state,active,board),featureQuote:board.featureQuote}:null;
  const nav = projectWorkspaceNav('live', selected, attention, { rerunRequests,
    awaitingQA:single && !board.readinessById.get(active.id).qaPassed });
  const version = active ? previewReleaseVersion(state,active.contentKeys || [],
    active.updateKind,active.versionBump) : currentGameVersion(state);
  const header = '<header class="workspace-header"><div><h2>Update ' + esc(version) + '</h2>' +
    '</div>' +
    '<span class="workspace-phase"' + marker + '>' +
    (state.ph === 3 ? project.plan ? phaseLabels[project.phase] : 'Live' : 'Unlocks on launch') + '</span></header>';
  if (state.ph !== 3) return header + nav +
    '<section class="c empty-state"><h3>Live Operations opens at launch</h3>' +
    '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'overview\')">Open Release Planner</button></section>';
  const body = selected === 'brief' ? executiveWorkspace(state) :
    selected === 'releases' ? liveProjectDashboard(state,board,context,project) + releasePlannerScreen({dashboard:context}) :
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
    executiveWorkspace(state);
  return header + nav + '<div class="live-screen" id="live-' + selected + '">' +
    (scopeLocked(active) && ['features','improvements','cosmetics','bugfix','endgame'].includes(selected) ?
      '<p class="workspace-notice" data-post-production-scope="locked">Production locked · View only</p>' : '')+
    body + '</div>';
}

export { eventWorkspace, LIVE_TABS, liveAlerts, liveOverview, liveOverviewCalendar, moveLiveOverviewCalendar,
  playerHealth, liveProjectDashboard, openLiveProject, liveScreen };
