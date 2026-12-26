import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { selectLiveTab } from '../src/navigation.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { featureCards, chooseFeatureArea, chooseFeatureFilter, toggleLiveFeature } from '../src/live-feature-ui.js';
import { featureResearchDrawer, selectFeatureResearch, researchStep } from '../src/feature-research-ui.js';
import { researchTopic } from '../src/training-ui.js';
import { openTechnologyResearch } from '../src/game-technology-ui.js';
import { RESEARCH_BRANCHES } from '../src/research-progression.js';
import { canDevelopFeature, RESEARCH } from '../src/research.js';
import { projectResearch, setReservations } from '../src/company-resources.js';
import { startSecondGame } from '../src/game-portfolio.js';
import { openGameOffice } from '../src/portfolio-ui.js';
import { parseGameSave } from '../src/storage.js';
import { LIVE_FEATURES } from '../src/config.js';

function setup(t) {
  const {state:s,fields}=gameFixture(t);
  s.research={points:500,earned:500,unlocked:{}};
  migrateExecutivePlanning(s);
  const {plan}=createUpdatePlan(s,'Tides of dawn','major','minor',21);
  assert.ok(plan?.executive);
  selectLiveTab('features');
  return {s,plan,html:()=>fields.get('#main').innerHTML};
}
function row(html,id) {
  const at=html.indexOf('data-live-feature="'+id+'"');
  assert.notEqual(at,-1,id);
  return html.slice(at,html.indexOf('</tr>',at));
}

test('buy each prerequisite from a filtered feature without leaving the plan or spending cash',t=>{
  const {s,plan,html}=setup(t);
  const {cash}=s;
  const before=structuredClone(plan);
  assert.ok(chooseFeatureArea('art'));
  assert.ok(chooseFeatureFilter('art','advanced'));
  assert.doesNotMatch(html(),/data-live-feature="photo-mode"/);
  assert.doesNotMatch(html(),/selectTab\('research'\)/);
  assert.equal(chooseFeatureFilter('art','bogus'),false);
  for(const [id,cost] of [['events',5],['feature-lab',40],['learn-hdr',16],['weather-rendering',65]]){
    const line=row(html(),'dynamic-weather');
    assert.ok(line.includes("researchTopic('"+id+"')"),id);
    assert.ok(line.includes(cost+' RP'));
    assert.equal(canDevelopFeature(s,'dynamic-weather'),false);
    const start=s.research.points;
    assert.ok(researchTopic(id));
    assert.equal(start-s.research.points,cost);
    assert.deepEqual([runtime.tab,s.ui.liveTab,s.ui.featureArea],['live','features','art']);
    assert.equal(s.ui.featureFilters.art,'advanced');
    assert.deepEqual(plan,before);
    assert.equal(s.cash,cash);
  }
  assert.equal(s.research.points,374);
  assert.match(row(html(),'dynamic-weather'),/data-pick-feature="dynamic-weather"/);
  assert.equal(researchTopic('weather-rendering'),false);
  assert.equal(s.research.points,374);
  assert.equal(toggleLiveFeature(plan.id,'dynamic-weather'),true);
  assert.ok(chooseFeatureFilter('art','standard'));
  assert.match(html(),/data-live-feature="photo-mode"/);
  assert.doesNotMatch(html(),/data-live-feature="dynamic-weather"/);
  assert.deepEqual(plan.featurePicks,['dynamic-weather']);
  assert.equal(s.cash,cash);
  assert.ok(approveExecutivePlan(s,plan.id).ok);
  const saved=parseGameSave(JSON.stringify(s));
  assert.equal(saved.updates[0].featureId,'dynamic-weather');
  assert.equal(saved.jobs['u:1'].stages[0].name,'Weather direction');
  assert.equal(saved.research.unlocked['weather-rendering'],true);
  assert.equal(saved.ui.featureFilters.art,'standard');
});

test('every branch can be researched from Features and tier links keep the current category',t=>{
  const {s,html}=setup(t);
  assert.equal(LIVE_FEATURES.filter(item=>!item.aspectTrack).length,93);
  assert.equal(LIVE_FEATURES.filter(item=>item.aspectTrack).length,360);
  const topics=new Set();
  for(const branch of RESEARCH_BRANCHES){
    assert.ok(selectFeatureResearch(branch.id));
    const listed=[...html().matchAll(/data-research-topic="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(listed,branch.topics);
    listed.forEach(id=>topics.add(id));
  }
  assert.deepEqual(topics,new Set(RESEARCH.map(t=>t.id)));
  assert.ok(chooseFeatureArea('audio'));
  assert.ok(openTechnologyResearch('sound'));
  assert.equal(s.ui.featureResearchBranch,'sound');
  assert.equal(researchTopic('learn-surround'),true);
  assert.match(html(),/data-research-topic="learn-surround".*?5\.1 surround ✓.*?View in Features/);
  assert.equal(s.ui.liveTab,'features');
  assert.equal(s.ui.featureArea,'audio');
  assert.equal(s.research.points,497);
  assert.equal(selectFeatureResearch('bogus'),false);
});

test('the catalog shows only spendable RP and respects the other game’s allocation',t=>{
  const {s}=setup(t);
  assert.equal(startSecondGame(s,{n:'Second Moon',logo:'⭐',col:'#114477'}),'');
  assert.ok(openGameOffice(1));
  const data=structuredClone(s.studioResources);
  data[2].research=496;
  assert.equal(setReservations(s,data),'');
  selectLiveTab('features');
  assert.equal(projectResearch(s),4);
  assert.match(featureCards(),/4 RP available/);
  const line=row(featureCards(),'tag-combos');
  assert.match(line,/Need 1 more RP/);
  assert.match(line,/data-research-step="events"[^>]*disabled/);
  assert.equal(researchTopic('events'),false);
  assert.equal(s.research.points,500);
  assert.equal(s.studioResources[2].research,496);
  data[2].research=485;
  assert.equal(setReservations(s,data),'');
  assert.equal(researchTopic('learn-hdr'),true);
  assert.equal(projectResearch(s),9);
  assert.equal(s.studioResources[2].research,485);
});

test('prelaunch and locked updates have no inline research or feature purchase controls',t=>{
  const {s,plan}=setup(t);
  for(const status of ['qa','ready']){
    plan.status=status;
    assert.doesNotMatch(featureCards(),/researchTopic\(|data-pick-feature=|feature-research-drawer|commissionUpdate\(/);
    assert.equal(selectFeatureResearch('graphics'),false);
    assert.equal(researchStep(s,'events'),null);
    assert.equal(toggleLiveFeature(plan.id,'tag-combos'),false);
  }
  s.releasePlans=[];
  for(const ph of [0,1,2]){
    s.ph=ph;
    assert.equal(featureResearchDrawer(s),'');
    assert.equal(selectFeatureResearch('graphics'),false);
    assert.equal(researchStep(s,'events'),null);
  }
  assert.equal(s.research.points,500);
});
