import { runtime } from './state.js';
import { esc, $f, n } from './utils.js';
import { marketTrend } from './market-model.js';
import { currentGameVersion } from './releases.js';
import { activeBanners } from './banners.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { updatesScreen } from './updates-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { bannerScreen } from './banner-ui.js';
import { qualityOverview } from './quality-ui.js';
import { marketingScreen } from './marketing-ui.js';

const LIVE_TABS = [['overview', 'Command center'], ['projects', 'Projects'],
  ['releases', 'Release planner'], ['banners', 'Banners'], ['health', 'Player health']];
const finite = n => typeof n === 'number' && Number.isFinite(n) ? n : 0;
const metric = (label, value, help = '') => '<div class="live-metric"><span>' + esc(label) +
  '</span><strong>' + value + '</strong>' +
  (help ? '<small>' + esc(help) + '</small>' : '') + '</div>';
function liveAlerts(state) {
  const signals = [];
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
function liveOverview(state) {
  const version = currentGameVersion(state);
  const active = activeBanners(state), plans = (state.releasePlans || [])
    .filter(plan => !['published', 'cancelled'].includes(plan.status));
  const projects = (state.updates || []).filter(update => !update.done);
  const trend = marketTrend(state.d);
  const alerts = liveAlerts(state);
  return '<section class="c live-command-hero"><div class="workspace-header"><div>' +
    '<h3>' + esc(state.g.n) + ' · ' + esc(version) + '</h3>' +
    '<p class="mu">Your game is live. Keep players happy while planning your next update.</p></div>' +
    '<span class="live-status">● Game live</span></div>' +
    '<div class="live-stat-grid">' +
    metric('Active players', n(state.mau), 'Current simulated audience') +
    metric('Player satisfaction', Math.round(finite(state.sat)) + '%', 'Affects retention and spending') +
    metric('Last week sales', $f(finite(state.lr)), 'Revenue before operating costs') +
    metric('Banners running', String(active.length), 'Limited and standard banners') +
    metric('Active projects', String(projects.length), 'Unreleased updates under development') +
    metric('Release plans', String(plans.length), 'Draft, QA or scheduled') +
    '</div><div class="live-action-grid">' +
    '<button class="live-action" onclick="selectLiveTab(\'projects\')"><b>🛠 Start development</b><span>Produce a patch, event, chapter or new feature.</span></button>' +
    '<button class="live-action" onclick="selectLiveTab(\'releases\')"><b>🚀 Prepare a release</b><span>Bundle content, complete QA and choose a release week.</span></button>' +
    '<button class="live-action" onclick="selectLiveTab(\'banners\')"><b>🎟 Plan banners</b><span>Manage launch-ready heroes, weapons and banner schedules.</span></button>' +
    '<button class="live-action" onclick="selectLiveTab(\'health\')"><b>💬 Check player health</b><span>Track satisfaction, feedback and recent player trends.</span></button>' +
    '</div></section>' +
    '<div class="workspace-grid"><section class="c workspace-panel"><h3>What needs attention?</h3>' +
    (alerts.length ? alerts.map(alert => '<div class="live-alert"><div><b>' +
      esc(alert.label) + '</b><p>' + esc(alert.detail) + '</p></div>' +
      '<button class="bt" onclick="' + (alert.route === 'research' ?
        "selectTrainingTab('research')" : "selectLiveTab('" + alert.route + "')") + '">Open</button></div>').join('') :
      '<p class="ok">No urgent studio management issues were found in the current snapshot.</p>') +
    '</section><section class="c workspace-panel"><h3>Next update opportunity</h3>' +
    '<p>Current player interest: <b>' + esc(trend.contentLabel) + '</b>.</p>' +
    '<p class="mu">' + esc(trend.contentReason) + '</p>' +
    '<div class="workspace-actions"><button class="bt on" onclick="selectLiveTab(\'projects\')">Start matching project</button>' +
    '<button class="bt" onclick="selectMarketTab(\'trends\')">Market trends</button></div></section></div>' +
    '<section class="c workspace-panel"><h3>Studio shortcuts</h3><div class="workspace-actions">' +
    '<button class="bt" onclick="selectDevelopmentTab(\'roster\')">Create more heroes &amp; weapons</button>' +
    '<button class="bt" onclick="selectDevelopmentTab(\'gameplay\')">Improve game quality</button>' +
    '<button class="bt" onclick="selectTrainingTab(\'research\')">Research</button>' +
    '<button class="bt" onclick="selectTab(\'finance\')">Studio finances</button>' +
    '</div><p class="mu">Detailed game-aspect and roster production remain available in Development. ' +
    'Live Operations coordinates the release pipeline, production planning and ongoing audience management.</p></section>' +
    (state.mk != null ? '<details class="c dashboard-drawer" data-detail-key="live:launch-campaign">' +
      '<summary>Launch campaign history</summary>' + marketingScreen() + '</details>' : '');
}
function playerHealth(state) {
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
    '</div><h4>Recent player population</h4>' +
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
    '<button class="bt" onclick="selectLiveTab(\'projects\')">Develop a quality patch</button></div></section>' +
    qualityOverview();
}
function liveScreen() {
  const state = runtime.S, selected = LIVE_TABS.some(([id]) => id === state.ui?.liveTab) ?
    state.ui.liveTab : 'overview';
  const nav = '<div class="subnav" role="group" aria-label="Live operations sections">' +
    LIVE_TABS.map(([id, name]) => '<button type="button" class="subnav-button ' +
      (selected === id ? 'active' : '') + '" aria-pressed="' + (selected === id) +
      '" onclick="selectLiveTab(\'' + id + '\')">' + esc(name) + '</button>').join('') +
      '</div>';
  const header = '<header class="workspace-header"><div><h2>🎮 Live Operations</h2>' +
    '<p class="mu">Run your released game: plan new content, publish updates, manage banners and listen to players.</p></div>' +
    '<span class="workspace-phase">' + (state.ph === 3 ? 'Live' : 'Unlocks on launch') + '</span></header>';
  if (state.ph !== 3) return header + nav +
    '<section class="c empty-state"><h3>Live operations begins after launch</h3>' +
    '<p>Finish game development, your starting roster and launch QA. Then run your released game from this dedicated workspace.</p>' +
    '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'overview\')">Go to launch readiness</button></section>';
  const body = selected === 'projects' ? updatesScreen({ includePlans: false }) :
    selected === 'releases' ? releasePlannerScreen() :
    selected === 'banners' ? bannerScreen() :
    selected === 'health' ? playerHealth(state) : liveOverview(state);
  return header + nav + '<div class="live-screen" id="live-' + selected + '">' + body + '</div>';
}
export { LIVE_TABS, liveAlerts, liveOverview, playerHealth, liveScreen };
