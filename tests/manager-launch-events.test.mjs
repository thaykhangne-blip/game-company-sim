import {eventCreateContent} from '../src/live-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { developmentScreen } from '../src/ui.js';
import { refreshCandidates } from '../src/studio-staff.js';
import { hireManagerCandidate } from '../src/department-managers.js';
import { initializeNewExecutivePlanning, approveExecutivePlan, saveExecutiveDirectives } from '../src/executive-planning.js';
import { executiveWorkspace, approveCEOReport } from '../src/executive-directives-ui.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { beginProd } from '../src/development.js';
import { resumeLaunchStages } from '../src/department-automation.js';
import { commissionUpdate, work } from '../src/simulation.js';
import { launchEventOrder } from '../src/manager-launch-events.js';
import { remainingLaunchBudget } from '../src/manager-launch-stages.js';
import { eventRows, assignedFlagships, setEventWeek } from '../src/live-event-calendar.js';
import { postProductionAttention } from '../src/post-production-attention.js';
import { load } from '../src/storage.js';
import { splitSave, assembleSave } from '../src/cloud-sections.js';

function setup(t) {
  const fixture=gameFixture(t,0), s=fixture.state;
  initializeNewExecutivePlanning(s);
  assert.ok(setLaunchSelection(s,['journal']));
  assert.ok(refreshCandidates(s).ok);
  return fixture;
}
function hire(s,department) {
  const candidate=s.staff.candidates.find(row=>row.role===(department==='operations'?'cm':'des'));
  const result=hireManagerCandidate(s,department,candidate.id);
  assert.ok(result.ok,result.error);
  return result.employee;
}
function start(s,count=3,budget=1_000_000) {
  const d=s.executivePlanning.launch.directives;
  assert.ok(saveExecutiveDirectives(s,{...d,budget,targets:{...d.targets,events:count}}).ok);
  assert.ok(approveExecutivePlan(s).ok);
  assert.ok(beginProd());
}

test('three events edited in the launch CEO Brief become three paid, schedulable jobs exactly once',t=>{
  const {state:s,fields}=setup(t);
  const manager=hire(s,'operations');
  const d=s.executivePlanning.launch.directives;
  fields.set('[data-proposal-editor]',{dataset:{editing:'true'}});
  for (const [key,value] of Object.entries({strategy:d.strategy,quality:d.quality,workforce:d.workforce,
    budget:d.budget,'target-events':3}))fields.set('#ceo-'+key,{value:String(value)});
  const before=s.cash;
  assert.equal(approveCEOReport(),true,s.ui.executiveError);
  assert.equal(s.executivePlanning.launch.approvedReport.directives.targets.events,3);
  const order=launchEventOrder(s);
  assert.equal(order.manager.managerId,manager.id);
  assert.match(executiveWorkspace(s),/data-launch-event-estimate[^>]*>.*3 events/);
  assert.equal(s.cash,before);
  assert.equal(eventRows(s).length,0);
  const features=launchQuote(s).cost;
  assert.ok(beginProd());
  assert.equal(s.cash,before-features-order.cost);
  assert.equal(s.finance.entries.filter(entry=>entry.category==='Content development').length,3);
  assert.equal(s.releasePlans.length,0);
  assert.equal(assignedFlagships(s,0).length,1);
  assert.equal(eventRows(s).length,3);
  assert.equal(new Set(s.updates.map(row=>row.presetId)).size,3);
  for (const event of s.updates) {
    const job=s.jobs['u:'+event.id];
    assert.ok(event.launchEvent && !event.done && !event.eventStartWeek && !event.commissionPlanId);
    assert.ok(job.launchEvent && !job.releaseManaged && job.stages.every(stage=>stage.approved));
    assert.equal(setEventWeek(s,event.id,14).ok,false);
  }
  assert.equal(beginProd(),false);
  assert.equal(resumeLaunchStages(s),false);
  assert.ok(load(JSON.stringify(assembleSave(splitSave(s)))),runtime.lastLoadError?.message);
  const restored=runtime.S;
  assert.equal(restored.cash,s.cash);
  assert.equal(eventRows(restored).length,3);
  for(let i=0;i<60 && restored.updates.some(event=>!event.done);i++)work();
  assert.ok(restored.updates.every(event=>event.done));
  assert.equal(resumeLaunchStages(restored),false);
  restored.ph=2;
  restored.lw=14;
  assert.match(postProductionAttention(restored).events,/3 commissioned/);
  for(const event of restored.updates)assert.ok(setEventWeek(restored,event.id,14).ok);
  assert.equal(postProductionAttention(restored).events,'');
});

test('an available Development head fills gaps in an existing launch without rebuying manual work',t=>{
  const {state:s}=setup(t);
  start(s);
  assert.equal(eventRows(s).length,0);
  s.ui.devTab='events';
  assert.match(eventCreateContent(s),/Commission 3 events in Events during production/);
  assert.ok(commissionUpdate('event','world-festival'));
  const first=structuredClone(s.updates[0]);
  hire(s,'development');
  assert.equal(eventRows(s).length,3);
  assert.equal(assignedFlagships(s,0).length,1);
  assert.deepEqual(s.updates[0],first);
  assert.equal(s.departmentAutomation.audit.find(row=>row.action==='launch-events').department,'development');
  const paid=s.updates.reduce((sum,row)=>sum+row.researchSnapshot.cost,0);
  assert.equal(remainingLaunchBudget(s,s.executivePlanning.launch),1_000_000-launchQuote(s).cost-paid);
});

test('launch event orders respect approval, budget, unavailable managers and the post-production lock',t=>{
  const {state:s}=setup(t);
  const head=hire(s,'operations');
  const features=launchQuote(s).cost;
  start(s,3,features+1);
  assert.equal(eventRows(s).length,0);
  s.ui.devTab='events';
  assert.match(eventCreateContent(s),/On hold.*more needed/);
  const auth=s.executivePlanning.launch;
  auth.directives.budget=1_000_000;
  auth.directives.targets.events=0;
  assert.equal(resumeLaunchStages(s),false);
  auth.directives.targets.events=3;
  head.training={};
  assert.equal(resumeLaunchStages(s),false);
  delete head.training;
  s.ph=2;
  assert.equal(resumeLaunchStages(s),false);
  assert.equal(eventRows(s).length,0);
});
