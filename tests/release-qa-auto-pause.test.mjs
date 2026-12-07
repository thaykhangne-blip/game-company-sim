import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { tick, setSpeed } from '../src/simulation.js';
import { R } from '../src/ui.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { liveScreen } from '../src/live-ui.js';
import { createUpdatePlan, saveReleasePlan, completeReleaseContent, startReleaseQA,
  releaseReadiness, setReleaseBannerChoice } from '../src/release-planning.js';
import { enablePostQABanners } from './helpers/planned-live-work.mjs';

function packageWithTwoProjects(state) {
  const created = createUpdatePlan(state, 'New version with two features', 'major');
  assert.equal(created.ok, true, created.error);
  state.updates = [{ id: 1, type: 'patch', name: 'Feature A', done: false },
    { id: 2, type: 'feature', name: 'Feature B', done: false }];
  const job = (name, prog) => ({ need: 10, prog, roles: ['eng'], lb: name,
    releaseManaged: true, designGroup: 'update:patch' });
  state.jobs['u:1'] = job('Feature A', 10);
  state.jobs['u:2'] = job('Feature B', 9);
  assert.equal(completeReleaseContent(state, 'u:1', state.jobs['u:1']), true);
  const saved = saveReleasePlan(state, { name: created.plan.name, notes: '',
    contentKeys: ['u:1', 'u:2'] }, created.plan.id);
  assert.equal(saved.ok, true, saved.error);
  return saved.plan;
}

test('Live clock pauses at the final planned production completion and marks Release QA !', t => {
  const { state, fields } = gameFixture(t, 3);
  state.d = 76; // Next tick enters a new week and completes the remaining work.
  state.ui.tab = 'live'; state.ui.liveTab = 'releases'; runtime.tab = 'live';
  const plan = packageWithTwoProjects(state);
  assert.equal(releaseReadiness(state, plan).contentReady, false);
  assert.equal(pendingDecision(state), null, 'unfinished production is not a QA prompt');
  assert.equal(liveAttentionTabs(state).qa, undefined);

  // Use a stub interval so a real 1x clock is enabled without a background tick.
  const oldSetInterval = globalThis.setInterval, oldClearInterval = globalThis.clearInterval;
  const scheduled = [], cleared = [];
  globalThis.setInterval = (callback, delay) => {
    const timer = { callback, delay };
    scheduled.push(timer);
    return timer;
  };
  globalThis.clearInterval = timer => { if (timer) cleared.push(timer); };
  try {
    assert.equal(setSpeed(1), true);
    assert.equal(runtime.speed, 1);
    assert.equal(scheduled.length, 1);
    tick();
    assert.equal(state.d, 77);
    assert.equal(state.jobs['u:2'].releaseReady, true);
    assert.equal(releaseReadiness(state, plan).contentReady, true);
    assert.equal(runtime.speed, 0, 'clock stops as soon as the final project completes');
    assert.equal(runtime.timer, null, 'the active timer is canceled');
    assert.ok(cleared.includes(scheduled[0]));

    const decision = pendingDecision(state);
    assert.equal(decision.kind, 'release-qa');
    assert.equal(decision.area, 'qa');
    assert.match(decision.message, /Open Live Operations → Release QA/);
    assert.ok(liveAttentionTabs(state).qa.some(reason => /start Release QA/.test(reason)));
    assert.match(liveScreen(), /Release QA<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
    R();
    assert.match(fields.get('#nav').innerHTML, /Live Operations:/);
    assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
    assert.match(fields.get('#hint').innerHTML, /Time paused: All production/);
    assert.equal(setSpeed(1), false, 'QA must be started before the clock resumes');
    assert.equal(runtime.speed, 0);
    assert.equal(state.d, 77, 'attempting to resume cannot skip the action');

    const started = startReleaseQA(state, plan.id);
    assert.equal(started.ok, true, started.error);
    assert.equal(pendingDecision(state), null);
    assert.equal(liveAttentionTabs(state).qa, undefined);
    assert.equal(setSpeed(1), true, 'starting QA clears the pause gate');
    tick();
    assert.equal(runtime.speed, 1, 'no repeated pause while QA is in progress');
    assert.equal(state.d, 78);
    assert.equal(setSpeed(0), true);
    R();
    assert.doesNotMatch(fields.get('#hint').innerHTML, /Time paused: All production/);
  } finally {
    clearInterval(runtime.timer);
    runtime.timer = null;
    runtime.speed = 0;
    globalThis.setInterval = oldSetInterval;
    globalThis.clearInterval = oldClearInterval;
  }
});

test('QA pause is scoped to packaged completed content, not an empty draft or working QA', t => {
  const { state } = gameFixture(t, 3);
  assert.equal(pendingDecision(state), null);
  const shell = createUpdatePlan(state, 'Unpackaged draft', 'hotfix');
  assert.equal(shell.ok, true, shell.error);
  assert.equal(pendingDecision(state), null, 'empty release shell never freezes time');
  state.releasePlans = [];
  const plan = packageWithTwoProjects(state);
  assert.equal(pendingDecision(state), null);
  state.jobs['u:2'].prog = 10;
  assert.equal(completeReleaseContent(state, 'u:2', state.jobs['u:2']), true);
  assert.equal(pendingDecision(state)?.kind, 'release-qa');
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  assert.equal(pendingDecision(state), null, 'already-started QA should not trigger the pause again');
  plan.status = 'cancelled';
  assert.equal(pendingDecision(state), null, 'cancelled plans do not trigger QA attention');
});

test('automatic release scheduling is not stopped by the manual due-date pause', t => {
  const { state } = gameFixture(t, 3);
  const plan = enablePostQABanners(state);
  assert.equal(setReleaseBannerChoice(state, plan.id, false).ok, true);
  const targetWeek = Math.floor(state.d / 7) + 2;
  const scheduled = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: false, bannerIds: [],
    targetWeek, autoPublish: true }, plan.id);
  assert.equal(scheduled.ok, true, scheduled.error);
  state.d = (targetWeek - 1) * 7;
  assert.equal(pendingDecision(state), null,
    'automatic publication must run on schedule without being halted for a manual click');
  const manual = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], targetWeek, autoPublish: false }, plan.id);
  assert.equal(manual.ok, true, manual.error);
  assert.equal(pendingDecision(state)?.kind, 'release',
    'due manual release continues to pause for player publication');
});
