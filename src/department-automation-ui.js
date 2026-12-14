// CEO-reviewed manager permissions and optional action tools.
// Department KPIs remain separate, read-only screens.
import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud } from './ui.js';
import { DEPARTMENTS } from './organization-model.js';
import { MARKETING_ACTIVITIES } from './marketing-activities.js';
import { AUTOMATION_MODES, DEPARTMENT_PERMISSIONS, policyFor,
  setDepartmentAutomationPolicy, submitManagerAction, pendingManagerRequests,
  reviewManagerRequest } from './department-automation.js';

const money = v => '$' + Math.round(v || 0).toLocaleString('en-US');
const actionLabels = Object.freeze({
  'work-recovery': ['Adjust workload', 'Switch this department to recovery or balanced work.'],
  'burnout-case': ['Handle burnout', 'Schedule recovery for an employee with an open burnout case.'],
  leave: ['Approve leave', 'Schedule an eligible employee leave request.'],
  coaching: ['Coach employees', 'Provide mentoring when its cooldown allows.'],
  training: ['Train employees', 'Start an eligible specialist training course.'],
  hiring: ['Hire employees', 'Recruit a candidate through the normal hiring process.'],
  'start-qa': ['Start release QA', 'Start testing only after the CEO approves a completed package.'],
  campaign: ['Run marketing', 'Start an available campaign for an approved game or update.']
});
const modeLabels = Object.freeze({
  manual:'Manual — CEO decides',
  assisted:'Assisted — Manager suggests',
  supervised:'Supervised — CEO approves',
  autonomous:'Autonomous — Manager acts'
});
const actionName = key => actionLabels[key]?.[0] || key;

function reviewRows(state,limit=14) {
  const rows=(state.departmentAutomation?.requests||[]).filter(row =>
    ['pending','suggested'].includes(row.status)).slice(-limit).reverse();
  return rows.length ?
    '<div class="staff-table-scroll" role="region" aria-label="Manager action requests" tabindex="0">' +
    '<table class="staff-table"><thead><tr><th>Department</th><th>Manager request</th>' +
    '<th>Cost</th><th>Decision</th></tr></thead><tbody>' +
    rows.map(row => '<tr data-manager-request="' + row.id + '"><td>' + esc(row.department) +
      '</td><td><b>' + esc(actionName(row.action)) + '</b><small>Week ' +
      (Math.floor(row.day/7)+1) + ' · ' + esc(row.status) +
      '</small></td><td>' + money(row.cost) + '</td><td><div class="workspace-actions">' +
      '<button type="button" class="bt on" onclick="reviewDepartmentAction(' +
      row.id + ',\'approve\')">Approve</button>' +
      '<button type="button" class="bt" onclick="reviewDepartmentAction(' +
      row.id + ',\'reject\')">Reject</button></div></td></tr>').join('') +
    '</tbody></table></div>' :
    '<p class="mu">No manager actions need review.</p>';
}
function executiveAutomationInbox(state) {
  const rows=pendingManagerRequests(state);
  if (!rows.length) return '';
  return '<section class="c workspace-panel ceo-manager-inbox" data-ceo-manager-approvals>'+
    '<div class="workspace-header"><h3>Manager approvals</h3><span class="research-status">'+
    rows.length+' pending</span></div>' + reviewRows(state,8) +
    '<div class="workspace-actions"><button type="button" class="bt" onclick="selectTrainingTab(\'managers\')">'+
    'Open Managers</button></div></section>';
}
function managerPolicyControls(state,id) {
  const p=policyFor(state,id);
  if (!p) return '';
  return '<div class="manager-policy-controls" data-policy-department="' + id + '">' +
    '<h5>Delegation</h5>' +
    '<label class="config-field" for="auto-mode-' + id + '"><span>Decision mode</span>' +
    '<select id="auto-mode-' + id + '">' +
    AUTOMATION_MODES.map(mode => '<option value="' + mode + '"' +
      (mode===p.mode ? ' selected' : '') + '>' + esc(modeLabels[mode]) + '</option>').join('') +
    '</select></label>' +
    '<fieldset class="manager-permissions"><legend>Manager permissions</legend>' +
    DEPARTMENT_PERMISSIONS[id].map(action =>
      '<label class="manager-permission-row" for="auto-permission-' + id + '-' + action + '">' +
      '<span class="manager-permission-copy"><strong>' + esc(actionName(action)) +
      '</strong><small>' + esc(actionLabels[action][1]) + '</small></span>' +
      '<input type="checkbox" id="auto-permission-' + id + '-' + action + '"' +
      (p.permissions.includes(action) ? ' checked' : '') + '></label>').join('') +
    '</fieldset><button type="button" class="bt on" onclick="saveDepartmentPolicy(\'' +
    id + '\')">Save permissions</button></div>';
}
function managerApprovalQueue(state) {
  const requests=(state.departmentAutomation?.requests||[]).filter(row =>
    ['pending','suggested'].includes(row.status));
  if (!requests.length) return '';
  const urgent=requests.filter(row => row.status==='pending').length;
  return '<section class="c workspace-panel" data-management-requests>' +
    '<div class="workspace-header"><h3>Manager requests</h3><span class="research-status">' +
    (urgent ? urgent + ' awaiting CEO approval' : requests.length + ' suggestion(s)') +
    '</span></div>' + reviewRows(state) + '</section>';
}
function managerAutomationExtras(state) {
  const employees=state.staff?.employees||[];
  const candidates=state.staff?.candidates||[];
  const active=(state.releasePlans||[]).find(p=>p.status==='draft');
  const burnout=(state.employeeWellbeing?.cases||[]).find(c=>c.status==='open' && c.type==='burnout');
  const audit=(state.departmentAutomation?.audit||[]).slice(-18).reverse();
  return '<details class="c workspace-panel manager-extra" data-management-actions data-detail-key="manager-actions">' +
    '<summary>Request a specific action</summary>' +
    '<p class="mu">Use this when you want a manager to consider a specific task. ' +
    'The decision mode and checked permissions above still apply.</p>' +
    '<div class="workspace-grid"><article class="config-frame"><h4>People</h4>' +
    '<label class="config-field"><span>Employee</span><select id="manager-action-employee">' +
    employees.map(e => '<option value="' + e.id + '">' + esc(e.name) +
      ' · ' + esc(e.role) + '</option>').join('') + '</select></label>' +
    '<div class="workspace-actions">' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'coaching\')">Coach</button>' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'training\')">Train</button>' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'leave\')">Recovery leave</button>' +
    (burnout ? '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'burnout-case\')">' +
      'Handle burnout case</button>' : '') + '</div>' +
    '<label class="config-field"><span>Applicant</span><select id="manager-action-candidate">' +
    candidates.filter(c=>c.role!=='advisor').map(c =>
      '<option value="' + c.id + '">' + esc(c.name) + ' · ' + esc(c.role) +
      ' · ' + money(c.fee) + '</option>').join('') + '</select></label>' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'hiring\')"' +
    (candidates.some(c=>c.role!=='advisor') ? '' : ' disabled') + '>Recruit</button></article>' +
    '<article class="config-frame"><h4>QA</h4>' +
    '<p class="mu">Release QA requires an approved, ready package.</p>' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'qa\',\'start-qa\')"' +
    (active ? '' : ' disabled') + '>Start release QA</button>' +
    '<h4>Marketing</h4>' +
    '<label class="config-field"><span>Campaign</span><select id="manager-action-campaign">' +
    MARKETING_ACTIVITIES.filter(a=>a.phases.includes(state.ph)).map(a=>
      '<option value="' + a.id + '">' + esc(a.name) + ' · ' + money(a.cost) +
      '</option>').join('') + '</select></label>' +
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'marketing\',\'campaign\')">' +
    'Start campaign</button></article></div></details>' +
    '<details class="c workspace-panel manager-extra" data-management-audit data-detail-key="manager-audit">' +
    '<summary>Recent management activity</summary>' +
    (audit.length ? '<div class="department-observations">' + audit.map(entry =>
      '<div><span>Week ' + (Math.floor(entry.day/7)+1) + ' · ' +
      esc(entry.department) + ' · ' + esc(entry.action) + '</span><b>' +
      esc(entry.outcome) + ' · ' + money(entry.cost) + '</b></div>').join('') +
      '</div>' : '<p class="mu">No actions recorded yet.</p>') +
    '</details>';
}
function answer(result,text) {
  const state=runtime.S;
  state.ui ||= {};
  state.ui.managerError=result?.ok?'':result?.error||'Unable to process manager request.';
  state.ui.managerMessage=result?.ok?text:'';
  R();hud();
  return !!result?.ok;
}
function saveDepartmentPolicy(id) {
  const read = name => document.querySelector('#' + name);
  const settings={mode:read('auto-mode-' + id)?.value,
    permissions:(DEPARTMENT_PERMISSIONS[id] || []).filter(action =>
      !!read('auto-permission-' + id + '-' + action)?.checked)};
  const result=setDepartmentAutomationPolicy(runtime.S,id,settings);
  return answer(result,result.ok?'Manager permissions saved.':'');
}
function requestDepartmentRoutine(dept,action) {
  const state=runtime.S;
  const number=id => Number(document.querySelector('#'+id)?.value);
  const employeeId=number('manager-action-employee');
  const payload=action==='coaching'||action==='training'?{employeeId}:
    action==='leave'?{employeeId,type:'recovery',
      startWeek:Math.floor(Math.max(0,state.d||0)/7)+2,weeks:1}:
    action==='hiring'?{candidateId:number('manager-action-candidate')}:
    action==='burnout-case'?{caseId:(state.employeeWellbeing?.cases||[])
      .find(c=>c.status==='open' && c.type==='burnout')?.id}:
    action==='start-qa'?{planId:(state.releasePlans||[])
      .find(p=>p.status==='draft')?.id}:
    action==='campaign'?{activityId:document.querySelector('#manager-action-campaign')?.value}:
    action==='work-recovery'?{mode:'recovery'}:{};
  const result=submitManagerAction(state,dept,action,payload);
  return answer(result,result.ok?(result.duplicate?'This action was already proposed or completed.':
    result.executed?'Manager completed the permitted action.':
      'Manager request recorded for CEO review.'):'');
}
function reviewDepartmentAction(id,decision) {
  const result=reviewManagerRequest(runtime.S,Number(id),decision);
  return answer(result,result.ok?'CEO decision recorded.':'');
}
export { managerPolicyControls, managerApprovalQueue, managerAutomationExtras,
  executiveAutomationInbox, saveDepartmentPolicy, requestDepartmentRoutine, reviewDepartmentAction };
