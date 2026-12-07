import { runtime } from './state.js';
import { esc, $f, n } from './utils.js';
import { marketTrend } from './market-model.js';
import { currentGameVersion } from './releases.js';
import { previewReleaseVersion, releaseReadiness } from './release-planning.js';
import { activeBanners } from './banners.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { updatesScreen, updatePipeline, releasedUpdatesScreen } from './updates-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { bannerScreen } from './banner-ui.js';
import { qualityOverview } from './quality-ui.js';
import { marketingScreen } from './marketing-ui.js';
import { stageQualityFeedback } from './quality-ui.js';
import { livePressure } from './live-pressure.js';
import { liveProjectReadiness } from './live-project-readiness.js';
import { selectDevelopmentTab, selectLiveTab } from './navigation.js';
import { liveRosterScreen, rosterCtl, stageView } from './ui.js';
import { rosterCard } from './roster-production-ui.js';
import { improvementQuote } from './development.js';
import { ASP } from './config.js';

const LIVE_TABS = [['overview', 'Overview'], ['releases', 'Release Planner'],
  ['features', 'Features'], ['roster', 'Roster'], ['improvements', 'Improvements'],
  ['events', 'Events'], ['qa', 'Release QA']];
const finite = n => typeof n === 'number' && Number.isFinite(n) ? n : 0;
const metric = (label, value, help = '') => '<div class="live-metric"><span>' + esc(label) +
  '</span><strong>' + value + '</strong>' +
  (help ? '<small>' + esc(help) + '</small>' : '') + '</div>';
function liveAlerts(state) {
  const signals = [], pressure = livePressure(state);
  if (pressure.overdueDays > 0) signals.push({ label: 'Content drought: ' + pressure.daysSinceUpdate + ' days since update',
    detail: 'Player satisfaction and spending decline without meaningful releases.', route: 'features', priority: 'attention' });
  if (pressure.bugsReported > 0) signals.push({ label: pressure.bugsReported + ' reported issues remain open',
    detail: 'Neglected bugs compound dissatisfaction. Publish a quality patch to repair the backlog.', route: 'projects', priority: 'attention' });
  if (pressure.controversies.length) signals.push({ label: 'Unpopular character combinations on banners',
    detail: pressure.controversies.map(item => item.name + ': ' + item.reason).join('; '),
    route: 'events', priority: 'attention' });
  if (pressure.rivalPressure > 2) signals.push({ label: 'Competing releases are pulling players away',
    detail: 'Monitor the rival calendar and prepare stronger updates.', route: 'projects', priority: 'attention' });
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
    route: 'projects', priority: 'attention'
  });
  if (blocked) signals.push({
    label: 'Development needs a design choice', detail: blocked + ' project(s) have work waiting for approval.',
    route: 'projects', priority: 'attention'
  });
  if (!plans.length) signals.push({
    label: 'No active release plan', detail: 'Start a project, then group completed content into a release.',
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
    '</h4><p class="mu">Weekly history will appear after simulation advances.</p></div>';
  const values = history.map(row => Math.max(0, finite(row[field])));
  const maximum = Math.max(1, ...values);
  const bars = values.map((value, index) =>
    '<div class="live-chart-column"><div class="live-chart-bar">' +
    '<i style="height:' + Math.max(2, Math.round(value / maximum * 100)) +
    '%" title="' + esc(format(value)) + '"></i></div><small>W' +
    (Math.max(1, Math.floor(state.d / 7) - history.length + index + 1)) + '</small></div>').join('');
  return '<div class="live-dashboard-chart"><h4>' + esc(label) + '</h4>' +
    '<div class="live-players-chart" role="img" aria-label="' + esc(label) +
    ' for the previous ' + history.length + ' weeks">' + bars + '</div></div>';
}

function liveOverview(state) {
  const version = currentGameVersion(state), pressure = livePressure(state);
  const alerts = liveAlerts(state).filter(alert => alert.priority === 'attention').slice(0, 3);
  return '<section class="c live-command-hero"><div class="workspace-header"><div>' +
    '<h3>Overview · ' + esc(state.g?.n || 'Your game') + '</h3>' +
    '<p class="mu">Live game v' + esc(version) + ' · Audience, sales and player sentiment at a glance.</p></div>' +
    '<div class="workspace-actions"><span class="live-status">● Live</span>' +
    '<button type="button" class="bt on" onclick="openNewLiveUpdate()">+ Create new update</button></div></div>' +
    '<div class="live-stat-grid">' +
    metric('Active players', n(state.mau), 'Current simulated audience') +
    metric('Satisfaction', Math.round(finite(state.sat)) + '%', 'Controls retention and spending') +
    metric('Weekly sales', $f(finite(state.lr)), 'Revenue before costs') +
    metric('Last content update', pressure.daysSinceUpdate + ' days', pressure.overdueDays ? 'Content is overdue' : 'Content cadence') +
    '</div></section>' +
    '<section class="c"><div class="workspace-header"><div><h3>Live performance</h3>' +
    '<p class="mu">Previous 12 weeks, based on simulated results.</p></div>' +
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
      '<button class="bt" onclick="selectLiveTab(\'' + (alert.route === 'research' ? 'projects' : alert.route) +
      '\')">Open</button></div>').join('') + '</div>' :
      '<p class="ok">No urgent issues in the current simulation snapshot.</p>') +
    '<div class="workspace-actions">' +
    '<button class="bt on" onclick="selectLiveTab(\'releases\')">Open release readiness</button>' +
    '<button class="bt" onclick="selectLiveTab(\'roster\')">Commission characters</button>' +
    '<button class="bt" onclick="selectLiveTab(\'releases\')">Plan next release</button>' +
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
    metric('App Store rating', average + ' / 5', ratings.length + ' saved simulated reviews') +
    metric('Community posts', String((state.posts || []).length)) +
    metric('Last meaningful update', pressure.daysSinceUpdate + ' days ago', 'Content drought starts after 35 days') +
    metric('Unresolved bugs', String(pressure.bugsOpen), pressure.bugsReported + ' discovered by players') +
    metric('Rival pressure', pressure.rivalPressure.toFixed(1) + ' / 8', 'Recent competing releases and market taste') +
    metric('Character backlash', String(pressure.controversies.length), 'Unpopular featured kit combinations') +
    '</div>' +
    (pressure.controversies.length ? '<h4>Character controversies</h4>' +
      pressure.controversies.map(item => '<p class="mu"><b>' + esc(item.name) + '</b>: ' + esc(item.reason) + '</p>').join('') : '') +
    (pressure.bugsReported ? '<p class="mu">Published patches remove the worst known issues first. Allowing them to age increases dissatisfaction, churn and lost sales.</p>' : '') +
    '<h4>Recent player population</h4>' +
    (history.length ? '<div class="live-players-chart" role="img" aria-label="Simulated player population in the last ' +
      history.length + ' saved weeks">' + history.map((row, index) =>
      '<div class="live-chart-column"><div class="live-chart-bar"><i style="height:' +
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
  const board = liveProjectReadiness(state);
  const circles = board.tiles.map(tile =>
    '<button type="button" class="readiness-circle-tile' +
    (tile.percent === 100 ? ' is-complete' : '') + (tile.pending ? ' has-pending' : '') +
    '" data-live-readiness="' + esc(tile.id) + '" style="--readiness-progress:' + tile.percent +
    '%" onclick="openLiveProject(\'category\',0,\'' + tile.id + '\')" ' +
    'aria-label="' + esc(tile.label + ': ' + tile.percent + '% complete; ' + tile.status) + '">' +
    '<span class="readiness-circle-ring" aria-hidden="true"><span class="readiness-circle-inner"><b>' +
    tile.percent + '%</b></span></span><span class="readiness-circle-name">' + tile.icon + ' ' +
    esc(tile.label) + '</span><span class="readiness-circle-status">' +
    esc(tile.status) + '</span>' +
    (tile.pending ? '<span class="readiness-circle-alert" aria-hidden="true">!</span>' : '') +
    '</button>').join('');
  return '<section class="c readiness-dashboard live-project-dashboard" aria-label="Live project production readiness">' +
    '<div class="workspace-header readiness-heading"><div><h3>Production readiness</h3>' +
    '<p class="mu">Live content, character creation, weapons, quality improvements and release QA. ' +
    'Select a ring to jump to that project category.</p></div>' +
    '<div class="readiness-overall"><strong>' + board.percent + '%</strong><small>' +
    board.active + ' active project' + (board.active === 1 ? '' : 's') + '</small></div></div>' +
    '<div class="readiness-circle-grid">' + circles + '</div>' +
    (board.pending ? '<p class="bad readiness-design-note">! ' + board.pending +
      ' production stage' + (board.pending === 1 ? ' needs' : 's need') + ' approval. The simulation pauses for required decisions.</p>' : '') +
    '</section>';
}
function projectProgressRow(item) {
  const action = item.category === 'updates' ? 'update' :
    ['characters', 'weapons'].includes(item.category) ? 'roster' :
      item.category === 'improvements' ? 'aspect' : 'qa';
  const detail = action === 'aspect' ? "'" + item.area + "'" : "''";
  const callback = "openLiveProject('" + action + "'," + (item.id || 0) + "," + detail + ")";
  return '<button type="button" class="live-work-row" data-live-work-key="' + esc(item.key) +
    '" onclick="' + callback + '" aria-label="' + esc(item.name + ', ' + item.percent + '% complete. ' + item.status) + '">' +
    '<span class="live-work-row-head"><b>' + esc(item.name) +
    '</b><span>' + item.percent + '%</span></span><span class="live-work-bar" role="progressbar" ' +
    'aria-valuenow="' + item.percent + '" aria-valuemin="0" aria-valuemax="100">' +
    '<i style="width:' + item.percent + '%"></i></span>' +
    '<small class="' + (item.pending ? 'bad' : 'mu') + '">' + esc(item.status) + '</small></button>';
}
function liveCategoryControls(state, category, entries) {
  if (category.id === 'updates') return (
    '<div class="live-category-actions"><button type="button" class="bt on" ' +
    'onclick="openLiveProject(\'commission\',0,\'patch\')">+ Commission new update</button></div>' +
    // This entire drawer belongs INSIDE the Updates frame, not after all five categories.
    updatesScreen({ includePlans: false, compact: true, embedded: true }) +
    entries.map(item => {
      const update = (state.updates || []).find(row => row.id === item.id);
      return update ? '<details class="dashboard-drawer live-work-detail" data-live-project-detail="' + item.id +
        '" data-detail-key="live:update:' + item.id + '"><summary>' + esc(item.name) +
        ' · View production stages</summary>' + updatePipeline(update) + '</details>' : '';
    }).join('')
  );
  if (category.id === 'characters' || category.id === 'weapons') {
    const kind = category.id === 'characters' ? 'character' : 'weapon';
    const title = kind === 'character' ? 'character' : 'weapon';
    return '<div class="live-category-actions"><button type="button" class="bt on" ' +
      'onclick="openLiveProject(\'commission-roster\',0,\'' + category.id + '\')">+ Commission new ' +
      title + '</button><button type="button" class="bt" onclick="selectLiveTab(\'roster\')">' +
      'Full roster management</button></div>' +
      '<details class="dashboard-drawer live-category-commission" data-detail-key="live:new-' +
      category.id + '"><summary>' + (kind === 'character' ? 'Character rarities' : 'Weapon rarities') +
      ' and commission options</summary><div class="roster-commission-list">' +
      rosterCtl(kind) + '</div></details>' +
      entries.map(entry => {
        const item = (state.items || []).find(row => row.id === entry.id);
        return item ? '<details class="dashboard-drawer live-work-detail" data-live-roster-detail="' +
          item.id + '" data-detail-key="live:roster:' + item.id + '"><summary>' +
          esc(item.n || 'Roster member') + ' · View production stages</summary>' +
          rosterCard(item) + '</details>' : '';
      }).join('');
  }
  if (category.id === 'improvements') return (
    '<details class="dashboard-drawer" data-detail-key="live:quality-improvements">' +
    '<summary>Quality improvements · Configure and develop</summary>' +
    ASP.map(([key, name]) => {
      const quality = state.q?.[key], job = state.jobs?.['i:' + key], quote = improvementQuote(state, key);
      return '<div class="live-improvement-row"><b>' + esc(name) + '</b>' +
        '<span class="mu">' + (Number.isFinite(quality) ? quality.toFixed(1) + '/5 quality' : 'Not developed') + '</span>' +
        (job ? stageView(job, 'improve:' + key) : quote && quality < 5 ?
          '<button type="button" class="bt" onclick="improve(\'' + key + '\')"' +
          (state.cash < quote.cost ? ' disabled' : '') + '>Improve · ' + $f(quote.cost) + '</button>' :
          '<span class="mu">At max quality</span>') + '</div>';
    }).join('') + '</details>'
  );
  if (category.id === 'qa') {
    const plans = (state.releasePlans || []).filter(plan =>
      ['draft', 'qa', 'ready', 'scheduled'].includes(plan.status));
    const tasks = plans.map(plan => {
      const ready = releaseReadiness(state, plan), status = ready.qaPassed ? 'Passed' :
        ready.qa?.status === 'running' ? 'Testing in progress' :
          ready.contentReady ? 'Ready to test' : 'Waiting on content';
      const canStart = ready.contentReady && !ready.qaPassed && ready.qa?.status !== 'running';
      return '<div class="live-qa-plan-row" data-live-qa-plan-id="' + plan.id + '">' +
        '<div><b>' + esc(plan.name || 'Release #' + plan.id) + '</b><small class="' +
        (ready.qaPassed ? 'ok' : 'mu') + '">' + status + '</small></div>' +
        (canStart ? '<button type="button" class="bt on" onclick="startReleasePlanQA(' +
          plan.id + ')">Start release QA</button>' : '') +
        '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">' +
        (ready.qaPassed ? 'Release setup' : 'Open plan') + '</button></div>';
    }).join('');
    return '<div class="live-category-actions"><button type="button" class="bt" ' +
      'onclick="selectLiveTab(\'releases\')">Open Release Planner</button></div>' +
      '<details class="dashboard-drawer live-category-qa" data-detail-key="live:qa-tasks"' +
      (plans.some(plan => {
        const ready = releaseReadiness(state, plan);
        return ready.contentReady && !ready.qaPassed;
      }) ? ' open' : '') +
      '><summary>Release QA tasks · ' + plans.length + ' active plan' +
      (plans.length === 1 ? '' : 's') + '</summary>' +
      (tasks || '<p class="mu">Package completed content into a release to unlock its QA gate.</p>') +
      '</details>';
  }
  return '';
}
function liveProjectGroups(state) {
  const board = liveProjectReadiness(state);
  return '<div class="live-project-groups">' + board.tiles.map(category => {
    const entries = board.groups[category.id] || [];
    return '<section class="c live-project-group" id="live-category-' + category.id +
      '" data-live-category="' + category.id + '"><div class="workspace-header"><div><h3>' +
      category.icon + ' ' + esc(category.label) + '</h3>' +
      '<p class="mu">' + esc(category.detail) + '</p></div><span class="research-status">' +
      entries.length + ' active</span></div>' +
      (entries.length ? '<div class="live-work-list">' + entries.map(projectProgressRow).join('') + '</div>' :
        '<p class="mu">No active work in this category.</p>') +
      liveCategoryControls(state, category, entries) + '</section>';
  }).join('') + '</div>';
}
function openLiveProject(action, id = 0, type = '') {
  const categories = ['updates', 'characters', 'weapons', 'improvements', 'qa'];
  const scroll = target => target?.scrollIntoView?.({
    behavior: runtime.S.settings?.reducedMotion ? 'auto' : 'smooth', block: 'start'
  });
  if (action === 'commission-roster') {
    if (!['characters', 'weapons'].includes(type)) return false;
    if (runtime.S.ui?.liveTab !== 'projects') selectLiveTab('projects');
    const detail = document.querySelector?.('details[data-detail-key="live:new-' + type + '"]');
    if (!detail) return false;
    detail.open = true;
    scroll(detail);
    return true;
  }
  if (action === 'category' || action === 'qa' || action === 'roster' || action === 'aspect') {
    const category = action === 'category' ? type : action === 'qa' ? 'qa' :
      action === 'roster' ? (runtime.S.items || []).find(item => item.id === id)?.t?.[1] === 'w' ?
        'weapons' : 'characters' : 'improvements';
    if (!categories.includes(category)) return false;
    if (action === 'roster' && (!Number.isSafeInteger(id) || id <= 0)) return false;
    if (action === 'aspect' && !ASP.some(([key]) => key === type)) return false;
    if (runtime.S.ui?.liveTab !== 'projects') selectLiveTab('projects');
    const section = document.querySelector?.('[data-live-category="' + category + '"]');
    let target = section;
    if (action === 'roster') {
      target = document.querySelector?.('details[data-live-roster-detail="' + id + '"]') || section;
      if (target?.tagName === 'DETAILS' || 'open' in (target || {})) target.open = true;
    } else if (action === 'qa') {
      const detail = section?.querySelector?.('details[data-detail-key="live:qa-tasks"]');
      if (detail) detail.open = true;
      target = document.querySelector?.('[data-live-qa-plan-id="' + id + '"]') || detail || section;
    } else if (action === 'aspect') {
      const detail = section?.querySelector?.('details[data-detail-key="live:quality-improvements"]');
      if (detail) detail.open = true;
      target = detail || section;
    }
    scroll(target);
    return !!target;
  }
  if (action !== 'update' && action !== 'commission') return false;
  if (action === 'update' && (!Number.isSafeInteger(id) || id <= 0)) return false;
  if (action === 'commission' && !['patch', 'event', 'chapter', 'feature'].includes(type)) return false;
  if (runtime.S.ui?.liveTab !== 'projects') selectLiveTab('projects');
  const drawer = action === 'commission' ?
    document.querySelector?.('details[data-detail-key="live:new-updates"]') : null;
  if (drawer) drawer.open = true;
  const target = action === 'update' ?
    document.querySelector?.('[data-live-project-detail="' + id + '"]') :
    document.querySelector?.('[data-live-project-type="' + type + '"]');
  if (action === 'update' && target) target.open = true;
  scroll(target || drawer);
  return !!(target || drawer);
}

function liveScreen() {
  const state = runtime.S, selected = LIVE_TABS.some(([id]) => id === state.ui?.liveTab) ?
    state.ui.liveTab : 'overview';
  const nav = '<nav class="subnav" aria-label="Live operations sections">' +
    LIVE_TABS.map(([id, name]) => '<button type="button" class="bt subnav-button ' +
      (selected === id ? 'on' : '') + '" ' + (selected === id ? 'aria-current="page" ' : '') +
      'onclick="selectLiveTab(\'' + id + '\')">' + esc(name) + '</button>').join('') +
      '</nav>';
  const header = '<header class="workspace-header"><div><h2>🎮 Live Operations</h2>' +
    '<p class="mu">Monitor your live game, develop content, ship updates and maintain your roster.</p></div>' +
    '<span class="workspace-phase">' + (state.ph === 3 ? 'Live' : 'Unlocks on launch') + '</span></header>';
  if (state.ph !== 3) return header + nav +
    '<section class="c empty-state"><h3>Live operations begins after launch</h3>' +
    '<p>Finish game development, the starting roster and launch QA before managing your game here.</p>' +
    '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'overview\')">Go to launch readiness</button></section>';
  const body = selected === 'projects' ? liveProjectDashboard(state) + liveProjectGroups(state) :
    selected === 'roster' ? liveRosterScreen() :
    selected === 'releases' ? liveReleaseDashboard(state) + releasePlannerScreen() :
    selected === 'banners' ? bannerScreen() :
    selected === 'history' ? releasedUpdatesScreen() : liveOverview(state);
  return header + nav + '<div class="live-screen" id="live-' + selected + '">' + body + '</div>';
}

export { LIVE_TABS, liveAlerts, liveOverview, playerHealth, liveProjectDashboard, openLiveProject, liveScreen };
