// CEO-reviewed delegation permissions and management history.
// Department KPIs remain separate, read-only screens.
import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud } from './ui.js';
import { AUTOMATION_MODES, DEPARTMENT_PERMISSIONS, policyFor,
  setDepartmentAutomationPolicy, pendingManagerRequests,
  reviewManagerRequest } from './department-automation.js';

const money = v => '$' + Math.round(v || 0).toLocaleString('en-US');
const actionLabels = Object.freeze({
  'allocate-resources': ['Balance project reserves', 'Review both games each week. This manager takes over allocation for the studio.'],
  'learn-feature': ['Learn features with RP', 'Choose up to one feature each live week. Prioritize unfinished tiers and weak areas. Autonomous mode spends available project RP.'],
  'work-recovery': ['Adjust workload', 'Switch this department to recovery or balanced work.'],
  'launch-stages': ['Configure launch stages'],
  'launch-roster': ['Build launch roster'],
  'commission-content': ['Commission approved update scope', 'Create and package approved work within the update budget.'],
  'burnout-case': ['Handle burnout', 'Schedule recovery for an employee with an open burnout case.'],
  'resolve-cases': ['Resolve HR cases', 'Resolve eligible cases automatically in Autonomous mode. Only the CEO can accept a departure.'],
  leave: ['Approve leave', 'Schedule an eligible employee leave request.'],
  coaching: ['Coach employees', 'Provide mentoring when its cooldown allows.'],
  training: ['Train employees', 'Start an eligible specialist training course.'],
  hiring: ['Hire employees', 'Recruit a candidate through the normal hiring process.'],
  'team-rotation': ['Rotate functional teams', 'Switch overloaded teams from all-hands work to the alternating recovery schedule.'],
  internship: ['Recruit interns', 'Hire paid interns in overloaded functions when a permanent mentor and sufficient funds are available.'],
  outsourcing: ['Manage outsourcing', 'Enable budget-limited outsourcing when approved update work exceeds available team capacity.'],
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
const internshipRoles = {des:'Design',art:'Art',eng:'Engineering',cm:'Community',
  tester:'QA',ops:'Live Operations',marketing:'Marketing'};
function actionDetail(row) {
  if(row.action==='learn-feature')return row.label;
  if (row.action==='allocate-resources') return 'Apply current project needs across both games';
  if (row.action==='internship')
    return (internshipRoles[row.payload?.role]||'Specialist')+' · 12-week internship';
  if (row.action==='team-rotation')
    return row.payload?.rotation==='automatic'?'Alternate A/B teams':'All hands';
  if (row.action==='outsourcing')
    return row.payload?.outsourcing==='auto'?'Enable weekly overflow contracts':
      'Disable overflow contracts';
  return '';
}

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
      (actionDetail(row) ? ' · ' + esc(actionDetail(row)) : '') +
      '</small></td><td>' + (row.action==='learn-feature'?esc(row.payload.rp)+' RP':money(row.cost)) + '</td><td><div class="workspace-actions">' +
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
  const labels={...actionLabels};
  if (id==='development') labels['commission-content']=[
    'Configure launch stages, build the roster and commission updates',
    'In Supervised or Autonomous mode, the manager uses your framework to order Standard characters and weapons within the CEO budget.'
  ];
  if (id==='qa') labels['commission-content']=[
    'Configure launch QA and commission patches',
    'Supervised or Autonomous managers plan the launch QA stage and package approved quality patches.'
  ];
  return '<div class="manager-policy-controls" data-policy-department="' + id + '">' +
    '<h5>Delegation</h5>' +
    '<label class="config-field" for="auto-mode-' + id + '"><span>Decision mode</span>' +
    '<select id="auto-mode-' + id + '">' +
    AUTOMATION_MODES.map(mode => '<option value="' + mode + '"' +
      (mode===p.mode ? ' selected' : '') + '>' + esc(modeLabels[mode]) + '</option>').join('') +
    '</select></label>' +
    '<fieldset class="manager-permissions"><legend>Manager permissions</legend>' +
    DEPARTMENT_PERMISSIONS[id].filter(action=>action!=='allocate-resources' || state.otherGame).map(action =>
      '<label class="manager-permission-row" for="auto-permission-' + id + '-' + action + '">' +
      '<span class="manager-permission-copy"><strong>' + esc(labels[action][0]) +
      '</strong><small>' + esc(labels[action][1]) + '</small></span>' +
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
function managerActivityHistory(state) {
  const requests=state.departmentAutomation?.requests||[];
  const detail=entry=>{
    const row=entry.action==='learn-feature' && requests.find(r=>r.id===entry.requestId);
    return row?esc(row.label)+' · '+esc(row.payload.rp)+' RP':money(entry.cost);
  };
  const audit=(state.departmentAutomation?.audit||[]).slice(-18).reverse();
  return     '<details class="c workspace-panel manager-extra" data-management-audit data-detail-key="manager-audit">' +
    '<summary>Recent management activity</summary>' +
    (audit.length ? '<div class="department-observations">' + audit.map(entry =>
      '<div><span>Week ' + (Math.floor(entry.day/7)+1) + ' · ' +
      esc(entry.department) + ' · ' + esc(actionName(entry.action)) + '</span><b>' +
      esc(entry.outcome) + ' · ' + detail(entry) + '</b></div>').join('') +
      '</div>' : '<p class="mu">No actions recorded yet.</p>') +
    '</details>';
}
function answer(result,text) {
  const state=runtime.S;
  state.ui ||= {};
  state.ui.managerError=result?.ok?'':result?.error||'Unable to process manager request.';
  state.ui.managerMessage=result?.ok?text:'';
  R();hud();
  runtime.managerDialogRefresh?.();
  return !!result?.ok;
}
function saveDepartmentPolicy(id) {
  const read = name => document.querySelector('#' + name);
  const settings={mode:read('auto-mode-' + id)?.value,
    permissions:(DEPARTMENT_PERMISSIONS[id] || []).filter(action =>
      !!read('auto-permission-' + id + '-' + action)?.checked)};
  const result=setDepartmentAutomationPolicy(runtime.S,id,settings);
  const handled=result?.handled||0;
  const note='Manager permissions saved.' +
    (result.stages ? ' Configured '+result.stages+' launch stage'+(result.stages===1?'':'s')+'.' : '') +
    (result.roster ? ' Queued '+result.roster+' roster item'+(result.roster===1?'':'s')+'.' : '') +
    (handled ? ' ' + handled + ' HR case(s) ' +
      (settings.mode==='autonomous' ? 'resolved.' : 'submitted for review.') : '') +
    (result?.workforceActions ? ' ' + result.workforceActions +
      ' team action(s) ' + (settings.mode==='autonomous' ? 'completed.' :
        'submitted for review.') : '');
  return answer(result,result.ok?note:'');
}
function reviewDepartmentAction(id,decision) {
  const result=reviewManagerRequest(runtime.S,Number(id),decision);
  return answer(result,result.ok?'CEO decision recorded.':'');
}
export { managerPolicyControls, managerApprovalQueue, managerActivityHistory,
  executiveAutomationInbox, saveDepartmentPolicy, reviewDepartmentAction };
