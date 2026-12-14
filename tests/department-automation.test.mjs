import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, staffPayroll } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { selectTrainingTab, selectTab } from '../src/navigation.js';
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
function permit(state,dept,mode,permissions,weeklyLimit=30000,actionLimit=10000) {
  const r=setDepartmentAutomationPolicy(state,dept,{mode,permissions,weeklyLimit,actionLimit});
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
test('only appointed and available heads can submit actions within allowed permissions', t => {
  const {state,manager}=studio(t);
  const snapCash=state.cash;
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,false);
  permit(state,'hr','supervised',['coaching'],10000,3000);
  assert.equal(submitManagerAction(state,'qa','coaching',{employeeId:manager.id}).ok,false);
  assert.equal(submitManagerAction(state,'hr','training',{employeeId:manager.id}).ok,false);
  assert.equal(state.cash,snapCash,'policy configuration and denied actions are side-effect free');
  state.employeeWellbeing.employees[manager.id].leave={
    type:'recovery',startWeek:11,endWeek:11,weeks:1,approvedWeek:11};
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,false);
});
test('supervised requests pause game, CEO approval uses canonical coaching only once', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','supervised',['coaching'],5000,1000);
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
test('autonomous requests obey both limits and escalate over-budget actions without charges', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','autonomous',['coaching'],400,400);
  const before=state.cash;
  const proposed=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(proposed.ok,true,proposed.error);
  assert.equal(proposed.request.status,'pending');
  assert.equal(state.cash,before);
  assert.equal(reviewManagerRequest(state,proposed.request.id,'reject').ok,true);
  assert.equal(state.cash,before);
  assert.equal(state.departmentAutomation.audit.at(-1).outcome,'rejected');
  assert.equal(validDepartmentAutomationState(state),true);
});
test('autonomous permitted actions charge once and action history survives JSON reload', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','autonomous',['coaching'],650,650);
  const before=state.cash;
  const result=submitManagerAction(state,'hr','coaching',{employeeId:manager.id});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.executed,true);
  assert.equal(state.cash,before-650);
  assert.equal(state.departmentAutomation.spent.departments.hr,650);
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
  permit(state,'hr','autonomous',['burnout-case'],0,0);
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
  permit(state,'hr','manual',[],0,0);
  assert.equal(actionQuote(state,'qa','start-qa',{planId:999}).ok,false);
  assert.equal(actionQuote(state,'marketing','campaign',{activityId:'dev-diary'}).ok,false);
  assert.equal(submitManagerAction(state,'hr','burnout-case',{caseId:3}).ok,false);
  assert.equal(state.departmentAutomation.requests.length,0);
});
test('corrupted limits, permissions and request IDs are rejected before accepting a save', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','assisted',['coaching'],5000,1000);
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
  permit(state,'marketing','autonomous',['campaign'],8000,8000);
  const beforeCash=state.cash;
  const first=submitManagerAction(state,'marketing','campaign',{activityId:'dev-diary'});
  assert.equal(first.ok,true,first.error);
  assert.equal(first.executed,true);
  assert.equal(state.cash,beforeCash-5000);
  assert.equal(state.marketingActivities.history[0].type,'dev-diary');
  assert.equal(state.marketingActivities.history.length,1);
  assert.equal(submitManagerAction(state,'marketing','campaign',{activityId:'dev-diary'}).duplicate,true);
  assert.equal(state.cash,beforeCash-5000);
  assert.equal(state.marketingActivities.history.length,1);
  assert.equal(validDepartmentAutomationState(state),true);
});
test('HR manager policies display in HR only while departments stay read-only', t => {
  const {state}=studio(t);
  permit(state,'hr','supervised',['coaching'],2000,1000);
  selectTrainingTab('managers');
  const view=globalThis.document.querySelector('#main').innerHTML;
  assert.match(view,/data-manager-workspace/);
  assert.match(view,/data-management-policies/);
  assert.match(view,/data-management-audit/);
  assert.match(view,/data-policy-department="hr"/);
  assert.match(view,/Save CEO policy/);
  const hrStats=departmentMetrics(state,'hr');
  assert.ok(hrStats.details.some(row=>row[0]==='Management mode'&&row[1]==='supervised'));
  selectTab('ceo');
  assert.match(globalThis.document.querySelector('#main').innerHTML,/Company at a glance/);
});
test('a supervised request appears in CEO Office without replacing project planning', t => {
  const {state,manager}=studio(t);
  permit(state,'hr','supervised',['coaching'],2000,1000);
  assert.equal(submitManagerAction(state,'hr','coaching',{employeeId:manager.id}).ok,true);
  selectTab('ceo');
  const html=globalThis.document.querySelector('#main').innerHTML;
  assert.match(html,/data-ceo-manager-approvals/);
  assert.match(html,/reviewDepartmentAction/);
  assert.match(html,/Active project/i);
  assert.equal(pendingDecision(state).kind,'manager-approval');
});
