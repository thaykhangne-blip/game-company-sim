import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { LIVE_FEATURES, LIVE_FEATURE_GROUPS, UPDATE_TYPES } from '../src/config.js';
import { canDevelopFeature } from '../src/research.js';
import { liveScreen } from '../src/live-ui.js';
import { commissionUpdate } from '../src/simulation.js';
import { recurringCommissionInPlan } from '../src/live-recurring-features.js';
import { finishStageTest, finishReleaseQATest } from '../src/quality.js';
import {  cancelReleasePlan, availableReleaseContent, saveReleasePlan,
  completeReleaseContent, startReleaseQA, completeReleaseQA, publishReleasePlan } from '../src/release-planning.js';
import { load } from '../src/storage.js';

function fixture(t) {
  const {state}=gameFixture(t,3);
  state.ui.liveTab='features';
  return state;
}
function newPlan(state,name) {
  return legacyFeatureDraft(state,name);
}
function htmlRow(html,id) {
  const index=html.indexOf('data-live-feature="'+id+'"');
  assert.ok(index>=0,'missing catalog item '+id);
  return html.slice(index,html.indexOf('</article>',index)+10);
}
function finishProduction(state,update) {
  const key='u:'+update.id,job=state.jobs[key];
  let position=0;
  for(let index=0;index<job.stages.length;index++){
    const stage=job.stages[index];
    stage.approved=true;
    stage.choice='Balanced production';
    position+=stage.need;
    job.prog=position;
    const result=finishStageTest(state,key,index,{roll:1});
    assert.equal(result.status,'passed','stage QA must pass before release');
  }
  job.prog=job.need;
  assert.equal(completeReleaseContent(state,key,job),true);
  return key;
}
function publish(state,plan,keys) {
  const saved=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:keys},plan.id);
  assert.equal(saved.ok,true,saved.error);
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  const qaJob=state.jobs['releaseqa:'+plan.id];
  qaJob.prog=qaJob.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:1}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  const configured=saveReleasePlan(state,{
    name:plan.name,notes:'',contentKeys:keys,bannerChoice:false,
    targetWeek:Math.floor(state.d/7)+1
  },plan.id);
  assert.equal(configured.ok,true,configured.error);
  const result=publishReleasePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  return result;
}
test('Feature catalog embeds both recurring options, preserves six areas, and removes commission drawer',t=>{
  const state=fixture(t);
  Object.assign(state.research.unlocked,{events:true,'feature-lab':true,'world-expansion':true});
  const recurring=LIVE_FEATURES.filter(feature=>feature.recurring);
  assert.deepEqual(recurring.slice(0,2).map(feature=>[feature.id,feature.updateType]),
    [['quality-patch','patch'],['story-chapter','chapter']]);
  assert.equal(recurring.length,10);
  assert.ok(recurring.some(f=>f.id==='map-expansion' && f.updateType==='feature'));
  assert.ok(recurring.some(f=>f.id==='gear-sets' && f.updateType==='feature'));
  assert.ok(LIVE_FEATURES.filter(feature=>!feature.recurring).every(feature=>!feature.updateType));
  assert.ok(LIVE_FEATURES.every(feature=>LIVE_FEATURE_GROUPS.some(group=>group.id===feature.group)));
  const html=liveScreen();
  assert.equal((html.match(/data-feature-group="/g)||[]).length,LIVE_FEATURE_GROUPS.length);
  assert.doesNotMatch(html,/feature-table/);
  assert.equal((html.match(/data-recurring-feature="/g)||[]).length,recurring.length);
  const patch=htmlRow(html,'quality-patch'),chapter=htmlRow(html,'story-chapter');
  assert.match(patch,/data-recurring-feature="patch"/);
  assert.match(chapter,/data-recurring-feature="chapter"/);
  assert.match(patch,/commissionUpdate\('patch'\)/);
  assert.match(chapter,/commissionUpdate\('chapter'\)/);
  assert.match(patch,/Recurring every version/);
  assert.match(chapter,/Recurring every version/);
  assert.doesNotMatch(html,/Commission content|data-detail-key="live:new-updates"/);
  assert.doesNotMatch(html,/data-live-project-type="patch"|data-live-project-type="chapter"/);
  assert.match(htmlRow(html,'photo-mode'),/commissionUpdate\('feature','photo-mode'\)/);
  assert.match(patch,/\+10 RP/);
  assert.match(chapter,/\+25 RP/);
});

test('Quality patch has its old costs and QA stages; Story chapter retains World expansion research',t=>{
  const state=fixture(t);
  const draft=newPlan(state,'First recurring release');
  assert.equal(canDevelopFeature(state,'quality-patch'),true);
  assert.equal(canDevelopFeature(state,'story-chapter'),false);
  assert.equal(canDevelopFeature(state,'photo-mode'),false,'one-time features still need Feature lab');
  const patchQuote=state.cash, patch=commissionUpdate('patch');
  assert.equal(patch,true,state.ui.updateError);
  const update=state.updates[0], job=state.jobs['u:'+update.id];
  assert.equal(update.type,'patch');
  assert.equal(update.commissionPlanId,draft.id);
  assert.equal(job.researchSnapshot.kind,'patch');
  assert.equal(job.stages.length,UPDATE_TYPES.patch.stages.length);
  assert.ok(state.cash<patchQuote);
  const afterPatch=state.cash, count=state.updates.length;
  assert.match(htmlRow(liveScreen(),'quality-patch'),/Develop another/,
    'the recurring row remains available after a previous patch');
  assert.equal(commissionUpdate('patch'),true,'multiple patches in one release remain supported');
  assert.ok(state.cash < afterPatch);
  assert.equal(state.updates.length,count+1);
  const beforeChapter=state.cash;
  assert.equal(commissionUpdate('chapter'),false);
  assert.equal(state.cash,beforeChapter);
  assert.match(htmlRow(liveScreen(),'story-chapter'),/World expansion · 30 RP/);
  state.research.unlocked['world-expansion']=true;
  assert.equal(canDevelopFeature(state,'story-chapter'),true);
  assert.equal(commissionUpdate('chapter'),true,state.ui.updateError);
  const story=state.updates.at(-1);
  assert.equal(story.type,'chapter');
  assert.equal(story.commissionPlanId,draft.id);
  assert.equal(state.jobs['u:'+story.id].researchSnapshot.kind,'chapter');
  assert.equal(state.jobs['u:'+story.id].stages.length,UPDATE_TYPES.chapter.stages.length);
  assert.equal(recurringCommissionInPlan(state,'patch',draft).id,update.id);
  assert.equal(recurringCommissionInPlan(state,'chapter',draft).id,story.id);
  assert.equal(load(JSON.stringify(state)),true,'commission data survives a reload with no save reset');
});

test('A published patch and chapter can be commissioned again next update, with normal QA and RP',t=>{
  const state=fixture(t);
  state.research.unlocked['world-expansion']=true;
  const first=newPlan(state,'Chapter 1');
  assert.equal(commissionUpdate('patch'),true);
  assert.equal(commissionUpdate('chapter'),true);
  const updates=[...state.updates], keys=updates.map(update=>finishProduction(state,update));
  const result=publish(state,first,keys);
  assert.equal(first.status,'published');
  assert.equal(result.release.researchPoints,35);
  assert.ok(updates.every(update=>update.done && update.releasePending===false));
  assert.equal(load(JSON.stringify(state)),true,'published recurring content remains a valid saved game');
  const restored=runtime.S;
  const second=newPlan(restored,'Chapter 2');
  const secondPage=liveScreen();
  assert.match(htmlRow(secondPage,'quality-patch'),/commissionUpdate\('patch'\)/);
  assert.match(htmlRow(secondPage,'story-chapter'),/commissionUpdate\('chapter'\)/);
  assert.doesNotMatch(htmlRow(secondPage,'quality-patch'),/Already commissioned/);
  assert.equal(commissionUpdate('patch'),true);
  assert.equal(commissionUpdate('chapter'),true);
  assert.equal(restored.updates.filter(update=>update.type==='patch').length,2);
  assert.equal(restored.updates.filter(update=>update.type==='chapter').length,2);
  assert.ok(restored.updates.slice(-2).every(update=>update.commissionPlanId===second.id));
  assert.equal(load(JSON.stringify(restored)),true,'repeated commissions survive another save roundtrip');
});

test('Historical unscoped patches remain visible but do not block legitimate repeat commissions',t=>{
  const state=fixture(t);
  const draft=newPlan(state,'Old import');
  state.updates ||= [];
  state.updates.push({id:1,type:'patch',name:'Legacy patch',bonus:3,done:false});
  state.updateId=1;
  state.jobs['u:1']={need:12,prog:0,roles:[],releaseManaged:true,lb:'Legacy patch'};
  const originalCash=state.cash;
  assert.equal(recurringCommissionInPlan(state,'patch',draft)?.id,1);
  assert.match(htmlRow(liveScreen(),'quality-patch'),/1 commissioned/);
  assert.match(htmlRow(liveScreen(),'quality-patch'),/Develop another/);
  assert.equal(commissionUpdate('patch'),true);
  assert.ok(state.cash<originalCash);
  assert.equal(state.updates.length,2);
  assert.equal(state.updates[0].id,1,'legacy commission remains unchanged');
});

test('Cancelled plans do not permanently lock recurring patches, but ordinary features remain one-time',t=>{
  const state=fixture(t);
  const first=newPlan(state,'First attempt');
  assert.equal(commissionUpdate('patch'),true);
  assert.equal(cancelReleasePlan(state,first.id).ok,true);
  const next=newPlan(state,'Next attempt');
  assert.equal(commissionUpdate('patch'),true,'a new release cycle accepts another patch');
  assert.equal(state.updates.at(-1).commissionPlanId,next.id);
  state.research.unlocked['feature-lab']=true;
  assert.equal(commissionUpdate('feature','photo-mode'),true);
  const cash=state.cash;
  assert.equal(commissionUpdate('feature','photo-mode'),false);
  assert.equal(state.cash,cash);
  assert.match(state.ui.updateError,/already in development or released/i);
  assert.equal(state.updates.filter(update=>update.featureId==='photo-mode').length,1);
  assert.equal(canDevelopFeature(state,'photo-mode'),true);
  const broken=JSON.parse(JSON.stringify(state));
  broken.updates.at(-1).commissionPlanId=-1;
  assert.equal(load(JSON.stringify(broken)),false,'invalid release ownership cannot silently reset a save');
});
