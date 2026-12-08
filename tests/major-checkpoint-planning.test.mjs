import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { setSpeed, commissionUpdate } from '../src/simulation.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { liveScreen } from '../src/live-ui.js';
import { featureCards } from '../src/updates-ui.js';
import { load } from '../src/storage.js';
import { beginEndgameRotation } from '../src/live-endgame.js';
import { quoteLiveShopPack } from '../src/live-shop-packs.js';
import { quotePromotion } from '../src/live-promotions.js';
import { releasePolish } from '../src/update-timing.js';
import { REQUIREMENTS,checkpointReady,checkpointPlanningStatus,
  checkpointPlanValid,majorScopeStatus } from '../src/release-scope.js';
import { createUpdatePlan,canCommissionForRelease,releaseReadiness,
  saveReleasePlan,validReleasePlanningState,setMajorCheckpointTarget,
  confirmMajorCheckpointPlan } from '../src/release-planning.js';
import { setMajorCheckpointChoice,approveMajorCheckpointPlan,
  releasePlannerScreen,openReleasePlanEditor } from '../src/release-planning-ui.js';

const major = state => {
  const result=createUpdatePlan(state,'Next era','major','major',Math.floor(state.d/7)+8);
  assert.equal(result.ok,true,result.error);
  return result.plan;
};
const approveMinimums=(state,plan)=>{
  for(const rule of REQUIREMENTS)
    assert.equal(setMajorCheckpointTarget(state,plan.id,rule.key,rule.minimum).ok,true);
  const result=confirmMajorCheckpointPlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
};

test('new x.0 versions pause the clock at planning, flag Release Planner, and lock commission and package APIs', t => {
  const {state}=gameFixture(t,3);
  state.research.unlocked['feature-lab']=true;
  const plan=major(state);
  assert.equal(plan.planningRequired,true);
  assert.equal(checkpointReady(plan),false);
  assert.equal(checkpointPlanningStatus(plan).progress,0);
  assert.equal(pendingDecision(state)?.kind,'major-planning');
  assert.equal(pendingDecision(state)?.area,'releases');
  assert.match(pendingDecision(state).message,/before production can begin/);
  assert.equal(setSpeed(1),false);
  assert.equal(setSpeed(2),false);
  assert.equal(canCommissionForRelease(state,'feature'),false);
  assert.equal(canCommissionForRelease(state,'roster'),false);
  assert.equal(canCommissionForRelease(state,'improvement'),false);
  assert.equal(commissionUpdate('feature','map-expansion'),false);
  assert.equal(state.updates?.length||0,0);
  assert.equal(openReleasePlanEditor(plan.id),false);
  assert.match(featureCards(),/Approve checkpoints in Release Planner/);
  assert.match(liveAttentionTabs(state).releases.join(' '),/seven major-version checkpoints/);
  assert.match(liveScreen(),/Release Planner<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  const card=releasePlannerScreen();
  assert.match(card,/data-major-checkpoint-plan="1"/);
  assert.match(card,/data-checkpoint-phase="planning"/);
  assert.match(card,/0\/7 planned/);
  assert.match(card,/Approve checkpoints · Begin production<\/button>/);
  assert.match(card,/disabled>Approve checkpoints/);
  assert.match(card,/onclick="openReleasePlanEditor\(1\)" disabled/);
  state.updates=[{id:1,type:'feature',name:'Unauthorized scope',done:false}];
  state.jobs['u:1']={need:12,prog:0,roles:['eng'],releaseManaged:true};
  const snapshot=JSON.stringify(plan);
  const bypass=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:['u:1']},plan.id);
  assert.equal(bypass.ok,false);
  assert.match(bypass.error,/checkpoint/i);
  assert.equal(JSON.stringify(plan),snapshot,'invalid actions must not mutate the plan');
  assert.match(quotePromotion(state,{planId:plan.id,presetId:'community',level:0}).error,/checkpoint/i);
  assert.match(quoteLiveShopPack(state,{name:'Fake bundle'}).error,/checkpoint/i);
  state.research.unlocked['endgame-operations']=true;
  assert.match(beginEndgameRotation(state).error,/checkpoint/i);
  assert.equal(validReleasePlanningState(state),true);
});

test('all seven quantities must be deliberately planned; approved goals become immutable required release targets',t=>{
  const {state}=gameFixture(t,3);
  const plan=major(state);
  assert.equal(setMajorCheckpointTarget(state,plan.id,'features',4).ok,false,'below minimum');
  assert.equal(setMajorCheckpointTarget(state,plan.id,'flagshipEvents',2).ok,false,'only one flagship is allowed');
  assert.equal(setMajorCheckpointTarget(state,plan.id,'unknown',3).ok,false);
  assert.equal(setMajorCheckpointTarget(state,plan.id,'limitedCharacters',2.5).ok,false);
  assert.equal(setMajorCheckpointTarget(state,plan.id,'features',7).ok,true);
  assert.equal(confirmMajorCheckpointPlan(state,plan.id).ok,false,'other six categories still missing');
  assert.equal(checkpointPlanningStatus(plan).progress,1);
  for(const rule of REQUIREMENTS.filter(rule=>rule.key!=='features'))
    assert.equal(setMajorCheckpointTarget(state,plan.id,rule.key,rule.minimum).ok,true);
  assert.equal(checkpointPlanningStatus(plan).progress,7);
  const draft=releasePlannerScreen();
  assert.match(draft,/7\/7 planned/);
  assert.doesNotMatch(draft,/disabled>Approve checkpoints/);
  assert.equal(approveMajorCheckpointPlan(plan.id),true);
  assert.equal(plan.majorCheckpointPlan.confirmed,true);
  assert.equal(plan.majorCheckpointPlan.targets.features,7);
  assert.equal(plan.majorCheckpointPlan.confirmedDay,state.d);
  assert.equal(checkpointReady(plan),true);
  assert.equal(checkpointPlanValid(plan,state.d),true);
  assert.notEqual(pendingDecision(state)?.kind,'major-planning');
  assert.equal(canCommissionForRelease(state,'feature'),true);
  assert.equal(setMajorCheckpointTarget(state,plan.id,'features',6).ok,false,'confirmed scope locks');
  assert.equal(confirmMajorCheckpointPlan(state,plan.id).ok,false,'no repeat approval');
  const started=releasePlannerScreen();
  assert.match(started,/data-checkpoint-phase="production"/);
  assert.match(started,/7 planned/);
  assert.match(started,/Production unlocked/);
  assert.doesNotMatch(started,/disabled>Approve checkpoints/);
  state.updates=Array.from({length:6},(_,i)=>({id:i+1,type:'feature',name:'Feature '+(i+1)}));
  const scoped=majorScopeStatus(state,plan,state.updates.map(update=>'u:'+update.id));
  assert.equal(scoped.requirements.find(rule=>rule.key==='features').minimum,7);
  assert.equal(scoped.requirements.find(rule=>rule.key==='features').count,6);
  assert.equal(scoped.requirements.find(rule=>rule.key==='features').remaining,1);
  assert.equal(releaseReadiness(state,plan).planningReady,true);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'approved checkpoint blueprint persists through save/load');
  assert.deepEqual(runtime.S.releasePlans[0].majorCheckpointPlan,plan.majorCheckpointPlan);
});

test('planning a feature-heavy 3.0 warns about reduced Polish even before commissioning',t=>{
  const {state}=gameFixture(t,3);
  const plan=major(state);
  const baseline=plan.initialPolishScore;
  assert.equal(setMajorCheckpointChoice(plan.id,'features','12'),true);
  for(const rule of REQUIREMENTS.filter(rule=>rule.key!=='features'))
    assert.equal(setMajorCheckpointChoice(plan.id,rule.key,String(rule.minimum)),true);
  const predicted=releasePolish(state,plan);
  assert.equal(predicted.featureCount,12);
  assert.equal(predicted.excessFeatures,4);
  assert.equal(predicted.overloadPenalty,28);
  assert.ok(predicted.score<baseline);
  assert.match(releasePlannerScreen(),/data-feature-polish-warning="12"/);
  assert.equal(approveMajorCheckpointPlan(plan.id),true);
  assert.equal(releasePolish(state,plan).overloadPenalty,28);
  assert.equal(plan.targetWeek,Math.floor(plan.createdDay/7)+8,'planning does not extend the release date');
  assert.equal(validReleasePlanningState(state),true);
});

test('legacy active x.0 saves, ordinary feature releases and hotfixes retain their existing behavior',t=>{
  const {state}=gameFixture(t,3);
  const legacy=major(state);
  delete legacy.planningRequired;
  delete legacy.majorCheckpointPlan;
  assert.equal(checkpointReady(legacy),true);
  assert.equal(pendingDecision(state)?.kind,'release-package',
    'legacy unfinished plans also require an explicit release package before time runs');
  assert.equal(canCommissionForRelease(state,'feature'),true);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'existing active saves are accepted unchanged');
  runtime.S.releasePlans[0].status='cancelled';
  const next=createUpdatePlan(runtime.S,'Standard feature update','major','minor').plan;
  assert.equal(next.planningRequired,undefined);
  assert.equal(canCommissionForRelease(runtime.S,'feature'),true);
  assert.equal(checkpointReady(next),true);
  next.status='cancelled';
  const hotfix=createUpdatePlan(runtime.S,'Bugfix','hotfix').plan;
  assert.equal(hotfix.planningRequired,undefined);
  assert.equal(canCommissionForRelease(runtime.S,'patch'),true);
  assert.equal(canCommissionForRelease(runtime.S,'feature'),false);
});

test('malformed checkpoint records and partial production before approval fail save validation',t=>{
  const {state}=gameFixture(t,3);
  const plan=major(state);
  assert.equal(validReleasePlanningState(state),true);
  plan.majorCheckpointPlan.targets.features=50;
  assert.equal(validReleasePlanningState(state),false);
  delete plan.majorCheckpointPlan.targets.features;
  plan.contentKeys=['u:1'];
  assert.equal(validReleasePlanningState(state),false);
  plan.contentKeys=[];
  plan.majorCheckpointPlan.confirmed=true;
  assert.equal(validReleasePlanningState(state),false,'cannot forge a completed plan without seven targets');
});
