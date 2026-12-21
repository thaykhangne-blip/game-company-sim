import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { createUpdatePlan, saveReleasePlan, processScheduledReleases,
  validReleasePlanningState, completeReleaseContent, startReleaseQA, completeReleaseQA,
  setReleaseBannerChoice } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { hireBaselineEmployee, salaryFor } from '../src/studio-staff.js';
import { gameWeek, releasePolish, featurePolishPressure, polishSalesEffect,
  releasePolishSalesMultiplier, FEATURE_POLISH_THRESHOLD } from '../src/update-timing.js';

function featurePack(state,count,plan) {
  state.updates ||= [];
  for (let id = 1; id <= count; id++) {
    if (state.updates.some(update => update.id === id)) continue;
    state.updates.push({ id, name:'Feature '+id, type:'feature', bonus:6,
      done:false, commissionPlanId:plan.id });
    state.jobs['u:'+id]={need:9,prog:0,lb:'Feature '+id,
      roles:['eng'],releaseManaged:true};
  }
  state.updateId=Math.max(state.updateId||0,count);
  const keys=Array.from({length:count},(_,i)=>'u:'+(i+1));
  const result=saveReleasePlan(state,{ name:plan.name,notes:'',contentKeys:keys },plan.id);
  assert.equal(result.ok,true,result.error);
  return keys;
}

test('eight new features are included in the base Polish budget, nine trigger a progressive penalty',t=>{
  const {state}=gameFixture(t,3);
  state.cash=2000000;
  const now=gameWeek(state);
  const plan=createUpdatePlan(state,'Packed season','major','minor',now+12).plan;
  const original=plan.initialPolishScore;
  assert.ok(original>=8 && original<=97);
  assert.equal(original,releasePolish(state,plan).baseScore,
    'the original recommendation represents timing before scope was selected');
  assert.ok(releasePolish(state,plan).score<original,'an empty feature package is under-scoped');
  assert.equal(FEATURE_POLISH_THRESHOLD,8);
  featurePack(state,8,plan);
  const eight=releasePolish(state,plan);
  assert.equal(eight.featureCount,8);
  assert.equal(eight.overloadPenalty,0);
  assert.equal(eight.atFeatureThreshold,true);
  featurePack(state,9,plan);
  const nine=releasePolish(state,plan);
  assert.equal(nine.featureCount,9);
  assert.equal(nine.excessFeatures,1);
  assert.equal(nine.overloadPenalty,4);
  assert.ok(nine.score<eight.score,'the ninth feature lowers projected Polish');
  assert.ok(nine.score<original,'an overloaded scope underperforms the creation-time forecast');
  assert.ok(nine.satisfaction<eight.satisfaction);
  assert.ok(nine.salesMultiplier<eight.salesMultiplier);
  const tenth=featurePolishPressure(state,plan,[...plan.contentKeys,'u:10']);
  assert.equal(tenth.count,9,'feature IDs must be real catalog entries, not invented keys');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'scope and initial baseline survive saved games');
  assert.equal(runtime.S.releasePlans[0].initialPolishScore,original);
  assert.equal(releasePolish(runtime.S,runtime.S.releasePlans[0]).score,nine.score);
});

test('hiring and training Testers improves QA polish without removing scope penalties', t => {
  const {state}=gameFixture(t,3);
  const plan=createUpdatePlan(state,'QA skill update','major','minor',gameWeek(state)+10).plan;
  featurePack(state,3,plan);
  const base=releasePolish(state,plan);
  const hired=hireBaselineEmployee(state,'tester',()=>.5);
  assert.equal(hired.ok,true,hired.error);
  const novice=releasePolish(state,plan);
  assert.ok(novice.qaBonus>0);
  assert.ok(novice.score>base.score);
  hired.employee.skill=5;
  hired.employee.salary=salaryFor(5);
  const expert=releasePolish(state,plan);
  assert.ok(expert.score>=novice.score);
  assert.ok(expert.qaBonus>novice.qaBonus);
  plan.qa.status='passed';
  const passed=releasePolish(state,plan);
  assert.ok(passed.qaBonus>=expert.qaBonus);
  plan.contentKeys=['u:1'];
  const one=releasePolish(state,plan);
  assert.ok(one.underfillPenalty>0);
  assert.ok(one.score<passed.score,'QA cannot fully erase an underfilled package penalty');
});

test('non-feature content, duplicate keys and bugfix-only updates do not consume the feature budget',t=>{
  const {state}=gameFixture(t,3);
  const now=gameWeek(state);
  const plan=createUpdatePlan(state,'Balanced content','major','minor',now+10).plan;
  state.updates=[{id:1,type:'feature',name:'One feature'},
    {id:2,type:'event',name:'Festival'}, {id:3,type:'chapter',name:'Story'},
    {id:4,type:'patch',name:'Fix'},{id:5,type:'cosmetic',name:'Outfit'}];
  const result=featurePolishPressure(state,plan,['u:1','u:1','u:2','u:3','u:4','u:5','r:1']);
  assert.equal(result.count,1);
  assert.equal(result.penalty,0);
  assert.equal(featurePolishPressure(state,{...plan,updateKind:'hotfix'},['u:1']).count,0);
  assert.equal(featurePolishPressure(state,plan,[]).penalty,0);
});

test('the published release records the same overloaded Polish forecast as the planner',t=>{
  const {state}=gameFixture(t,3);
  const now=gameWeek(state);
  const plan=legacyFeatureDraft(state,'Feature-heavy version',now+12);
  featurePack(state,9,plan);
  const quote=releasePolish(state,plan);
  assert.ok(quote.overloadPenalty>0);
  for(const key of plan.contentKeys) {
    const job=state.jobs[key];job.prog=job.need;
    assert.equal(completeReleaseContent(state,key,job),true);
  }
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  const qa=state.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:.99}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  state.d=(plan.targetWeek-1)*7;
  const results=processScheduledReleases(state);
  assert.equal(results.length,1,'date-bound version auto-publishes');
  assert.equal(plan.status,'published');
  assert.equal(plan.polishScore,quote.score);
  assert.equal(state.releases.at(-1).polishScore,quote.score);
  assert.equal(validReleasePlanningState(state),true);
});

test('future-dated polished releases cannot change real sales before publication', () => {
  const past={id:1,day:90,polishScore:75};
  const upcoming={id:2,day:100,polishScore:97};
  const pastOnly={d:99,releases:[past]};
  const futureOnly={d:99,releases:[upcoming]};
  assert.equal(polishSalesEffect(futureOnly),1,
    'the future release cannot receive a full quality multiplier at age -1');
  assert.equal(polishSalesEffect({...pastOnly,releases:[past,upcoming]}),
    polishSalesEffect(pastOnly),
    'future records must not replace the actual most recent published version');
  assert.equal(polishSalesEffect({...pastOnly,releases:[upcoming,past]}),
    polishSalesEffect(pastOnly),
    'release ordering cannot allow a future item to take effect early');
  assert.equal(polishSalesEffect({...pastOnly,d:100,releases:[past,upcoming]}),
    Number(releasePolishSalesMultiplier(upcoming.polishScore).toFixed(2)),
    'the live sales multiplier uses the normal two-decimal rounding');
  assert.notEqual(polishSalesEffect({...pastOnly,d:101,releases:[past,upcoming]}),1);
  assert.equal(polishSalesEffect({...pastOnly,d:161,releases:[past,upcoming]}),1,
    'the published quality multiplier must decay rather than persist forever');
});
