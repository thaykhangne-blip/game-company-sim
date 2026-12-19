import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud, modal, mclose } from './ui.js';
import { departmentRoster } from './organization-model.js';
import { managerCandidateQuote, appointManager, hireManagerCandidate, acceptsManagerApplicant,
  removeManager, trainManager, managementCoverage } from './department-managers.js';
import { policyFor, DEPARTMENT_PERMISSIONS } from './department-automation.js';
import { staffPayroll, STAFF_ROLES, refreshCandidates } from './studio-staff.js';
import { managerPolicyControls, managerApprovalQueue,
  managerActivityHistory } from './department-automation-ui.js';

const dollar = n => '$' + Math.round(n || 0).toLocaleString('en-US');
const roleLabel = role => STAFF_ROLES.find(item => item.id === role)?.name || role;
const modeNames = {manual:'Manual',assisted:'Assisted',
  supervised:'Supervised',autonomous:'Autonomous'};
function managerAppointment(state, dept, employees, candidates) {
  const eligible=employees.filter(employee =>
    managerCandidateQuote(state,dept.id,employee.id).ok);
  const canRefresh=(state.staff?.candidateWeek || 0) < Math.floor(state.d / 7) + 1;
  return '<div class="manager-appointment">' +
    (dept.id === 'finance' ? '<p class="mu">Each point of manager expertise cuts platform fees by another 0.10 percentage points.</p>' : '') +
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
      ' · ' + esc(roleLabel(candidate.role)) + ' · Skill ' + candidate.skill +
      ' · ' + dollar(candidate.fee) + '</option>').join('') :
      '<option value="">No applicants available</option>') +
    '</select></label><button type="button" class="bt" onclick="hireDepartmentHead(\'' +
    dept.id + '\')"' + (candidates.length ? '' : ' disabled') + '>' +
    (dept.id === 'finance' ? 'Hire Finance manager' : 'Hire') + '</button></div>' +
    (!candidates.length ? canRefresh ?
      '<button type="button" class="bt" onclick="findManagerApplicants()">Find candidates</button>' :
      '<p class="mu">New candidates arrive next week.</p>' : '') +
    '</div>';
}
function managerDetails(state, dept, employees, candidates) {
  const head=employees.find(employee=>employee.id===dept.managerId);
  const coverage=managementCoverage(state,dept.id);
  const p=dept.managerProfile;
  return '<section class="manager-editor" id="manager-editor" ' +
    'data-manager-editor="' + dept.id + '">' +
    '<div class="workspace-header"><div>' +
    '</div>' +
    '<span class="research-status">' + (head ? (coverage.available ?
      'Manager available' : 'Manager unavailable') : 'No manager') + '</span></div>' +
    (state.ui?.managerError ? '<p class="bad" role="alert">' +
      esc(state.ui.managerError) + '</p>' : '') +
    (state.ui?.managerMessage ? '<p class="ok" role="status">' +
      esc(state.ui.managerMessage) + '</p>' : '') +
    (head ?
      '<div class="manager-head-details"><strong>' + esc(head.name) + '</strong>' +
      '<span class="mu">' + esc(roleLabel(head.role)) + ' · Skill ' + head.skill + '/5</span></div>' +
      (coverage.available ? '' : '<p class="mu">' + esc(coverage.reason) + '</p>') +
      '<details class="manager-career-details" data-detail-key="manager-career-' +
        dept.id + '"><summary>Manager development &amp; succession</summary>' +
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
      managerAppointment(state,dept,employees,candidates)) +
    '</section>';
}
function managerScreen() {
  const state=runtime.S, departments=departmentRoster(state);
  const employees=state.staff?.employees || [];
  const active=departments.filter(dept=>dept.managerId).length;
  const selected=departments.find(dept=>dept.id===state.ui?.managerSelectedDepartment);
  return '<section class="c workspace-panel" data-manager-workspace>' +
    '<div class="workspace-header"><div><h3>Managers</h3>' +
    '</div>' +
    '<span class="research-status">' + active + ' / ' + departments.length + ' appointed</span></div>' +
    (state.ui?.managerError ? '<p class="bad" role="alert">' + esc(state.ui.managerError) + '</p>' : '') +
    (state.ui?.managerMessage ? '<p class="ok" role="status">' + esc(state.ui.managerMessage) + '</p>' : '') +
    '<p class="mu">Weekly payroll · ' + dollar(staffPayroll(state)) + '</p></section>' +
    managerApprovalQueue(state) +
    '<section class="c workspace-panel" data-management-policies>' +
    '<div class="workspace-header"><h3>Department managers</h3></div>' +
    '<div class="staff-table-scroll manager-table-scroll" role="region" ' +
    'aria-label="Department managers" tabindex="0">' +
    '<table class="staff-table manager-table" data-manager-table>' +
    '<thead><tr><th scope="col">Department</th><th scope="col">Manager</th>' +
    '<th scope="col">Availability</th><th scope="col">Decision mode</th>' +
    '<th scope="col">Permissions</th><th scope="col">Manage</th></tr></thead><tbody>' +
    departments.map(dept => {
      const head=employees.find(employee=>employee.id===dept.managerId);
      const coverage=managementCoverage(state,dept.id);
      const policy=policyFor(state,dept.id);
      const isSelected=dept.id===selected?.id;
      const permissionCount=policy?.permissions?.length||0;
      const permissionTotal=DEPARTMENT_PERMISSIONS[dept.id]?.filter(action=>
        action!=='allocate-resources' || state.otherGame).length||0;
      return '<tr class="manager-table-row' + (isSelected ? ' is-selected' : '') +
        '" data-manager-department="' + dept.id + '">' +
        '<th scope="row">' + esc(dept.name) + '</th>' +
        '<td class="manager-table-head">' + (head ?
          '<strong>' + esc(head.name) + '</strong><small>' + esc(roleLabel(head.role)) +
          ' · Skill ' + head.skill + '/5</small>' : '<span class="mu">Not appointed</span>') +
        '</td><td>' + (head ? (coverage.available ? 'Available' :
          esc(coverage.reason)) : 'CEO-managed') + '</td>' +
        '<td>' + esc(modeNames[policy?.mode]||'Manual') +
          (!head && policy?.mode!=='manual' ? ' (inactive)' : '') + '</td>' +
        '<td>' + permissionCount + ' / ' + permissionTotal + ' enabled</td>' +
        '<td><button type="button" class="bt manager-row-action' +
          (isSelected ? ' on' : '') + '" onclick="selectManagerDepartment(\'' +
          dept.id + '\')" aria-haspopup="dialog" aria-pressed="' +
          isSelected + '">' + (head ? 'Manage' : 'Appoint') + '</button></td></tr>';
    }).join('') + '</tbody></table></div></section>' +
    managerActivityHistory(state);
}
function focusManagerRow(id) {
  const button=document.querySelector?.('#main [data-manager-department="' + id +
    '"] .manager-row-action');
  button?.focus?.({preventScroll:true});
}
function closeManagerDialog(id) {
  runtime.managerDialogDepartment=null;
  runtime.managerDialogRefresh=null;
  mclose();
  focusManagerRow(id);
}
function showManagerDialog(id,refresh=false) {
  const state=runtime.S;
  const department=departmentRoster(state).find(item=>item.id===id);
  if(!department) return false;
  const previous=refresh ? document.querySelector?.('#md > .manager-config-dialog') : null;
  const scrollTop=previous?.scrollTop||0;
  const expanded=Array.from(previous?.querySelectorAll?.('details[data-detail-key][open]')||[])
    .map(detail=>detail.dataset.detailKey);
  const employees=state.staff?.employees||[];
  const candidates=(state.staff?.candidates||[]).filter(item=>
    acceptsManagerApplicant(department.id,item.role));
  const isHead=!!department.managerId;
  modal((isHead ? 'Manage ' : 'Appoint manager · ') + esc(department.name),
    managerDetails(state,department,employees,candidates),
    [['Close',()=>{runtime.managerDialogDepartment=null;
      runtime.managerDialogRefresh=null;focusManagerRow(id);}]],'manager-config-dialog');
  runtime.managerDialogDepartment=id;
  runtime.managerDialogRefresh=()=>showManagerDialog(id,true);
  const dialog=document.querySelector?.('#md > .manager-config-dialog');
  if(dialog){
    if(refresh){
      dialog.scrollTop=scrollTop;
      for(const detail of dialog.querySelectorAll?.('details[data-detail-key]')||[])
        if(expanded.includes(detail.dataset.detailKey)) detail.open=true;
    } else dialog.querySelector?.('select,button')?.focus?.({preventScroll:true});
    dialog.addEventListener?.('keydown',event=>{
      if(event.key!=='Escape') return;
      event.preventDefault();event.stopPropagation();
      closeManagerDialog(id);
    });
  }
  return true;
}
function selectManagerDepartment(id) {
  const state=runtime.S;
  if(!departmentRoster(state).some(dept=>dept.id===id)) return false;
  state.ui ||= {};
  state.ui.managerSelectedDepartment=id;
  state.ui.managerError='';
  state.ui.managerMessage='';
  R();
  return showManagerDialog(id);
}
function message(result,success) {
  const state=runtime.S;
  state.ui ||= {};
  state.ui.managerError=result?.ok ? '' : result.error || 'Manager action failed.';
  state.ui.managerMessage=result?.ok ? success : '';
  R();hud();
  runtime.managerDialogRefresh?.();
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
export function findManagerApplicants() {
  if (!runtime.managerDialogDepartment || !runtime.modalOpen) return false;
  return message(refreshCandidates(runtime.S),'Candidate list ready.');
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
export { managerScreen, selectManagerDepartment, promoteDepartmentHead, hireDepartmentHead,
  dismissDepartmentHead, coachDepartmentHead };
