import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { RESEARCH, migrateResearchState, researchStatus, unlockResearch } from '../src/research.js';
import { researchUnlockBudget } from '../src/research-progression.js';
import { POLISH_RESEARCH_ID, POLISH_RESEARCH_COSTS, MAX_POLISH_RESEARCH_LEVEL,
  polishResearchBonus, polishResearchLevel } from '../src/polish-research.js';
import { releasePolish, releasePolishSalesMultiplier, gameWeek } from '../src/update-timing.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { researchScreen } from '../src/training-ui.js';

test('Release Polish methods is one research card with exactly four purchasable levels',t=>{
  const {state}=gameFixture(t,3);
  state.research.points=400;state.research.earned=400;
  const topic=RESEARCH.find(item=>item.id===POLISH_RESEARCH_ID);
  assert.ok(topic);
  assert.equal(RESEARCH.filter(item=>item.id===POLISH_RESEARCH_ID).length,1);
  assert.deepEqual(topic.levelCosts,[40,65,90,120]);
  assert.equal(topic.maxLevel,4);
  assert.equal(MAX_POLISH_RESEARCH_LEVEL,4);
  assert.equal(polishResearchLevel(state),0);
  const start=state.research.points;
  for(let level=1;level<=4;level++){
    const before=researchStatus(state,POLISH_RESEARCH_ID);
    assert.equal(before.available,true);
    assert.equal(before.cost,POLISH_RESEARCH_COSTS[level-1]+5*(level-1));
    assert.equal(before.nextLevel,level);
    const budget=researchUnlockBudget(state,POLISH_RESEARCH_ID,RESEARCH);
    assert.equal(budget.ok,true);
    assert.equal(budget.cost,before.cost);
    assert.equal(budget.totalCost,before.cost);
    const purchased=unlockResearch(state,POLISH_RESEARCH_ID);
    assert.equal(purchased.ok,true);
    assert.equal(purchased.level,level);
    assert.equal(purchased.bonus,level*2);
    assert.equal(polishResearchLevel(state),level);
    assert.equal(polishResearchBonus(state),level*2);
    assert.equal(state.research.points,start-POLISH_RESEARCH_COSTS.slice(0,level).reduce((a,b,i)=>a+b+5*i,0));
    assert.equal(state.research.unlocked[POLISH_RESEARCH_ID]===true,level===4);
  }
  const balance=state.research.points;
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,false,
    'a fifth purchase must be rejected without spending RP');
  assert.equal(state.research.points,balance);
  assert.equal(researchStatus(state,POLISH_RESEARCH_ID).unlocked,true);
  assert.equal(researchUnlockBudget(state,POLISH_RESEARCH_ID,RESEARCH).totalCost,0);
});

test('Research card shows level, correct next RP price and maximum 4/4',t=>{
  const {state}=gameFixture(t,3);
  state.research.points=400;state.research.earned=400;
  state.ui.researchFocus='studio';
  let html=researchScreen();
  assert.match(html,/data-research-topic="release-polish-methods"/);
  assert.match(html,/data-research-level="0"/);
  assert.match(html,/Research Level 1 · 40 RP/);
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,true);
  html=researchScreen();
  assert.match(html,/data-research-level="1"/);
  assert.match(html,/Currently \+2 Polish/);
  assert.match(html,/Research Level 2 · 70 RP/);
  for(let i=2;i<=4;i++)assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,true);
  html=researchScreen();
  assert.match(html,/data-research-level="4"/);
  assert.match(html,/Currently \+8 Polish/);
  assert.match(html,/✓ Unlocked/);
  assert.doesNotMatch(html,/Research Level 5/);
});

test('each level increases actual and forecast Polish, while penalties and 97-point cap remain',t=>{
  const {state}=gameFixture(t,3);
  const result=createUpdatePlan(state,'Next release','major','minor',gameWeek(state)+11);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan, base=releasePolish(state,plan);
  state.research.points=400;state.research.earned=400;
  for(let level=1;level<=4;level++){
    assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,true);
    const forecast=releasePolish(state,plan);
    assert.equal(forecast.researchBonus,level*2);
    assert.equal(forecast.researchLevel,level);
    assert.equal(forecast.score,Math.min(97,base.score+level*2));
    assert.equal(forecast.salesMultiplier,releasePolishSalesMultiplier(forecast.score));
    assert.ok(forecast.satisfaction>=base.satisfaction);
  }
  const before=releasePolish(state,plan);
  const underfilledPlan={...plan,contentKeys:[],versionBump:'minor'};
  assert.ok(releasePolish(state,underfilledPlan).underfillPenalty>0,
    'polish research does not erase missing-content penalties');
  assert.equal(releasePolish(state,plan).score,before.score,
    'rendering or forecasting does not spend a research upgrade');
});

test('old saves migrate without Polish level data and retain earned levels across load',t=>{
  const {state}=gameFixture(t,3);
  delete state.research.levels;
  const before=JSON.stringify(state);
  assert.equal(polishResearchLevel(state),0);
  assert.equal(JSON.stringify(state),before,'reading a legacy save does not mutate it');
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(polishResearchLevel(runtime.S),0);
  runtime.S.research.points=200;runtime.S.research.earned=200;
  assert.equal(unlockResearch(runtime.S,POLISH_RESEARCH_ID).ok,true);
  assert.equal(unlockResearch(runtime.S,POLISH_RESEARCH_ID).ok,true);
  assert.equal(load(JSON.stringify(runtime.S)),true);
  assert.equal(polishResearchLevel(runtime.S),2);
  assert.equal(polishResearchBonus(runtime.S),4);
  const budget=researchUnlockBudget(runtime.S,POLISH_RESEARCH_ID,RESEARCH);
  assert.equal(budget.cost,100);
  assert.equal(budget.shortfall,10);
  const snapshot=JSON.stringify(runtime.S);
  migrateResearchState(runtime.S);
  assert.equal(JSON.stringify(runtime.S),snapshot,'migration is idempotent after first load');
});

test('Polish research spends zero points on invalid phase or when short of the next upgrade',t=>{
  const {state}=gameFixture(t,2);
  state.research.points=50;state.research.earned=50;
  assert.equal(researchStatus(state,POLISH_RESEARCH_ID).available,false);
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,false);
  assert.equal(state.research.points,50);
  state.ph=3;
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,true);
  assert.equal(state.research.points,10);
  assert.equal(researchStatus(state,POLISH_RESEARCH_ID).cost,70);
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,false);
  assert.equal(state.research.points,10);
  assert.equal(polishResearchLevel(state),1);
});
