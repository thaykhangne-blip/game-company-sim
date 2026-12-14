// One leadership workspace owns policy configuration and request review.
// Department KPI screens remain read-only.
import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud } from './ui.js';
import { DEPARTMENTS } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { MARKETING_ACTIVITIES } from './marketing-activities.js';
import { AUTOMATION_MODES, DEPARTMENT_PERMISSIONS, policyFor,
  setDepartmentAutomationPolicy, submitManagerAction, pendingManagerRequests,
  reviewManagerRequest } from './department-automation.js';

const money = v => '$'+Math.round(v||0).toLocaleString('en-US');
const label = v => ({'work-recovery':'Recovery workload','burnout-case':'Burnout case recovery',
  leave:'Employee leave',coaching:'Mentoring',training:'Specialist training',
  hiring:'Recruitment','start-qa':'Start approved QA',campaign:'Marketing campaign'})[v] || v;
function reviewRows(state,limit=14) {
  const rows=(state.departmentAutomation?.requests||[]).filter(row =>
    ['pending','suggested'].includes(row.status)).slice(-limit).reverse();
  return rows.length ?
    '<div class="staff-table-scroll" role="region" aria-label="Manager action requests" tabindex="0">' +
    '<table class="staff-table"><thead><tr><th>Department</th><th>Manager request</th>' +
    '<th>Cost</th><th>Authorization</th></tr></thead><tbody>' +
    rows.map(row => '<tr data-manager-request="'+row.id+'"><td>'+esc(row.department)+
      '</td><td><b>'+esc(label(row.action))+'</b><small>Week '+
      (Math.floor(row.day/7)+1)+' · '+esc(row.status)+'</small></td><td>'+
      money(row.cost)+'</td><td><div class="workspace-actions">' +
      '<button type="button" class="bt on" onclick="reviewDepartmentAction('+
      row.id+',\'approve\')">Approve</button>' +
      '<button type="button" class="bt" onclick="reviewDepartmentAction('+
      row.id+',\'reject\')">Reject</button></div></td></tr>').join('') +
    '</tbody></table></div>' :
    '<p class="mu">No outstanding manager actions. Autonomous work stays within the limits below.</p>';
}
function executiveAutomationInbox(state) {
  const rows=pendingManagerRequests(state);
  if (!rows.length) return '';
  return '<section class="c workspace-panel ceo-manager-inbox" data-ceo-manager-approvals>'+
    '<div class="workspace-header"><h3>Manager approvals</h3><span class="research-status">'+
    rows.length+' pending</span></div>' + reviewRows(state,8) +
    '<div class="workspace-actions"><button type="button" class="bt" onclick="selectTrainingTab(\'managers\')">'+
    'Open leadership policies &amp; full audit</button></div></section>';
}
function managerAutomationScreen(state) {
  const policy=state.departmentAutomation;
  const employees=state.staff?.employees||[];
  const candidates=state.staff?.candidates||[];
  const week=Math.floor(Math.max(0,state.d||0)/7)+1;
  const active=(state.releasePlans||[]).find(p=>p.status==='draft');
  const burnout=(state.employeeWellbeing?.cases||[]).find(c=>c.status==='open' && c.type==='burnout');
  const pending=policy?.requests?.filter(row=>['pending','suggested'].includes(row.status))||[];
  const audit=(policy?.audit||[]).slice(-18).reverse();
  return '<section class="c workspace-panel" data-management-policies><div class="workspace-header">' +
    '<div><h3>Manager autonomy &amp; spending</h3><p class="mu">No permissions are enabled by default. '+
    'All production scope, QA pass, publication and executive strategy remain under the existing CEO gates.</p></div>'+
    '<span class="research-status">'+pending.length+' requests</span></div>'+
    '<div class="workspace-grid">'+DEPARTMENTS.map(dept=>{
      const p=policyFor(state,dept.id),cover=managementCoverage(state,dept.id);
      const disabled=!cover.available;
      const spent=policy?.spent?.week===week ? policy.spent.departments[dept.id] : 0;
      return '<article class="config-frame" data-policy-department="'+dept.id+'">'+
        '<div class="workspace-header"><h4>'+esc(dept.name)+'</h4>'+
        '<span class="research-status">'+esc(cover.reason)+'</span></div>'+
        '<label class="config-field" for="auto-mode-'+dept.id+'"><span>Authorization level</span>'+
        '<select id="auto-mode-'+dept.id+'">'+AUTOMATION_MODES.map(mode=>
          '<option value="'+mode+'"'+(mode===p.mode?' selected':'')+'>'+
          mode.charAt(0).toUpperCase()+mode.slice(1)+'</option>').join('')+
        '</select></label><div class="workspace-grid">'+
        '<label class="config-field" for="auto-week-'+dept.id+'"><span>Weekly spending ceiling ($)</span>'+
          '<input type="number" id="auto-week-'+dept.id+'" min="0" max="1000000" step="1" value="'+p.weeklyLimit+'"></label>'+
        '<label class="config-field" for="auto-action-'+dept.id+'"><span>Single action ceiling ($)</span>'+
          '<input type="number" id="auto-action-'+dept.id+'" min="0" max="1000000" step="1" value="'+p.actionLimit+'"></label></div>'+
        '<fieldset class="config-frame"><legend>Permitted actions</legend>'+
        DEPARTMENT_PERMISSIONS[dept.id].map(action=>
          '<label class="workspace-policy-choice"><input type="checkbox" id="auto-permission-'+dept.id+'-'+action+
          '"'+(p.permissions.includes(action)?' checked':'')+'> '+esc(label(action))+'</label>').join('')+
        '</fieldset><p class="mu">Spent this week: '+money(spent)+' / '+money(p.weeklyLimit)+
        '. '+(disabled?'No available manager; all actions remain manual.':'Manager available for policy-controlled decisions.')+'</p>'+
        '<button type="button" class="bt on" onclick="saveDepartmentPolicy(\''+dept.id+'\')">'+
        'Save CEO policy</button></article>';
    }).join('')+'</div></section>'+
    '<section class="c workspace-panel" data-management-actions><div class="workspace-header">'+
    '<h3>Request a manager action</h3><span class="research-status">Uses actual game actions</span></div>'+
    '<p class="mu">Assisted mode records suggestions; Supervised mode pauses for approval; Autonomous mode executes only permitted, affordable actions or escalates them. Disabling a policy leaves existing CEO controls available.</p>'+
    '<div class="workspace-grid"><article class="config-frame"><h4>HR &amp; wellbeing</h4>'+
    '<label class="config-field"><span>Employee</span><select id="manager-action-employee">'+
    employees.map(e=>'<option value="'+e.id+'">'+esc(e.name)+' · '+esc(e.role)+'</option>').join('')+
    '</select></label><div class="workspace-actions">'+
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'coaching\')">Propose mentoring</button>'+
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'training\')">Propose training</button>'+
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'leave\')">Propose recovery leave</button>'+
    (burnout?'<button type="button" class="bt on" onclick="requestDepartmentRoutine(\'hr\',\'burnout-case\')">Handle burnout case</button>':'')+
    '</div><label class="config-field"><span>Applicant</span><select id="manager-action-candidate">'+
    candidates.filter(c=>c.role!=='advisor').map(c=>'<option value="'+c.id+'">'+esc(c.name)+' · '+esc(c.role)+
    ' · '+money(c.fee)+'</option>').join('')+'</select></label>'+
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'hr\',\'hiring\')"'+
    (candidates.some(c=>c.role!=='advisor')?'':' disabled')+'>Propose recruitment</button></article>'+
    '<article class="config-frame"><h4>Release readiness</h4>'+
    '<p class="mu">QA can be started only for a packaged, CEO-approved live update. Managers cannot waive QA or release rules.</p>'+
    '<button type="button" class="bt" onclick="requestDepartmentRoutine(\'qa\',\'start-qa\')"'+
    (active?'':' disabled')+'>Propose Release QA</button>'+
    '<h4>Marketing &amp; community</h4>'+
    '<label class="config-field"><span>Activity</span><select id="manager-action-campaign">'+
    MARKETING_ACTIVITIES.filter(a=>a.phases.includes(state.ph)).map(a=>
      '<option value="'+a.id+'">'+esc(a.name)+' · '+money(a.cost)+'</option>').join('')+
    '</select></label><button type="button" class="bt" onclick="requestDepartmentRoutine(\'marketing\',\'campaign\')">Propose campaign</button>'+
    '</article></div></section>'+
    '<section class="c workspace-panel" data-management-requests><div class="workspace-header">'+
    '<h3>Executive action review</h3><span class="research-status">'+pending.length+' pending or suggested</span></div>'+
    reviewRows(state)+ '</section>'+
    '<section class="c workspace-panel" data-management-audit><h3>Management audit</h3>'+
    (audit.length?'<div class="department-observations">'+audit.map(a=>
      '<div><span>Week '+(Math.floor(a.day/7)+1)+' · '+esc(a.department)+
      ' · '+esc(a.action)+'</span><b>'+esc(a.outcome)+' · '+money(a.cost)+'</b></div>').join('')+'</div>':
      '<p class="mu">Recorded policy changes, CEO decisions and manager actions will appear here.</p>')+
    '</section>';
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
  const read = name => document.querySelector('#'+name);
  const policy={mode:read('auto-mode-'+id)?.value,
    weeklyLimit:Number(read('auto-week-'+id)?.value),
    actionLimit:Number(read('auto-action-'+id)?.value),
    permissions:(DEPARTMENT_PERMISSIONS[id]||[]).filter(action =>
      !!read('auto-permission-'+id+'-'+action)?.checked)};
  const result=setDepartmentAutomationPolicy(runtime.S,id,policy);
  return answer(result,result.ok?'CEO automation policy saved.':'');
}
function requestDepartmentRoutine(dept,action) {
  const state=runtime.S;
  const number=id=>Number(document.querySelector('#'+id)?.value);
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
    result.executed?'Manager executed within approved limits.':'Manager recommendation submitted for CEO review.'):'');
}
function reviewDepartmentAction(id,decision) {
  const result=reviewManagerRequest(runtime.S,Number(id),decision);
  return answer(result,result.ok?'CEO decision recorded in the management audit.':'');
}
export { managerAutomationScreen, executiveAutomationInbox,
  saveDepartmentPolicy, requestDepartmentRoutine, reviewDepartmentAction };
