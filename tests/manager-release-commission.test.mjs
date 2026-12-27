import { improve as legacyImprovement } from './legacy-improvement.mjs';
import { work } from '../src/simulation.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { bannerDrafts, scheduleBannerDraft, removeBannerDraft, updateBannerDraft } from '../src/banner-drafts.js';
import { prepareManagerBanners } from '../src/manager-banners.js';
import { bannerScheduleContent } from '../src/banner-ui.js';
import { C } from '../src/config.js';
import { aspectQualityLoss } from '../src/update-timing.js';

import { toggleFeaturePick } from '../src/live-feature-plan.js';
import { packagePreview, updateForecast } from '../src/release-forecast.js';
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
import { processScheduledReleases,createUpdatePlan,saveReleasePlan,releaseReadiness,startReleaseQA,validReleasePlanningState } from '../src/release-planning.js';
import { requiresFlagshipEvent,flagshipPackageStatus } from '../src/release-scope.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveProjectDashboard } from '../src/live-ui.js';
import { videoForPlan, premiereWindow, validWatchState } from '../src/watch-model.js';
import { managerForRing, reconcileApprovedManagerScope, migrateManagerRosterProfiles } from '../src/manager-release-commission.js';
import { balancedRosterProfile, recentBannerProfiles } from '../src/roster-profile-balance.js';
import { frameworkIcon } from '../src/roster-framework-icons.js';
import { managerRosterBlueprint } from '../src/manager-roster-blueprint.js';
import { validSignatureWeapons } from '../src/signature-weapons.js';
import { continueManagerMarketing } from '../src/manager-marketing-continuity.js';
import { advanceMarketingActivities, quoteMarketingActivity } from '../src/marketing-activities.js';
import { validEndgameState } from '../src/live-endgame.js';
import { validatePromotionState } from '../src/live-promotions.js';
import { validMarketingActivities } from '../src/marketing-activities.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';
import { selectLiveTab } from '../src/navigation.js';
import { executiveWorkspace } from '../src/executive-directives-ui.js';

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
  Object.assign(state.research.unlocked,{'roster-expansion':true,'signature-weapons':true,'cosmetic-design':true});
  const created=createUpdatePlan(state,'Managed production','major','minor',Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  return {state,plan:created.plan};
}
test('manager preview matches the eventual approval and leaves the current save unchanged',t=>{
  const {state,plan}=project(t);
  state.research.unlocked['endgame-operations']=true;
  const targets={...plan.executive.directives.targets,
    features:2,patches:1,characters:2,weapons:2,events:2,improvements:1};
  assert.ok(saveExecutiveDirectives(state,{...plan.executive.directives,targets},plan.id).ok);
  const before=JSON.stringify(state);
  const quote=packagePreview(state,plan);
  assert.ok(quote.managed);
  assert.ok(quote.additions.length>=6);
  assert.ok(quote.charge>0 && quote.charge<=plan.executive.directives.budget);
  const forecast=updateForecast(state,plan,releaseReadiness(state,plan),quote);
  assert.match(executiveWorkspace(state),/Manager package/);
  assert.equal(JSON.stringify(state),before);
  const cash=state.cash;
  const result=approveExecutivePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(cash-state.cash,quote.charge);
  const ready=releaseReadiness(state,plan);
  assert.deepEqual(ready.content.map(row=>row.name),quote.additions.map(row=>row.name));
  assert.equal(updateForecast(state,plan,ready).work,forecast.work);
  assert.equal(packagePreview(state,plan),null);
});

test('authorized managers create real and packaged work from CEO approval',t=>{
  const {state,plan}=project(t);
  const directives={...plan.executive.directives,targets:{
    features:2,patches:1,characters:2,weapons:2,events:2,improvements:1}};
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
  for(const category of ['features','roster','events'])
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
    features:2,patches:1,characters:2,weapons:2,events:2,improvements:1};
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
  Object.assign(state.research.unlocked,{'feature-lab':true,'roster-expansion':true,'cosmetic-design':true});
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

test('delegated limited characters and weapons receive unique lore-friendly names',t=>{
  const {state,plan}=project(t);
  const requested={...plan.executive.directives,targets:{
    ...plan.executive.directives.targets,characters:2,weapons:2}};
  assert.equal(saveExecutiveDirectives(state,requested,plan.id).ok,true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const managed=state.items.filter(item=>item.commissionPlanId===plan.id &&
    ['5c','5w'].includes(item.t));
  assert.equal(managed.length,4,'each limited 5★ hero must have one 5★ signature');
  assert.equal(new Set(managed.map(item=>item.n.toLowerCase())).size,managed.length);
  for(const item of managed){
    assert.doesNotMatch(item.n,/^Update \d+ [·-] (?:Character|Weapon) \d+/);
    assert.match(item.n,/^[\p{L}][\p{L} -]+$/u);
    assert.ok(item.n.length<=40);
    assert.ok(item.lore?.includes(item.n),'generated lore uses the real character or weapon name');
    assert.equal(state.jobs['r:'+item.id]?.lb,item.n);
    assert.equal(item.t==='5c'?item.bannerTier:item.weaponTier,'limited');
  }
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'uniquely named delegated limited roster must remain loadable');
});

test('existing limited placeholders are renamed without changing a player-defined name or spending again',t=>{
  const {state,plan}=project(t);
  const directives={...plan.executive.directives,targets:{
    ...plan.executive.directives.targets,characters:2,weapons:2}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const managed=state.items.filter(item=>item.commissionPlanId===plan.id);
  assert.ok(managed.length>=2);
  const legacy=managed[0],manual=managed[1];
  const custom=manual.n,old='Update '+plan.id+' · '+(legacy.t.endsWith('w')?'Weapon':'Character')+' 1';
  legacy.n=old;
  legacy.lore='Manager-commissioned for '+plan.name;
  state.jobs['r:'+legacy.id].lb=old;
  const budget=state.cash,contents=[...plan.contentKeys];
  const refreshed=reconcileApprovedManagerScope(state);
  assert.equal(refreshed.ok,true,refreshed.error);
  assert.equal(refreshed.renamed,1);
  assert.notEqual(legacy.n,old);
  assert.ok(legacy.lore.includes(legacy.n));
  assert.equal(state.jobs['r:'+legacy.id].lb,legacy.n);
  assert.equal(manual.n,custom);
  assert.equal(state.cash,budget);
  assert.deepEqual(plan.contentKeys,contents);
  assert.equal(reconcileApprovedManagerScope(state).renamed,0);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'renamed older releases must keep save compatibility');
});

test('loading an older save upgrades only manager-generated limited placeholder names',t=>{
  const {state,plan}=project(t);
  const directives={...plan.executive.directives,targets:{
    ...plan.executive.directives.targets,characters:2,weapons:2}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const managed=state.items.filter(item=>item.commissionPlanId===plan.id);
  assert.ok(managed.length>=2);
  const legacy=managed[0],untouched=managed[1],originalName=untouched.n;
  const placeholder='Update '+plan.id+' · Character 1';
  legacy.n=placeholder;
  legacy.lore='Manager-commissioned for '+plan.name;
  state.jobs['r:'+legacy.id].lb=placeholder;
  const cash=state.cash,packageIds=[...plan.contentKeys];
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'old placeholder save should migrate at startup');
  const migrated=runtime.S.items.find(item=>item.id===legacy.id);
  assert.ok(migrated);
  assert.notEqual(migrated.n,placeholder);
  assert.equal(runtime.S.jobs['r:'+legacy.id].lb,migrated.n);
  assert.ok(migrated.lore.includes(migrated.n));
  assert.equal(runtime.S.items.find(item=>item.id===untouched.id).n,originalName);
  assert.equal(runtime.S.cash,cash);
  assert.deepEqual(runtime.S.releasePlans.find(row=>row.id===plan.id).contentKeys,packageIds);
});

test('marketing renewals respect the CEO, payroll reserve and rolling studio losses', t=>{
  const {state,plan}=project(t);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const initial=state.marketingActivities.history.find(row=>row.planId===plan.id);
  state.d=initial.endDay;
  advanceMarketingActivities(state);
  const before=state.cash;
  plan.executive.directives.goals={...plan.executive.directives.goals,marketing:0};
  assert.equal(continueManagerMarketing(state).started,false);
  plan.executive.directives.goals.marketing=1;
  const entry=(amount,category,kind)=>({amount,category,kind,day:state.d});
  state.finance.entries=[entry(-50000,'Payroll','expense'),entry(25000,'Base game sales','revenue'),
    entry(-5000,'Live marketing','expense')];
  assert.equal(continueManagerMarketing(state).started,false,'monthly advertising allowance spent');
  state.finance.entries.push(entry(200000,'Gacha purchases','revenue'));
  state.cash=100000;
  assert.equal(continueManagerMarketing(state).started,false,'reserve covers eight weeks of payroll');
  state.cash=before;
  assert.equal(state.marketingActivities.history.length,1);
  assert.equal(continueManagerMarketing(state).started,true,'profitable studio can renew');
});

test('delegated marketing starts another eligible campaign when the previous one ends',t=>{
  const {state,plan}=project(t);
  const result=approveExecutivePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  const original=state.marketingActivities.history.find(row=>row.planId===plan.id);
  assert.ok(original,'the approved plan should have a starting marketing campaign');
  const baseline=plan.delegatedScope.spent;
  const cash=state.cash;
  assert.equal(continueManagerMarketing(state).started,false,
    'an active campaign must not be duplicated');
  assert.equal(state.cash,cash);
  state.d=original.endDay;
  advanceMarketingActivities(state);
  const continued=continueManagerMarketing(state);
  assert.equal(continued.ok,true,continued.error);
  assert.equal(continued.started,true,continued.reason);
  assert.equal(continued.entry.planId,plan.id);
  assert.notEqual(continued.entry.id,original.id);
  assert.notEqual(continued.entry.type,original.type,'prefer another marketing channel');
  assert.equal(continued.entry.day,state.d);
  assert.ok(continued.entry.endDay>state.d);
  assert.equal(state.cash,cash-continued.cost);
  assert.equal(plan.delegatedScope.spent,baseline+continued.cost);
  assert.equal(continueManagerMarketing(state).started,false,
    'running the same in-game day again cannot create a second campaign');
  assert.equal(state.marketingActivities.history.filter(row=>row.planId===plan.id).length,2);
  assert.equal(validMarketingActivities(state),true);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'repeated marketing campaigns must load safely');
});

test('marketing stays within the CEO budget and stops after the approved update closes',t=>{
  const {state,plan}=project(t);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const campaign=state.marketingActivities.history.find(row=>row.planId===plan.id);
  assert.ok(campaign);
  state.d=campaign.endDay;
  advanceMarketingActivities(state);
  const cash=state.cash,prior=state.marketingActivities.history.length;
  plan.delegatedScope.spent=plan.executive.directives.budget;
  assert.equal(continueManagerMarketing(state).started,false,'budget exhausted');
  assert.equal(state.cash,cash);
  assert.equal(state.marketingActivities.history.length,prior);
  plan.delegatedScope.spent=0;
  plan.executive.status='revision';
  assert.equal(continueManagerMarketing(state).started,false,'no marketing without CEO approval');
  plan.executive.status='approved';
  plan.status='published';
  assert.equal(continueManagerMarketing(state).started,false,'no new campaign after publication');
  assert.equal(state.cash,cash);
});

test('manager commissions all five genuine features using shared production defaults',t=>{
  const {state,plan}=project(t);
  state.cash=4000000;
  const targets={features:5,patches:2,characters:1,weapons:1,events:1,improvements:0};
  const result=saveExecutiveDirectives(state,
    {...plan.executive.directives,budget:1000000,targets},plan.id);
  assert.equal(result.ok,true,result.error);
  const approval=approveExecutivePlan(state,plan.id);
  assert.equal(approval.ok,true,approval.error);
  const packaged=state.updates.filter(row=>plan.contentKeys.includes('u:'+row.id));
  const features=packaged.filter(row=>row.type==='feature');
  const patches=packaged.filter(row=>row.type==='patch');
  assert.equal(features.length,5,'real new features, not patches');
  assert.equal(patches.length,2,'the two quality patches have their own target');
  assert.ok(features.some(row=>row.featureId==='team-loadouts'),
    'basic catalog features inherit standard cost/workload templates');
  for(const row of features){
    const job=state.jobs['u:'+row.id];
    assert.ok(Number.isFinite(job?.need) && job.need>0);
    assert.ok(job.stages.length>=3);
    assert.equal(row.bonus>0,true);
  }
  const tile=liveProjectReadiness(state).tiles.find(row=>row.id==='features');
  assert.equal(tile.count,7);
  assert.match(tile.status,/5\/5 new features/);
  assert.match(tile.status,/2 quality patches/);
  const cash=state.cash,contents=[...plan.contentKeys];
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,cash,'reconciliation cannot double-charge');
  assert.deepEqual(plan.contentKeys,contents,'reconciliation cannot duplicate feature work');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'five commissioned features must survive save restore');
});

test('missing Feature Laboratory is reported accurately and commissioning resumes after research',t=>{
  const {state,plan}=project(t);
  delete state.research.unlocked['feature-lab'];
  state.cash=4000000;
  const targets={features:5,patches:2,characters:1,weapons:1,events:1,improvements:0};
  assert.equal(saveExecutiveDirectives(state,
    {...plan.executive.directives,budget:1000000,targets},plan.id).ok,true);
  const approval=approveExecutivePlan(state,plan.id);
  assert.equal(approval.ok,true,approval.error);
  assert.equal(plan.contentKeys.filter(key=>
    state.updates.some(row=>key==='u:'+row.id&&row.type==='feature')).length,0);
  assert.equal(plan.contentKeys.filter(key=>
    state.updates.some(row=>key==='u:'+row.id&&row.type==='patch')).length,2);
  assert.match(plan.delegatedScope.gaps.join(' '),/Feature Laboratory/);
  const tile=liveProjectReadiness(state).tiles.find(row=>row.id==='features');
  assert.match(tile.status,/0\/5 new features · 2 quality patches/);
  const before=state.cash,patchIds=plan.contentKeys.slice();
  state.research.unlocked['feature-lab']=true;
  const retried=reconcileApprovedManagerScope(state);
  assert.equal(retried.ok,true,retried.error);
  assert.equal(plan.contentKeys.length,patchIds.length+5);
  assert.ok(state.cash<before);
  assert.deepEqual(plan.contentKeys.slice(0,patchIds.length),patchIds);
  const cash=state.cash;
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,cash,'a second reconciliation cannot charge twice');
  assert.equal(validReleasePlanningState(state),true);
});

test('recent banner headliners are not repeated and the current roster determines manager profiles',t=>{
  const {state,plan}=project(t);
  state.framework={
    elements:['Aero','Flame','Glacio'],
    roles:['Main DPS','Sub DPS','Support'],
    types:['Broadblade','Sword','Bow'],
    functions:['Damage','Energy','Healing']
  };
  const historical=[
    {t:'5c',name:'Previous Star',role:'Main DPS',element:'Aero',type:'Broadblade',
      kind:'limited'},
    {t:'5w',name:'Previous Armament',role:'Damage',type:'Broadblade',
      kind:'weapon'}
  ];
  const last=new Map();
  for(const entry of historical){
    const id=++state.iid;
    state.items.push({id,t:entry.t,r:5,done:1,n:entry.name,e:'✦',
      role:entry.role,element:entry.element,type:entry.type,
      bannerTier:entry.t==='5c'?'limited':undefined,
      weaponTier:entry.t==='5w'?'limited':undefined});
    const banner={id:++state.bid,kind:entry.kind,name:entry.name,
      item:id,pool:[id],s:8,w:2,rate:.8};
    state.bans.push(banner);
    last.set(entry.t,state.items.at(-1));
  }
  // The banner history excludes future or unscheduled offers and keeps the
  // most recent featured headliner as the anti-repeat reference.
  assert.equal(recentBannerProfiles(state,false,plan.id)[0].n,'Previous Star');
  assert.equal(recentBannerProfiles(state,true,plan.id)[0].n,'Previous Armament');
  state.cash=5000000;
  const target={features:0,patches:0,characters:2,weapons:2,events:1,improvements:0};
  assert.equal(saveExecutiveDirectives(state,
    {...plan.executive.directives,budget:1500000,targets:target},plan.id).ok,true);
  const result=approveExecutivePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  const characters=state.items.filter(item=>
    item.commissionPlanId===plan.id&&item.t==='5c');
  const weapons=state.items.filter(item=>
    item.commissionPlanId===plan.id&&item.t==='5w');
  assert.equal(characters.length,2);
  assert.equal(weapons.length,2);
  for(const char of characters){
    assert.notDeepEqual([char.role,char.element,char.type],
      [last.get('5c').role,last.get('5c').element,last.get('5c').type]);
    assert.equal(char.e,frameworkIcon(state.framework,'elements',char.element));
    assert.equal(char.managerProfileVersion,3);
    assert.ok(char.lore.includes(char.n));
  }
  for(const weapon of weapons){
    assert.notDeepEqual([weapon.role,weapon.type],
      [last.get('5w').role,last.get('5w').type]);
    assert.equal(weapon.e,frameworkIcon(state.framework,'types',weapon.type));
    assert.equal(weapon.managerProfileVersion,3);
    assert.ok(weapon.lore.includes(weapon.n));
  }
  assert.ok(new Set(characters.map(item=>item.role)).size>=2);
  assert.ok(new Set(characters.map(item=>item.element)).size>=2);
  assert.ok(new Set(weapons.map(item=>item.type)).size>=2);
  const balanceBefore=state.cash,packageBefore=[...plan.contentKeys];
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,balanceBefore);
  assert.deepEqual(plan.contentKeys,packageBefore);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'balanced banner-aware commissions should reload');
});

test('balancer prioritizes roster gaps and relaxes anti-repeat only for single-choice frameworks',()=>{
  const state={
    d:70,
    framework:{roles:['Main DPS','Support'],elements:['Aero','Flame'],
      types:['Broadblade','Sword'],functions:['Damage','Energy']},
    items:[
      ...Array.from({length:9},(_,i)=>({id:i+1,t:'4c',role:'Main DPS',
        element:'Aero',type:'Broadblade'})),
      {id:30,t:'5c',role:'Support',element:'Flame',type:'Sword'},
      {id:31,t:'5w',role:'Damage',type:'Broadblade'}
    ],
    bans:[{id:1,kind:'limited',item:30,pool:[30],s:8,w:2},
      {id:2,kind:'weapon',item:31,pool:[31],s:8,w:2}]
  };
  const profile=balancedRosterProfile(state,'5c',()=>0.7);
  assert.notDeepEqual([profile.role,profile.element,profile.type],
    ['Support','Flame','Sword'],'latest banner combination must be avoided');
  assert.ok(['Support','Flame','Sword'].some((value,index)=>
    profile[['role','element','type'][index]]===value),
    'underrepresented roster choices should still influence the selection');
  const weapon=balancedRosterProfile(state,'5w',()=>0.5);
  assert.notDeepEqual([weapon.role,weapon.type],['Damage','Broadblade']);
  state.framework={roles:['Main DPS'],elements:['Aero'],types:['Broadblade'],
    functions:['Damage']};
  assert.deepEqual(balancedRosterProfile(state,'5c',()=>0),
    {role:'Main DPS',element:'Aero',type:'Broadblade'});
  assert.deepEqual(balancedRosterProfile(state,'5w',()=>0),
    {role:'Damage',type:'Broadblade'});
});

test('legacy manager-made profiles rebalance once without overriding edited stages',t=>{
  const {state,plan}=project(t);
  state.framework={roles:['Main DPS','Support','Healer'],
    elements:['Aero','Flame','Glacio'],types:['Broadblade','Sword','Bow'],
    functions:['Damage','Energy','Healing']};
  state.cash=4500000;
  // This regression deliberately represents an existing pre-limit save.
  // Its third hero must stay commissioned and migratable, not be deleted.
  delete plan.limitedRosterPolicy;
  assert.equal(saveExecutiveDirectives(state,{
    ...plan.executive.directives,budget:1000000,
    targets:{features:0,patches:0,characters:3,weapons:2,events:1,improvements:0}
  },plan.id).ok,true);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const managed=state.items.filter(item=>item.commissionPlanId===plan.id);
  assert.equal(managed.length,6);
  // Simulate the previous version: all manager commissions use the first
  // framework entry. One player has deliberately edited a production stage.
  for(const item of managed){
    delete item.managerProfileVersion;
    delete item.signatureCharacterId; // older manager commissions had no signature links
    const weapon=item.t==='5w';
    item.role=weapon?'Damage':'Main DPS';
    item.type='Broadblade';
    if(!weapon)item.element='Aero';
    item.e='✦';
    const job=state.jobs['r:'+item.id];
    job.prog=Math.min(job.need*.10,job.need-0.01);
  }
  const manuallyEdited=managed[0];
  state.jobs['r:'+manuallyEdited.id].stages[0].design={
    optionId:'personal-origin',priorityId:'balanced'
  };
  const cash=state.cash,ids=[...plan.contentKeys],progress=new Map(
    managed.map(item=>[item.id,state.jobs['r:'+item.id].prog]));
  const fixed=migrateManagerRosterProfiles(state);
  assert.ok(fixed>0,'previous default profiles must be rebalanced');
  assert.equal(manuallyEdited.role,'Main DPS');
  assert.equal(manuallyEdited.element,'Aero');
  assert.equal(manuallyEdited.type,'Broadblade');
  for(const item of managed){
    assert.equal(state.jobs['r:'+item.id].prog,progress.get(item.id));
    assert.equal(state.jobs['r:'+item.id].itemId,item.id);
    if(item===manuallyEdited)continue;
    assert.equal(item.managerProfileVersion,2);
    assert.equal(item.e,frameworkIcon(state.framework,
      item.t==='5w'?'types':'elements',
      item.t==='5w'?item.type:item.element));
  }
  assert.equal(state.cash,cash);
  assert.deepEqual(plan.contentKeys,ids);
  assert.equal(migrateManagerRosterProfiles(state),0);
  assert.equal(load(JSON.stringify(state)),true,
    runtime.lastLoadError?.message||'migrated profile must not invalidate save');
});

test('CEO proposed lineup lists a 5-star hero with named signature and optional four-stars before any spending',t=>{
  const {state,plan}=project(t);
  state.cash=4000000;
  const directives={...plan.executive.directives,budget:500000,
    targets:{features:0,patches:0,characters:1,weapons:1,events:1,improvements:0},
    rosterExtras:{characters4:true,weapons4:true}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  const before=JSON.stringify(state);
  const preview=managerRosterBlueprint(state,plan);
  assert.equal(preview.valid,true);
  assert.equal(JSON.stringify(state),before,'the manager proposal must not commission work');
  const types=preview.entries.map(row=>row.item.t);
  assert.deepEqual(types,['5c','5w','4c','4w']);
  const hero=preview.entries[0].item,sig=preview.entries[1].item;
  assert.equal(sig.signatureCharacterId,hero.id);
  assert.equal(sig.type,hero.type);
  assert.notEqual(sig.n,hero.n);
  assert.equal(sig.weaponTier,'limited');
  const html=executiveWorkspace(state);
  assert.match(html,/5★ /);
  assert.ok(html.includes(hero.n));
  assert.ok(html.includes('Signature: 5★ '+sig.n));
  assert.ok(html.includes('ceo-character-profile'));
  assert.ok(html.includes(preview.entries[0].fit.message));
  for(const row of preview.entries.filter(entry=>entry.item.t.endsWith('w'))) {
    assert.ok(row.fit.message);
    assert.ok(html.includes(row.fit.message),'CEO can review the weapon recommendation');
  }
  assert.ok(html.includes('4★ Character: '+preview.entries[2].item.n));
  assert.ok(html.includes('4★ Weapon: '+preview.entries[3].item.n));
  assert.match(html,/id="ceo-characters4" checked/);
  assert.match(html,/id="ceo-weapons4" checked/);
  const accepted=approveExecutivePlan(state,plan.id);
  assert.equal(accepted.ok,true,accepted.error);
  const commissioned=preview.entries.map(row=>
    state.items.find(item=>item.id===row.item.id));
  for(let i=0;i<preview.entries.length;i++){
    assert.ok(commissioned[i],'the proposal item was actually commissioned');
    for(const field of ['role','element','type','style'])
      assert.equal(commissioned[i][field],preview.entries[i].item[field]);
    assert.equal(commissioned[i].n,preview.entries[i].item.n,
      'production must use the exact names approved by the CEO');
    assert.ok(plan.contentKeys.includes('r:'+commissioned[i].id));
    assert.ok(state.jobs['r:'+commissioned[i].id]);
  }
  assert.equal(commissioned[1].signatureCharacterId,commissioned[0].id);
  assert.equal(validSignatureWeapons(state),true);
  const cash=state.cash,ids=[...plan.contentKeys];
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,cash,'no second charge on reconsidering approved scope');
  assert.deepEqual(plan.contentKeys,ids);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'a 5★+signature+4★ lineup survives reload');
  assert.equal(validSignatureWeapons(runtime.S),true);
});

test('underfunded five-star character never commissions without its signature',t=>{
  const {state,plan}=project(t);
  state.cash=1500000;
  const directives={...plan.executive.directives,budget:15000,
    targets:{features:0,patches:0,characters:1,weapons:1,events:1,improvements:0},
    rosterExtras:{characters4:false,weapons4:false}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.equal(state.items.filter(item=>item.commissionPlanId===plan.id&&item.t==='5c').length,0);
  assert.equal(state.items.filter(item=>item.commissionPlanId===plan.id&&item.t==='5w').length,0);
  assert.match(plan.delegatedScope.gaps.join(' '),/signature weapon must fit the approved budget/);
  assert.equal(validSignatureWeapons(state),true);
});

test('older unpaired manager-made 5-star weapons are reused as signatures without duplicate charges',t=>{
  const {state,plan}=project(t);
  state.cash=3500000;
  const directives={...plan.executive.directives,budget:400000,
    targets:{features:0,patches:0,characters:2,weapons:2,events:1,improvements:0}};
  assert.equal(saveExecutiveDirectives(state,directives,plan.id).ok,true);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const heroes=state.items.filter(item=>item.commissionPlanId===plan.id&&item.t==='5c');
  const weapons=state.items.filter(item=>item.commissionPlanId===plan.id&&item.t==='5w');
  assert.equal(heroes.length,2);
  assert.equal(weapons.length,2);
  const template=heroes[0];
  for(const item of [...heroes,...weapons])item.type=template.type;
  for(const item of weapons)delete item.signatureCharacterId;
  plan.delegatedScope.lastAttempt='';
  const before=state.cash,ids=[...plan.contentKeys];
  const fixed=reconcileApprovedManagerScope(state);
  assert.equal(fixed.ok,true,fixed.error);
  assert.equal(state.cash,before,'linking old work must be free');
  assert.deepEqual(plan.contentKeys,ids,'linking cannot duplicate work');
  const refreshed=state.items.filter(item=>
    item.commissionPlanId===plan.id&&item.t==='5w');
  assert.deepEqual(new Set(refreshed.map(item=>item.signatureCharacterId)),
    new Set(heroes.map(item=>item.id)));
  assert.equal(validSignatureWeapons(state),true);
});

test('feature-series update includes a manager-commissioned flagship as the first event',t=>{
  const {state,plan}=project(t);
  assert.equal(plan.versionBump,'minor');
  assert.equal(plan.flagshipRequired,true);
  assert.equal(requiresFlagshipEvent(plan),true);
  assert.equal(plan.executive.directives.targets.events>=1,true,
    'the initial feature proposal must include a mandatory headline');
  assert.equal(saveExecutiveDirectives(state,{
    ...plan.executive.directives,targets:{
      ...plan.executive.directives.targets,events:0}
  },plan.id).ok,false,'the CEO cannot remove the required event target');
  const scope={...plan.executive.directives,
    targets:{features:1,patches:0,characters:1,weapons:1,events:1,improvements:0}};
  assert.equal(saveExecutiveDirectives(state,scope,plan.id).ok,true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const flagship=flagshipPackageStatus(state,plan);
  assert.equal(flagship.required,true);
  assert.equal(flagship.count,1);
  assert.equal(flagship.ready,true);
  const events=state.updates.filter(row=>plan.contentKeys.includes('u:'+row.id)&&
    row.type==='event');
  assert.equal(events.length,1);
  assert.equal(events[0].eventCategory,'flagship');
  assert.ok(events[0].name);
  const before=state.cash,contents=[...plan.contentKeys];
  assert.equal(reconcileApprovedManagerScope(state).ok,true);
  assert.equal(state.cash,before,'no duplicate event commission');
  assert.deepEqual(plan.contentKeys,contents);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'feature update with flagship must reload');
});

test('major series retains one flagship with six smaller events',t=>{
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  state.st={des:2,art:1,eng:2,cm:1};
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);
  migrateDepartmentAutomation(state);
  const operations=state.staff.employees.find(e=>e.role==='cm');
  if(operations){
    state.organization.assignments[operations.id]='operations';
    assert.equal(appointManager(state,'operations',operations.id).ok,true);
  }
  state.research.unlocked.events=true;
  const result=createUpdatePlan(state,'Next expansion','major','major',Math.floor(state.d/7)+10);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan;
  assert.equal(requiresFlagshipEvent(plan),true);
  assert.equal(plan.executive.directives.targets.events,7);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const events=state.updates.filter(row=>plan.contentKeys.includes('u:'+row.id)&&
    row.type==='event');
  assert.equal(events.filter(row=>row.eventCategory==='flagship').length,1);
  assert.equal(events.filter(row=>row.eventCategory==='general').length,6);
  assert.equal(flagshipPackageStatus(state,plan).count,1);
  assert.equal(validReleasePlanningState(state),true);
});

test('missing flagship blocks QA for new feature updates while older feature saves remain valid',t=>{
  const {state,plan}=project(t);
  assert.equal(requiresFlagshipEvent(plan),true);
  assert.equal(releaseReadiness(state,plan.id).flagship.ready,false);
  assert.match(releaseReadiness(state,plan.id).reason,/flagship event/i);
  assert.equal(startReleaseQA(state,plan.id).ok,false);
  delete plan.flagshipRequired;
  assert.equal(requiresFlagshipEvent(plan),false);
  assert.equal(releaseReadiness(state,plan.id).flagship.ready,true);
  assert.equal(validReleasePlanningState(state),true,'grandfathered feature draft is valid');
});

test('hotfix releases never require or commission a flagship',t=>{
  const {state}=gameFixture(t,3);
  const result=createUpdatePlan(state,'Quick QA repair','hotfix','minor',Math.floor(state.d/7)+8);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan;
  assert.equal(requiresFlagshipEvent(plan),false);
  assert.equal(flagshipPackageStatus(state,plan).ready,true);
  assert.equal(plan.flagshipRequired,undefined);
});

test('manager feature proposals show real eligible upgrades and respect named CEO picks',t=>{
  const {state,plan}=project(t);
  state.launchFeatures=['bosses','journal','voices','friends'];
  state.inv={gameplay:1,story:1,art:0,audio:1,tech:0,comm:1};
  state.g.mechanics='action-rpg';
  const directives=plan.executive.directives;
  assert.ok(saveExecutiveDirectives(state,{...directives,targets:{...directives.targets,features:1}},plan.id).ok);
  assert.match(executiveWorkspace(state),/Manager picks · Boss rematches/);
  assert.ok(toggleFeaturePick(state,plan,'party-banter').ok);
  assert.ok(saveExecutiveDirectives(state,{...plan.executive.directives,
    targets:{...plan.executive.directives.targets,features:2}},plan.id).ok);
  const before=state.cash;
  const html=executiveWorkspace(state);
  assert.match(html,/Party banter/);
  assert.match(html,/Manager picks · Boss rematches/);
  assert.equal(state.cash,before);
  const result=approveExecutivePlan(state,plan.id);
  assert.ok(result.ok,result.error);
  const features=state.updates.filter(item=>item.type==='feature');
  assert.deepEqual(features.map(item=>item.featureId),['party-banter','boss-rematches']);
  for(const item of features){
    assert.ok(plan.contentKeys.includes('u:'+item.id));
    assert.ok(state.jobs['u:'+item.id].stages.every(stage=>stage.approved));
  }
  assert.equal(load(JSON.stringify(state)),true);
});

test('managers ignore retired improvement targets even when quality drops',t=>{
  const {state,plan}=project(t);
  for (const key of Object.keys(state.q)) state.q[key]=4.8;
  state.q.audio=2.8;
  const directives={...plan.executive.directives,targets:{
    features:1,patches:0,characters:1,weapons:1,events:1,improvements:1}};
  const saved=saveExecutiveDirectives(state,directives,plan.id);
  assert.ok(saved.ok,saved.error);
  const result=approveExecutivePlan(state,plan.id);
  assert.ok(result.ok,result.error);
  assert.equal(plan.executive.directives.targets.improvements,0);
  assert.equal(state.jobs['i:audio'],undefined);
  assert.equal(state.q.audio,2.8,'commissioning an improvement has no early quality effect');
  assert.equal(state.jobs['i:gameplay'],undefined);
});
test('one version with several improvements applies its polish loss once after the upgrades',t=>{
  const {state,plan}=project(t);
  Object.assign(state.q,{art:2,tech:2,gameplay:5,comm:5,story:5,audio:5});
  const directives={...plan.executive.directives,targets:{
    features:1,patches:0,characters:1,weapons:1,events:1,improvements:2}};
  const saved=saveExecutiveDirectives(state,directives,plan.id);
  assert.ok(saved.ok,saved.error);
  const result=approveExecutivePlan(state,plan.id);
  assert.ok(result.ok,result.error);
  for(const key of ['art','tech']){
    assert.ok(legacyImprovement(key));
    plan.contentKeys.push(state.jobs['i:'+key].releaseKey);
  }
  for(let i=0;i<180 && !releaseReadiness(state,plan).contentReady;i++) work();
  assert.equal(state.q.art,2);
  const start=startReleaseQA(state,plan.id);
  assert.ok(start.ok,start.error);
  for(let i=0;i<100 && !releaseReadiness(state,plan).qaPassed;i++) work();
  assert.ok(releaseReadiness(state,plan).qaPassed,releaseReadiness(state,plan).reason);
  for (const event of state.updates.filter(u=>u.type==='event')) {
    const result=setEventWeek(state,event.id,plan.targetWeek);
    assert.ok(result.ok,result.error);
  }
  const weapon=state.items.find(item=>item.t==='5w');
  const draft=bannerDrafts(state).find(row=>row.kind==='weapon' && row.pool[0]===weapon.id);
  assert.ok(draft);
  assert.ok(updateBannerDraft(state,draft.id,{...draft,name:'Signature',w:2}).ok);
  const banner=scheduleBannerDraft(state,draft.id,plan.targetWeek);
  assert.ok(banner.ok,banner.error);
  assert.equal(banner.banner.releasePlanId,plan.id);
  state.d=(plan.targetWeek-1)*7;
  const published=processScheduledReleases(state);
  assert.equal(published.length,1,releaseReadiness(state,plan).reason);
  const loss=aspectQualityLoss(published[0].release.polishScore);
  assert.ok(loss>0);
  assert.equal(state.q.art,3-loss);
  assert.equal(state.q.tech,3-loss);
  assert.equal(state.q.story,5-loss);
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
});

test('third eligible update proposes a four-star in the brief, permits veto and skips recent four-stars',t=>{
  const {state:s,plan}=project(t);
  // Model two published feature updates and create a fresh manager proposal.
  const prior=i=>({...plan,id:i,status:'published',contentKeys:[]});
  s.releasePlans=[prior(1),prior(2)];
  s.releasePlanId=2;
  const result=createUpdatePlan(s,'Third cycle','major','minor',22);
  assert.ok(result.ok,result.error);
  const p=result.plan;
  assert.equal(p.executive.directives.rosterExtras.characters4,true);
  assert.match(executiveWorkspace(s),/id="ceo-characters4" checked/);
  const veto={...p.executive.directives,rosterExtras:{characters4:false,weapons4:false}};
  assert.ok(saveExecutiveDirectives(s,veto,p.id).ok);
  assert.ok(approveExecutivePlan(s,p.id).ok);
  assert.equal(s.items.some(item=>item.t==='4c'),false);
  s.releasePlans=[prior(1),{...prior(2),contentKeys:['r:110']}];
  s.items.push({id:110,t:'4c',done:1});
  assert.equal(createUpdatePlan(s,'Fourth cycle','major','minor',23).plan.executive.directives.rosterExtras.characters4,false);
});
test('the second limited lead links to the first in the proposal, commission and save',t=>{
  const {state,plan}=project(t);
  const directives=plan.executive.directives;
  const targets={...directives.targets,characters:2,weapons:2};
  assert.ok(saveExecutiveDirectives(state,{...directives,targets,rosterExtras:{characters4:false,weapons4:false}},plan.id).ok);
  const [first,second]=managerRosterBlueprint(state,plan).entries.map(row=>row.item).filter(item=>item.t==='5c');
  assert.equal(first.synergyPartnerId,undefined);
  assert.equal(second.synergyPartnerId,first.id);
  assert.match(executiveWorkspace(state),/limited banners overlap/);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  assert.equal(state.items.find(item=>item.id===second.id).synergyPartnerId,first.id);
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
  assert.equal(runtime.S.items.find(item=>item.id===second.id).synergyPartnerId,first.id);
});

test('an approved four-star links to this update’s five-star in the preview, commission and save',t=>{
  const {state:s,plan:p}=project(t);
  s.framework.roles=['Damage','Support'];
  const directives={...p.executive.directives,rosterExtras:{characters4:true,weapons4:false}};
  assert.ok(saveExecutiveDirectives(s,directives,p.id).ok);
  const proposed=managerRosterBlueprint(s,p).entries.map(row=>row.item);
  const partner=proposed.find(item=>item.t==='4c').synergyPartnerId;
  assert.ok(proposed.some(item=>item.t==='5c' && item.id===partner));
  assert.match(executiveWorkspace(s),/banner interest together/);
  const approved=approveExecutivePlan(s,p.id);
  assert.ok(approved.ok,approved.error);
  assert.equal(s.items.find(item=>item.t==='4c').synergyPartnerId,partner);
  assert.ok(load(JSON.stringify(s)),runtime.lastLoadError?.message);
  assert.equal(runtime.S.items.find(item=>item.t==='4c').synergyPartnerId,partner);
});

test('post-QA managers queue linked limited pairs without charging, booking weeks or satisfying the publication gate',t=>{
  const {state:s,plan:p}=project(t);
  s.items=Array.from({length:5},(_,i)=>({id:i+1,n:'Support '+i,t:'4c',r:4,
    done:1,role:'Support',type:'Sword',element:'Flame',pw:70,bannerTier:'standard'}));
  s.iid=5;
  const edit=saveExecutiveDirectives(s,{...p.executive.directives,
    targets:{features:1,patches:0,characters:2,weapons:2,events:1,improvements:0},
    rosterExtras:{characters4:true,weapons4:false}},p.id);
  assert.ok(edit.ok,edit.error);
  const approved=approveExecutivePlan(s,p.id);
  assert.ok(approved.ok,approved.error);
  assert.equal(prepareManagerBanners(s).created.length,0);
  for(let i=0;i<180 && !releaseReadiness(s,p).contentReady;i++)work();
  const start=startReleaseQA(s,p.id);
  assert.ok(start.ok,start.error);
  assert.equal(bannerDrafts(s).length,0);
  for(let i=0;i<100 && !releaseReadiness(s,p).qaPassed;i++)work();
  assert.equal(releaseReadiness(s,p).qaPassed,true);
  const drafts=bannerDrafts(s);
  assert.deepEqual(drafts.map(row=>row.kind),['limited','limited','weapon','weapon']);
  assert.ok(drafts.every(row=>row.managerId && !row.s && !row.rerun && row.planId===p.id));
  assert.ok(drafts.filter(row=>row.kind==='limited').every(row=>new Set(row.pool).size===4));
  const partner=s.items.find(item=>item.t==='4c' && item.commissionPlanId===p.id);
  assert.ok(drafts.some(row=>row.pool[0]===partner.synergyPartnerId && row.pool.includes(partner.id)));
  assert.equal(s.bans.length,0);
  assert.equal(p.bannerIds.length,0);
  assert.equal(releaseReadiness(s,p).bannersReady,false);
  assert.match(bannerScheduleContent(),/Manager draft/);
  assert.match(bannerScheduleContent(),/banner interest/);
  const cash=s.cash;
  assert.equal(prepareManagerBanners(s).created.length,0);
  assert.equal(s.cash,cash);
  assert.ok(load(JSON.stringify(s)),runtime.lastLoadError?.message);
  const loaded=runtime.S;
  assert.deepEqual(bannerDrafts(loaded),drafts);
  assert.ok(removeBannerDraft(loaded,drafts[1].id).ok);
  reconcileApprovedManagerScope(loaded);
  assert.equal(bannerDrafts(loaded).length,3,'CEO edits survive subsequent reconciliation');
  const placed=scheduleBannerDraft(loaded,drafts[0].id,p.targetWeek);
  assert.ok(placed.ok,placed.error);
  assert.equal(placed.banner.releasePlanId,p.id);
  assert.equal(placed.banner.s,p.targetWeek);
  assert.equal(loaded.cash,cash-C.bannerCost);
  assert.equal(scheduleBannerDraft(loaded,drafts[0].id,p.targetWeek).ok,false);
  assert.equal(loaded.cash,cash-C.bannerCost);
});

test('approval and retries wait for each system unlock without charging twice',t=>{
  const {state,plan}=project(t);
  const research=state.research.unlocked;
  delete research['signature-weapons'];
  delete research['cosmetic-design'];
  const directives={...plan.executive.directives,targets:{features:0,patches:0,
    characters:1,weapons:1,events:1,improvements:0},
    goals:{cosmetics:1,endgame:1,promotions:0,marketing:0,livestream:0,bugfix:0}};
  const saved=saveExecutiveDirectives(state,directives,plan.id);
  assert.ok(saved.ok,saved.error);
  const brief=executiveWorkspace(state);
  for(const topic of ['signature-weapons','cosmetic-design','endgame-operations'])
    assert.ok(brief.includes("openReleaseResearch('"+topic+"')"),topic);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  const cosmetics=()=>state.updates.filter(row=>row.type==='cosmetic');
  assert.equal(state.items.length,0);
  assert.equal(cosmetics().length,0);
  assert.ok(!plan.endgameRotationId);
  assert.equal(state.updates.filter(row=>row.type==='event').length,1);
  research['signature-weapons']=true;
  assert.ok(reconcileApprovedManagerScope(state).ok);
  const hero=state.items.find(item=>item.t==='5c');
  assert.ok(hero && state.items.some(item=>item.signatureCharacterId===hero.id));
  assert.equal(cosmetics().length,0);
  research['cosmetic-design']=true;
  assert.ok(reconcileApprovedManagerScope(state).ok);
  assert.equal(cosmetics().length,1);
  assert.ok(!plan.endgameRotationId);
  research['endgame-operations']=true;
  assert.ok(reconcileApprovedManagerScope(state).ok);
  assert.ok(plan.endgameRotationId);
  const cash=state.cash;
  assert.ok(reconcileApprovedManagerScope(state).ok);
  assert.equal(state.cash,cash);
  assert.equal(state.items.length,2);
  assert.equal(cosmetics().length,1);
});
