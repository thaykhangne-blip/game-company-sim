import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud } from './ui.js';
import { departmentRoster } from './organization-model.js';
import { managerCandidateQuote, appointManager, hireManagerCandidate,
  removeManager, trainManager, managementCoverage } from './department-managers.js';
import { staffPayroll } from './studio-staff.js';
import { managerPolicyControls, managerApprovalQueue,
  managerAutomationExtras } from './department-automation-ui.js';

const dollar = n => '$' + Math.round(n || 0).toLocaleString('en-US');
function managerScreen() {
  const state=runtime.S, departments=departmentRoster(state);
  const employees=state.staff?.employees || [];
  const candidates=(state.staff?.candidates || []).filter(candidate => candidate.role !== 'advisor');
  const active=departments.filter(dept=>dept.managerId).length;
  return '<section class="c workspace-panel" data-manager-workspace>' +
    '<div class="workspace-header"><div><h3>Managers</h3>' +
    '<p class="mu">Assign a department head, choose their decision mode, then check the actions they can handle.</p></div>' +
    '<span class="research-status">' + active + ' / ' + departments.length + ' appointed</span></div>' +
    (state.ui?.managerError ? '<p class="bad" role="alert">' + esc(state.ui.managerError) + '</p>' : '') +
    (state.ui?.managerMessage ? '<p class="ok" role="status">' + esc(state.ui.managerMessage) + '</p>' : '') +
    '<p class="mu">Weekly payroll ' + dollar(staffPayroll(state)) +
    ' · Heads receive leadership pay and spend some work time managing. ' +
    'Only the CEO can approve production plans and publish releases.</p></section>' +
    managerApprovalQueue(state) +
    '<section class="c workspace-panel" data-management-policies>' +
    '<div class="workspace-header"><h3>Departments &amp; permissions</h3></div>' +
    '<div class="manager-department-grid">' + departments.map(dept => {
      const head=employees.find(employee=>employee.id===dept.managerId);
      const coverage=managementCoverage(state,dept.id);
      const p=dept.managerProfile;
      const eligible=head ? [] : employees.filter(employee =>
        managerCandidateQuote(state,dept.id,employee.id).ok);
      return '<article class="config-frame manager-department-card" data-manager-department="' + dept.id + '">' +
        '<div class="workspace-header"><h4>' + esc(dept.name) + '</h4>' +
        '<span class="research-status">' + (head ? coverage.available ?
          'Manager available' : 'Manager unavailable' : 'CEO-managed') + '</span></div>' +
        (head ?
          '<p class="manager-head-name"><b>' + esc(head.name) + '</b> · ' +
            esc(head.role) + ' · Skill ' + head.skill + '/5</p>' +
          (coverage.available ? '' : '<p class="mu">' + esc(coverage.reason) +
            ' — the CEO handles decisions until the manager returns.</p>') +
          '<details class="manager-career-details" data-detail-key="manager-career-' + dept.id + '"><summary>Manager development &amp; succession</summary>' +
            '<p class="mu">Leadership ' + p.leadership + '/5 · Management ' +
            p.management + '/5 · Expertise ' + p.expertise + '/5</p>' +
            '<div class="workspace-actions">' +
            ['leadership','management','expertise'].map(area =>
              '<button type="button" class="bt" onclick="coachDepartmentHead(\'' +
              dept.id + '\',\'' + area + '\')"' + (p[area] >= 5 ? ' disabled' : '') +
              '>Train ' + esc(area) + '</button>').join('') +
            '<button type="button" class="bt" onclick="dismissDepartmentHead(\'' +
            dept.id + '\')">Return to specialist role</button></div></details>' +
          managerPolicyControls(state,dept.id) :
          '<div class="manager-appointment"><p class="mu">' +
            'No manager yet. The CEO handles this department until you appoint one.</p>' +
            '<div class="manager-appointment-row">' +
            '<label class="config-field" for="manager-promote-' + dept.id + '">' +
            '<span>Promote an employee</span><select id="manager-promote-' + dept.id + '">' +
            (eligible.length ? eligible.map(employee =>
              '<option value="' + employee.id + '">' + esc(employee.name) +
              ' · Skill ' + employee.skill + '</option>').join('') :
              '<option value="">No eligible assigned staff</option>') +
            '</select></label><button type="button" class="bt on" onclick="promoteDepartmentHead(\'' +
            dept.id + '\')"' + (eligible.length ? '' : ' disabled') + '>Promote</button></div>' +
            '<div class="manager-appointment-row">' +
            '<label class="config-field" for="manager-hire-' + dept.id + '">' +
            '<span>Hire a candidate</span><select id="manager-hire-' + dept.id + '">' +
            (candidates.length ? candidates.map(candidate =>
              '<option value="' + candidate.id + '">' + esc(candidate.name) +
              ' · ' + esc(candidate.role) + ' · ' + dollar(candidate.fee) + '</option>').join('') :
              '<option value="">No applicants available</option>') +
            '</select></label><button type="button" class="bt" onclick="hireDepartmentHead(\'' +
            dept.id + '\')"' + (candidates.length ? '' : ' disabled') + '>Hire</button></div>' +
            '<p class="mu">After appointment you can set decision mode and permissions.</p></div>') +
        '</article>';
    }).join('') + '</div></section>' + managerAutomationExtras(state);
}
function message(result,success) {
  const state=runtime.S;
  state.ui ||= {};
  state.ui.managerError=result?.ok ? '' : result.error || 'Manager action failed.';
  state.ui.managerMessage=result?.ok ? success : '';
  R();hud();
  return !!result?.ok;
}
function selected(id) {
  if (typeof document === 'undefined') return NaN;
  return Number(document.querySelector('#'+id)?.value);
}
function promoteDepartmentHead(id) {
  const employeeId=selected('manager-promote-'+id);
  const result=appointManager(runtime.S,id,employeeId);
  return message(result,result.ok ? result.employee.name + ' appointed department head.' : '');
}
function hireDepartmentHead(id) {
  const candidateId=selected('manager-hire-'+id);
  const result=hireManagerCandidate(runtime.S,id,candidateId);
  return message(result,result.ok ? result.employee.name + ' hired as department head.' : '');
}
function dismissDepartmentHead(id) {
  const result=removeManager(runtime.S,id);
  return message(result,result.ok ? result.employee.name + ' returned to specialist duties.' : '');
}
function coachDepartmentHead(id,area) {
  const result=trainManager(runtime.S,id,area);
  return message(result,result.ok ? 'Leadership coaching complete: ' + area + ' level ' + result.level + '.' : '');
}
export { managerScreen, promoteDepartmentHead, hireDepartmentHead, dismissDepartmentHead, coachDepartmentHead };
