import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { createUpdatePlan, availableReleaseContent } from '../src/release-planning.js';
import { commissionUpdate, work } from '../src/simulation.js';
import { finishStageTest, qualityJobReady, validateQualityState } from '../src/quality.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { load } from '../src/storage.js';

function strandedOutfit(t) {
  const { state } = gameFixture(t, 3);
  state.items = [{ id: 1, n: 'Nova', t: '5c', r: 5, done: 1 }];
  state.iid = 1;
  const plan = createUpdatePlan(state,'Fashion showcase','major');
  assert.equal(plan.ok,true,plan.error);
  assert.equal(commissionUpdate('cosmetic','outfit',1),true);
  const update = state.updates[0], key = 'u:' + update.id, job = state.jobs[key];
  let boundary = 0;
  for (const [index, stage] of job.stages.entries()) {
    boundary += stage.need;
    if (index === job.stages.length - 1) continue;
    job.prog = boundary;
    const testResult = finishStageTest(state,key,index,{roll:.99});
    assert.equal(testResult.status,'passed');
  }
  job.prog = job.need;
  assert.equal(qualityJobReady(job),false,'the final untested QA stage prevents publication');
  assert.equal(liveProjectReadiness(state).groups.cosmetics[0].status,'Awaiting QA result');
  assert.equal(availableReleaseContent(state)[0].ready,false);
  return { state,key,updateId:update.id };
}

test('completed outfit with missed final QA is accepted from an existing save and recovers', t => {
  const { state,key,updateId } = strandedOutfit(t);
  assert.equal(validateQualityState(state),true,'safe stalled saves can be reloaded');
  assert.equal(load(JSON.stringify(state)),true,'saved cosmetic production is recoverable');
  const restored = runtime.S, job = restored.jobs[key];
  assert.equal(job.prog,job.need);
  assert.equal(job.stages.at(-1).qualityTest,undefined);
  for (let tick = 0; tick < 20 && !job.releaseReady; tick++) {
    restored.d += 7;
    work();
  }
  assert.equal(job.releaseReady,true,'the next game ticks complete any missed QA or repair');
  assert.equal(qualityJobReady(job),true);
  assert.equal(restored.updates.find(update => update.id === updateId).ready,true);
  assert.equal(availableReleaseContent(restored).find(row => row.key === key).ready,true);
  assert.equal(liveProjectReadiness(restored).groups.cosmetics[0].status,'Ready for release');
  assert.equal(load(JSON.stringify(restored)),true,'healed save retains a valid quality history');
});

test('missed outfit QA never bypasses testing, duplicates rewards, or spends extra funds', t => {
  const { state,key,updateId } = strandedOutfit(t);
  const cash = state.cash, job = state.jobs[key];
  state.d += 7; work();
  assert.ok(job.stages.at(-1).qualityTest,'final quality result is persisted');
  if (!job.releaseReady) {
    assert.equal(job.stages.at(-1).qualityTest.status,'rework');
    assert.ok(job.need > job.prog,'failed QA adds repair work');
  }
  for (let tick = 0; tick < 20 && !job.releaseReady; tick++) {
    state.d += 7; work();
  }
  assert.equal(job.releaseReady,true);
  assert.equal(state.cash,cash,'QA does not silently charge again');
  assert.equal(state.updates.find(update => update.id === updateId).done,false,
    'the outfit still requires Release Planner QA and publication');
  const saved = JSON.stringify(state.releaseContent);
  state.d += 7; work();
  assert.equal(JSON.stringify(state.releaseContent),saved,
    'a finished production job cannot deliver the outfit twice');
});
