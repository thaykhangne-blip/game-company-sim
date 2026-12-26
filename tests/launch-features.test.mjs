import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { launchQuote, setLaunchSelection, validLaunchFeatures } from '../src/launch-features.js';
import { launchPlannerSnapshot } from '../src/readiness-dashboard.js';
import { applyFeatureCount, developmentScreen, toggleLaunchFeature } from '../src/ui.js';
import { approveExecutivePlan, initializeNewExecutivePlanning, manualPlanningReport,
  validExecutivePlanningState } from '../src/executive-planning.js';
import { beginProd, planCost } from '../src/development.js';
import { executiveWorkspace } from '../src/executive-directives-ui.js';
import { featureCatalog, launchFeatureBreakdown } from '../src/launch-feature-ui.js';

function fresh(t) {
  const {state}=gameFixture(t,0);
  state.inv={};
  state.launchFeatures=[];
  state.ui.devTab='features';
  initializeNewExecutivePlanning(state);
  return state;
}

test('launch planner owns catalog access and checks CEO budget before production',t=>{
  const state=fresh(t);
  state.ui.devTab='overview';
  assert.match(developmentScreen(),/data-open-catalog="launch"[^>]*>Choose features/);
  assert.match(executiveWorkspace(state),/Choose at least one feature in Release Planner/);
  assert.ok(setLaunchSelection(state,['bosses','journal']));
  const cost=launchQuote(state).cost;
  assert.ok(state.cash>cost);
  const directives=state.executivePlanning.launch.directives;
  directives.budget=cost-1000;
  const html=developmentScreen();
  assert.match(html,/CEO budget · .* over/);
  assert.match(html,/onclick="openLaunchExecutiveReview\(\)" disabled/);
  assert.doesNotMatch(html,/>Open Features<|1 \/ 1 ready/);
  directives.budget=cost;
  assert.match(developmentScreen(),/5 \/ 6 ready/);
  assert.equal(approveExecutivePlan(state).ok,true);
  assert.match(developmentScreen(),/6 \/ 6 ready/);
  assert.doesNotMatch(executiveWorkspace(state),/selectDevelopmentTab\('features'\)/);
  assert.equal(beginProd(),true);
  assert.match(developmentScreen(),/data-open-catalog="launch"[^>]*>View features/);
});

test('the six launch categories quote all 24 choices and charge only the approved selection',t=>{
  const state=fresh(t), before=state.cash;
  const {areas}=launchQuote(state);
  assert.equal(areas.length,6);
  assert.equal(planCost(),0);
  assert.equal(approveExecutivePlan(state).ok,false);
  let count=0, total=0, work=0;
  for(const area of areas){
    assert.equal(area.options.length,4);
    for(const option of area.options){
      assert.equal(toggleLaunchFeature(option.id),true);
      const quote=launchQuote(state);
      assert.equal(quote.count,++count);
      assert.ok(quote.cost>total && quote.work>work);
      total=quote.cost; work=quote.work;
      const report=manualPlanningReport(state);
      assert.equal(report.directives.targets.features,count);
      assert.equal(report.financial.plannedInvestment,total);
      assert.equal(report.financial.workPoints,work);
      assert.equal(state.cash,before);
    }
  }
  assert.equal(total,1260000);
  assert.equal(work,720);
  assert.equal(approveExecutivePlan(state).ok,true);
  assert.ok(validExecutivePlanningState(state));
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.launchFeatures.length,24);
  assert.equal(beginProd(),true);
  assert.equal(runtime.S.cash,before-total);
  assert.equal(Object.values(runtime.S.jobs).reduce((sum,job)=>sum+job.need,0),work);
  assert.equal(beginProd(),false);
  assert.equal(toggleLaunchFeature('tutorial'),false);
  assert.equal(load(JSON.stringify(runtime.S)),true);
  assert.equal(runtime.S.cash,before-total);
});

test('one Features ring counts actual choices and weights production by work, including completed jobs',t=>{
  const state=fresh(t);
  setLaunchSelection(state,['bosses','prologue','journal']);
  const ring=()=>launchPlannerSnapshot(state).tiles.find(x=>x.id==='features');
  assert.equal(ring().count,3);
  assert.match(launchFeatureBreakdown(state),/Boss encounters/);
  assert.ok(launchFeatureBreakdown(state).includes("chooseFeatureArea('story');selectDevelopmentTab('features')"));
  assert.match(launchFeatureBreakdown(state),/Quest journal/);
  assert.equal(planCost(),82500);
  assert.equal(approveExecutivePlan(state).ok,true);
  assert.equal(beginProd(),true);
  assert.deepEqual(Object.keys(state.jobs).sort(),['a:gameplay','a:story']);
  assert.equal(ring().pending,0);
  assert.equal(ring().percent,0);
  state.jobs['a:story'].prog=15;
  assert.equal(ring().percent,23);
  state.q.gameplay=1.5;
  delete state.jobs['a:gameplay'];
  assert.equal(ring().percent,54);
  assert.equal(ring().pending,0);
  assert.doesNotMatch(featureCatalog(state),/toggleLaunchFeature/);
  delete state.jobs['a:story'];
  state.q.story=2.8;
  assert.equal(ring().percent,100);
});

test('budget, advisor edits, old saves and invalid selections are handled without double spending',t=>{
  const {state}=gameFixture(t,0);
  const cash=state.cash;
  initializeNewExecutivePlanning(state);
  state.inv={gameplay:1,story:2,art:3,tech:0,comm:0,audio:0};
  assert.equal(planCost(),202500);
  assert.equal(launchQuote(state).count,6);
  assert.equal(toggleLaunchFeature('bosses'),true);
  assert.equal(applyFeatureCount('gameplay',3),true);
  assert.ok(state.launchFeatures.includes('bosses'));
  assert.equal(applyFeatureCount('gameplay',1),true);
  assert.equal(planCost(),202500);
  state.executivePlanning.launch.directives.budget=200000;
  assert.equal(approveExecutivePlan(state).ok,false);
  assert.match(featureCatalog(state),/CEO budget/);
  assert.doesNotMatch(executiveWorkspace(state),/Investment plans|Quality patches|Improvements|ceo-target-features/i);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(runtime.S.launchFeatures,state.launchFeatures);
  const original=runtime.S;
  for(const ids of [null,['unknown'],['journal','journal'],['tutorial']]){
    const invalid={...state,launchFeatures:ids};
    assert.equal(validLaunchFeatures(invalid),false);
    assert.equal(load(JSON.stringify(invalid)),false);
    assert.equal(runtime.S,original);
  }
  assert.equal(runtime.S.cash,cash);
});

test('the original 18 choices keep their price and workload across save and reload',t=>{
  const state=fresh(t);
  const original=launchQuote(state).areas.flatMap(area=>
    area.options.slice(0,({audio:2,comm:4})[area.key]??3).map(option=>option.id));
  assert.equal(setLaunchSelection(state,original),true);
  assert.equal(approveExecutivePlan(state).ok,true);
  assert.equal(load(JSON.stringify(state)),true);
  const quote=launchQuote(runtime.S);
  assert.deepEqual([quote.count,quote.cost,quote.work],[18,750000,468]);
  assert.equal(runtime.S.executivePlanning.launch.status,'approved');
  assert.equal(beginProd(),true);
  assert.equal(load(JSON.stringify(runtime.S)),true);
  assert.equal(runtime.S.jobs['a:audio'].need,44);
  assert.equal(runtime.S.jobs['a:comm'].need,120);
});

test('a fourth investment still needs four named choices in the matching area',t=>{
  const state=fresh(t);
  assert.equal(setLaunchSelection(state,['ambient-sound','voices','battle-music']),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual([runtime.S.inv.audio,runtime.S.inv.comm],[2,1]);
  for(const key of ['gameplay','audio','unknown']){
    const invalid={...state,inv:{...state.inv,[key]:4}};
    assert.equal(load(JSON.stringify(invalid)),false);
  }
});

test('each feature adds less live quality at a higher marginal cost and workload, for every area',t=>{
  const state=fresh(t);
  for(const {key,options} of launchQuote(state).areas){
    const selected=[];
    assert.ok(setLaunchSelection(state,selected));
    let lastCost=0,lastWork=0,lastGain=Infinity;
    for (const {id} of options){
      const before=launchQuote(state),next=before.areas.find(a=>a.key===key).next;
      assert.ok(next.points>0 && next.points<lastGain);
      assert.ok(next.cost>lastCost && next.work>lastWork);
      selected.push(id);
      assert.ok(setLaunchSelection(state,selected));
      const after=launchQuote(state);
      assert.equal(after.cost-before.cost,next.cost);
      assert.equal(after.work-before.work,next.work);
      assert.equal(Number((after.points-before.points).toFixed(1)),next.points);
      lastGain=next.points;lastCost=next.cost;lastWork=next.work;
    }
    assert.equal(launchQuote(state).points,4.5);
  }
  assert.match(featureCatalog(state),/Live Improvements/);
});

test('new production banks the quoted points for live Improvements and old paid jobs retain their quality',async t=>{
  const {work}=await import('../src/simulation.js');
  const state=fresh(t);
  assert.ok(setLaunchSelection(state,['journal','prologue','portraits','battle-effects']));
  const quote=launchQuote(state);
  assert.ok(approveExecutivePlan(state).ok);
  assert.equal(state.executivePlanning.launch.approvedReport.financial.launchPoints,quote.points);
  assert.ok(beginProd());
  delete state.jobs['a:art'].launchQuality;
  for(const job of Object.values(state.jobs))for(const stage of job.stages)stage.approved=true;
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
  for(let n=0;n<45 && Object.keys(runtime.S.jobs).length;n++)work();
  assert.equal(runtime.S.q.story,2.8);
  assert.equal(runtime.S.q.art,3);
});

test('previously approved feature budgets keep their original cost and work until edited',t=>{
  const state=fresh(t);
  assert.ok(setLaunchSelection(state,['tutorial','loadouts','bosses','dodge-counter']));
  assert.ok(approveExecutivePlan(state).ok);
  const financial=state.executivePlanning.launch.approvedReport.financial;
  delete financial.launchPoints;
  financial.plannedInvestment=180000;
  financial.workPoints=100;
  assert.ok(load(JSON.stringify(state)));
  const quote=launchQuote(runtime.S);
  assert.deepEqual([quote.cost,quote.work,quote.points],[180000,100,5]);
  assert.ok(beginProd());
  assert.equal(runtime.S.jobs['a:gameplay'].launchQuality,5);
});

test('three Basics per group are selectable at launch and existing advanced choices survive reload',async t=>{
  const {aspectTracks,aspectFeatures}=await import('../src/aspect-features.js');
  const {STAGE_DESIGNS}=await import('../src/design-catalog.js');
  const state=fresh(t);
  const choices=[];
  for(const area of launchQuote(state).areas){
    const tracks=aspectTracks(area.key);
    assert.equal(tracks.length,5);
    for(const track of tracks){
      assert.deepEqual(track.features.filter(item=>!item.slot).map(item=>item.id).sort(),
        STAGE_DESIGNS[track.key].options.map(option=>'aspect-'+area.key+'-'+option.id).sort());
      let previous={cost:0,work:0,points:0};
      for(const item of track.features){
        assert.equal(setLaunchSelection(state,[item.id]),item.level<=3);
        if(item.level>3)continue;
        const quote=launchQuote(state);
        assert.ok(quote.cost>previous.cost && quote.work>previous.work && quote.points>previous.points);
        previous=quote;
        choices.push(item.id);
      }
    }
  }
  assert.equal(new Set(choices).size,90);
  assert.equal(aspectFeatures.length,360);
  assert.ok(setLaunchSelection(state,choices));
  // Simulate a pre-tier studio whose original launch scope included all 180.
  for(const item of aspectFeatures.filter(item=>item.researchTier && !item.slot)){
    state.launchFeatures.push(item.id);
    state.inv[item.group]++;
  }
  state.executivePlanning.launch.directives.targets.features=180;
  assert.ok(validLaunchFeatures(state));
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
  assert.deepEqual(runtime.S.launchFeatures,state.launchFeatures);
  assert.ok(setLaunchSelection(runtime.S,choices));
  assert.equal(setLaunchSelection(runtime.S,state.launchFeatures),false);
});

test('same-area features take more work for smaller gains and production honors one quote across reload',async t=>{
  const {aspectTracks}=await import('../src/aspect-features.js');
  const {work}=await import('../src/simulation.js');
  const state=fresh(t), cash=state.cash;
  const picks=[];
  for(const area of launchQuote(state).areas){
    const [first,second]=aspectTracks(area.key).map(track=>track.features[0].id);
    const base=launchQuote(state);
    picks.push(first);
    assert.ok(setLaunchSelection(state,picks));
    const one=launchQuote(state);
    picks.push(second);
    assert.ok(setLaunchSelection(state,picks));
    const two=launchQuote(state);
    assert.ok(two.cost-one.cost>one.cost-base.cost && two.work-one.work>one.work-base.work);
    assert.ok(two.points>one.points && two.points-one.points<one.points-base.points);
  }
  const quote=launchQuote(state);
  assert.equal(state.cash,cash);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(beginProd());
  for(const area of quote.areas){
    const job=state.jobs['a:'+area.key];
    assert.equal(job.need,area.need);
    assert.ok(job.stages.every(stage=>stage.approved));
  }
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
  for(let n=0;n<160 && Object.keys(runtime.S.jobs).length;n++)work();
  assert.equal(runtime.S.cash,cash-quote.cost);
  for(const area of quote.areas)assert.equal(runtime.S.q[area.key],area.quality);
});
