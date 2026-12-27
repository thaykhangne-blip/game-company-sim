import { mc } from '../src/ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { catalogMatches, catalogItem } from '../src/catalog-finder.js';
import { researchTopic, researchScreen } from '../src/training-ui.js';
import { runtime } from '../src/state.js';
import { addLearnedFeature, learnGoalStep, openFeatureLab, showFeature, trackResearch } from '../src/catalog-navigation.js';
import { goalQuote, studyChoice, nextStudy, productionKey, researchGoal } from '../src/research-guide.js';
import { featureResearchProgress } from '../src/research-groups-ui.js';
import { RESEARCH, researchByKey, unlockResearch, researchStatus } from '../src/research.js';
import { starters, tiersFor, tierProgress } from '../src/technology-research.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { featureCatalog } from '../src/launch-feature-ui.js';
import { technologyPanels } from '../src/game-technology-ui.js';
import { featureCards } from '../src/live-feature-ui.js';
import { toggleFeaturePick, planTechnology, featureSelectionQuote } from '../src/live-feature-plan.js';
import { migrateExecutivePlanning } from '../src/executive-planning.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { selectLiveTab, selectTab } from '../src/navigation.js';
import { parseGameSave } from '../src/storage.js';

function draft(t){
  const {state:s,fields}=gameFixture(t);
  s.research={points:1000,earned:1000,unlocked:{}};
  migrateExecutivePlanning(s);
  const {plan}=createUpdatePlan(s,'Waterfalls','major','minor',21);
  selectLiveTab('features');
  return {s,plan,fields};
}

test('global search resolves all production links and handles launch aliases and live-only tiers',()=>{
  for(const topic of RESEARCH){
    const key=productionKey(topic);
    if(key)assert.ok(catalogItem('live',key),topic.id);
    assert.ok(catalogMatches('lab',topic.name).some(item=>item.key===topic.id),topic.id);
  }
  assert.equal(catalogMatches('lab','ray traced')[0].key,'learn-rt');
  assert.equal(catalogMatches('lab','Dynamic weather')[0].key,'weather-rendering');
  assert.equal(catalogMatches('launch','Team presets')[0].key,'loadouts');
  assert.equal(catalogMatches('live','Team presets')[0].key,'team-loadouts');
  assert.equal(catalogMatches('live','vietnamese voice')[0].key,'option:voice-vi');
  assert.equal(catalogMatches('launch','4K').length,0);
  assert.equal(catalogMatches('launch','Tactical grid').length,0);
  assert.deepEqual(catalogMatches('live','  '),[]);
});

test('a goal quotes every prerequisite and completes one explicit purchase at a time across reloads',t=>{
  const {s,plan}=draft(t);
  const before=JSON.stringify(plan),cash=s.cash;
  const id=tiersFor('aspect-gameplay-1')[2].studies[0].id;
  assert.ok(openFeatureLab());
  assert.ok(trackResearch(id));
  const goal=goalQuote(s,id);
  assert.deepEqual(goal.budget.pathCosts.map(step=>step.cost),[5,40,13,18,23,31,36,41,50]);
  assert.equal(s.research.points,1000);
  assert.equal(learnGoalStep(id,id,10),false);
  for(const step of goal.budget.pathCosts){
    assert.ok(learnGoalStep(id,step.id,step.cost));
    mc(0);
    assert.equal(learnGoalStep(id,step.id,step.cost),false);
  }
  assert.equal(s.research.points,1000-goal.budget.totalCost);
  assert.equal(goalQuote(s,id).next,null);
  assert.ok(researchGoal(s).includes('View in Features'));
  const restored=parseGameSave(JSON.stringify(s));
  assert.equal(restored.ui.researchGoal,id);
  assert.equal(goalQuote(restored,id).next,null);
  assert.ok(showFeature(productionKey(goal.topic)));
  assert.equal(s.ui.liveTab,'features');
  assert.equal(s.ui.featureArea,'gameplay');
  assert.equal(JSON.stringify(plan),before);
  assert.equal(s.cash,cash);
  assert.ok(trackResearch(''));
  assert.equal(researchGoal(s),'');
});

test('a stale recommendation never buys after a price change, another unlock, reservation or QA lock',t=>{
  const {s,plan}=draft(t);
  assert.ok(trackResearch('learn-uhd'));
  assert.ok(unlockResearch(s,'events').ok);
  assert.equal(learnGoalStep('learn-uhd','learn-qhd',6),false);
  assert.ok(unlockResearch(s,'learn-qhd').ok);
  assert.equal(learnGoalStep('learn-uhd','learn-qhd',11),false);
  const {next}=goalQuote(s,'learn-uhd');
  const balance=s.research.points;
  s.gameId=1;
  s.studioResources={2:{research:balance-1}};
  assert.equal(learnGoalStep('learn-uhd',next.id,next.cost),false);
  assert.ok(researchGoal(s).includes('Need '+(next.cost-1)+' RP'));
  delete s.studioResources;
  plan.status='qa';
  assert.equal(learnGoalStep('learn-uhd',next.id,next.cost),false);
  assert.equal(trackResearch('events'),false);
  assert.equal(openFeatureLab(),false);
  assert.equal(s.research.points,balance);
  assert.ok(!featureCards().includes('data-goal-next'));
});

test('tier suggestions finish a partial set and multi-level goals include future price increases',t=>{
  const {s}=draft(t);
  assert.deepEqual(goalQuote(s,'release-polish-methods').budget.pathCosts.map(step=>step.cost),[40,70,100,135]);
  assert.ok(unlockResearch(s,'release-polish-methods').ok);
  assert.deepEqual(goalQuote(s,'release-polish-methods').budget.pathCosts.map(step=>step.cost),[70,100,135]);
  const [a,b,c]=tiersFor('aspect-comm-3')[0].studies;
  for(const id of ['events','feature-lab',b.id,a.id])assert.ok(unlockResearch(s,id).ok);
  const best=nextStudy(s,featureResearchProgress(s),'comm');
  assert.equal(best.status.id,c.id);
  assert.match(best.reason,/Finishes this tier/);
  assert.ok(unlockResearch(s,c.id).ok);
  assert.notEqual(nextStudy(s,featureResearchProgress(s),'comm').status.id,c.id);
});

test('launch and live previews include base cost and only the difference for replacement settings',t=>{
  const {state:s}=gameFixture(t,0);
  setLaunchSelection(s,[]);
  const option=(html,id)=>html.split('data-tech-option="'+id+'"')[1].split('</button>')[0];
  assert.match(option(technologyPanels(s).tech,'full-hd'),/\+\$30\.0K · 26 WP incl. base/);
  assert.ok(planTechnology(s,null,'full-hd').ok);
  const launch=launchQuote(s);
  assert.equal(launch.cost,30000);
  assert.equal(launch.work,26);
  assert.ok(featureCatalog(s).includes('Review selections'));
  assert.equal(trackResearch('events'),false);
  s.ph=3;
  s.research={points:500,earned:500,unlocked:{}};
  for(const id of ['events','feature-lab','learn-qhd','learn-hdr','learn-fps90','learn-fsr','learn-uhd'])
    assert.ok(unlockResearch(s,id).ok);
  migrateExecutivePlanning(s);
  const {plan}=createUpdatePlan(s,'Colors','major','minor',21);
  assert.ok(planTechnology(s,plan,'qhd').ok);
  const before=featureSelectionQuote(s,plan);
  assert.match(option(technologyPanels(s,plan).tech,'uhd'),/\+\$22\.5K · 12 WP/);
  assert.ok(planTechnology(s,plan,'uhd').ok);
  const after=featureSelectionQuote(s,plan);
  assert.equal(after.cost-before.cost,22500);
  assert.equal(after.work-before.work,12);
  assert.equal(after.selected.length,1);
  assert.match(option(technologyPanels(s,plan).tech,'qhd'),/Save \$22\.5K · 12 WP/);
});

test('selection review respects the draft cap, removals, budget and closed phases',t=>{
  const {s,plan}=draft(t);
  for(const id of ['events','feature-lab'])assert.ok(unlockResearch(s,id).ok);
  const before=s.cash;
  assert.ok(featureCards().includes('Best gain per WP'));
  plan.executive.directives.budget=1;
  assert.ok(!featureCards().includes('Best gain per WP'));
  const keys=[...featureCards().matchAll(/data-pick-feature="(aspect-[^"]+)"/g)].map(m=>m[1]).slice(0,16);
  assert.equal(keys.length,16);
  for(const key of keys)assert.ok(toggleFeaturePick(s,plan,key).ok);
  const html=featureCards();
  assert.ok(html.includes('16/16 slots') && html.includes('over budget'));
  assert.ok(html.includes('All slots filled'));
  assert.ok(toggleFeaturePick(s,plan,keys[0]).ok);
  assert.ok(featureCards().includes('15/16 slots'));
  assert.equal(s.cash,before);
  selectTab('ceo');
  assert.equal(trackResearch('events'),false);
});

test('Tier I includes all launch starters exactly once without paid unlocks or RP inflation',t=>{
  const {s}=draft(t);
  const before=structuredClone(s.research);
  assert.equal(starters.length,120);
  assert.equal(new Set(starters.map(item=>item.id)).size,120);
  for(const item of starters){
    assert.ok(!researchByKey(item.id));
    assert.ok(catalogItem('live',productionKey(item)));
    assert.ok(catalogItem('lab',item.id));
  }
  for(const [track,free,total] of [['aspect-gameplay-1',3,6],['graphics',5,9],['sound',3,6],['languages',22,25]]){
    const [tier,next]=tierProgress(s,track);
    assert.deepEqual([tier.count,tier.total,tier.complete],[free,total,false]);
    assert.equal(researchStatus(s,next.studies[0].id).available,false);
  }
  assert.deepEqual(s.research,before);
  assert.equal(researchStatus(s,'events').cost,5);
});

test('confirming a study rechecks its quote, cancellation and stale clicks spend nothing',t=>{
  const {s,plan,fields}=draft(t);
  const id='learn-qhd', price=researchStatus(s,id).cost;
  const before=JSON.stringify(plan);
  assert.ok(researchTopic(id));
  assert.match(fields.get('#md').innerHTML,/Research 1440p\?.*Remaining.*994 RP/);
  assert.equal(researchTopic(id),false);
  const stale=runtime.MB[0];
  mc(1);
  stale();
  assert.equal(s.research.points,1000);
  assert.ok(researchTopic(id));
  assert.ok(unlockResearch(s,'events').ok);
  mc(0);
  assert.equal(s.research.points,995);
  assert.equal(s.research.unlocked[id],undefined);
  assert.ok(researchTopic(id));
  const confirm=runtime.MB[0];
  mc(0);
  confirm();
  assert.equal(s.research.points,995-price-5);
  assert.equal(s.research.unlocked[id],true);
  assert.equal(JSON.stringify(plan),before);
  assert.ok(researchTopic('learn-fsr'));
  plan.status='qa';
  mc(0);
  assert.equal(s.research.unlocked['learn-fsr'],undefined);
});

test('a second action adds learned features once, with separate draft, production and in-game locks',t=>{
  const {s,plan}=draft(t);
  for(const id of ['events','feature-lab'])assert.ok(unlockResearch(s,id).ok);
  const topic=tiersFor('aspect-gameplay-1')[0].studies[0];
  const key=productionKey(topic);
  const before=s.cash;
  assert.ok(openFeatureLab());
  assert.equal(addLearnedFeature(plan.id,topic.id),false);
  assert.ok(researchTopic(topic.id));
  mc(0);
  const points=s.research.points;
  assert.equal(plan.featurePicks?.length||0,0);
  assert.ok(researchScreen().includes('data-add-study="'+topic.id+'"'));
  assert.equal(addLearnedFeature(plan.id+1,topic.id),false);
  assert.ok(addLearnedFeature(plan.id,topic.id));
  assert.equal(addLearnedFeature(plan.id,topic.id),false);
  assert.deepEqual(plan.featurePicks,[key]);
  assert.equal(studyChoice(s,topic).status,'Added to update');
  assert.match(researchScreen(),/disabled>Added to update/);
  const card=()=>featureCards().split('data-aspect-option="'+key+'"')[1].split('</button>')[0];
  assert.match(card(),/disabled.*Added to update/);
  assert.ok(toggleFeaturePick(s,plan,key).ok,'Review selections can still undo a draft pick');
  assert.doesNotMatch(card(),/disabled|Added to update/);
  s.updates=[{id:1,type:'feature',featureId:key,done:false,ready:true}];
  assert.equal(studyChoice(s,topic).status,'Ready for release');
  s.updates[0].done=true;
  assert.match(card(),/disabled.*In game/);
  assert.equal(studyChoice(s,topic).status,'In game');
  assert.equal(addLearnedFeature(plan.id,topic.id),false);
  assert.equal(s.cash,before);
  assert.equal(s.research.points,points);
});

test('technology and studio research use the same draft locks and never toggle off on a duplicate add',t=>{
  const {s,plan}=draft(t);
  for(const id of ['events','feature-lab','learn-hdr','weather-rendering'])assert.ok(unlockResearch(s,id).ok);
  const before=s.research.points;
  for(const id of ['learn-hdr','weather-rendering']){
    assert.ok(addLearnedFeature(plan.id,id));
    assert.equal(addLearnedFeature(plan.id,id),false);
  }
  assert.deepEqual(plan.technologyPicks,['hdr']);
  assert.deepEqual(plan.featurePicks,['graphics','dynamic-weather']);
  assert.match(featureCards(),/data-tech-option="hdr"[^>]*disabled[^>]*>.*?Added to update/);
  assert.match(featureCards(),/data-pick-feature="dynamic-weather"[^>]*disabled>✓ Added to update/);
  assert.equal(s.research.points,before);
});
