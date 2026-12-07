import test from 'node:test';
import assert from 'node:assert/strict';
import { init, runtime } from '../src/state.js';
import { stagedJob } from '../src/development.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { pendingDesignStages, strategyDesignChoices, quoteDesignPlan, approveDesignPlan } from '../src/design-plan.js';
import { advisorStatus, recommendStage } from '../src/advisor-engine.js';
import { ASP, GACHA_STAGES, UPDATE_TYPES } from '../src/config.js';

function fresh(phase = 1) {
  init();
  const state = runtime.S;
  state.ph = phase;
  state.g = { n: 'Pipeline Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.cash = 500000;
  state.st = { des: 5, art: 5, eng: 5, cm: 5 };
  state.inv = Object.fromEntries(ASP.map(([id]) => [id, 1]));
  state.q = Object.fromEntries(ASP.map(([id]) => [id, 3]));
  return state;
}
function build(state, key) {
  const aspect = key.slice(2);
  if (key.startsWith('a:') || key.startsWith('i:'))
    return state.jobs[key] = stagedJob(aspect, 60, aspect);
  if (key === 'qa') return state.jobs.qa = {
    lb: 'QA and polish', prog: 0, need: 20,
    stages: [{ name: 'QA and polish', role: 'eng', need: 20, baseNeed: 20 }] };
  if (key === 'gacha') {
    const stages = GACHA_STAGES.map(([name, role, weight]) =>
      ({ name, role, need: weight / 5, baseNeed: weight / 5 }));
    return state.jobs.gacha = { lb: 'Gacha', prog: 0, need: stages.reduce((sum, stage) => sum + stage.need, 0), stages };
  }
  const stages = UPDATE_TYPES.event.stages.map(([name, role, weight]) =>
    ({ name, role, need: weight / 5, baseNeed: weight / 5 }));
  return state.jobs[key] = { lb: 'Seasonal event', designGroup: 'update:event', prog: 0,
    need: stages.reduce((sum, stage) => sum + stage.need, 0), stages };
}

test('one batch configures and pays for all stages exactly once', () => {
  const state = fresh(), job = build(state, 'a:story');
  const plan = strategyDesignChoices(state, 'a:story', 'quality');
  const quote = quoteDesignPlan(state, 'a:story', plan);
  assert.equal(plan.length, job.stages.length);
  assert.ok(quote.cost > 0);
  const cash = state.cash;
  assert.equal(approveDesignPlan(state, 'a:story', plan).ok, true);
  assert.ok(job.stages.every(stage => stage.approved && stage.design && stage.choice));
  assert.equal(state.cash, cash - quote.cost);
  assert.equal(job.need, quote.work);
  const after = structuredClone(state);
  assert.equal(approveDesignPlan(state, 'a:story', plan).ok, false);
  assert.deepEqual(state, after);
});

test('batch planning does not bypass the existing single-stage sequence rule', () => {
  const state = fresh(), job = build(state, 'a:gameplay');
  const plan = strategyDesignChoices(state, 'a:gameplay');
  assert.equal(approveDesign(state, 'a:gameplay', 1, plan[1].optionId).ok, false);
  assert.equal(approveDesignPlan(state, 'a:gameplay', plan).ok, true);
  assert.ok(job.stages.every(stage => stage.approved));
});

test('existing approvals are preserved and only remaining stages are configured', () => {
  const state = fresh(), job = build(state, 'a:art');
  const first = stageCatalog('a:art', job, 0).options[0];
  assert.equal(approveDesign(state, 'a:art', 0, first.id).ok, true);
  const old = structuredClone(job.stages[0]);
  const plan = strategyDesignChoices(state, 'a:art', 'collector');
  assert.equal(plan[0].index, 1);
  assert.equal(approveDesignPlan(state, 'a:art', plan).ok, true);
  assert.deepEqual(job.stages[0], old);
  assert.ok(job.stages.every(stage => stage.approved));
});

test('already completed stages remain locked, including when a plan has future stages', () => {
  const state = fresh(), job = build(state, 'a:tech');
  const original = structuredClone(job.stages[0]);
  job.prog = job.stages[0].need;
  const plan = strategyDesignChoices(state, 'a:tech', 'fast');
  assert.equal(plan[0].index, 1);
  assert.equal(approveDesignPlan(state, 'a:tech', plan).ok, true);
  assert.deepEqual(job.stages[0], original);
  assert.equal(job.prog, original.need);
});

test('invalid, duplicate, incomplete and unaffordable plans are atomic', () => {
  const state = fresh(), job = build(state, 'a:audio');
  const valid = strategyDesignChoices(state, 'a:audio', 'quality');
  for (const choices of [
    [], valid.slice(1), [...valid.slice(0, -1), valid[0]],
    valid.map((step, index) => index === 0 ? { ...step, optionId: 'not-real' } : step),
    valid.map((step, index) => index === 0 ? { ...step, priorityId: 'not-real' } : step)
  ]) {
    const before = structuredClone(state);
    assert.equal(approveDesignPlan(state, 'a:audio', choices).ok, false);
    assert.deepEqual(state, before);
  }
  const quote = quoteDesignPlan(state, 'a:audio', valid);
  state.cash = Math.max(0, quote.cost - 1);
  const before = structuredClone(state);
  assert.equal(approveDesignPlan(state, 'a:audio', valid).ok, false);
  assert.deepEqual(state, before);
  assert.ok(job.stages.every(stage => !stage.approved));
});

test('single-confirmation plans work for gacha, QA, live improvements and update stages', () => {
  for (const [phase, key] of [[1, 'gacha'], [2, 'qa'], [3, 'i:story'], [3, 'u:4']]) {
    const state = fresh(phase), job = build(state, key);
    const plan = strategyDesignChoices(state, key, 'balanced');
    assert.equal(plan.length, job.stages.length, key);
    assert.equal(approveDesignPlan(state, key, plan).ok, true, key);
    assert.equal(pendingDesignStages(state, key).length, 0, key);
    assert.ok(job.stages.every(stage => stage.approved), key);
  }
});

test('optional advisor suggestions can populate complete planning choices without being required', () => {
  const state = fresh(), job = build(state, 'a:story');
  assert.equal(advisorStatus(state).hired, false);
  assert.equal(strategyDesignChoices(state, 'a:story').length, job.stages.length);
  const noAdvisorPlan = strategyDesignChoices(state, 'a:story', 'balanced');
  assert.equal(approveDesignPlan(state, 'a:story', noAdvisorPlan).ok, true);
});

test('completed and wrong-phase jobs cannot be batch approved', () => {
  const state = fresh(1), job = build(state, 'a:comm');
  const plan = strategyDesignChoices(state, 'a:comm');
  state.ph = 0;
  const snapshot = structuredClone(state);
  assert.equal(approveDesignPlan(state, 'a:comm', plan).ok, false);
  assert.deepEqual(state, snapshot);
  state.ph = 1;
  job.prog = job.need;
  const done = structuredClone(state);
  assert.equal(approveDesignPlan(state, 'a:comm', plan).ok, false);
  assert.deepEqual(state, done);
});
