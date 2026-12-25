import { worldArt } from './gacha-art.js';
import { projectCash, projectResearch, reservedElsewhere } from './company-resources.js';
import { PHASES } from './config.js';
import { currentGameVersion } from './releases.js';
import { launchRosterStatus } from './launch-roster.js';
import { gameMetrics, metricText } from './game-metrics.js';
import { uiIcon } from './ui-icons.js';
import { runtime } from './state.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { updateProgress } from './release-flow.js';
import { esc, $f } from './utils.js';
import { managementHistory } from './management-legacy.js';
import { departmentRoster } from './organization-model.js';
import { staffSummary } from './studio-staff.js';
import { executiveAutomationInbox } from './department-automation-ui.js';
import { pendingManagerRequests } from './department-automation.js';
import { CEO_TABS } from './navigation.js';
import { liveOverview, liveOverviewCalendar } from './live-ui.js';
import { executiveReleaseReviewScreen } from './executive-release-review-ui.js';

// Both the bank and the finance ledger are shared. Use the selected game's
// own daily sales and last completed week, just as Live performance does.
function gameStats(state) {
  const stats = gameMetrics(state);
  const audience = [['Active players', metricText('players',stats.players)],
    ['Satisfaction', metricText('satisfaction',stats.satisfaction)],
    ['Hype', metricText('hype',stats.hype)]];
  const team = ['Team size', state.staff?.employees?.length ?? staffSummary(state).headcount];
  if (state.ph === 3) return [
    ['Live version', currentGameVersion(state)],
    ...audience,
    ['Sales today', $f(state.drev)],
    ['Sales last week', $f(state.lr)],
    team
  ];
  const roster = launchRosterStatus(state);
  return [
    ['Stage', PHASES[state.ph]],
    ['Launch week', state.lw ? 'Week ' + state.lw : 'Not set'],
    ['5★ characters ready', roster.fiveStar + ' / ' + roster.requiredFiveStar],
    ['4★ characters ready', roster.fourStar + ' / ' + roster.requiredFourStar],
    ...audience,
    team
  ];
}

function availableBudget(state) {
  if (!reservedElsewhere(state,'cash') && !reservedElsewhere(state,'research')) return '';
  return 'Available for '+state.g.n+' · '+$f(projectCash(state))+' · '+projectResearch(state).toLocaleString('en-US')+' RP';
}

function gameOverview(state, gameName) {
  const budget=availableBudget(state);
  const cards = gameStats(state).map(([label,value]) =>
    '<div><span class="mu">' + label + '</span><b>' + esc(value) + '</b></div>').join('');
  return '<section class="c workspace-panel ceo-game-overview"><h3>' + gameName +
    ' at a glance</h3><div class="m workspace-stats">' + cards + '</div>' +
    (state.otherGame ? '<p class="mu project-budget"'+(budget?'':' hidden')+'>'+esc(budget)+'</p>' : '')+'</section>';
}

// Between weekly renders, update the numbers without rebuilding the calendar.
export function refreshGameOverview(state) {
  const panel = document.querySelector('#ceo-overview .ceo-game-overview');
  if (!panel) return;
  const budget=panel.querySelector?.('.project-budget');
  if (budget) {
    budget.textContent=availableBudget(state);
    budget.hidden=!budget.textContent;
  }
  const stats = gameStats(state);
  panel.querySelectorAll('.workspace-stats b').forEach((node,index) => {
    if (!stats[index]) return;
    const value = String(stats[index][1]);
    if (node.textContent !== value) node.textContent = value;
  });
}

function studioOffice(state) {
  const team = staffSummary(state);
  const departments = departmentRoster(state);
  const heads = departments.filter(dept=>dept.managerId).length;
  return '<header class="workspace-header office-heading"><h2>CEO Office</h2></header>' +
    '<div class="ceo-office-content" data-studio-office>' +
    '<section class="c workspace-panel ceo-project-launcher">' + worldArt() +
    '<div class="workspace-header"><div><h3>Your first game</h3>' +
    '<p class="mu">Hire your team now or start with a game pitch.</p></div></div>' +
    '<div class="workspace-actions">' +
    '<button type="button" class="bt on ceo-project-primary" id="create-first-game" onclick="setup()">' +
      uiIcon('launch') + 'Create a game</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'recruitment\')">Recruit staff</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'managers\')">Appoint managers</button></div></section>' +
    '<section class="c workspace-panel"><h3>Studio team</h3><div class="m workspace-stats">' +
    '<div><span class="mu">Employees</span><b>' + team.headcount + ' / ' + team.headcountLimit + '</b></div>' +
    '<div><span class="mu">Department heads</span><b>' + heads + ' / ' + departments.length + '</b></div>' +
    '<div><span class="mu">Weekly payroll</span><b>' + $f(team.payroll) + '</b></div>' +
    '<div><span class="mu">Weekly upkeep</span><b>' + $f(team.facilityUpkeep) + '</b></div></div></section></div>';
}

function ceoOfficeScreen() {
  const state = runtime.S;
  if (!state.g && state.studio) return studioOffice(state);
  const active = (state.releasePlans || []).find(plan =>
    ['draft', 'qa', 'ready'].includes(plan.status));
  const gameName = esc(state.g?.n || 'Your game');
  const history = managementHistory(state, 5);
  const departments = departmentRoster(state);
  const live = state.ph === 3;
  const approved=isExecutiveAuthorized(state,live?active:null);
  const projectTitle = live ? active?.name || 'No active update' : state.g?.n || 'Original game';
  const needsBrief=!approved && (live || state.ph===0);
  const brief=live?"selectLiveTab('brief')":"selectDevelopmentTab('brief')";
  const planner=live?"selectLiveTab('releases')":"selectDevelopmentTab('releases')";
  const projectAction = live && !active ? 'openNewLiveUpdate()' : needsBrief?brief:planner;
  const projectActionLabel = live ?
    active ? 'Open update workspace' : '+ Create new update' : 'Open Launch-a-Game';
  const status = !live ? ['Pre-production','Production','Post-production'][state.ph] || 'Preparing launch' :
    active ? updateProgress(state,active) : '';
  const approval = live && active?.executive ?
    active.executive.status==='legacy'?'Manual planning':approved ? 'CEO brief approved' : '' :
    !live && state.executivePlanning?.launch ?
      state.executivePlanning.launch.status === 'approved' ? 'Launch plan approved' :
        state.executivePlanning.launch.status === 'legacy' ? 'Original production workflow' :
        'Launch plan awaiting approval' : '';

  const tabs = CEO_TABS.filter(([id]) => live || !['performance','reviews'].includes(id));
  const selected = tabs.some(([id]) => id === state.ui?.ceoTab) ? state.ui.ceoTab : 'overview';
  const approvals = pendingManagerRequests(state).length;
  const header = '<header class="workspace-header office-heading"><h2>CEO Office - ' + gameName + '</h2>' +
    '<div class="workspace-actions">' +
    (state.otherGame ? '<button type="button" class="bt" onclick="openGameTeams()">Manage teams</button>' : '') +
    '<span class="workspace-phase">' + (departments.some(dept => dept.managerId) ? 'Mixed management' : 'Founder-managed') + '</span></div></header>';
  const project = '<section class="c workspace-panel ceo-project-launcher" data-ceo-project-launcher aria-label="Active project">' +
    worldArt(state.g?.theme) +
    '<div class="workspace-header"><div><h3>' + esc(projectTitle) + '</h3>' +
    (live && !active ? '' : '<p class="mu">' + esc(status) +
    (active?.targetWeek ? ' · Target week ' + active.targetWeek : '') +
    (approval ? ' · ' + esc(approval) : '') + '</p>') + '</div></div>' +

    '<div class="workspace-actions"><button type="button" class="bt on ceo-project-primary' +
    (live && !active ? ' ceo-create-update' : '') + '" ' +
    'onclick="' + projectAction + '">' + esc(projectActionLabel) + (live && !active ? '' : uiIcon('right')) + '</button>' +
    (active || !live ? '<button type="button" class="bt" onclick="' + (needsBrief?planner:brief) + '">' +
      (needsBrief?'Release Planner':'CEO Brief') + '</button>' : '') + '</div></section>';
  const icons={overview:'catalog', performance:'chart', reviews:'star', decisions:'action'};
  const nav = '<nav class="subnav ceo-office-subnav" aria-label="CEO Office sections">' +
    tabs.map(([id,label]) => '<button type="button" class="bt subnav-button ' +
      (id===selected?'on':'') + '" onclick="selectCEOTab(\'' + id + '\')"' +
      (id===selected?' aria-current="page"':'') +
      (id==='decisions' && approvals ? ' aria-label="Decisions: ' +
        approvals + ' manager approval' + (approvals===1?'':'s') + ' pending"' : '') + '>' +
      esc(label) + uiIcon(icons[id]) + (id==='decisions' && approvals ?
        '<span class="pending-design-mark" aria-hidden="true">!</span>' : '') +
      '</button>').join('') + '</nav>';
  const content = selected==='overview' ? gameOverview(state, gameName) + project + (live ? liveOverviewCalendar(state) : '') :
    selected==='performance' ? '<div class="ceo-live-overview" data-ceo-live-overview>' +
      liveOverview(state) + '</div>' :
    selected==='reviews' ? executiveReleaseReviewScreen(state) ||
      '<section class="c workspace-panel ceo-release-reviews"><h3>Post-release reviews</h3>' +
      '<p class="mu">Published updates will appear here after release.</p></section>' :
    executiveAutomationInbox(state) +
    '<section class="c workspace-panel ceo-management-history"><h3>Recent CEO decisions</h3>' +
    (history.length ? '<ul>' + history.map(entry =>
      '<li>Week ' + (Math.floor(entry.day / 7) + 1) + ' · ' +
      esc(entry.summary) + '</li>').join('') + '</ul>' :
      '<p class="mu">No decisions yet.</p>') +
    '</section>';
  return header + nav + '<div class="ceo-office-content" id="ceo-' + selected +
    '" data-ceo-office-section="' + selected + '">' + content + '</div>';
}
export { ceoOfficeScreen };
