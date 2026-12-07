import { planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, wk } from '../src/state.js';
import { commissionUpdate as rawCommissionUpdate, work } from '../src/simulation.js';
import { currentStage } from '../src/development.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { unlockResearch } from '../src/research.js';
import { saveReleasePlan as rawSaveReleasePlan, startReleaseQA, releaseReadiness, publishReleasePlan } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { load } from '../src/storage.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const commissionUpdate = (...args) => { planBeforeCommission(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const saveReleasePlan = (...args) => savePlannedRelease(...args);
test('research-adjusted bundled QA retains decimal scope and repair work through reload and publication', t => {
  const { state } = gameFixture(t);
  state.research.points = state.research.earned = 100;
  for (const topic of ['production-tooling', 'qa-automation']) assert.equal(unlockResearch(state, topic).ok, true);
  commissionUpdate('patch'); commissionUpdate('patch');
  const keys = ['u:1', 'u:2'];
  for (let cycle = 0; keys.some(key => !state.jobs[key].releaseReady) && cycle < 50; cycle++) {
    for (const key of keys) {
      const job = state.jobs[key], active = currentStage(job);
      if (!active || active.stage.approved) continue;
      const option = stageCatalog(key, job, active.index).options.find(option => option.cost === 0);
      assert.equal(approveDesign(state, key, active.index, option.id, 'balanced').ok, true);
    }
    state.d += 7; work();
  }
  assert.ok(keys.every(key => state.jobs[key].releaseReady));
  const draft = saveReleasePlan(state, { name: 'Automated bundled QA', contentKeys: keys, targetWeek: null });
  assert.equal(draft.ok, true, draft.error);
  const plan = draft.plan;
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const qa = state.jobs['releaseqa:' + plan.id];
  assert.equal(plan.qa.baseNeed, 12);
  assert.equal(plan.qa.need, 10.8);
  assert.equal(qa.researchSnapshot.workMultiplier, .9);
  // Inject a deterministic failed test at the completed initial QA boundary.
  qa.prog = qa.need;
  const cash = state.cash, points = state.research.points;
  const result = finishReleaseQATest(state, plan.id, { roll: 0 });
  assert.equal(result.status, 'rework');
  assert.equal(result.reworkWork, 2.7);
  assert.equal(qa.need, 13.5);
  assert.equal(qa.prog, 10.8);
  assert.equal(releaseReadiness(state, plan).qa.need, 13.5);
  assert.equal(state.cash, cash);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S, restoredPlan = restored.releasePlans.find(row => row.id === plan.id);
  assert.equal(restoredPlan.qa.need, 10.8);
  restored.d += 7; work();
  assert.equal(restored.jobs['releaseqa:' + plan.id], undefined);
  assert.equal(restoredPlan.qa.quality.status, 'passed');
  assert.equal(restoredPlan.qa.quality.reworkWork, 2.7);
  assert.equal(releaseReadiness(restored, restoredPlan).qa.need, 13.5);
  assert.equal(load(JSON.stringify(restored)), true);
  const final = runtime.S.releasePlans.find(entry => entry.id === plan.id);
  const setup = saveReleasePlan(runtime.S, { name: final.name, notes: final.notes,
    contentKeys: [...final.contentKeys], bannerChoice: false, targetWeek: wk() }, plan.id);
  assert.equal(setup.ok, true, setup.error);
  assert.equal(publishReleasePlan(runtime.S, plan.id).ok, true);
  assert.equal(runtime.S.research.points, points + 20);
  assert.equal(runtime.S.releases.length, 1);
  assert.equal(publishReleasePlan(runtime.S, plan.id).ok, false);
});
