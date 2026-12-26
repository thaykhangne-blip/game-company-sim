import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { aspectGroups, aspectFeatures } from '../src/aspect-features.js';
import { featureTopic, tiersFor, aspectTiers } from '../src/technology-research.js';
import { RESEARCH, canDevelopFeature, unlockResearch, researchStatus } from '../src/research.js';
import { researchUnlockBudget } from '../src/research-progression.js';
import { setLaunchSelection } from '../src/launch-features.js';
import { featureCatalog } from '../src/launch-feature-ui.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { availableManagerFeatures, featureSelectionQuote, toggleFeaturePick } from '../src/live-feature-plan.js';
import { chooseFeatureFilter, featureCards } from '../src/live-feature-ui.js';
import { parseGameSave } from '../src/storage.js';

function draft(t){
  const {state}=gameFixture(t,0);
  assert.ok(setLaunchSelection(state,['tutorial']));
  state.ph=3;
  state.ui.tab='live';
  state.ui.liveTab='features';
  state.research={points:100000,earned:100000,unlocked:{}};
  migrateExecutivePlanning(state);
  const {plan}=createUpdatePlan(state,'New directions','major','minor',21);
  assert.ok(plan?.executive);
  return {state,plan};
}

test('each launch group has three Basic features and three sets of three live-only features',t=>{
  const {state}=gameFixture(t,0);
  state.research.points=1000;
  assert.equal(aspectGroups.length,30);
  assert.equal(new Set(aspectTiers.map(topic=>topic.id)).size,90);
  for(const group of aspectGroups){
    const tiers=tiersFor(group.path);
    assert.deepEqual(tiers.map(topic=>topic.tier),[1,2,3]);
    assert.deepEqual(group.features.map(item=>item.researchTier),[0,0,0,1,1,1,2,2,2,3,3,3]);
    for(const item of group.features){
      const topic=featureTopic(item.id);
      assert.equal(topic,tiers[item.researchTier-1]?.studies.find(study=>study.features.includes(item.id)));
      assert.equal(setLaunchSelection(state,[item.id]),!topic,item.id);
      if(topic)assert.equal(unlockResearch(state,topic.id).ok,false);
    }
  }
  const html=featureCatalog(state);
  assert.equal((html.match(/Research after launch/g)||[]).length,90);
  assert.doesNotMatch(html,/data-research-tech=/);
  assert.equal(state.research.points,1000);
});

test('the laboratory and group tiers gate player and manager choices independently',t=>{
  const {state,plan}=draft(t);
  const [first,second,third]=tiersFor(aspectGroups[0].path);
  const cash=state.cash,points=state.research.points;
  const budget=researchUnlockBudget(state,third.studies[0].id,RESEARCH);
  assert.deepEqual(budget.path,['events','feature-lab',...[first,second].flatMap(t=>t.studies.map(s=>s.id)),third.studies[0].id]);
  assert.deepEqual(budget.pathCosts.map(step=>step.cost),[5,40,13,18,23,31,36,41,50]);
  assert.ok(!unlockResearch(state,first.studies[0].id).ok);
  for(const id of ['events','feature-lab'])assert.ok(unlockResearch(state,id).ok);
  assert.equal(availableManagerFeatures(state,plan).filter(item=>item.aspectTrack).length,90);
  assert.equal((featureCards().match(/data-research-tech="learn-aspect-/g)||[]).length,90);
  for(const item of aspectFeatures.filter(item=>item.researchTier)){
    assert.ok(!canDevelopFeature(state,item.id));
    assert.ok(!toggleFeaturePick(state,plan,item.id).ok);
  }
  for(const [tier,next] of [[first,second],[second,third]]){
    for(const study of [...tier.studies].reverse()){
      for(const locked of next.studies)assert.ok(!unlockResearch(state,locked.id).ok);
      assert.ok(researchStatus(state,study.id).available);
      assert.ok(unlockResearch(state,study.id).ok);
      assert.ok(!unlockResearch(state,study.id).ok);
      assert.ok(canDevelopFeature(state,study.features[0]));
      assert.ok(availableManagerFeatures(state,plan).some(option=>option.id===study.features[0]));
      assert.ok(!canDevelopFeature(state,aspectGroups[1].features[3].id));
    }
  }
  assert.ok(unlockResearch(state,third.studies[0].id).ok);
  const id=third.studies[0].features[0];
  assert.equal(state.research.points,points-budget.totalCost);
  assert.equal(plan.featurePicks?.length||0,0);
  assert.ok(toggleFeaturePick(state,plan,id).ok);
  assert.equal(state.cash,cash);
  const saved=parseGameSave(JSON.stringify(state));
  assert.ok(canDevelopFeature(saved,id));
  assert.ok(!canDevelopFeature(saved,third.studies[1].features[0]));
  assert.ok(!canDevelopFeature(saved,aspectGroups[1].features[3].id));
  assert.equal(saved.research.points,state.research.points);
});

test('legacy launch and update drafts keep prior choices until removed without unlocking a tier',t=>{
  const {state,plan}=draft(t);
  const item=aspectGroups[0].features[3];
  const topic=featureTopic(item.id);
  Object.assign(state.research.unlocked,{events:true,'feature-lab':true,[topic.id]:true});
  assert.ok(toggleFeaturePick(state,plan,item.id).ok);
  const quote=featureSelectionQuote(state,plan);
  delete state.research.unlocked[topic.id];
  state.research.unlocked['game-tech-1']=true;
  const text=JSON.stringify(state);
  const saved=parseGameSave(text),current=saved.releasePlans.find(row=>row.id===plan.id);
  assert.ok(!canDevelopFeature(saved,item.id));
  assert.deepEqual(featureSelectionQuote(saved,current),quote);
  assert.ok(approveExecutivePlan(saved,current.id).ok);
  assert.equal(saved.updates.filter(row=>row.featureId===item.id).length,1);
  assert.ok(!canDevelopFeature(saved,item.id));
  const other=parseGameSave(text),draftPlan=other.releasePlans.find(row=>row.id===plan.id);
  assert.ok(toggleFeaturePick(other,draftPlan,item.id).ok);
  assert.ok(!toggleFeaturePick(other,draftPlan,item.id).ok);
  state.ph=0;
  state.launchFeatures=[item.id];
  assert.ok(setLaunchSelection(state,[item.id,'tutorial']));
  assert.ok(setLaunchSelection(state,['tutorial']));
  assert.ok(!setLaunchSelection(state,[item.id,'tutorial']));
});

test('status and type filters combine and selected rows show the same cost as the draft',t=>{
  const {state,plan}=draft(t);
  const [one,two]=aspectGroups[0].features.slice(3);
  for(const id of ['events','feature-lab',featureTopic(one.id).id,featureTopic(two.id).id])
    assert.ok(unlockResearch(state,id).ok);
  for(const item of [one,two])assert.ok(toggleFeaturePick(state,plan,item.id).ok);
  const table=()=>featureCards().split('id="catalog-gameplay"')[1].split('<tbody>')[1].split('</tbody>')[0];
  assert.ok(table().startsWith('<tr data-live-feature="'+one.id+'"'));
  assert.ok(chooseFeatureFilter('gameplay','selected'));
  assert.ok(chooseFeatureFilter('gameplay','advanced'));
  const rows=table();
  assert.equal((rows.match(/data-remove-aspect=/g)||[]).length,2);
  assert.doesNotMatch(rows,/data-feature-state="(locked|available|shipped)"/);
  const costs=[...rows.matchAll(/\$([0-9.]+)K/g)].map(match=>Number(match[1])*1000);
  assert.equal(costs[0]+costs[1],featureSelectionQuote(state,plan).cost);
  assert.ok(chooseFeatureFilter('gameplay','locked'));
  assert.match(table(),/data-research-step=/);
  assert.doesNotMatch(table(),/commissionUpdate|data-pick-feature|data-remove-aspect/);
});
