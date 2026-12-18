import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime, init } from '../src/state.js';
import { parseGameSave } from '../src/storage.js';
import { beginFirstGame, guidedStudio, guideChapter, nextRecruit, queuedHeroes } from '../src/tutorial-model.js';
import { initialLaunchRelease, RELEASE_REWARDS } from '../src/releases.js';
import { unlockResearch } from '../src/research.js';
import { RESEARCH_COST_STEP } from '../src/research-pricing.js';

test('only registration followed by a brand new, empty company opens the tutorial', t => {
  gameFixture(t);
  for (const [session,snapshot,revision] of [
    [{},null,0], [{registeredNow:false},null,0], [{registeredNow:true},'guest',1],
    [{registeredNow:true},'existing',0], [{registeredNow:true},null,1]
  ]) {
    init();
    beginFirstGame(runtime.S,session,snapshot,revision);
    assert.equal(guidedStudio(runtime.S),false);
  }
  beginFirstGame(runtime.S,{registeredNow:true},null,0);
  assert.equal(guidedStudio(runtime.S),true);
  assert.equal(guideChapter(runtime.S),0);
  const saved = parseGameSave(JSON.stringify(runtime.S));
  assert.equal(guidedStudio(saved),true);
  delete saved.firstGameGuide;
  assert.equal(guidedStudio(parseGameSave(JSON.stringify(saved))),false);
  init();
  assert.equal(guidedStudio(runtime.S),false,'a reset never starts onboarding');
});

test('the walkthrough resumes with the missing employee and includes commissioned heroes', () => {
  const staff={employees:[{role:'des'}],candidates:[{role:'art',skill:1},{role:'art',skill:3}]};
  const state={staff,items:[{t:'5c',done:0},{t:'5w',done:1},{t:'4c',done:1}]};
  assert.equal(nextRecruit(state).candidate.skill,3);
  assert.equal(staff.candidates[0].skill,1);
  staff.employees.push({role:'art'});
  assert.equal(nextRecruit(state).role,'eng');
  assert.deepEqual(queuedHeroes(state),{four:1,five:1});
});

test('the guided launch funds exactly the required unlocks once, even after reload', t => {
  const {state}=gameFixture(t);
  state.firstGameGuide={version:1,intro:3};
  const launch=initialLaunchRelease(state);
  assert.equal(launch.guideBonus,RESEARCH_COST_STEP);
  assert.equal(launch.researchPoints,RELEASE_REWARDS.launch+RESEARCH_COST_STEP);
  assert.equal(unlockResearch(state,'roster-expansion').ok,true);
  const saved=parseGameSave(JSON.stringify(state));
  assert.equal(initialLaunchRelease(saved),null);
  assert.equal(unlockResearch(saved,'events').ok,true);
  assert.equal(saved.research.points,0);
  assert.equal(saved.research.earned,launch.researchPoints);
});

test('ordinary and skipped saves keep their normal launch reward', t => {
  const {state}=gameFixture(t);
  assert.equal(initialLaunchRelease(state).researchPoints, RELEASE_REWARDS.launch);
  assert.equal(state.releases[0].guideBonus,undefined);
});
