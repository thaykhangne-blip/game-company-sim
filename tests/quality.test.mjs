import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/state.js';
import { approveDesign } from '../src/design.js';
import { stageEditStatus } from '../src/stage-edit.js';
import { qualityPolicyForPriority, quoteStageTest, finishStageTest, finishReleaseQATest,
  qualitySummary, rosterComposition, migrateQuality, validateQualityState } from '../src/quality.js';
import { stageQualityFeedback, qualityOverview, rosterCompositionCard } from '../src/quality-ui.js';

function fixture({ managed = true, priority = 'balanced' } = {}) {
  return { ph: 1, g: { n: 'Quality test' }, d: 0, rs: 1234, cash: 1000000,
    st: { des: 1, art: 1, eng: 1, cm: 1 }, items: [], releasePlans: [], releaseContent: {},
    jobs: { 'a:gameplay': { qualityManaged: managed, need: 10, prog: 5, lb: 'Gameplay', stages: [
      { name: 'Core mechanics', role: 'des', need: 5, baseNeed: 5, approved: true,
        design: { catalogKey: 'gameplay:0', optionId: 'action-combat', priorityId: priority } },
      { name: 'Playable prototype', role: 'eng', need: 5, baseNeed: 5 }
    ] } }
  };
}

function compositionFixture() {
  return { ph: 3, g: { n: 'Roster breadth' },
    framework: { roles: ['Damage', 'Support'], elements: ['Fire', 'Water'], types: ['Sword', 'Bow'], functions: ['Damage', 'Healing'] },
    items: [
      { id: 1, t: '5c', done: 1, n: 'First hero', role: 'Damage', element: 'Fire', type: 'Sword' },
      { id: 2, t: '4w', done: 1, n: 'First weapon', role: 'Damage', type: 'Sword' },
      { id: 3, t: '4c', done: 1, releasePending: true, n: 'Held hero', role: 'Support', element: 'Water', type: 'Bow' },
      { id: 4, t: '5w', done: 0, n: 'Unfinished weapon', role: 'Healing', type: 'Bow' }
    ] };
}

test('delivery priorities select testing policies and optional staff quality reduces risk without mutating previews', () => {
  const state = fixture(), before = structuredClone(state);
  for (const [priority, policy] of [['fast-delivery', 'smoke'], ['balanced', 'standard'],
    ['collector-focus', 'standard'], ['player-care', 'thorough'], ['quality-focus', 'thorough']]) {
    assert.equal(qualityPolicyForPriority(priority).id, policy);
  }
  const normal = quoteStageTest(state, 'a:gameplay', 0), trained = quoteStageTest(state, 'a:gameplay', 0, { qualityBonus: .05 });
  assert.equal(normal.risk, .15);
  assert.equal(trained.risk, .10);
  assert.equal(quoteStageTest(state, 'a:gameplay', 99), null);
  assert.deepEqual(state, before);
});

test('one failed boundary test adds bounded work, preserves progress and cash, and reports actual findings', () => {
  const state = fixture(), job = state.jobs['a:gameplay'], cash = state.cash;
  assert.equal(stageEditStatus(job, 0).complete, true);
  const result = finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'rework');
  assert.ok(result.reworkWork > 0 && result.reworkWork <= 6);
  assert.equal(job.prog, 5);
  assert.equal(job.need, 10 + result.reworkWork);
  assert.equal(job.stages[0].need, 5 + result.reworkWork);
  assert.equal(job.stages[1].need, 5);
  assert.equal(state.cash, cash);
  assert.equal(stageEditStatus(job, 0).active, true);
  assert.equal(stageEditStatus(job, 1).editable, false);
  assert.equal(qualitySummary(state).repairs.length, 1);
  assert.equal(validateQualityState(state), true);
});

test('repeated checks cannot reroll or add work, and completing a failed test repair always passes', () => {
  const state = fixture(), job = state.jobs['a:gameplay'];
  finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  const afterFailure = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: 1 }).changed, false);
  assert.deepEqual(state, afterFailure);
  job.prog = job.stages[0].need;
  const result = finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  assert.equal(result.status, 'passed');
  assert.equal(result.record.roll, 0, 'repair verification keeps the saved original result');
  assert.equal(result.reworkWork, 0);
  assert.equal(stageEditStatus(job, 0).editable, false);
  assert.equal(stageEditStatus(job, 1).active, true);
  const passed = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: 0 }).changed, false);
  assert.deepEqual(state, passed);
  assert.equal(qualitySummary(state).history.length, 1);
  assert.equal(qualitySummary(state).repairs.length, 0);
});

test('future stages, incomplete work and invalid probability samples cannot produce tests or spend money', () => {
  const state = fixture();
  state.jobs['a:gameplay'].prog = 3;
  const before = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: 0 }).changed, false);
  assert.equal(finishStageTest(state, 'a:gameplay', 1, { roll: 0 }).ok, false);
  assert.deepEqual(state, before);
  state.jobs['a:gameplay'].prog = 5;
  const atBoundary = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: NaN }).ok, false);
  assert.deepEqual(state, atBoundary);
});

test('normal design revisions retain earlier failure and revision work without reopening a passed stage', () => {
  const state = fixture(), job = state.jobs['a:gameplay'];
  const first = finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  const failedNeed = job.need, oldCash = state.cash;
  const approval = approveDesign(state, 'a:gameplay', 0, 'turn-based', 'balanced');
  assert.equal(approval.ok, true);
  assert.ok(job.need > failedNeed);
  assert.equal(job.prog, 5);
  assert.equal(state.cash, oldCash - approval.quote.cost);
  const approvedNeed = job.need;
  job.prog = job.stages[0].need;
  const second = finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  assert.equal(second.status, 'rework');
  assert.equal(second.record.history.length, 1);
  assert.equal(second.record.history[0].reworkWork, first.reworkWork);
  assert.equal(second.record.history[0].status, 'passed', 'retained earlier repair work has been completed by the new boundary');
  assert.equal(second.record.totalReworkWork, first.reworkWork + second.reworkWork);
  assert.equal(job.need, approvedNeed + second.reworkWork);
  job.prog = job.stages[0].need;
  finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  const complete = structuredClone(state);
  assert.equal(approveDesign(state, 'a:gameplay', 0, 'action-combat', 'player-care').ok, false);
  assert.deepEqual(state, complete);
  assert.equal(qualitySummary(state).history.every(entry => entry.status === 'passed'), true);
  assert.equal(validateQualityState(state), true);
});

test('a roster repair synchronizes its item workload without changing other roster members or quality effects', () => {
  const state = fixture(), job = state.jobs['a:gameplay'];
  delete state.jobs['a:gameplay'];
  Object.assign(job, { itemId: 1, kind: 'character' });
  state.jobs['r:1'] = job;
  state.items = [{ id: 1, t: '5c', done: 0, need: 10, quality: { combat: 70 } }, { id: 2, t: '4w', done: 0, need: 5 }];
  const second = structuredClone(state.items[1]);
  finishStageTest(state, 'r:1', 0, { roll: 0 });
  assert.equal(state.items[0].need, job.need);
  assert.deepEqual(state.items[0].quality, { combat: 70 });
  assert.deepEqual(state.items[1], second);
});

test('managed release QA holds its base requirement and needs repair verification before completion', () => {
  const state = fixture();
  state.ph = 3;
  state.releasePlans = [{ id: 1, status: 'qa', qa: { status: 'running', need: 9,
    baseNeed: 10, workMultiplier: .9, sources: ['qa-research'], signature: 'long release snapshot'.repeat(300) } }];
  state.jobs = { 'releaseqa:1': { qualityManaged: true, planId: 1, need: 9, prog: 9, lb: 'Release QA', roles: ['eng'] } };
  const job = state.jobs['releaseqa:1'], originalQA = structuredClone(state.releasePlans[0].qa);
  const failed = finishReleaseQATest(state, 1, { roll: 0 });
  assert.equal(failed.status, 'rework');
  assert.equal(job.need, originalQA.need + failed.record.reworkWork);
  assert.deepEqual(state.releasePlans[0].qa, originalQA);
  assert.equal(finishReleaseQATest(state, 1, { roll: 1 }).changed, false);
  job.prog = job.need;
  assert.equal(finishReleaseQATest(state, 1, { roll: 0 }).status, 'passed');
  assert.equal(job.qualityTest.status, 'passed');
  assert.equal(validateQualityState(state), true);
});

test('legacy and already advanced work never receives retroactive gates during migration', () => {
  const state = fixture({ managed: false });
  delete state.jobs['a:gameplay'].qualityManaged;
  const originalJob = structuredClone(state.jobs['a:gameplay']);
  migrateQuality(state);
  const migrated = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: 0 }).managed, false);
  assert.deepEqual(state, migrated);
  assert.deepEqual(state.jobs['a:gameplay'], originalJob);
  state.jobs['a:gameplay'].qualityManaged = true;
  state.jobs['a:gameplay'].prog = 7;
  const advanced = structuredClone(state);
  assert.equal(finishStageTest(state, 'a:gameplay', 0, { roll: 0 }).changed, false);
  assert.deepEqual(state, advanced);
});

test('saved test outcomes and added work survive reload deterministically without consuming the game RNG', () => {
  const state = fixture(), freshCopy = structuredClone(state), seed = state.rs;
  assert.deepEqual(finishStageTest(state, 'a:gameplay', 0), finishStageTest(freshCopy, 'a:gameplay', 0));
  assert.equal(state.rs, seed);
  const restored = JSON.parse(JSON.stringify(state));
  migrateQuality(restored);
  const before = structuredClone(restored);
  assert.equal(finishStageTest(restored, 'a:gameplay', 0, { roll: 0 }).changed, false);
  assert.deepEqual(restored, before);
  assert.equal(validateQualityState(restored), true);
  restored.jobs['a:gameplay'].stages[0].qualityTest.roll = -1;
  assert.equal(validateQualityState(restored), false);
});

test('quality report history is bounded and retains fixed findings without changing on reads', () => {
  const state = fixture();
  for (let index = 0; index < 205; index++) {
    state.jobs = fixture().jobs;
    state.d = index;
    finishStageTest(state, 'a:gameplay', 0, { roll: 1 });
  }
  const before = structuredClone(state), summary = qualitySummary(state);
  assert.equal(summary.history.length, 200);
  assert.equal(summary.tested, 200);
  assert.equal(summary.history[0].testedDay, 5);
  assert.equal(summary.history.at(-1).testedDay, 204);
  assert.equal(validateQualityState(state), true);
  assert.deepEqual(state, before);
});

test('roster breadth counts unique available category coverage and excludes unfinished or held content', () => {
  const state = compositionFixture(), before = structuredClone(state);
  const summary = rosterComposition(state);
  assert.equal(summary.characters, 1);
  assert.equal(summary.weapons, 1);
  assert.equal(summary.coverage, .5);
  assert.equal(summary.satisfactionDelta, 0);
  assert.equal(summary.demandMultiplier, 1);
  assert.deepEqual(summary.categories.find(category => category.id === 'character-roles').missing, ['Support']);
  assert.equal(summary.categories.some(category => category.id === 'weapon-elements'), false);
  assert.deepEqual(state, before);
  state.items.push({ ...state.items[0], id: 5, n: 'Same categories' }, { ...state.items[0] });
  assert.equal(rosterComposition(state).coverage, .5);
  assert.equal(rosterComposition(state).characters, 2, 'a duplicated ID does not count as a second member');
});

test('composition bonuses are bounded, only released coverage applies, and missing legacy frameworks are neutral', () => {
  const state = compositionFixture();
  delete state.items[2].releasePending;
  state.items[3].done = 1;
  const full = rosterComposition(state);
  assert.equal(full.coverage, 1);
  assert.equal(full.satisfactionDelta, 3);
  assert.equal(full.demandMultiplier, 1.05);
  state.items = [];
  assert.equal(rosterComposition(state).satisfactionDelta, -3);
  assert.equal(rosterComposition(state).demandMultiplier, .95);
  delete state.framework;
  assert.equal(rosterComposition(state).coverage, null);
  assert.equal(rosterComposition(state).satisfactionDelta, 0);
  assert.equal(rosterComposition(state).demandMultiplier, 1);
});

test('quality and composition panels expose saved findings and escape authored content without changing state', t => {
  const previous = runtime.S;
  t.after(() => { runtime.S = previous; });
  const state = fixture();
  state.jobs['a:gameplay'].lb = 'Game <script> & "test"';
  state.jobs['a:gameplay'].stages[0].name = 'Stage <img onerror="bad()">';
  finishStageTest(state, 'a:gameplay', 0, { roll: 0 });
  Object.assign(state, { framework: compositionFixture().framework, items: compositionFixture().items });
  state.framework.roles[1] = '<svg onload="bad()">';
  runtime.S = state;
  const before = structuredClone(state), feedback = stageQualityFeedback(state.jobs['a:gameplay'], 0);
  const archived = { stages: structuredClone(state.jobs['a:gameplay'].stages) };
  assert.match(stageQualityFeedback(archived, 0), /Saved test in week/, 'completed production wrappers retain their saved test feedback');
  const html = qualityOverview() + rosterCompositionCard() + feedback;
  assert.match(feedback, /Findings · repairs in progress/);
  assert.match(html, /Repairs in progress/);
  assert.match(html, /Released characters and weapons count toward coverage/);
  assert.match(html, /roster-composition-details/);
  assert.match(html, /data-detail-key="quality:history"/);
  assert.doesNotMatch(html, /<script\b|<img\b|<svg\b/);
  assert.match(html, /Game &lt;script&gt; &amp; &quot;test&quot;/);
  assert.match(html, /&lt;svg onload=&quot;bad\(\)&quot;&gt;/);
  assert.deepEqual(state, before);
});


test('fractional stage work at Day 595 cannot invalidate the save after a clean QA pass', () => {
  const state = fixture(), job = state.jobs['a:gameplay'];
  // Exact values from the reported Week 86 costume-modelling autosave.
  const fractionalNeed = 9.832500000000001;
  job.stages[0].need = fractionalNeed;
  job.stages[0].baseNeed = fractionalNeed;
  job.stages[1].need = 5;
  job.need = fractionalNeed + 5;
  job.prog = fractionalNeed;
  state.d = 595;
  const result = finishStageTest(state, 'a:gameplay', 0, { roll: .9 });
  assert.equal(result.status, 'passed');
  assert.equal(result.record.needBefore, 9.8325);
  assert.equal(result.record.needAfter, 9.8325);
  assert.equal(validateQualityState(state), true, 'new fractional QA records must save');

  // A legacy record with the tiny floating-point discrepancy must also load.
  job.stages[0].qualityTest.needBefore = fractionalNeed;
  const archived = state.quality.history.find(entry => entry.jobKey === 'a:gameplay');
  assert.ok(archived);
  archived.needBefore = fractionalNeed;
  assert.equal(validateQualityState(state), true, 'Day 595 legacy record must be accepted');
  job.stages[0].qualityTest.needAfter = fractionalNeed - .01;
  assert.equal(validateQualityState(state), false,
    'materially smaller work requirements must still fail validation');
});
