import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { RESEARCH, migrateResearchState, researchStatus, unlockResearch } from '../src/research.js';
import { researchUnlockBudget } from '../src/research-progression.js';
import { POLISH_RESEARCH_ID,
  polishResearchBonus, polishResearchLevel } from '../src/polish-research.js';
import { releasePolish, releasePolishSalesMultiplier, gameWeek } from '../src/update-timing.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { researchScreen } from '../src/training-ui.js';

test('Polish methods are retired and old studio tabs fall back to feature research',t=>{
  const {state}=gameFixture(t);
  state.research={points:400,earned:400,unlocked:{}};
  state.ui.researchFocus='studio';
  assert.equal(RESEARCH.some(t=>t.id===POLISH_RESEARCH_ID),false);
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,false);
  assert.equal(state.research.points,400);
  assert.equal(polishResearchBonus(state),0);
  const html=researchScreen();
  assert.doesNotMatch(html,/release-polish-methods|Studio research|Production methods/);
  assert.match(html,/data-research-track="game-systems"/);
});

test('each level increases actual and forecast Polish, while penalties and 97-point cap remain',t=>{
  const {state}=gameFixture(t,3);
  const result=createUpdatePlan(state,'Next release','major','minor',gameWeek(state)+11);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan, base=releasePolish(state,plan);
  state.research.points=400;state.research.earned=400;
  for(let level=1;level<=4;level++){
    state.research.levels={[POLISH_RESEARCH_ID]:level};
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
  runtime.S.research.levels={[POLISH_RESEARCH_ID]:2};
  assert.equal(load(JSON.stringify(runtime.S)),true);
  assert.equal(polishResearchLevel(runtime.S),2);
  assert.equal(polishResearchBonus(runtime.S),4);
  const budget=researchUnlockBudget(runtime.S,POLISH_RESEARCH_ID,RESEARCH);
  assert.equal(budget.ok,false);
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
  assert.equal(unlockResearch(state,POLISH_RESEARCH_ID).ok,false);
  assert.equal(state.research.points,50);
  assert.equal(polishResearchLevel(state),0);
});
