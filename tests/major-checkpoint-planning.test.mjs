import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { load } from '../src/storage.js';
import { REQUIREMENTS, checkpointReady, checkpointPlanValid,
  majorScopeStatus } from '../src/release-scope.js';
import { createUpdatePlan, canCommissionForRelease, releaseReadiness,
  saveReleasePlan, startReleaseQA, validReleasePlanningState } from '../src/release-planning.js';

function major(state) {
  const result = createUpdatePlan(state,'New expansion','major','major',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  return result.plan;
}

test('new major versions open direct content planning with no seven-dropdown checkpoint panel', t => {
  const {state} = gameFixture(t,3);
  const plan = major(state);
  assert.equal(plan.planningRequired,undefined);
  assert.equal(plan.majorCheckpointPlan,undefined);
  assert.equal(checkpointReady(plan),true);
  assert.equal(pendingDecision(state)?.kind,'release-package');
  assert.equal(canCommissionForRelease(state,'feature'),true);
  assert.equal(canCommissionForRelease(state,'roster'),true);
  assert.equal(canCommissionForRelease(state,'improvement'),false,
    'major versions also use Features for quality work');
  const html=releasePlannerScreen();
  assert.doesNotMatch(html,/data-major-checkpoint-plan|Plan your major update|Choose amount|Confirm plan · Start creating/);
  assert.doesNotMatch(html,/data-major-requirements=|Major version requirements/,
    'major requirements still apply but are not shown in duplicate planner panels');
  assert.match(html,/Edit package/);
  assert.equal(validReleasePlanningState(state),true);
});

test('major release production can proceed with a partial package; QA still checks every minimum', t => {
  const {state} = gameFixture(t,3);
  const plan=major(state);
  state.updates=[{id:1,type:'feature',name:'First expansion feature',done:false}];
  state.jobs['u:1']={need:100,prog:5,roles:['eng'],lb:'First expansion feature',releaseManaged:true};
  const selected=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:['u:1']},plan.id);
  assert.equal(selected.ok,true,selected.error);
  assert.equal(releaseReadiness(state,plan).planningReady,true);
  assert.equal(releaseReadiness(state,plan).scopeReady,false);
  assert.notEqual(pendingDecision(state)?.kind,'major-package',
    'missing uncommissioned category minimums must not freeze active production');
  assert.notEqual(pendingDecision(state)?.kind,'major-planning');
  state.jobs['u:1'].prog=100;
  assert.equal(startReleaseQA(state,plan.id).ok,false,
    'the major version cannot pass to QA with insufficient release content');
  assert.deepEqual(majorScopeStatus(state,plan).requirements.map(r=>r.minimum),
    REQUIREMENTS.map(r=>r.minimum));
});

test('legacy unconfirmed major blueprints are safe to load but no longer block creation', t => {
  const {state} = gameFixture(t,3);
  const plan=major(state);
  plan.planningRequired=true;
  plan.majorCheckpointPlan={confirmed:false,targets:{features:7}};
  assert.equal(checkpointPlanValid(plan,state.d),true);
  assert.equal(checkpointReady(plan),true);
  assert.equal(canCommissionForRelease(state,'feature'),true);
  assert.equal(majorScopeStatus(state,plan).requirements.find(x=>x.key==='features').minimum,5);
  assert.doesNotMatch(releasePlannerScreen(),/data-major-checkpoint-plan|Choose amount/);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(checkpointReady(runtime.S.releasePlans[0]),true);
});

test('legacy confirmed blueprints still enforce their higher promised quantities', t => {
  const {state}=gameFixture(t,3);
  const plan=major(state);
  plan.planningRequired=true;
  plan.majorCheckpointPlan={confirmed:true,confirmedDay:state.d,targets:Object.fromEntries(
    REQUIREMENTS.map(rule=>[rule.key,rule.key==='features'?7:rule.minimum]))};
  assert.equal(checkpointPlanValid(plan,state.d),true);
  assert.equal(checkpointReady(plan),true);
  const scoped=majorScopeStatus(state,plan);
  assert.equal(scoped.requirements.find(rule=>rule.key==='features').minimum,7);
  assert.equal(pendingDecision(state)?.kind,'major-package',
    'existing confirmed commitments still protect active saves');
  assert.doesNotMatch(releasePlannerScreen(),/data-major-checkpoint-plan|Plan your major update/);
  assert.equal(validReleasePlanningState(state),true);
});

test('invalid legacy checkpoint quotas still fail save validation', t => {
  const {state}=gameFixture(t,3);
  const plan=major(state);
  plan.planningRequired=true;
  plan.majorCheckpointPlan={confirmed:false,targets:{features:500}};
  assert.equal(validReleasePlanningState(state),false);
  plan.majorCheckpointPlan={confirmed:true,confirmedDay:state.d,targets:{features:7}};
  assert.equal(validReleasePlanningState(state),false);
});
