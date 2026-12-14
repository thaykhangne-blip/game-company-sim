import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { managementHistory } from './management-legacy.js';
import { departmentRoster } from './organization-model.js';
import { currentProfile } from './employee-wellbeing.js';
import { executiveAutomationInbox } from './department-automation-ui.js';

function ceoOfficeScreen() {
  const state = runtime.S;
  const active = (state.releasePlans || []).find(plan =>
    ['draft', 'qa', 'ready'].includes(plan.status));
  const employees = state.staff?.employees || [];
  const happiness = employees.length ? Math.round(employees.reduce((sum, e) =>
    sum + currentProfile(state,e).happiness, 0) / employees.length) : null;
  const fatigue = employees.length ? Math.round(employees.reduce((sum, e) =>
    sum + currentProfile(state,e).fatigue, 0) / employees.length) : null;
  const history = managementHistory(state, 5);
  const departments = departmentRoster(state);
  const week = Math.floor(state.d / 7) + 1;
  const live = state.ph === 3;
  const projectTitle = live ? active?.name || 'No active update' : state.g?.n || 'Original game';
  const projectAction = live ?
    active ? "selectLiveTab('brief')" : 'openNewLiveUpdate()' :
    "selectDevelopmentTab('overview')";
  const projectActionLabel = live ?
    active ? 'Open update workspace' : '+ Create new update' : 'Open Launch-a-Game';
  const status = !live ? ['Pre-production','Production','Post-production'][state.ph] || 'Preparing launch' :
    active ? active.status === 'draft' ? 'In planning' :
      active.status === 'qa' ? 'Release QA' : 'Ready for publication' : 'No update in production';
  const approval = live && active?.executive ?
    active.executive.status === 'approved' ? 'CEO brief approved' : 'CEO review required' :
    !live && state.executivePlanning?.launch ?
      state.executivePlanning.launch.status === 'approved' ? 'Launch plan approved' :
        state.executivePlanning.launch.status === 'legacy' ? 'Original production workflow' :
        'Launch plan awaiting approval' : '';
  return '<header class="workspace-header"><div><h2>CEO Office</h2>' +
    '<p class="mu">Company performance and executive decisions</p></div>' +
    '<span class="workspace-phase">' + (departments.some(dept => dept.managerId) ? 'Mixed management' : 'Founder-managed') + '</span></header>' +
    '<section class="c workspace-panel ceo-company-overview"><h3>Company at a glance</h3>' +
    '<div class="m workspace-stats"><div><span class="mu">Available cash</span><b>' +
      $f(state.cash) + '</b></div><div><span class="mu">Employees</span><b>' +
      employees.length + '</b></div><div><span class="mu">Happiness</span><b>' +
      (happiness === null ? '—' : happiness + '/100') +
    '</b></div><div><span class="mu">Fatigue</span><b>' +
      (fatigue === null ? '—' : fatigue + '/100') +
    '</b></div><div><span class="mu">Departments</span><b>' +
      departments.filter(dept => dept.employees.length).length + ' / ' + departments.length +
    '</b></div><div><span class="mu">Game week</span><b>' + week +
    '</b></div></div></section>' +
    '<section class="c workspace-panel ceo-company-tools"><div class="workspace-header">' +
    '<h3>Company tools</h3><span class="research-status">Management &amp; reports</span></div>' +
    '<div class="workspace-actions">' +
    '<button type="button" class="bt" onclick="selectTab(\'training\')">HR Operations</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'managers\')">Leadership</button>' +
    '<button type="button" class="bt" onclick="selectTab(\'finance\')">Finance Reports</button>' +
    '<button type="button" class="bt" onclick="selectTab(\'research\')">R&amp;D Research</button>' +
    '<button type="button" class="bt" onclick="selectTab(\'market\')">Market Intelligence</button>' +
    '<button type="button" class="bt" onclick="selectSocialTab(\'media\')">Social &amp; Community</button>' +
    '<button type="button" class="bt" onclick="selectDepartment(\'development\')">' +
    'Department Metrics</button></div></section>' +
    '<section class="c workspace-panel ceo-project-launcher" data-ceo-project-launcher>' +
    '<div class="workspace-header"><div><small class="live-next-eyebrow">ACTIVE PROJECT</small>' +
    '<h3>' + esc(projectTitle) + '</h3><p class="mu">' + esc(status) +
    (active?.targetWeek ? ' · Target week ' + active.targetWeek : '') +
    (approval ? ' · ' + esc(approval) : '') + '</p></div>' +
    '<span class="research-status">' + (live ? active ? 'Live update' : 'Available to create' :
      'Original launch') + '</span></div>' +
    '<p class="mu">Each game or update has its own project tab beside CEO Office. ' +
    'Manage its content, approvals, QA and release preparation there—not inside department metrics.</p>' +
    '<div class="workspace-actions"><button type="button" class="bt on ceo-project-primary' +
    (live && !active ? ' ceo-create-update' : '') + '" ' +
    'onclick="' + projectAction + '">' + esc(projectActionLabel) + '</button>' +
    (active ? '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">' +
      'Release Planner</button>' : !live ?
      '<button type="button" class="bt" onclick="selectDevelopmentTab(\'brief\')">' +
      'CEO Brief</button>' : '') + '</div></section>' +
    executiveAutomationInbox(state) +
    '<section class="c workspace-panel ceo-management-history"><h3>Recent CEO decisions</h3>' +
    (history.length ? '<ul>' + history.map(entry =>
      '<li>Week ' + (Math.floor(entry.day / 7) + 1) + ' · ' +
      esc(entry.summary) + '</li>').join('') + '</ul>' :
      '<p class="mu">Approvals and important company decisions will appear here.</p>') +
    '</section>';
}
export { ceoOfficeScreen };
