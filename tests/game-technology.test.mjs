import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { launchQuote, setLaunchSelection, validLaunchFeatures } from '../src/launch-features.js';
import { technologyPanels } from '../src/game-technology-ui.js';
import { optionById, options, technologyCost, shippedTechnology, technologyImpact,
  technologyAudience, validTechnology, technologyChange, incrementalImpact } from '../src/game-technology.js';
import { tiersFor, technologyTiers, hasTechnology, optionTopic } from '../src/technology-research.js';
import { researchStatus, unlockResearch, canDevelopFeature, RESEARCH } from '../src/research.js';
import { researchUnlockBudget } from '../src/research-progression.js';
import { selectDepartment, selectDepartmentTab, selectTab } from '../src/navigation.js';
import { setResearchFocus } from '../src/training-ui.js';
import { departmentWorkspace } from '../src/department-workspace.js';
import { featureSelectionQuote, planTechnology, toggleFeaturePick, availableManagerFeatures,
  liveFeatureById } from '../src/live-feature-plan.js';
import { initializeNewExecutivePlanning, migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { createUpdatePlan, completeReleaseContent, saveReleasePlan, cancelReleasePlan,
  startReleaseQA, completeReleaseQA, publishReleasePlan } from '../src/release-planning.js';
import { finishStageTest, finishReleaseQATest } from '../src/quality.js';
import { beginProd } from '../src/development.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

function launch(t){
  const {state}=gameFixture(t,0);
  state.inv={};
  state.launchFeatures=[];
  initializeNewExecutivePlanning(state);
  return state;
}
function unlock(state,number,track='graphics'){
  for(const study of tiersFor(track)[number-1].studies) {
    const result=unlockResearch(state,study.id);
    assert.ok(result.ok,result.error);
  }
}
function update(state){
  state.ph=3;
  state.research.points=state.research.earned=5000;
  Object.assign(state.research.unlocked,{events:true,'feature-lab':true});
  migrateExecutivePlanning(state);
  return createUpdatePlan(state,'Frontiers','major','minor',21).plan;
}
test('research and advanced settings are unavailable throughout launch, including saved and legacy routes',t=>{
  const state=launch(t),before=state.cash;
  state.research.points=state.research.earned=200;
  for(const phase of [0,1,2]){
    state.ph=phase;
    selectDepartment('development');
    assert.equal(selectDepartmentTab('research'),false);
    selectTab('research');
    assert.equal(state.ui.departmentTab,'metrics');
    assert.doesNotMatch(departmentWorkspace(state),/Technology portfolio|Research points/);
    const panel=Object.values(technologyPanels(state)).join('');
    assert.match(panel,/After launch · Tier III/);
    assert.doesNotMatch(panel,/researchTopic|data-research-tech|selectTab\('research'| RP/);
    for(const topic of RESEARCH)assert.equal(unlockResearch(state,topic.id).ok,false);
    for(const tier of technologyTiers)for(const id of tier.options)assert.equal(planTechnology(state,null,id).ok,false);
    assert.equal(state.cash,before);
    assert.equal(state.research.points,200);
    assert.deepEqual(state.launchFeatures,[]);
  }
});
test('live research uses RP, respects prerequisites and persists across saves',t=>{
  const state=launch(t),before=state.cash;
  const plan=update(state);
  selectDepartment('development');
  assert.ok(selectDepartmentTab('research'));
  assert.ok(setResearchFocus('area-tech'));
  assert.match(departmentWorkspace(state),/Graphics · Tier III/);
  assert.match(technologyPanels(state,plan).tech,/Learn · 16 RP/);
  assert.equal(unlockResearch(state,'learn-uhd').ok,false);
  assert.equal(state.research.points,5000);
  for(const id of ['learn-qhd','learn-fps90','learn-hdr'])assert.ok(unlockResearch(state,id).ok);
  assert.equal(unlockResearch(state,'learn-uhd').ok,false);
  assert.ok(unlockResearch(state,'learn-fsr').ok);
  assert.equal(unlockResearch(state,'learn-qhd').ok,false);
  assert.equal(state.research.points,5000-16-21-26-31);
  assert.equal(state.cash,before);
  assert.ok(load(JSON.stringify(state)));
  const live=runtime.S;
  assert.equal(researchStatus(live,'learn-qhd').unlocked,true);
  const budget=researchUnlockBudget(live,'learn-rt',RESEARCH);
  assert.deepEqual(budget.pathCosts.map(entry=>entry.cost),[42,47,52,57,62,75]);
  live.research.points=41;
  assert.equal(unlockResearch(live,'learn-uhd').ok,false);
  live.research.points=budget.totalCost;
  unlock(live,2);
  assert.ok(unlockResearch(live,'learn-rt').ok);
  assert.equal(live.research.points,0);
  assert.equal(live.cash,before);
  assert.equal(unlockResearch(live,'learn-rt').ok,false);
  assert.equal(hasTechnology(live,optionTopic('rt')),true);
});
test('technology packages can be revised and charge only the approved production workload',t=>{
  const state=launch(t);
  const cash=state.cash;
  const choose=id=>planTechnology(state,null,id);
  assert.equal(choose('frame-gen').ok,false);
  for(const id of ['full-hd','fps60','wide','text-vi','voice-ja','sliders'])assert.ok(choose(id).ok);
  assert.deepEqual(state.launchFeatures,['graphics','voices','sound-effects']);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(choose('wide').ok);
  assert.equal(state.executivePlanning.launch.status,'revision');
  assert.equal(beginProd(),false);
  assert.ok(choose('night').ok);
  assert.equal(launchQuote(state).areas.find(area=>area.key==='tech').next.work,24);
  const base=launchQuote({...state,launchTechnology:[]});
  const quote=launchQuote(state);
  assert.equal(quote.work,base.work+6+8+7+24+4+5);
  assert.equal(quote.cost,base.cost+1.5*(5000+7000+6000+22000+3500+4500));
  assert.equal(cash,state.cash);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(load(JSON.stringify(state)));
  assert.ok(beginProd());
  assert.equal(runtime.S.cash,cash-quote.cost);
  assert.equal(Object.values(runtime.S.jobs).reduce((sum,job)=>sum+job.need,0),quote.work);
  assert.equal(planTechnology(runtime.S,null,'rt').ok,false);
  assert.ok(load(JSON.stringify(runtime.S)));
});
test('removing a parent clears its options and malformed or unresearched launch choices fail validation',t=>{
  const state=launch(t);
  for(const id of ['fps60','text-vi','night'])assert.ok(planTechnology(state,null,id).ok);
  assert.ok(setLaunchSelection(state,['graphics','voices']));
  assert.deepEqual(state.launchTechnology,['fps60','text-vi']);
  for(const ids of [['fps60','fps60'],['unknown'],['fps60','fps90'],['frame-gen'],['stereo'],['night'],['rt']]){
    assert.equal(validLaunchFeatures({...state,launchTechnology:ids}),false);
  }
  assert.equal(validTechnology(['frame-gen'],['graphics'],['dlss']),true);
  assert.equal(technologyChange([],['uhd'],'qhd'),null);
  assert.deepEqual(technologyChange(['uhd'],['qhd'],'qhd'),[]);
  assert.deepEqual(technologyCost(['uhd','surround-7'],['qhd','surround']),{cost:23000,work:20});
});
test('tier requirements cover every advanced option, live picks, direct commissions and manager choices',t=>{
  const state=launch(t);
  setLaunchSelection(state,['battle-music','ultimates','voices']);
  const plan=update(state);
  state.research.points=state.research.earned=8000;
  for(const topic of technologyTiers.flatMap(t=>t.studies)){
    for(const id of topic.options){
      assert.equal(optionTopic(id),topic);
      assert.equal(planTechnology(state,plan,id).ok,false);
      assert.ok(optionById(id));
    }
    for(const id of topic.features){
      assert.ok(liveFeatureById(id));
      assert.equal(canDevelopFeature(state,id),false);
      assert.equal(toggleFeaturePick(state,plan,id).ok,false);
      assert.ok(!availableManagerFeatures(state,plan).some(item=>item.id===id));
    }
    const research=unlockResearch(state,topic.id);
    assert.ok(research.ok,research.error);
    for(const id of topic.features)assert.ok(canDevelopFeature(state,id));
  }
  assert.equal(planTechnology(state,plan,'frame-gen').ok,false);
  for(const id of ['dlss','frame-gen','dlss'])assert.ok(planTechnology(state,plan,id).ok);
  assert.deepEqual(plan.technologyPicks,[]);
  assert.equal(toggleFeaturePick(state,plan,'duo-finishers').ok,false,'the prior feature still needs to ship');
  assert.equal(toggleFeaturePick(state,plan,'cinematic-finishers').ok,true);
  assert.ok(availableManagerFeatures(state,plan).some(item=>item.id==='adaptive-music'));
  assert.ok(planTechnology(state,plan,'voice-vi').ok);
  const cash=state.cash;
  assert.ok(planTechnology(state,plan,'qhd').ok);
  state.research.unlocked['learn-qhd']=false;
  assert.match(featureSelectionQuote(state,plan).error,/Research/);
  assert.equal(approveExecutivePlan(state,plan.id).ok,false);
  assert.equal(state.cash,cash);
  assert.equal(state.updates?.length??0,0);
});
test('a paid upgrade remains pending through QA and ships once with its audience and satisfaction effects',t=>{
  const state=launch(t);
  for(const id of ['full-hd','text-vi'])assert.ok(planTechnology(state,null,id).ok);
  const plan=update(state),before=state.cash;
  assert.equal(planTechnology(state,plan,'text-vi').ok,false);
  assert.ok(planTechnology(state,plan,'fps60').ok);
  assert.ok(planTechnology(state,plan,'fps30').ok);
  assert.deepEqual(plan.featurePicks,[]);
  unlock(state,1);
  assert.ok(planTechnology(state,plan,'qhd').ok);
  assert.ok(planTechnology(state,plan,'voice-ja').ok);
  const quote=featureSelectionQuote(state,plan);
  assert.equal(quote.cost,(14000-5000+22000)*1.5);
  assert.equal(quote.work,14-6+24);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  assert.equal(state.cash,before-quote.cost);
  assert.deepEqual(plan.technologyPicks,[]);
  assert.deepEqual(state.updates.map(item=>item.technology),[['qhd'],['voice-ja']]);
  assert.equal(planTechnology(state,plan,'fsr').ok,false);
  const keys=[...plan.contentKeys];
  for(const key of keys){
    const job=state.jobs[key];
    for(const [i,stage] of job.stages.entries()){
      stage.approved=true;
      stage.choice='Balanced production';
      job.prog+=stage.need;
      assert.equal(finishStageTest(state,key,i,{roll:1}).status,'passed');
    }
    job.prog=job.need;
    assert.ok(completeReleaseContent(state,key,job));
  }
  assert.ok(cancelReleasePlan(state,plan.id).ok);
  const input={name:'Better together',contentKeys:keys};
  const release=saveReleasePlan(state,input).plan;
  assert.ok(startReleaseQA(state,release.id).ok);
  const qa=state.jobs['releaseqa:'+release.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,release.id,{roll:1}).status,'passed');
  assert.ok(completeReleaseQA(state,release.id).ok);
  assert.ok(saveReleasePlan(state,{...input,bannerChoice:false,targetWeek:11},release.id).ok);
  assert.deepEqual(shippedTechnology(state),['full-hd','text-vi']);
  const audience=state.mau;
  const published=publishReleasePlan(state,release.id);
  assert.ok(published.ok,published.error);
  assert.equal(state.mau,audience+Math.round(audience*.5/101));
  assert.equal(release.satisfactionFactors.technology,.32);
  assert.match(published.release.notes.join(' '),/1440p.*Japanese/);
  assert.equal(publishReleasePlan(state,release.id).ok,false);
  assert.ok(load(JSON.stringify(state)));
  const restored=runtime.S;
  assert.deepEqual(shippedTechnology(restored).sort(),['qhd','text-vi','voice-ja']);
  const next=createUpdatePlan(restored,'New skies','major','minor',23).plan;
  unlock(restored,2);
  assert.equal(planTechnology(restored,next,'voice-ja').ok,false);
  assert.ok(planTechnology(restored,next,'uhd').ok);
  assert.equal(featureSelectionQuote(restored,next).cost,1.5*(29000-14000));
  assert.ok(planTechnology(restored,next,'qhd').ok);
  assert.equal(featureSelectionQuote(restored,next).cost,0);
  assert.deepEqual(next.featurePicks,[]);
});
test('audience gains and satisfaction have lifetime caps and never compound on unchanged settings',()=>{
  const all=options.filter(entry=>entry.cost).map(entry=>entry.id);
  assert.deepEqual(technologyImpact(all),{reach:15,satisfaction:4});
  assert.deepEqual(incrementalImpact(all,all),{reach:0,satisfaction:0});
  assert.equal(technologyAudience(10000,all,all),10000);
});

test('each settings panel owns its options, quote, and three independent live research tiers',t=>{
  const state=launch(t);
  const panels=technologyPanels(state);
  assert.deepEqual(Object.keys(panels).sort(),['audio','comm','tech']);
  for(const [area,branch,key] of [['tech','graphics','fps60'],['audio','sound','night'],['comm','languages','text-vi']]){
    assert.match(panels[area],new RegExp('data-tech-track="'+branch+'"'));
    assert.ok(planTechnology(state,null,key).ok);
    const quote=launchQuote(state).areas.find(row=>row.key===area);
    assert.equal(quote.selected.length,1);
    assert.equal(quote.need,20+optionById(key).work);
    assert.equal(quote.cost,(15000+optionById(key).cost)*1.5);
  }
  assert.equal(liveFeatureById('voices').group,'comm');
  const plan=update(state);
  const tracks=technologyPanels(state,plan);
  for(const [area,branch] of [['tech','graphics'],['audio','sound'],['comm','languages']]){
    assert.deepEqual([...tracks[area].matchAll(/data-research-tech="([^"]+)"/g)].map(m=>m[1]),
      tiersFor(branch)[0].studies.map(topic=>topic.id));
    for(const item of options)assert.equal(tracks[area].includes('data-tech-option="'+item.id+'"'),
      item.group===({tech:'graphics',audio:'sound-effects',comm:'voices'})[area]);
  }
  assert.ok(technologyTiers.every(t=>t.studies.length>=3));
  unlock(state,1,'sound');
  assert.ok(planTechnology(state,plan,'surround').ok);
  assert.equal(planTechnology(state,plan,'qhd').ok,false);
  assert.equal(planTechnology(state,plan,'lip-sync').ok,false);
  assert.equal(unlockResearch(state,'languages-2').ok,false);
  assert.ok(canDevelopFeature(state,'adaptive-music'));
  for(const [i,option] of ['lip-sync','localized-art','localized-cinematics'].entries()){
    assert.equal(planTechnology(state,plan,option).ok,false);
    unlock(state,i+1,'languages');
    assert.ok(planTechnology(state,plan,option).ok);
  }
  assert.equal(planTechnology(state,plan,'spatial').ok,false);
  assert.equal(planTechnology(state,plan,'qhd').ok,false);
  assert.equal(state.research.points,5000-(3*3+3*(3+6+10)+12*10+5*66));
  assert.ok(load(JSON.stringify(state)));
  assert.deepEqual(runtime.S.releasePlans[0].technologyPicks,plan.technologyPicks);
  assert.equal(researchStatus(runtime.S,'learn-qhd').unlocked,false);
  assert.equal(researchStatus(runtime.S,'learn-localized-cinematics').unlocked,true);
});

test('legacy technology research and draft upgrades survive import without spending RP',t=>{
  const state=launch(t);
  const plan=update(state);
  state.research.points=state.research.earned=5000;
  for(const branch of ['graphics','sound','languages']){
    unlock(state,1,branch);
    unlock(state,2,branch);
  }
  for(const id of ['uhd','surround-7','lip-sync'])assert.ok(planTechnology(state,plan,id).ok);
  state.research.unlocked={events:true,'feature-lab':true,'game-tech-1':true,'game-tech-2':true};
  delete state.research.upgradesCompleted; // pre-escalation save
  const before=state.research.points;
  assert.ok(load(JSON.stringify(state)));
  assert.ok(load(JSON.stringify(runtime.S)));
  const restored=runtime.S;
  for(const topic of technologyTiers)assert.equal(hasTechnology(restored,topic),topic.tier<=2);
  assert.equal(restored.research.points,before);
  assert.equal(restored.research.upgradesCompleted,4,'historical shared tiers count once each');
  assert.deepEqual(restored.releasePlans[0].technologyPicks,plan.technologyPicks);
  assert.equal(featureSelectionQuote(restored,restored.releasePlans[0]).error,'');
});

test('legacy audio allocations move during planning, while paid production keeps its original jobs',t=>{
  const state=launch(t);
  assert.ok(planTechnology(state,null,'text-vi').ok);
  assert.ok(setLaunchSelection(state,['voices','battle-music']));
  state.inv.audio=2;
  state.inv.comm=0;
  assert.ok(validLaunchFeatures(state));
  const before=state.cash;
  assert.ok(load(JSON.stringify(state)));
  assert.equal(runtime.S.inv.audio,1);
  assert.equal(runtime.S.inv.comm,1);
  assert.equal(runtime.S.cash,before);
  assert.deepEqual(runtime.S.launchTechnology,['text-vi']);
  assert.ok(approveExecutivePlan(state).ok);
  runtime.S=state;
  assert.ok(beginProd());
  const paid=state.cash;
  assert.equal(state.jobs['a:audio'].need,51);
  assert.ok(load(JSON.stringify(state)));
  assert.equal(runtime.S.cash,paid);
  assert.equal(runtime.S.jobs['a:audio'].need,51);
  assert.equal(runtime.S.inv.audio,2);
  assert.equal(runtime.S.jobs['a:comm'],undefined);
  assert.equal(launchQuote(runtime.S).work,51);
});
