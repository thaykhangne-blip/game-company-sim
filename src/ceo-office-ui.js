import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { managementHistory } from './management-legacy.js';
import { manualPlanningReport } from './executive-planning.js';
import { departmentRoster } from './organization-model.js';
import { currentProfile } from './employee-wellbeing.js';
import { executiveWorkspace } from './executive-directives-ui.js';

function ceoOfficeScreen() {
  const state = runtime.S;
  const plan = (state?.releasePlans || []).find(entry => ['draft', 'qa', 'ready'].includes(entry.status));
  const report = manualPlanningReport(state, plan);
  const departments = departmentRoster(state);
  const history = managementHistory(state, 5);
  const employees = state.staff?.employees || [];
  const happiness = employees.length ? Math.round(employees.reduce((sum, e) => sum + currentProfile(state, e).happiness, 0) / employees.length) : 0;
  const fatigue = employees.length ? Math.round(employees.reduce((sum, e) => sum + currentProfile(state, e).fatigue, 0) / employees.length) : 0;
  const projectAction = state.ph === 3 ? "selectLiveTab('releases')" : "selectTab('dev')";
  return '<header class="workspace-header"><div><h2>CEO Office</h2>' +
    '<p class="mu">Company overview and executive oversight</p></div>' +
    '<span class="workspace-phase">Founder-managed</span></header>' +
    '<section class="c workspace-panel"><div class="workspace-header"><h3>Studio at a glance</h3></div>' +
    '<div class="m workspace-stats"><div><span class="mu">Available funds</span><b>' + $f(state.cash) +
    '</b></div><div><span class="mu">Employees</span><b>' +
    departments.reduce((total, department) => total + department.employees.length, 0) +
    '</b></div><div><span class="mu">Team happiness</span><b>' + happiness + '/100</b></div>' +
    '<div><span class="mu">Team fatigue</span><b>' + fatigue + '/100</b></div><div><span class="mu">Active project</span><b>' +
    esc(report.name) + '</b></div></div>' +
    '<div class="workspace-actions"><button type="button" class="bt on" onclick="' +
    projectAction + '">Open project planning</button>' +
    '<button type="button" class="bt" onclick="selectTab(\'market\')">Market intelligence</button>' +
    '<button type="button" class="bt" onclick="selectTab(\'finance\')">Financial report</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'wellbeing\')">Employee wellbeing</button></div></section>' +
    executiveWorkspace(state) +
    '<section class="c workspace-panel"><h3>Department overview</h3><div class="workspace-grid">' +
    departments.map(department => '<div class="config-frame"><h4>' + esc(department.name) +
      '</h4><p>' + department.employees.length + ' employees · ' +
      (department.managerId ? 'Manager appointed' : 'CEO-managed') + '</p></div>').join('') +
    '</div></section>' +
    '<section class="c workspace-panel"><h3>Management history</h3>' +
    (history.length ? '<ul>' + history.map(entry => '<li>Week ' + (Math.floor(entry.day / 7) + 1) +
      ' · ' + esc(entry.summary) + '</li>').join('') + '</ul>' :
      '<p class="mu">Your deliberate planning and release decisions will appear here as the studio develops.</p>') +
    '</section>';
}
export { ceoOfficeScreen };
