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
import { liveProjectDashboard } from '../src/live-ui.js';
import { videoForPlan, premiereWindow, validWatchState } from '../src/watch-model.js';
import { managerForRing, reconcileApprovedManagerScope } from '../src/manager-release-commission.js';
import { validEndgameState } from '../src/live-endgame.js';
import { validatePromotionState } from '../src/live-promotions.js';
import { validMarketingActivities } from '../src/marketing-activities.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';
import { selectLiveTab } from '../src/navigation.js';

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
test('CEO-approved manager scope delegates work even if recurring automation is manual',t=>{
  const {state,plan}=project(t);
  for(const dept of ['development','operations','qa'])
    assert.equal(setDepartmentAutomationPolicy(state,dept,
      {mode:'manual',permissions:[]}).ok,true);
  const cash=state.cash;
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.ok(state.cash<cash,'CEO authorizing a specific release commissions actual content');
  assert.ok(plan.contentKeys.length>0);
});

test('founder studios without department heads keep scope CEO-managed',t=>{
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'Founder-led','major','minor',Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan,cash=state.cash;
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.equal(state.cash,cash);
  assert.deepEqual(plan.contentKeys,[]);
  assert.equal(videoForPlan(state,plan.id),null);
  assert.equal(managerForRing(state,'marketing'),null);
});

test('delegated managers commission every eligible optional ring and schedule Watch once',t=>{
  const {state,plan}=project(t);
  state.research.unlocked['endgame-operations']=true;
  const targets={...plan.executive.directives.targets,
    features:2,patches:1,characters:2,weapons:1,events:2,improvements:1};
  assert.equal(saveExecutiveDirectives(state,
    {...plan.executive.directives,targets},plan.id).ok,true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const board=liveProjectReadiness(state);
  for(const category of ['cosmetics','endgame','promotions','marketing']){
    const tile=board.tiles.find(item=>item.id===category);
    assert.ok(tile.count>0,category+' must show genuine assigned work');
    assert.ok(managerForRing(state,category)?.name,'show existing manager responsibility');
  }
  assert.ok(state.updates.some(row=>row.type==='cosmetic' &&
    plan.contentKeys.includes('u:'+row.id)));
  assert.ok(state.jobs['endgame:'+plan.endgameRotationId]);
  assert.ok(state.livePromotions.some(row=>row.planId===plan.id));
  assert.ok(state.marketingActivities.history.some(row=>row.planId===plan.id));
  const stream=videoForPlan(state,plan.id);
  assert.ok(stream,'manager creates a Watch livestream entry');
  assert.equal(plan.livestream,true);
  const window=premiereWindow(state,plan);
  assert.ok(stream.day>=window.min&&stream.day<=window.max);
  assert.deepEqual(stream.highlights,plan.contentKeys.slice(0,4));
  assert.equal(plan.delegatedScope?.optional?.livestream,'planned');
  assert.equal(validWatchState(state),true);
  assert.equal(validEndgameState(state),true);
  assert.equal(validatePromotionState(state),true);
  assert.equal(validMarketingActivities(state),true);
  assert.equal(validReleasePlanningState(state),true);
  const cash=state.cash,contents=[...plan.contentKeys],videoCount=state.watchChannel.videos.length;
  const promos=state.livePromotions.length,campaigns=state.marketingActivities.history.length;
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,cash,'reopening approved plan must not spend again');
  assert.deepEqual(plan.contentKeys,contents);
  assert.equal(state.watchChannel.videos.length,videoCount);
  assert.equal(state.livePromotions.length,promos);
  assert.equal(state.marketingActivities.history.length,campaigns);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'new manager scope must load without recovery');
  assert.equal(validWatchState(runtime.S),true);
});


test('opening an old approved update assigns current managers and schedules Watch once',t=>{
  const {state}=gameFixture(t,3);
  state.st={des:2,art:1,eng:1,cm:1};
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);
  migrateDepartmentAutomation(state);migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'Previously approved version','major','minor',
    Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(plan.contentKeys.length,0,'the old CEO-only version was initially empty');
  assert.equal(videoForPlan(state,plan.id),null);
  const employee=state.staff.employees.find(row=>row.role==='des');
  assert.ok(employee);
  assert.equal(appointManager(state,'development',employee.id).ok,true);
  state.research.unlocked['feature-lab']=true;
  const money=state.cash;
  selectLiveTab('releases');
  assert.equal(state.ui.liveTab,'releases');
  assert.ok(plan.contentKeys.length>0,'opening the update assigns real commissioned work');
  assert.ok(state.cash<money);
  assert.ok(managerForRing(state,'cosmetics')?.name);
  assert.ok(videoForPlan(state,plan.id),'a future Watch livestream is booked');
  assert.equal(liveProjectReadiness(state).tiles.find(row=>row.id==='cosmetics').count,1);
  const after=state.cash,copies=plan.contentKeys.length;
  selectLiveTab('brief');
  selectLiveTab('releases');
  assert.equal(state.cash,after);
  assert.equal(plan.contentKeys.length,copies);
  assert.equal(state.watchChannel.videos.filter(row=>row.planId===plan.id).length,1);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'reconciled existing saves must stay loadable');
});

test('the QA manager selects real reported bugs; rings expose current ownership',t=>{
  const {state,plan}=project(t);
  state.liveHealth={version:1,lastDay:state.d,nextId:3,issues:[
    {id:1,type:'crashes',severity:3,introducedDay:62,observedDay:63},
    {id:2,type:'interface',severity:2,introducedDay:67,observedDay:69},
    {id:3,type:'lag',severity:1,introducedDay:70,observedDay:null}
  ]};
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.deepEqual(plan.bugFixIds,[1,2],'never invent or commission unreported bugs');
  assert.ok(state.jobs['bugfix:1']);
  assert.ok(state.jobs['bugfix:2']);
  assert.equal(liveProjectReadiness(state).tiles.find(row=>row.id==='bugfix').count,2);
  assert.ok(managerForRing(state,'bugfix')?.name);
  for(const category of ['cosmetics','endgame','promotions','bugfix','marketing','livestream']){
    assert.ok(managerForRing(state,category)?.managerId,'available manager owns '+category);
  }
  const board=liveProjectDashboard(state);
  assert.match(board,/data-ring-owner="development"/);
  assert.match(board,/data-ring-owner="qa"/);
  assert.match(board,/Assigned · /);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'manager-selected bugs should survive validation');
});
