import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { createUpdatePlan, availableReleaseContent } from '../src/release-planning.js';
import { commissionUpdate, work } from '../src/simulation.js';
import { finishStageTest, qualityJobReady, validateQualityState } from '../src/quality.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { load, startupLoad, recoveryStatus, save } from '../src/storage.js';

function strandedOutfit(t) {
  const { state } = gameFixture(t, 3);
  state.items = [{ id: 1, n: 'Nova', t: '5c', r: 5, done: 1 }];
  state.iid = 1;
  const plan = createUpdatePlan(state,'Fashion showcase','major');
  assert.equal(plan.ok,true,plan.error);
  Object.assign(state.research.unlocked,{'roster-expansion':true,'cosmetic-design':true});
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

test('completed outfit with a missing intermediate QA gate heals after reload', t => {
  const { state, key, updateId } = strandedOutfit(t);
  const job = state.jobs[key];
  // Simulate a legacy save that passed its last stage but skipped the middle.
  job.prog = job.need;
  delete job.stages[1].qualityTest;
  assert.equal(finishStageTest(state, key, 2, { roll: .99 }).status, 'passed');
  assert.equal(validateQualityState(state), true, 'older save remains loadable');
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S, recovered = restored.jobs[key];
  for (let tick = 0; tick < 30 && !recovered.releaseReady; tick++) {
    restored.d += 7;
    work();
  }
  assert.equal(recovered.releaseReady, true, 'all missed stage tests are reconciled');
  assert.equal(qualityJobReady(recovered), true);
  assert.equal(restored.updates.find(row => row.id === updateId).ready, true);
  assert.equal(availableReleaseContent(restored).find(row => row.key === key).ready, true);
});

test('an overdue intermediate QA failure extends repair work instead of auto-publishing', t => {
  const { state, key } = strandedOutfit(t);
  const job = state.jobs[key];
  job.prog = job.need;
  delete job.stages[1].qualityTest;
  assert.equal(finishStageTest(state, key, 2, { roll: .99 }).status, 'passed');
  // Force the deterministic gate to expose a defect, then ensure the simulation
  // actually performs extra work before accepting the content.
  const beforeNeed = job.need;
  const originalRs = state.rs;
  // Only the missing test is made higher risk; QA is never skipped.
  job.stages[1].design = { priorityId: 'fast-delivery' };
  let gotRework = false;
  for (let seed = 1; seed < 100 && !gotRework; seed++) {
    state.rs = seed;
    const result = finishStageTest(state, key, 1, { recoverMissed: true });
    if (result.status === 'rework') gotRework = true;
    else if (result.changed) {
      delete job.stages[1].qualityTest;
      state.quality.history = state.quality.history.filter(entry => entry.stageIndex !== 1);
    }
  }
  state.rs = originalRs;
  assert.equal(gotRework, true);
  assert.ok(job.need > beforeNeed);
  assert.equal(job.releaseReady, undefined);
  assert.equal(qualityJobReady(job), false);
  for (let tick = 0; tick < 30 && !job.releaseReady; tick++) {
    state.d += 7;
    work();
  }
  assert.equal(job.releaseReady, true);
  assert.equal(qualityJobReady(job), true);
});

test('an in-progress cosmetic with skipped middle-stage QA loads without disabling autosave', t => {
  const { state, key } = strandedOutfit(t);
  const job = state.jobs[key];
  // A normal save may be written after stage 2 work has been passed but before
  // stage 2 QA has been recorded; the final stage is still in progress.
  delete job.stages[1].qualityTest;
  job.prog = job.stages[0].need + job.stages[1].need + job.stages[2].need / 2;
  assert.ok(job.prog < job.need);
  assert.equal(validateQualityState(state), true, 'missed intermediate QA is recoverable');
  const original = JSON.stringify(state);
  const stored = globalThis.localStorage;
  stored.setItem('gachaTycoon080', original);
  assert.equal(startupLoad(), true, 'primary saved game loads');
  assert.equal(recoveryStatus(), null, 'game does not enter read-only recovery');
  assert.equal(save(), true, 'autosave can continue');
  const recovered = runtime.S.jobs[key];
  for (let tick = 0; tick < 35 && !recovered.releaseReady; tick++) {
    runtime.S.d += 7;
    work();
  }
  assert.equal(recovered.releaseReady, true);
  assert.equal(qualityJobReady(recovered), true);
});

test('a completed cosmetic with a stale but valid earlier QA signature remains recoverable', t => {
  const { state, key } = strandedOutfit(t);
  const job = state.jobs[key];
  // An earlier test record can be out of date after a reconfiguration.
  const old = job.stages[0].qualityTest;
  job.stages[0].design = { optionId: 'alternative', priorityId: 'balanced' };
  assert.notEqual(old.signature, 'alternative|balanced|0|');
  assert.equal(validateQualityState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  for (let tick = 0; tick < 35 && !runtime.S.jobs[key].releaseReady; tick++) {
    runtime.S.d += 7;
    work();
  }
  assert.equal(runtime.S.jobs[key].releaseReady, true);
  assert.equal(qualityJobReady(runtime.S.jobs[key]), true);
});
