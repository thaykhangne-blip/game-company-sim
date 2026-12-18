import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, staffPayroll } from '../src/studio-staff.js';
import { migrateWorkforce, validWorkforce, setTeamRotation, setOutsourcing } from '../src/workforce-teams.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing, validEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { selectManagerDepartment } from '../src/manager-ui.js';
import { setSpeed } from '../src/simulation.js';
import { mc } from '../src/ui.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { selectTrainingTab, selectTab, selectCEOTab } from '../src/navigation.js';
import { departmentMetrics } from '../src/department-dashboard.js';
import { pendingDecision } from '../src/pending-decision.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';
import {
  initialDepartmentAutomation, migrateDepartmentAutomation, validDepartmentAutomationState,
  policyFor, setDepartmentAutomationPolicy, actionQuote, submitManagerAction,
  reviewManagerRequest, pendingManagerRequests, advanceDepartmentAutomationWeek
} from '../src/department-automation.js';

function studio(t, dept='hr') {
  const {state}=gameFixture(t,3);
  state.st={des:2,art:1,eng:1,cm:1};
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);
  const employee=state.staff.employees.find(e=>e.role==='des');
  if(dept!=='development') state.organization.assignments[employee.id]=dept;
  const hired=appointManager(state,dept,employee.id);
  assert.equal(hired.ok,true,hired.error);
  return {state,manager:employee};
}
function permit(state,dept,mode,permissions) {
  const r=setDepartmentAutomationPolicy(state,dept,{mode,permissions});
  assert.equal(r.ok,true,r.error);
}
test('old saves migrate to fully manual six-department policies with no work or charges', t => {
  const {state}=gameFixture(t);
  const snapshot=JSON.stringify(state);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(policyFor(state,'hr').mode,'manual');
  assert.deepEqual(initialDepartmentAutomation().policies.hr.permissions,[]);
  assert.equal(JSON.stringify(state),snapshot);
  migrateDepartmentAutomation(state);
  const migrated=JSON.stringify(state);
  migrateDepartmentAutomation(state);
  assert.equal(JSON.stringify(state),migrated);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(advanceDepartmentAutomationWeek(state).changed,false);
  assert.equal(JSON.stringify(state),migrated,'manual-only mode never changes the simulation');
});
test('only appointed and available heads can submit allowed actions', t => {
  const {state,manager}=studio(t);
  const snapCash=state.cash;
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,false);
  permit(state,'hr','supervised',['coaching']);
  assert.equal(submitManagerAction(state,'qa','coaching',{employeeId:manager.id}).ok,false);
  assert.equal(submitManagerAction(state,'hr','training',{employeeId:manager.id}).ok,false);
  assert.equal(state.cash,snapCash,'policy configuration and denied actions are side-effect free');
  state.employeeWellbeing.employees[manager.id].leave={
    type:'recovery',startWeek:11,endWeek:11,weeks:1,approvedWeek:11};
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,false);
});
test('supervised requests pause game, CEO approval uses canonical coaching only once', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','supervised',['coaching']);
  const before=state.cash;
  const result=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.request.status,'pending');
  assert.equal(state.cash,before);
  assert.equal(pendingDecision(state).kind,'manager-approval');
  const another=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(another.duplicate,true);
  assert.equal(pendingManagerRequests(state).length,1);
  const review=reviewManagerRequest(state,result.request.id,'approve');
  assert.equal(review.ok,true,review.error);
  assert.equal(state.cash,before-650);
  assert.equal(result.request.status,'approved');
  assert.equal(pendingManagerRequests(state).length,0);
  assert.equal(reviewManagerRequest(state,result.request.id,'approve').ok,false);
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).duplicate,true);
  assert.equal(state.cash,before-650);
  assert.equal(validDepartmentAutomationState(state),true);
});
test('autonomous permitted actions run without artificial spending limits but still require cash', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','autonomous',['coaching']);
  const before=state.cash;
  const result=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.executed,true);
  assert.equal(result.request.status,'approved');
  assert.equal(state.cash,before-650);
  assert.equal(pendingManagerRequests(state).length,0);
  const another=state.staff.employees.find(e => e.id!==manager.id);
  state.cash=0;
  const rejected=submitManagerAction(state,'hr','coaching',{employeeId:another.id});
  assert.equal(rejected.ok,false,'canonical game affordability still applies');
  assert.equal(state.cash,0);
  assert.equal(state.departmentAutomation.requests.length,1);
  assert.equal(validDepartmentAutomationState(state),true);
});
test('autonomous permitted actions charge once and action history survives JSON reload', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','autonomous',['coaching']);
  const before=state.cash;
  const result=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.executed,true);
  assert.equal(state.cash,before-650);
  assert.equal(state.departmentAutomation.policies.hr.weeklyLimit,undefined);
  assert.equal(state.departmentAutomation.policies.hr.actionLimit,undefined);
  assert.equal(state.departmentAutomation.audit.at(-1).outcome,'executed');
  assert.equal(validDepartmentAutomationState(state),true);
  const again=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(again.duplicate,true);
  assert.equal(state.cash,before-650);
  const json=JSON.stringify(state);
  assert.equal(load(json),true,'persisted policy and audit must pass existing save validation');
  assert.equal(validDepartmentAutomationState(runtime.S),true);
  assert.equal(submitManagerAction(runtime.S,'hr','coaching',{employeeId:manager.id}).duplicate,true);
});
test('weekly auto recovery resolves only existing burnout cases and never repeats after reload', t => {
  const {state,manager}=studio(t);
  const employee=state.staff.employees.find(e=>e.id!==manager.id);
  const week=Math.floor(state.d/7)+1;
  const hr=state.employeeWellbeing;
  hr.cases.push({id:hr.nextCaseId++,employeeId:employee.id,
    type:'burnout',week,status:'open'});
  permit(state,'hr','autonomous',['burnout-case']);
  const before=state.cash;
  const tick=advanceDepartmentAutomationWeek(state);
  assert.equal(tick.ok,true);
  assert.equal(tick.count,1);
  assert.equal(hr.cases[0].status,'resolved');
  assert.equal(hr.employees[employee.id].leave.startWeek,week+1);
  assert.equal(state.cash,before);
  assert.equal(advanceDepartmentAutomationWeek(state).changed,false);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(pendingManagerRequests(state).length,0);
});
test('no manager or manual mode cannot silently initiate marketing or QA work', t => {
  const {state}=studio(t);
  permit(state,'hr','manual',[]);
  assert.equal(actionQuote(state,'qa','start-qa',{planId:999}).ok,false);
  assert.equal(actionQuote(state,'marketing','campaign',{activityId:'dev-diary'}).ok,false);
  assert.equal(submitManagerAction(state,'hr','burnout-case',{caseId:3}).ok,false);
  assert.equal(state.departmentAutomation.requests.length,0);
});
test('corrupted permissions and request IDs are rejected before accepting a save', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','assisted',['coaching']);
  const res=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(res.ok,true,res.error);
  const original=JSON.stringify(state);
  state.departmentAutomation.policies.hr.permissions.push('publish-release');
  assert.equal(validDepartmentAutomationState(state),false);
  assert.equal(load(JSON.stringify(state)),false);
  assert.equal(JSON.stringify(state).includes('publish-release'),true);
  state.departmentAutomation=JSON.parse(original).departmentAutomation;
  assert.equal(validDepartmentAutomationState(state),true);
  state.departmentAutomation.requests[0].id=state.departmentAutomation.nextRequestId;
  assert.equal(validDepartmentAutomationState(state),false);
});

test('approved marketing is committed once through canonical campaign accounting', t => {
  const {state}=studio(t,'marketing');
  migrateExecutivePlanning(state);
  const week=Math.floor(state.d/7)+1;
  const created=createUpdatePlan(state,'Audience campaign','major','minor',week+8);
  assert.equal(created.ok,true,created.error);
  const approved=approveExecutivePlan(state,created.plan.id);
  assert.equal(approved.ok,true,approved.error);
  permit(state,'marketing','autonomous',['campaign']);
  const beforeCash=state.cash;
  const historyBefore=state.marketingActivities.history.length;
  const first=submitManagerAction(state,'marketing','campaign',{activityId:'dev-diary'});
  assert.equal(first.ok,true,first.error);
  assert.equal(first.executed,true);
  assert.equal(state.cash,beforeCash-5000);
  assert.equal(state.marketingActivities.history[0].type,'dev-diary');
  assert.equal(state.marketingActivities.history.length,historyBefore+1);
  assert.equal(submitManagerAction(state,'marketing','campaign',{activityId:'dev-diary'}).duplicate,true);
  assert.equal(state.cash,beforeCash-5000);
  assert.equal(state.marketingActivities.history.length,historyBefore+1);
  assert.equal(validDepartmentAutomationState(state),true);
});
test('Manage and Appoint open a manager dialog without inserting an editor below the table', t => {
  const {state}=studio(t);
  permit(state,'hr','supervised',['coaching']);
  selectTrainingTab('managers');
  const main=globalThis.document.querySelector('#main');
  const md=globalThis.document.querySelector('#md');
  const view=main.innerHTML;
  assert.match(view,/data-manager-workspace/);
  assert.match(view,/data-management-policies/);
  assert.match(view,/data-manager-table/);
  assert.match(view,/data-management-audit/);
  assert.doesNotMatch(view,/data-management-actions|Request a specific action|requestDepartmentRoutine|manager-action-employee/);
  assert.equal((view.match(/class="manager-table-row/g)||[]).length,6);
  assert.equal((view.match(/data-manager-department=/g)||[]).length,6);
  assert.equal((view.match(/data-manager-editor=/g)||[]).length,0,
    'all manager editing controls stay outside the table');
  assert.equal(runtime.modalOpen,false);
  assert.equal(selectManagerDepartment('hr'),true);
  assert.equal(runtime.modalOpen,true);
  assert.equal(md.hidden,false);
  assert.match(md.innerHTML,/class="manager-config-dialog" role="dialog" aria-modal="true"/);
  assert.match(md.innerHTML,/data-manager-editor="hr"/);
  assert.match(md.innerHTML,/data-policy-department="hr"/);
  assert.match(md.innerHTML,/Save permissions/);
  assert.equal((md.innerHTML.match(/class="manager-permission-row"/g)||[]).length,10);
  assert.match(md.innerHTML,/Resolve HR cases/);
  assert.match(md.innerHTML,/Rotate functional teams/);
  assert.match(md.innerHTML,/Recruit interns/);
  assert.match(md.innerHTML,/Manage outsourcing/);
  assert.doesNotMatch(md.innerHTML,/Weekly spending ceiling|Single action ceiling|auto-week-|auto-action-/);
  assert.equal(selectManagerDepartment('finance'),true);
  assert.match(md.innerHTML,/data-manager-editor="finance"/);
  assert.match(md.innerHTML,/manager-hire-finance/);
  assert.doesNotMatch(md.innerHTML,/data-policy-department="hr"/);
  assert.equal(state.ui.managerSelectedDepartment,'finance');
  assert.equal(selectManagerDepartment('not-a-department'),false);
  assert.equal(state.ui.managerSelectedDepartment,'finance');
  assert.equal(selectManagerDepartment('hr'),true);
  assert.match(md.innerHTML,/data-policy-department="hr"/);
  assert.equal((main.innerHTML.match(/data-manager-editor=/g)||[]).length,0);
  mc(0);
  assert.equal(runtime.modalOpen,false);
  assert.equal(md.hidden,true);
  assert.equal(runtime.managerDialogRefresh,null);
  assert.equal(runtime.managerDialogDepartment,null);
  const hrStats=departmentMetrics(state,'hr');
  assert.ok(hrStats.details.some(row=>row[0]==='Management mode'&&row[1]==='supervised'));
  assert.ok(hrStats.details.some(row=>row[0]==='Enabled manager permissions'&&row[1]===1));
  selectTab('ceo');
  assert.match(globalThis.document.querySelector('#main').innerHTML,/Roadmap studio at a glance/);
});
test('a supervised request appears in CEO Office without replacing project planning', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','supervised',['coaching']);
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,true);
  selectTab('ceo');
  const overview=globalThis.document.querySelector('#main').innerHTML;
  assert.match(overview,/Active project/i);
  assert.match(overview,/Decisions: 1 manager approval pending/);
  assert.doesNotMatch(overview,/data-ceo-manager-approvals/,
    'the pending request is signaled on Overview, not duplicated in it');
  assert.equal(selectCEOTab('decisions'),true);
  const html=globalThis.document.querySelector('#main').innerHTML;
  assert.match(html,/data-ceo-manager-approvals/);
  assert.match(html,/reviewDepartmentAction/);
  assert.doesNotMatch(html,/ceo-project-launcher/,
    'project planning stays in the separate Overview subtab');
  assert.equal(pendingDecision(state).kind,'manager-approval');
});

test('v0.18 policy spending fields and counters migrate without losing permissions or history', t => {
  const {state,manager}=studio(t);
  const base=state.departmentAutomation || initialDepartmentAutomation();
  base.policies.hr={mode:'autonomous',permissions:['coaching'],weeklyLimit:0,actionLimit:0};
  base.spent={week:Math.floor(state.d/7)+1,
    departments:Object.fromEntries(Object.keys(base.policies).map(id=>[id,0]))};
  state.departmentAutomation=base;
  assert.equal(validDepartmentAutomationState(state),true,'old policy records remain loadable');
  const saved=JSON.stringify(state);
  assert.equal(load(saved),true,'v0.18 JSON loads through storage migration');
  const restored=runtime.S;
  assert.equal(restored.departmentAutomation.policies.hr.mode,'autonomous');
  assert.deepEqual(restored.departmentAutomation.policies.hr.permissions,['coaching']);
  assert.ok(!Object.hasOwn(restored.departmentAutomation.policies.hr,'weeklyLimit'));
  assert.ok(!Object.hasOwn(restored.departmentAutomation.policies.hr,'actionLimit'));
  assert.ok(!Object.hasOwn(restored.departmentAutomation,'spent'));
  const result=submitManagerAction(restored,'hr','coaching',{employeeId:manager.id});
  assert.equal(result.executed,true,'old zero thresholds no longer block permitted actions');
  const snapshot=JSON.stringify(restored.departmentAutomation);
  migrateDepartmentAutomation(restored);
  assert.equal(JSON.stringify(restored.departmentAutomation),snapshot,'migration is idempotent');
  assert.equal(validDepartmentAutomationState(restored),true);
});

test('only CEO-selected mode and individual permissions are accepted in new policies', t => {
  const {state}=studio(t);
  const invalid=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['coaching'],weeklyLimit:50,actionLimit:50
  });
  assert.equal(invalid.ok,false,'deprecated spending controls cannot be saved again');
  permit(state,'hr','supervised',['coaching','leave']);
  assert.deepEqual(Object.keys(state.departmentAutomation.policies.hr).sort(),
    ['mode','permissions']);
  assert.equal(state.departmentAutomation.policies.hr.permissions.length,2);
  assert.equal(validDepartmentAutomationState(state),true);
});

test('autonomous HR manager resolves all eligible open cases immediately through canonical actions',t=>{
  const {state,manager}=studio(t);
  const workers=state.staff.employees.filter(row=>row.id!==manager.id);
  assert.ok(workers.length>=4);
  const hr=state.employeeWellbeing,week=Math.floor(state.d/7)+1;
  const types=['burnout','morale','retention','career'];
  const originalCash=state.cash;
  for(let i=0;i<types.length;i++){
    hr.cases.push({id:hr.nextCaseId++,employeeId:workers[i].id,
      type:types[i],week,status:'open'});
    const p=hr.employees[workers[i].id];
    p.fatigue=types[i]==='burnout'?95:20;
    p.happiness=types[i]==='morale'?25:types[i]==='retention'?35:48;
    p.loyalty=types[i]==='retention'?35:65;
  }
  assert.equal(validEmployeeWellbeing(state),true);
  assert.equal(pendingDecision(state)?.kind,'hr-case');
  const configured=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['resolve-cases']});
  assert.equal(configured.ok,true,configured.error);
  assert.equal(configured.handled,types.length);
  assert.ok(hr.cases.every(item=>item.status==='resolved'));
  assert.ok(hr.cases.every(item=>item.resolvedBy==='manager' &&
    item.resolvedManagerId===manager.id));
  assert.ok(hr.cases.every(item=>item.resolvedWeek===week));
  assert.equal(hr.employees[workers[0].id].leave.type,'recovery');
  assert.ok(state.cash<originalCash,'approved manager costs use real HR finance');
  const audits=state.departmentAutomation.audit.filter(x=>
    x.action==='resolve-cases'&&x.outcome==='executed');
  assert.equal(audits.length,types.length);
  assert.equal(state.departmentAutomation.requests.filter(x=>
    x.action==='resolve-cases').length,types.length);
  const after=state.cash;
  assert.equal(advanceDepartmentAutomationWeek(state).count,0);
  assert.equal(advanceDepartmentAutomationWeek(state).count,0);
  assert.equal(state.cash,after,'no second charge on repeated weekly auto run');
  assert.equal(validEmployeeWellbeing(state),true);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'yearly HR case resolutions survive save/load');
  assert.equal(validEmployeeWellbeing(runtime.S),true);
  assert.equal(runtime.S.employeeWellbeing.cases.filter(x=>x.status==='resolved').length,types.length);
});

test('supervised HR case permission proposes all cases without resolving until CEO approval',t=>{
  const {state,manager}=studio(t);
  const employees=state.staff.employees.filter(e=>e.id!==manager.id).slice(0,2);
  const hr=state.employeeWellbeing,week=Math.floor(state.d/7)+1;
  for(const employee of employees)
    hr.cases.push({id:hr.nextCaseId++,employeeId:employee.id,
      type:'morale',week,status:'open'});
  const originalCash=state.cash;
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'supervised',permissions:['resolve-cases']});
  assert.equal(policy.ok,true,policy.error);
  assert.equal(policy.handled,2);
  assert.equal(pendingManagerRequests(state).length,2);
  assert.ok(hr.cases.every(item=>item.status==='open'));
  assert.equal(state.cash,originalCash);
  assert.equal(pendingDecision(state).kind,'manager-approval');
  for(const req of [...pendingManagerRequests(state)]){
    const reviewed=reviewManagerRequest(state,req.id,'approve');
    assert.equal(reviewed.ok,true,reviewed.error);
  }
  assert.ok(hr.cases.every(item=>item.status==='resolved'));
  assert.ok(hr.cases.every(item=>item.resolvedBy==='manager'));
  assert.equal(pendingManagerRequests(state).length,0);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
});

test('HR manager cannot automatically accept resignation or act without permission',t=>{
  const {state,manager}=studio(t);
  const worker=state.staff.employees.find(e=>e.id!==manager.id);
  const hr=state.employeeWellbeing,week=Math.floor(state.d/7)+1;
  hr.cases.push({id:hr.nextCaseId++,employeeId:worker.id,
    type:'resignation',week,status:'open'});
  const profile=hr.employees[worker.id];
  profile.noticeUntilWeek=week+3;profile.happiness=20;profile.loyalty=19;
  const cash=state.cash;
  assert.equal(submitManagerAction(state,'hr','resolve-cases',{
    caseId:hr.cases[0].id,intervention:'accept-departure'}).ok,false);
  const disabled=setDepartmentAutomationPolicy(state,'hr',{
    mode:'manual',permissions:['resolve-cases']});
  assert.equal(disabled.ok,true);
  assert.equal(hr.cases[0].status,'open');
  assert.equal(state.cash,cash);
  const autonomous=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['resolve-cases']});
  assert.equal(autonomous.ok,true,autonomous.error);
  assert.equal(hr.cases[0].status,'resolved');
  assert.equal(hr.cases[0].action,'retention','safe retention reverses resignation');
  assert.equal(profile.noticeUntilWeek,null);
  assert.ok(state.cash<cash);
});

test('unaffordable resignation remains open for CEO rather than being auto-accepted',t=>{
  const {state,manager}=studio(t);
  const worker=state.staff.employees.find(e=>e.id!==manager.id);
  const hr=state.employeeWellbeing,week=Math.floor(state.d/7)+1;
  hr.cases.push({id:hr.nextCaseId++,employeeId:worker.id,
    type:'resignation',week,status:'open'});
  hr.employees[worker.id].noticeUntilWeek=week+3;
  state.cash=100;
  const approved=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['resolve-cases']});
  assert.equal(approved.ok,true);
  assert.equal(approved.handled,0);
  assert.equal(hr.cases[0].status,'open');
  assert.equal(state.cash,100);
  assert.equal(pendingDecision(state).kind,'hr-case');
  assert.equal(validEmployeeWellbeing(state),true);
});

test('existing HR cases no longer deadlock the speed control after autonomous permission is enabled',t=>{
  const {state,manager}=studio(t);
  const employee=state.staff.employees.find(e=>e.id!==manager.id);
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['resolve-cases']});
  assert.equal(policy.ok,true,policy.error);
  const hr=state.employeeWellbeing,week=Math.floor(state.d/7)+1;
  hr.cases.push({id:hr.nextCaseId++,employeeId:employee.id,
    type:'burnout',week,status:'open'});
  assert.equal(pendingDecision(state)?.kind,'hr-case');
  const started=setSpeed(1);
  assert.equal(started,true,'resuming should auto-resolve a permitted HR backlog');
  assert.equal(hr.cases[0].status,'resolved');
  assert.equal(hr.cases[0].resolvedBy,'manager');
  assert.equal(runtime.speed,1);
  setSpeed(0);
  assert.equal(validEmployeeWellbeing(state),true);
});


test('autonomous HR manager rotates tired squads only with explicit team permission',t=>{
  const {state}=studio(t);
  migrateWorkforce(state);
  assert.equal(setTeamRotation(state,'all-hands').ok,true);
  const worker=state.staff.employees.find(e=>e.role==='des');
  state.employeeWellbeing.employees[worker.id].fatigue=78;
  const cash=state.cash;
  assert.equal(state.workforce.rotation,'all-hands');
  assert.equal(submitManagerAction(state,'hr','team-rotation',{rotation:'automatic'}).ok,false);
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['team-rotation']
  });
  assert.equal(policy.ok,true,policy.error);
  assert.equal(policy.workforceActions,1);
  assert.equal(state.workforce.rotation,'automatic');
  assert.equal(state.cash,cash);
  assert.equal(state.departmentAutomation.requests.at(-1).status,'approved');
  assert.equal(validWorkforce(state),true);
  assert.equal(validDepartmentAutomationState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'team permissions and decisions remain save-compatible');
  assert.equal(runtime.S.workforce.rotation,'automatic');
  assert.deepEqual(runtime.S.departmentAutomation.policies.hr.permissions,['team-rotation']);
});

test('supervised HR team actions require CEO approval and never prepay contractor work',t=>{
  const {state}=studio(t);
  migrateWorkforce(state);
  assert.equal(setOutsourcing(state,'off').ok,true);
  const week=Math.floor(state.d/7)+1;
  // A real heavy, release-managed workload attached to an approved CEO brief.
  state.releasePlans=[{id:701,status:'draft',targetWeek:week+3,
    executive:{status:'approved'}}];
  state.jobs['u:701']={need:1500,prog:0,roles:['des'],releaseManaged:true};
  const cash=state.cash;
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'supervised',permissions:['internship','outsourcing']
  });
  assert.equal(policy.ok,true,policy.error);
  assert.equal(policy.workforceActions,2);
  const requests=pendingManagerRequests(state).filter(r=>
    ['internship','outsourcing'].includes(r.action));
  assert.equal(requests.length,2);
  assert.ok(requests.every(r=>r.status==='pending'));
  assert.equal(state.workforce.interns.length,0);
  assert.equal(state.workforce.outsourcing,'off');
  assert.equal(state.cash,cash);
  assert.equal(pendingDecision(state).kind,'manager-approval');
  assert.equal(advanceDepartmentAutomationWeek(state).count,0,
    'submitted proposals cannot be duplicated by the weekly manager tick');
  for(const req of requests){
    const result=reviewManagerRequest(state,req.id,'approve');
    assert.equal(result.ok,true,result.error);
  }
  assert.equal(state.workforce.interns.length,1);
  assert.equal(state.workforce.interns[0].role,'des');
  assert.equal(state.workforce.outsourcing,'auto');
  assert.equal(state.cash,cash-600,'only the intern recruitment fee is charged at approval');
  assert.equal(pendingManagerRequests(state).length,0);
  assert.equal(validWorkforce(state),true);
  assert.equal(validDepartmentAutomationState(state),true);
});

test('HR internship and outsourcing proposals require an approved production brief',t=>{
  const {state}=studio(t);
  migrateWorkforce(state);
  assert.equal(setOutsourcing(state,'off').ok,true);
  const week=Math.floor(state.d/7)+1;
  state.releasePlans=[{id:702,status:'draft',targetWeek:week+3,
    executive:{status:'pending'}}];
  state.jobs['u:702']={need:1500,prog:0,roles:['des'],releaseManaged:true};
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'autonomous',permissions:['internship','outsourcing']
  });
  assert.equal(policy.ok,true,policy.error);
  assert.equal(policy.workforceActions,0);
  assert.equal(state.workforce.interns.length,0);
  assert.equal(state.workforce.outsourcing,'off');
  assert.equal(state.departmentAutomation.requests.length,0);
  assert.equal(validDepartmentAutomationState(state),true);
});

test('revoking HR delegation expires prior supervised workforce requests',t=>{
  const {state}=studio(t);
  migrateWorkforce(state);
  assert.equal(setTeamRotation(state,'all-hands').ok,true);
  const policy=setDepartmentAutomationPolicy(state,'hr',{
    mode:'supervised',permissions:['team-rotation']
  });
  assert.equal(policy.ok,true,policy.error);
  const asked=submitManagerAction(state,'hr','team-rotation',{rotation:'automatic'});
  assert.equal(asked.ok,true,asked.error);
  assert.equal(asked.request.status,'pending');
  assert.equal(setDepartmentAutomationPolicy(state,'hr',{mode:'manual',permissions:[]}).ok,true);
  assert.equal(reviewManagerRequest(state,asked.request.id,'approve').ok,false);
  assert.equal(asked.request.status,'expired');
  assert.equal(state.workforce.rotation,'all-hands');
  assert.equal(pendingManagerRequests(state).length,0);
  assert.equal(validDepartmentAutomationState(state),true);
});
