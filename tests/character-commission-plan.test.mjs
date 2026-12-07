import test from 'node:test';
import assert from 'node:assert/strict';
import { RO } from '../src/config.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from '../src/roster-catalog.js';
import { defaultCharacterCommissionPlan, quoteCharacterCommissionPlan } from '../src/roster-commission-plan.js';
import { stageEditStatus } from '../src/stage-edit.js';

const character = () => ({ id: 11, n: 'Aster', role: 'Damage', t: '5c', need: RO['5c'][3] });

test('default character commission approves all eight steps without extra cost or additional work', () => {
  const item = character(), previous = structuredClone(item);
  const picks = defaultCharacterCommissionPlan();
  const result = quoteCharacterCommissionPlan(item, picks);
  assert.ok(result);
  assert.equal(picks.length, 8);
  assert.equal(result.extraCost, 0);
  assert.equal(result.work, item.need);
  assert.equal(result.job.need, item.need);
  assert.equal(result.job.prog, 0);
  assert.equal(result.job.stages.length, 8);
  assert.ok(result.job.stages.every(stage => stage.approved));
  assert.ok(result.job.stages.every(stage => stage.design?.priorityId === 'balanced'));
  assert.equal(result.job.stages[0].characterRole, 'Damage');
  assert.equal(stageEditStatus(result.job, 0).editable, true);
  assert.equal(stageEditStatus(result.job, 1).editable, false,
    'future stages remain locked until production reaches them');
  assert.deepEqual(item, previous, 'the preview does not change the draft character');
});

test('all eight selected approaches and delivery priorities retain their exact economics', () => {
  const item = character();
  const picks = defaultCharacterCommissionPlan();
  picks[0] = { optionId: ROSTER_PIPELINES.character[0].options[2].id, priorityId: 'quality-focus' };
  picks[2] = { optionId: ROSTER_PIPELINES.character[2].options[4].id, priorityId: 'collector-focus' };
  picks[7] = { optionId: ROSTER_PIPELINES.character[7].options[5].id, priorityId: 'fast-delivery' };
  const quote = quoteCharacterCommissionPlan(item, picks);
  const expectedExtra = picks.reduce((sum, pick, index) => sum +
    ROSTER_PIPELINES.character[index].options.find(option => option.id === pick.optionId).cost +
    ROSTER_PRIORITIES.find(priority => priority.id === pick.priorityId).cost, 0);
  assert.equal(quote.extraCost, expectedExtra);
  assert.deepEqual(quote.job.stages.map(stage => stage.design), picks);
  assert.equal(quote.job.stages[0].cost, quote.summary[0].price);
  assert.ok(quote.job.stages.every(stage => stage.approved));
  assert.ok(Math.abs(quote.job.need - quote.job.stages.reduce((sum, stage) => sum + stage.need, 0)) < 1e-7);
  assert.equal(quote.summary.length, 8);
  assert.notEqual(quote.work, item.need);
  assert.ok(quote.job.stages.every(stage => stage.qualityTest === undefined),
    'pre-approving designs does not bypass real production QA');
});

test('invalid, incomplete or weapon stage plans are rejected without mutating the draft', () => {
  const item = character(), snapshot = structuredClone(item);
  const picks = defaultCharacterCommissionPlan();
  for (const choices of [[], picks.slice(0, 7), null,
    picks.map((pick, i) => i === 2 ? { ...pick, optionId: 'fake-approach' } : pick),
    picks.map((pick, i) => i === 7 ? { ...pick, priorityId: 'fake-priority' } : pick)]) {
    assert.equal(quoteCharacterCommissionPlan(item, choices), null);
    assert.deepEqual(item, snapshot);
  }
  assert.equal(quoteCharacterCommissionPlan({ ...item, t: '5w' }, picks), null);
});
