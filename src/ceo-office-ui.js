import { portfolioPanel } from './portfolio-ui.js';
import { otherTitle } from './portfolio-state.js';
import { uiIcon } from './ui-icons.js';
import { runtime } from './state.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { esc, $f } from './utils.js';
import { managementHistory } from './management-legacy.js';
import { departmentRoster } from './organization-model.js';
import { currentProfile } from './employee-wellbeing.js';
import { executiveAutomationInbox } from './department-automation-ui.js';
import { pendingManagerRequests } from './department-automation.js';
import { CEO_TABS } from './navigation.js';
import { liveOverview, liveOverviewCalendar } from './live-ui.js';
import { executiveReleaseReviewScreen } from './executive-release-review-ui.js';

function ceoOfficeScreen() {
  const state = runtime.S;
  const active = (state.releasePlans || []).find(plan =>
    ['draft', 'qa', 'ready'].includes(plan.status));
  const games=state.otherGame ? [state,otherTitle(state)] : [state];
  const profiles=games.flatMap(game=>(game.staff?.employees||[]).map(e=>currentProfile(game,e)));
  const average=key=>profiles.length ? Math.round(profiles.reduce((sum,p)=>sum+p[key],0)/profiles.length) : null;
  const happiness=average('happiness'), fatigue=average('fatigue');
  const staffed=new Set(games.flatMap(game=>departmentRoster(game).filter(d=>d.employees.length).map(d=>d.id)));
  const history = managementHistory(state, 5);
  const departments = departmentRoster(state);
  const week = Math.floor(state.d / 7) + 1;
  const live = state.ph === 3;
  const approved=isExecutiveAuthorized(state,live?active:null);
  const projectTitle = live ? active?.name || 'No active update' : state.g?.n || 'Original game';
  const projectAction = live ?
    active ? approved ? "selectLiveTab('releases')" : "selectLiveTab('brief')" : 'openNewLiveUpdate()' :
    state.ph === 0 && !approved ? "selectDevelopmentTab('brief')" : "selectDevelopmentTab('releases')";
  const projectActionLabel = live ?
    active ? 'Open update workspace' : '+ Create new update' : 'Open Launch-a-Game';
  const status = !live ? ['Pre-production','Production','Post-production'][state.ph] || 'Preparing launch' :
    active ? active.status === 'draft' ? approved && active.contentKeys?.length ? 'In production' : 'In planning' :
      active.status === 'qa' ? 'Release QA' : 'Ready for publication' : 'No update in production';
  const approval = live && active?.executive ?
    active.executive.status==='legacy'?'Manual planning':approved ? 'CEO brief approved' : 'CEO review required' :
    !live && state.executivePlanning?.launch ?
      state.executivePlanning.launch.status === 'approved' ? 'Launch plan approved' :
        state.executivePlanning.launch.status === 'legacy' ? 'Original production workflow' :
        'Launch plan awaiting approval' : '';

  const tabs = CEO_TABS.filter(([id]) => live || !['performance','reviews'].includes(id));
  const selected = tabs.some(([id]) => id === state.ui?.ceoTab) ? state.ui.ceoTab : 'overview';
  const approvals = pendingManagerRequests(state).length;
  const header = '<header class="workspace-header office-heading"><div><h2>CEO Office</h2>' +
    (state.otherGame ? '<span class="office-current">'+esc(state.g.logo || '🎮')+' '+esc(state.g.n)+'</span>' : '') +
    '</div><div class="workspace-actions">'+portfolioPanel(state)+
    '<span class="workspace-phase">' + (departments.some(dept => dept.managerId) ? 'Mixed management' : 'Founder-managed') + '</span></div></header>';
  const overview = '<section class="c workspace-panel ceo-company-overview"><h3>Company at a glance</h3>' +
    '<div class="m workspace-stats"><div><span class="mu">Available cash</span><b>' +
      $f(state.cash) + '</b></div><div><span class="mu">Employees</span><b>' +
      profiles.length + '</b></div><div><span class="mu">Happiness</span><b>' +
      (happiness === null ? '—' : happiness + '/100') +
    '</b></div><div><span class="mu">Fatigue</span><b>' +
      (fatigue === null ? '—' : fatigue + '/100') +
    '</b></div><div><span class="mu">Departments</span><b>' +
      staffed.size + ' / ' + departments.length +
    '</b></div><div><span class="mu">Game week</span><b>' + week +
    '</b></div></div></section>' +
    '<section class="c workspace-panel ceo-project-launcher" data-ceo-project-launcher>' +
    '<div class="workspace-header"><div><small class="live-next-eyebrow">ACTIVE PROJECT' + (state.otherGame && live ? ' · '+esc(state.g.n) : '') + '</small>' +
    '<h3>' + esc(projectTitle) + '</h3><p class="mu">' + esc(status) +
    (active?.targetWeek ? ' · Target week ' + active.targetWeek : '') +
    (approval ? ' · ' + esc(approval) : '') + '</p></div>' +
    '<span class="research-status">' + (live ? active ? 'Live update' : 'Available to create' :
      'Original launch') + '</span></div>' +

    '<div class="workspace-actions"><button type="button" class="bt on ceo-project-primary' +
    (live && !active ? ' ceo-create-update' : '') + '" ' +
    'onclick="' + projectAction + '">' + esc(projectActionLabel) + (live && !active ? '' : uiIcon('right')) + '</button>' +
    (active ? '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">' +
      'Release Planner</button>' : !live ?
      '<button type="button" class="bt" onclick="selectDevelopmentTab(\'' +
      (state.ph === 0 ? 'releases' : 'brief') + '\')">' +
      (state.ph === 0 ? 'Release Planner' : 'CEO Brief') + '</button>' : '') + '</div></section>';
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
  const content = selected==='overview' ? overview + (live ? liveOverviewCalendar(state) : '') :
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
