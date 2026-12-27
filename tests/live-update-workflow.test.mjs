import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { mc } from '../src/ui.js';
import { bannerDrafts, scheduleBannerDraft } from '../src/banner-drafts.js';
import { work } from '../src/simulation.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { migrateDepartmentAutomation } from '../src/department-automation.js';
import { recordManagementDecision } from '../src/management-legacy.js';
import { pitchAgenda, pitchEstimate, preparePitch } from '../src/pitch-meeting.js';
import { gameWeek } from '../src/update-timing.js';
import { migrateExecutivePlanning, approveExecutivePlan, saveExecutiveDirectives,
  validExecutivePlanningState } from '../src/executive-planning.js';
import { packagePreview } from '../src/release-forecast.js';
import { releaseReadiness, validReleasePlanningState } from '../src/release-planning.js';
import { startReleasePlanQA } from '../src/release-planning-ui.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { setEventWeek, eventSchedule } from '../src/live-event-calendar.js';
import { reviewEventDates } from '../src/update-setup-ui.js';
import { updateAssignments, productionShortfalls } from '../src/update-workflow.js';
import { UPDATE_TYPES } from '../src/config.js';
import { quoteProjectDesigns, approveProjectDesigns } from '../src/design-plan.js';

function studio(t,manager=false) {
  const fixture=gameFixture(t,3),s=fixture.state;
  s.st={des:2,eng:2,art:1,cm:1};
  migrateStaffState(s);
  migrateOrganizationState(s);
  migrateEmployeeWellbeing(s);
  migrateDepartmentAutomation(s);
  migrateExecutivePlanning(s);
  if(manager){
    const employee=s.staff.employees.find(e=>e.role==='des');
    s.organization.assignments[employee.id]='development';
    assert.ok(appointManager(s,'development',employee.id).ok);
  }
  Object.assign(s.research.unlocked,{'feature-lab':true,events:true,'roster-expansion':true,'signature-weapons':true,'cosmetic-design':true});
  s.cash=5000000;
  return fixture;
}

function pitch(s,series='minor',edits={}){
  const targetWeek=gameWeek(s)+16;
  const agenda=pitchAgenda(s,'update',series,targetWeek);
  Object.assign(agenda.values,edits);
  const result=preparePitch(s,agenda,{name:'Milky Way',targetWeek,series});
  assert.ok(result.plan,result.error);
  runtime.S=result.next;
  return result;
}

test('pitch estimates follow selected scope, include optional production and leave the studio untouched',t=>{
  const {state:s}=studio(t);
  const before=structuredClone(s),week=gameWeek(s)+12;
  const agenda=pitchAgenda(s,'update','minor',week);
  const base=pitchEstimate(s,agenda,week);
  const major=pitchEstimate(s,pitchAgenda(s,'update','major',week),week);
  assert.ok(major.count>base.count && major.work>base.work && major.cost>base.cost);
  Object.assign(agenda.values,{cosmetics:'yes',endgame:'yes'});
  const expanded=pitchEstimate(s,agenda,week);
  assert.equal(expanded.count,base.count+2);
  agenda.values.features=16;
  const overloaded=pitchEstimate(s,agenda,week);
  assert.ok(overloaded.projected.scopeExcess>0);
  assert.ok(overloaded.projected.score<base.projected.score);
  assert.ok(overloaded.productionWeeks>=base.productionWeeks);
  pitch(s,'minor',{banners:'1'});
  assert.deepEqual(s,before);
});

test('Major brief validates targets and week together and locks the date on first approval',t=>{
  const {next:s,plan:p}=pitch(studio(t).state,'major',{banners:'1'});
  const data=structuredClone(p.executive.directives),week=gameWeek(s)+12;
  assert.equal(data.goals.banners,1);
  const before=structuredClone(p);
  for(const targets of [{events:6},{features:4}]){
    const draft={...data,targets:{...data.targets,...targets}};
    assert.match(saveExecutiveDirectives(s,draft,p.id,'New name',week).error,/Major updates/);
  }
  for(const offset of [5,53]){
    assert.equal(saveExecutiveDirectives(s,data,p.id,'Invalid',gameWeek(s)+offset).ok,false);
  }
  assert.deepEqual(p,before);
  assert.equal(saveExecutiveDirectives(s,data,p.id,'Westward',week).ok,true);
  assert.equal(p.targetWeek,week);
  assert.equal(p.name,'Westward');
  const approved=approveExecutivePlan(s,p.id);
  assert.equal(approved.ok,true,approved.error);
  assert.match(saveExecutiveDirectives(s,data,p.id,'Too late',week+1).error,/locked/);
  assert.equal(p.targetWeek,week);
  assert.equal(validReleasePlanningState(s),true);
  assert.equal(validExecutivePlanningState(s),true);
});

test('Development covers three event commissions and the preview matches approval without importing launch quotas',t=>{
  const {state,fields}=studio(t,true);
  state.items=Array.from({length:5},(_,i)=>({id:i+1,n:'Support '+i,t:'4c',r:4,
    done:1,role:'Support',type:'Sword',element:'Flame',pw:70,bannerTier:'standard'}));
  state.iid=5;
  const week=gameWeek(state)+16;
  const original=pitchAgenda(state,'update','minor',week);
  recordManagementDecision(state,{actor:'ceo',kind:'launch-approval',summary:'Launch',
    details:{strategy:original.values.strategy,targets:['features:8','characters:3']}});
  const offer=pitchAgenda(state,'update','minor',week);
  assert.equal(offer.values.features,original.values.features);
  assert.equal(offer.areas.find(row=>row.id==='operations').speaker,
    offer.areas.find(row=>row.id==='development').speaker);
  const {next:s,plan:p}=pitch(state,'minor',{events:3,banners:'2',budget:2000000,
    marketing:'no',livestream:'no',endgame:'no',cosmetics:'no',promotions:'no'});
  const cash=s.cash,quote=packagePreview(s,p);
  assert.equal(s.cash,cash);
  assert.equal(p.contentKeys.length,0);
  const result=approveExecutivePlan(s,p.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(cash-s.cash,quote.charge);
  assert.equal(updateAssignments(s,p).events,3);
  for(let i=0;i<180 && !releaseReadiness(s,p).contentReady;i++)work();
  assert.equal(releaseReadiness(s,p).contentReady,true);
  assert.deepEqual(productionShortfalls(s,p),[]);
  // Simulate an approved optional target above the finished package.
  p.executive.directives.targets.events=4;
  assert.equal(productionShortfalls(s,p)[0].count,3);
  assert.equal(startReleasePlanQA(p.id),false);
  assert.match(fields.get('#md').innerHTML,/Review before QA/);
  assert.equal(p.status,'draft');
  mc(1);
  for(let i=0;i<100 && !releaseReadiness(s,p).qaPassed;i++)work();
  assert.equal(releaseReadiness(s,p).qaPassed,true);
  assert.deepEqual(productionShortfalls(s,p),[]);
  const [one,two,three]=releaseReadiness(s,p).eventSchedule.missing;
  assert.equal(setEventWeek(s,one.id,p.targetWeek+2).ok,true);
  assert.equal(liveProjectReadiness(s).tiles.find(tile=>tile.id==='events').percent,33);
  assert.equal(reviewEventDates(p.id),true);
  assert.doesNotMatch(fields.get('#md').innerHTML,new RegExp('id="update-week-'+one.id+'"'));
  fields.set('#update-week-error',{});
  for(const [item,offset] of [[two,0],[three,-1]])
    fields.set('#update-week-'+item.id,{value:p.targetWeek+offset,reportValidity:()=>true});
  mc(0);
  assert.equal(releaseReadiness(s,p).eventSchedule.scheduled,1);
  fields.get('#update-week-'+three.id).value=p.targetWeek+1;
  mc(0);
  assert.equal(releaseReadiness(s,p).eventSchedule.scheduled,3);
  assert.equal(eventSchedule(s,one.id).start,p.targetWeek+2);
  const drafts=bannerDrafts(s);
  assert.equal(drafts.length,2);
  assert.ok(scheduleBannerDraft(s,drafts[0].id,p.targetWeek).ok);
  const ring=()=>liveProjectReadiness(s).tiles.find(tile=>tile.id==='banners');
  assert.equal(ring().percent,50);
  assert.match(ring().status,/Minimum met/);
  assert.equal(releaseReadiness(s,p).bannersReady,true);
  assert.ok(scheduleBannerDraft(s,drafts[1].id,p.targetWeek).ok);
  assert.equal(ring().percent,100);
});

test('grouped stage approval excludes unassigned jobs, requotes stale packages and stops at QA',t=>{
  const {next:s,plan:p}=pitch(studio(t).state);
  assert.ok(approveExecutivePlan(s,p.id).ok);
  for(const key of ['u:1','u:2','u:3']){
    const stages=UPDATE_TYPES.event.stages.map(([name,role,weight])=>
      ({name,role,need:weight/5,baseNeed:weight/5}));
    s.jobs[key]={lb:'Event',designGroup:'update:event',prog:0,
      need:stages.reduce((sum,row)=>sum+row.need,0),stages};
  }
  p.contentKeys=['u:1','u:2'];
  const quote=quoteProjectDesigns(s,'balanced',p),cash=s.cash;
  assert.equal(quote.plans.length,2);
  p.contentKeys.pop();
  assert.equal(approveProjectDesigns(s,quote,p).ok,false);
  assert.equal(s.cash,cash);
  p.contentKeys.push('u:2');
  assert.equal(approveProjectDesigns(s,quote,p).ok,true);
  assert.equal(s.cash,cash-quote.cost);
  assert.equal(approveProjectDesigns(s,quote,p).ok,false);
  assert.ok(s.jobs['u:3'].stages.every(stage=>!stage.approved));
  p.contentKeys.push('u:3');
  p.status='qa';
  assert.equal(quoteProjectDesigns(s,'balanced',p),null);
});
