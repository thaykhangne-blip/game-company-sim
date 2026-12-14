import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { migrateExecutivePlanning,approveExecutivePlan,saveExecutiveDirectives,
  validExecutivePlanningState } from '../src/executive-planning.js';
import { setDepartmentAutomationPolicy,migrateDepartmentAutomation } from '../src/department-automation.js';
import { createUpdatePlan,validReleasePlanningState } from '../src/release-planning.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

function project(t){
  const {state}=gameFixture(t,3);
  state.st={des:2,art:1,eng:2,cm:1};
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);
  migrateDepartmentAutomation(state);migrateExecutivePlanning(state);
  for(const [department,role] of [['development','des'],['operations','cm'],['qa','eng']]){
    const employee=state.staff.employees.find(e=>e.role===role &&
      !Object.values(state.organization.managerIds).includes(e.id));
    if (!employee)continue;
    state.organization.assignments[employee.id]=department;
    const appointment=appointManager(state,department,employee.id);
    assert.equal(appointment.ok,true,appointment.error);
    assert.equal(setDepartmentAutomationPolicy(state,department,
      {mode:'autonomous',permissions:['commission-content']}).ok,true);
  }
  state.research.unlocked['feature-lab']=true;
  state.research.unlocked.events=true;
  state.research.unlocked['roster-expansion']=true;
  const created=createUpdatePlan(state,'Managed production','major','minor',Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  return {state,plan:created.plan};
}
test('authorized managers create real and packaged work from CEO approval',t=>{
  const {state,plan}=project(t);
  const directives={...plan.executive.directives,targets:{
    features:2,patches:1,characters:2,weapons:1,events:2,improvements:1}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  const cash=state.cash;
  const result=approveExecutivePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(plan.executive.status,'approved');
  assert.ok(result.delegated.spent>0);
  assert.ok(state.cash<cash);
  assert.ok(plan.contentKeys.length>=6,'actual commissions must enter the release package');
  assert.equal(plan.contentKeys.length,new Set(plan.contentKeys).size);
  for(const key of plan.contentKeys) {
    if(key.startsWith('u:')||key.startsWith('r:'))
      assert.ok(state.jobs[key],'every commissioned update or roster entry has a production job');
    if(key.startsWith('improvement:'))
      assert.ok(Object.values(state.jobs).some(job=>job.releaseKey===key));
  }
  const board=liveProjectReadiness(state);
  for(const category of ['features','roster','events','improvements'])
    assert.ok(board.tiles.find(tile=>tile.id===category).count>0,
      category+' ring counts actual committed work');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(validExecutivePlanningState(state),true);
  const before=plan.contentKeys.length;
  assert.equal(approveExecutivePlan(state,plan.id).ok,false,'double approval cannot commission twice');
  assert.equal(plan.contentKeys.length,before);
  const saved=JSON.stringify(state);
  assert.equal(load(saved),true,
    runtime.lastLoadError?.message||'commissioned package must remain save-compatible');
  assert.equal(validReleasePlanningState(runtime.S),true);
  assert.equal(runtime.S.releasePlans.find(item=>item.id===plan.id).contentKeys.length,before);
});
test('manual manager policies do not spend cash or create production on CEO approval',t=>{
  const {state,plan}=project(t);
  assert.equal(setDepartmentAutomationPolicy(state,'development',
    {mode:'manual',permissions:['commission-content']}).ok,true);
  assert.equal(setDepartmentAutomationPolicy(state,'operations',
    {mode:'manual',permissions:['commission-content']}).ok,true);
  assert.equal(setDepartmentAutomationPolicy(state,'qa',
    {mode:'manual',permissions:['commission-content']}).ok,true);
  const cash=state.cash;
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.equal(state.cash,cash);
  assert.deepEqual(plan.contentKeys,[]);
});
