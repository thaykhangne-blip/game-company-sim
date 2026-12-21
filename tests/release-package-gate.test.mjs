import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { tick,setSpeed } from '../src/simulation.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { createUpdatePlan,saveReleasePlan,hasPackagedScope,
  releaseReadiness,cancelReleasePlan,validReleasePlanningState,
  completeReleaseContent } from '../src/release-planning.js';
import { load } from '../src/storage.js';
import { releasePolish,packagePolishPressure,FEATURE_SERIES_SCOPE_MIN,
  FEATURE_SERIES_SCOPE_MAX } from '../src/update-timing.js';

function makeContent(state,id,type='feature',need=1) {
  state.updates ||= [];
  state.updates.push({id,type,name:type+' '+id,bonus:4,done:false});
  state.jobs['u:'+id]={need,prog:0,roles:['eng'],lb:type+' '+id,releaseManaged:true};
  return 'u:'+id;
}
function packageKeys(state,plan,keys) {
  const result=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:keys},plan.id);
  assert.equal(result.ok,true,result.error);
  return result.plan;
}
test('a newly created 1.x release halts 1x/3x until content is actually packaged, not merely commissioned',t=>{
  const {state,fields}=gameFixture(t,3);
  assert.equal(pendingDecision(state),null);
  const create=createUpdatePlan(state,'Version 1.2 season','major','minor',
    Math.floor(state.d/7)+9);
  assert.equal(create.ok,true,create.error);
  const plan=create.plan;
  assert.equal(hasPackagedScope(plan),false);
  assert.equal(pendingDecision(state)?.kind,'release-package');
  assert.equal(pendingDecision(state)?.area,'releases');
  assert.match(pendingDecision(state).message,/Edit package/);
  assert.equal(setSpeed(1),false);
  assert.equal(setSpeed(2),false);
  const before=state.d;
  runtime.speed=1;tick();
  assert.equal(state.d,before,'an already-running timer cannot cross the empty-package gate');
  assert.equal(runtime.speed,0);
  assert.doesNotMatch(releasePlannerScreen(),/data-release-package-empty=/);
  assert.match(releasePlannerScreen(),/Edit package <span class="pending-design-mark" aria-label="Release package needs content">!<\/span>/);
  assert.match(releasePlannerScreen(),/Choose package content/);
  assert.match(liveAttentionTabs(state).releases.join(' '),/Edit package !/);
  const key=makeContent(state,1);
  assert.equal(pendingDecision(state)?.kind,'release-package',
    'commissioning alone cannot bypass the approval handoff');
  packageKeys(state,plan,[key]);
  assert.equal(hasPackagedScope(plan),true);
  assert.equal(pendingDecision(state),null,'unfinished packaged production can resume');
  assert.doesNotMatch(releasePlannerScreen(),/data-release-package-empty=/);
  const previousSpeed=runtime.speed;
  assert.equal(setSpeed(1),true);
  tick();
  assert.equal(state.d,before+1);
  assert.equal(state.jobs[key].prog,0,'no weekly work prematurely completed');
  assert.equal(setSpeed(0),true);
  assert.equal(runtime.speed,0);
  assert.equal(previousSpeed,0);
  packageKeys(state,plan,[]);
  assert.equal(pendingDecision(state)?.kind,'release-package','removing the last selection re-locks time');
  assert.equal(setSpeed(1),false);
  assert.equal(cancelReleasePlan(state,plan.id).ok,true);
  assert.equal(pendingDecision(state),null,'cancelling the update releases the gate');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.releasePlans[0].status,'cancelled');
});
test('commissioned feature content must be explicitly packaged even if another item is already selected', t => {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Feature cycle', 'major', 'minor',
    Math.floor(state.d / 7) + 9).plan;
  const first = makeContent(state, 1);
  packageKeys(state, plan, [first]);
  assert.equal(pendingDecision(state), null);
  // Simulate commissioning a second feature in the current update.
  const second = makeContent(state, 2);
  state.updates.at(-1).commissionPlanId = plan.id;
  assert.deepEqual(plan.contentKeys, [first], 'commissioning did not add the second feature');
  assert.equal(pendingDecision(state)?.kind, 'release-package');
  assert.match(pendingDecision(state).message, /commissioned project/);
  assert.doesNotMatch(releasePlannerScreen(), /data-release-unpackaged=/);
  assert.equal(setSpeed(1), false);
  assert.equal(setSpeed(2), false);
  const before = state.d;
  runtime.speed = 1;
  tick();
  assert.equal(state.d, before);
  assert.equal(runtime.speed, 0);
  packageKeys(state, plan, [first, second]);
  assert.equal(pendingDecision(state), null);
  assert.equal(setSpeed(0), true);
});

test('hotfix and 2.0 checkpoint planning have distinct package handoffs; bugfix/endgame selections count',t=>{
  const {state}=gameFixture(t,3);
  const hotfix=createUpdatePlan(state,'Bug repair','hotfix').plan;
  assert.equal(pendingDecision(state)?.kind,'release-package');
  assert.equal(hasPackagedScope({contentKeys:[],bugFixIds:[4]}),true,
    'selected reported bug fixes count as hotfix scope');
  assert.equal(hasPackagedScope({contentKeys:[],endgameRotationId:3}),true,
    'an optional commissioned endgame rotation counts as packaged content');
  assert.equal(hasPackagedScope({contentKeys:[],bugFixIds:[]}),false);
  const patch=makeContent(state,1,'patch');
  packageKeys(state,hotfix,[patch]);
  assert.equal(pendingDecision(state),null);
  assert.equal(cancelReleasePlan(state,hotfix.id).ok,true);
  const major=createUpdatePlan(state,'Version 2.0','major','major').plan;
  assert.equal(pendingDecision(state)?.kind,'release-package',
    'new major versions start in Edit package; minimum requirements still apply at QA');
  assert.equal(releasePolish(state,major).scopeRangeApplies,false,
    'the 1.x content minimum must not replace mandatory x.0 requirements');
});
test('the original timing quote is retained; 0, 1 or 2 items lower 1.x Polish, 3–8 recover it',t=>{
  const {state}=gameFixture(t,3);
  const initialWeek=Math.floor(state.d/7)+1;
  const plan=createUpdatePlan(state,'Feature series','major','minor',initialWeek+12).plan;
  const base=plan.initialPolishScore;
  assert.ok(base>=8&&base<=97);
  const initial=releasePolish(state,plan);
  assert.equal(initial.baseScore,base,'creation baseline measures timing without empty-scope punishment');
  assert.equal(initial.scopeShortfall,3);
  assert.equal(initial.underfillPenalty,27);
  assert.ok(initial.score<base);
  assert.equal(FEATURE_SERIES_SCOPE_MIN,3);
  assert.equal(FEATURE_SERIES_SCOPE_MAX,8);
  for(let id=1;id<=10;id++)makeContent(state,id,id===1?'feature':'event');
  const scores=new Map([[0,initial]]);
  for(let count=1;count<=10;count++){
    packageKeys(state,plan,Array.from({length:count},(_,i)=>'u:'+(i+1)));
    scores.set(count,releasePolish(state,plan));
  }
  assert.equal(scores.get(1).scopeShortfall,2);
  assert.equal(scores.get(2).scopeShortfall,1);
  assert.equal(scores.get(2).underfillPenalty,7);
  assert.equal(scores.get(3).underfillPenalty,0);
  assert.ok(scores.get(0).score<scores.get(1).score);
  assert.ok(scores.get(1).score<scores.get(2).score);
  assert.ok(scores.get(2).score<scores.get(3).score);
  assert.equal(scores.get(8).scopeExcess,0);
  assert.equal(scores.get(9).scopeExcess,1);
  assert.equal(scores.get(9).scopeOverloadPenalty,4);
  assert.equal(scores.get(9).excessFeatures,0,'only the first item is a new feature');
  assert.ok(scores.get(9).score<scores.get(8).score,'too much mixed content also loses polish');
  assert.ok(scores.get(10).score<scores.get(9).score);
  assert.equal(plan.initialPolishScore,base,'package edits may not rewrite the original timing estimate');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(releasePolish(runtime.S,runtime.S.releasePlans[0]).score,scores.get(10).score);
});
test('hotfix and large 2.x generation versions retain separate polish rules',t=>{
  const {state}=gameFixture(t,3);
  const hotfix=createUpdatePlan(state,'Urgent patches','hotfix','minor',
    Math.floor(state.d/7)+8).plan;
  assert.equal(releasePolish(state,hotfix).scopeRangeApplies,false);
  assert.equal(releasePolish(state,hotfix).underfillPenalty,0);
  assert.equal(cancelReleasePlan(state,hotfix.id).ok,true);
  const major=createUpdatePlan(state,'2.0 flagship','major','major',
    Math.floor(state.d/7)+12).plan;
  assert.equal(releasePolish(state,major).scopeRangeApplies,false);
  assert.equal(releasePolish(state,major).underfillPenalty,0);
  assert.equal(packagePolishPressure(major).applies,false);
});
test('an existing content-ready release still enters Release QA rather than the package gate',t=>{
  const {state}=gameFixture(t,3);
  const plan=createUpdatePlan(state,'Prepared content','hotfix').plan;
  const key=makeContent(state,1,'patch');
  packageKeys(state,plan,[key]);
  const job=state.jobs[key];job.prog=job.need;
  assert.equal(completeReleaseContent(state,key,job),true);
  assert.equal(releaseReadiness(state,plan).contentReady,true);
  assert.equal(pendingDecision(state)?.kind,'release-qa');
  assert.match(releasePlannerScreen(),/QA approval pending/);
});

test('minor, feature and major plans prevent 1x/3x without a valid Edit package', t => {
  const {state}=gameFixture(t,3);
  for (const [name,kind,bump,expected] of [
    ['Hotfix 1.0.1','hotfix','minor','Minor update'],
    ['Feature 1.1.0','major','minor','Feature update'],
    ['Expansion 2.0','major','major','major']
  ]) {
    const result=createUpdatePlan(state,name,kind,bump,
      Math.floor(state.d/7)+10);
    assert.equal(result.ok,true,result.error);
    const decision=pendingDecision(state);
    assert.ok(decision, name + ' must block progression');
    assert.equal(decision.area,'releases');
    if (bump!=='major') {
      assert.equal(decision.kind,'release-package');
      assert.match(decision.message,new RegExp(expected));
      assert.doesNotMatch(releasePlannerScreen(),/needs content in Edit package/);
    } else {
      assert.equal(decision.kind,'release-package',
        'major versions no longer require upfront checkpoint quantities');
    }
    assert.equal(setSpeed(1),false,name+' cannot play at 1x');
    assert.equal(setSpeed(2),false,name+' cannot play at 3x');
    const day=state.d;
    runtime.speed=1;tick();
    assert.equal(state.d,day,'the running timer must freeze');
    assert.equal(runtime.speed,0);
    assert.equal(cancelReleasePlan(state,result.plan.id).ok,true);
    assert.equal(pendingDecision(state),null);
  }
});
