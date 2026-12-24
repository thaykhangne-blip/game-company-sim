import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { gameWeek } from '../src/update-timing.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { launchAction, updateAction } from '../src/release-flow.js';
import { launchForecast, packagePreview, updateForecast } from '../src/release-forecast.js';
import { approveExecutivePlan, initializeNewExecutivePlanning, migrateExecutivePlanning } from '../src/executive-planning.js';
import { approveCEOReport } from '../src/executive-directives-ui.js';
import { createUpdatePlan, releaseReadiness } from '../src/release-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveScreen } from '../src/live-ui.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { toggleFeaturePick } from '../src/live-feature-plan.js';
import { selectDevelopmentTab, selectLiveTab } from '../src/navigation.js';

function update(t) {
  const {state}=gameFixture(t,0);
  setLaunchSelection(state,['bosses','voices']);
  state.ph=3;
  state.research.unlocked={'feature-lab':true,events:true};
  migrateExecutivePlanning(state);
  const {plan}=createUpdatePlan(state,'Next chapter','major','minor',gameWeek(state)+9);
  return {state,plan};
}
function verifyPlanner(html) {
  assert.equal((html.match(/data-release-next=/g)||[]).length,1);
  assert.equal((html.match(/aria-current="step"/g)||[]).length,1);
  assert.deepEqual([...html.matchAll(/class="release-ring-group" role="group" aria-label="([^"]+)"/g)].map(m=>m[1]),
    ['Pre-production','Production','Post-production']);
  assert.equal((html.match(/data-release-forecast=/g)||[]).length,1);
}

test('launch keeps planning, approval and commissioning distinct and exposes one next step',t=>{
  const {state,fields}=gameFixture(t,0);
  state.inv={};state.launchFeatures=[];
  initializeNewExecutivePlanning(state);
  const step=()=>launchAction(state,launchQuote(state),false);
  assert.equal(step().area,'features');
  selectDevelopmentTab('releases');
  assert.doesNotMatch(fields.get('#main').innerHTML,/✓<\/span>CEO Brief/);
  setLaunchSelection(state,['bosses','journal']);
  assert.equal(step().area,'brief');
  assert.equal(step().step,0);
  selectDevelopmentTab('brief');
  const cash=state.cash;
  assert.equal(approveCEOReport(null),true);
  assert.equal(state.ui.devTab,'overview');
  assert.equal(state.cash,cash);
  assert.equal(step().area,'start');
  assert.equal(launchAction(state,launchQuote(state),true).area,'staff');
  const html=fields.get('#main').innerHTML;
  verifyPlanner(html);
  assert.match(html,/✓<\/span>CEO Brief/);
  assert.match(html,/data-readiness-tab="qa" data-ring-state="locked" disabled/);
  assert.match(html,/data-release-next="start"/);
  assert.match(html,/aria-label="Pre-production" aria-current="true"/);
  state.ph=1;state.gacha=null;
  assert.equal(step().area,'economy');
  state.ph=2;
  assert.equal(step().step,3);
  state.qa=1;state.mk=null;
  state.items=Array.from({length:8},(_,i)=>({done:1,t:i<3?'5c':'4c'}));
  assert.equal(step().area,'marketing');
  selectDevelopmentTab('releases');
  const post=fields.get('#main').innerHTML;
  assert.match(post,/aria-label="Post-production" aria-current="true"/);
  assert.deepEqual([...post.split('aria-label="Post-production"')[1].matchAll(/data-readiness-tab="([^"]+)"/g)].map(m=>m[1]),
    ['qa','banners','events','marketing']);
});

test('launch estimate uses the selected workload and updates for completed work and testing',t=>{
  const {state}=gameFixture(t,0);
  setLaunchSelection(state,['bosses']);
  const first=launchForecast(state,launchQuote(state));
  setLaunchSelection(state,['bosses','journal','battle-effects']);
  const next=launchForecast(state,launchQuote(state));
  assert.ok(next.work>first.work);
  assert.ok(next.cost>first.cost);
  assert.ok(next.finish>=first.finish);
  state.jobs={};state.ph=2;state.qa=1;
  state.lw=gameWeek(state)+6;
  const finished=launchForecast(state,launchQuote(state));
  assert.equal(finished.left,0);
  assert.equal(finished.testing,0);
  assert.equal(finished.buffer,6);
});

test('update approval opens the planner once and the design action targets the waiting live job',t=>{
  const {state,plan}=update(t);
  selectLiveTab('brief');
  assert.ok(liveScreen().includes('data-production-project="update-'+plan.id+'" data-production-phase="0"'));
  assert.ok(toggleFeaturePick(state,plan,'boss-rematches').ok);
  selectLiveTab('releases');
  assert.match(liveScreen(),/aria-current="step"><span aria-hidden="true">1<\/span>CEO Brief/);
  selectLiveTab('brief');
  const cash=state.cash;
  const proposed=packagePreview(state,plan);
  assert.ok(proposed.charge>0);
  assert.equal(state.cash,cash);
  assert.equal(approveCEOReport(plan.id),true);
  assert.equal(state.ui.liveTab,'releases');
  assert.equal(state.cash,cash-proposed.charge);
  const html=liveScreen();
  verifyPlanner(html);
  assert.match(html,/✓<\/span>CEO Brief/);
  assert.match(html,/data-release-next="features"[^>]+openLiveProject\('pending'\)/);
  assert.match(html,/data-open-catalog="live"/);
  assert.match(html,/aria-label="Production" aria-current="true"/);
  assert.ok(html.includes('data-production-project="update-'+plan.id+'" data-production-phase="1"'));
  assert.equal(pendingDecision(state).area,'features');
  assert.doesNotMatch(pendingDecision(state).message,/Launch-a-Game/);
  const before=JSON.stringify(state);
  liveScreen();
  assert.equal(JSON.stringify(state),before);
});

test('authorized releases move through QA, banner and event setup, then scheduled or manual release',t=>{
  const {state,plan}=update(t);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  const board=liveProjectReadiness(state);
  const r=releaseReadiness(state,plan);
  const step=()=>updateAction(state,plan,r,board);
  assert.equal(step().area,'events');
  plan.contentKeys=['u:1'];
  r.flagship.ready=true;r.limitedRoster.ready=true;r.contentReady=true;
  assert.equal(step().run,'startReleasePlanQA('+plan.id+')');
  r.qa.status='running';
  assert.equal(step().label,'Review QA');
  r.qaPassed=true;
  r.bannersReady=false;r.eventsReady=false;
  assert.equal(step().area,'banners');
  r.bannersReady=true;
  assert.equal(step().area,'events');
  r.eventsReady=true;
  assert.equal(step().area,'schedule');
  r.due=true;r.ready=true;plan.autoPublish=false;
  assert.equal(step().area,'publish');
  plan.delayCount=1;
  assert.equal(step().area,'schedule');
});

test('work completion and deadline changes update forecast without assigning jobs',t=>{
  const {state,plan}=update(t);
  assert.ok(toggleFeaturePick(state,plan,'boss-rematches').ok);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  const preview=()=>updateForecast(state,plan,releaseReadiness(state,plan));
  const before=JSON.stringify(state);
  const quote=preview();
  assert.equal(JSON.stringify(state),before);
  assert.equal(quote.buffer,plan.targetWeek-quote.finish);
  plan.targetWeek+=2;
  assert.equal(preview().buffer,quote.buffer+2);
  const job=state.jobs[plan.contentKeys[0]];
  job.prog=job.need-1;
  assert.equal(preview().left,1);
  assert.ok(preview().finish<=quote.finish);
});
