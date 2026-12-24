import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { tick, setSpeed } from '../src/simulation.js';
import { updateProgress } from '../src/release-flow.js';
import { R, mc, hud } from '../src/ui.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { liveScreen } from '../src/live-ui.js';
import { createUpdatePlan, saveReleasePlan, completeReleaseContent, startReleaseQA,
  completeReleaseQA, processScheduledReleases, acknowledgeReleaseDelay,
  releaseReadiness, setReleaseBannerChoice } from '../src/release-planning.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { load } from '../src/storage.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { enableLegacyPostQABanners } from './helpers/planned-live-work.mjs';
import { finishReleaseQATest } from '../src/quality.js';
import { saveBanner } from '../src/banners.js';
import { setReleaseBannerLinked } from '../src/release-planning.js';

function packageWithTwoProjects(state) {
  const draft = legacyFeatureDraft(state, 'New version with two features');
  state.updates = [{ id: 1, type: 'patch', name: 'Feature A', done: false },
    { id: 2, type: 'feature', name: 'Feature B', done: false }];
  const job = (name, prog) => ({ need: 10, prog, roles: ['eng'], lb: name,
    releaseManaged: true, designGroup: 'update:patch' });
  state.jobs['u:1'] = job('Feature A', 10);
  state.jobs['u:2'] = job('Feature B', 9);
  assert.equal(completeReleaseContent(state, 'u:1', state.jobs['u:1']), true);
  const saved = saveReleasePlan(state, { name: draft.name, notes: '',
    contentKeys: ['u:1', 'u:2'] }, draft.id);
  assert.equal(saved.ok, true, saved.error);
  return saved.plan;
}

test('new content releases require banners automatically with no yes/no selection',t=>{
  const {state}=gameFixture(t,3);
  const plan=createUpdatePlan(state,'Automatic banner gate','major').plan;
  assert.equal(plan.bannerRequired,true);
  assert.equal(plan.bannerChoice,true);
  assert.equal(releaseReadiness(state,plan).bannersReady,false);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,false);
  assert.doesNotMatch(releasePlannerScreen(),/Include banners with this release\?/);
});

test('Live clock pauses at the final planned production completion and marks Release QA !', t => {
  const { state, fields } = gameFixture(t, 3);
  state.d = 76; // Next tick enters a new week and completes the remaining work.
  state.ui.tab = 'live'; state.ui.liveTab = 'releases'; runtime.tab = 'live';
  const plan = packageWithTwoProjects(state);
  assert.equal(releaseReadiness(state, plan).contentReady, false);
  assert.equal(pendingDecision(state), null, 'unfinished production is not a QA prompt');
  assert.equal((liveAttentionTabs(state).releases || []).some(reason => /start Release QA/.test(reason)), false);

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
    assert.equal(decision.area, 'releases');
    assert.match(decision.message, /Open Release Planner to start QA/);
    assert.ok(liveAttentionTabs(state).releases.some(reason => /start Release QA/.test(reason)));
    assert.match(liveScreen(), /data-release-plan-qa="/);
    assert.match(liveScreen(), /QA approval pending/);
    R();
    assert.match(fields.get('#nav').innerHTML, /Update [0-9]+\./);
    assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
    assert.equal(state.salesReports.pending[0]?.kind, 'week',
      'the completed week first requires sales report acknowledgement');
    assert.match(fields.get('#md').innerHTML, /Weekly sales report/);
    mc(0);
    assert.equal(state.salesReports.pending.length, 0);
    R();
    assert.match(fields.get('#hint').innerHTML, /Time paused[\s\S]*Everything for/);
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
    assert.doesNotMatch(fields.get('#hint').innerHTML, /Time paused[\s\S]*Everything for/);
  } finally {
    clearInterval(runtime.timer);
    runtime.timer = null;
    runtime.speed = 0;
    globalThis.setInterval = oldSetInterval;
    globalThis.clearInterval = oldClearInterval;
  }
});

test('QA pause follows the empty-package planning gate, but never interrupts running QA', t => {
  const { state } = gameFixture(t, 3);
  assert.equal(pendingDecision(state), null);
  const shell = createUpdatePlan(state, 'Unpackaged draft', 'hotfix');
  assert.equal(shell.ok, true, shell.error);
  assert.equal(pendingDecision(state)?.kind, 'release-package',
    'an empty release draft must pause time until the package is selected');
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
  const plan = enableLegacyPostQABanners(state);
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

test('passing Release QA on the game clock pauses for release scheduling and banner decision', t => {
  const { state, fields } = gameFixture(t, 3);
  state.d = 76;
  state.ui.tab = 'live'; state.ui.liveTab = 'qa'; runtime.tab = 'live';
  const plan = packageWithTwoProjects(state);
  state.jobs['u:2'].prog = 10;
  assert.equal(completeReleaseContent(state, 'u:2', state.jobs['u:2']), true);
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  assert.equal(pendingDecision(state), null, 'running QA should not pause');
  const qaJob = state.jobs['releaseqa:' + plan.id];
  qaJob.prog = qaJob.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');

  const oldSetInterval = globalThis.setInterval, oldClearInterval = globalThis.clearInterval;
  const timers = [], cleared = [];
  globalThis.setInterval = (callback, delay) => {
    const timer = { callback, delay }; timers.push(timer); return timer;
  };
  globalThis.clearInterval = timer => { if (timer) cleared.push(timer); };
  try {
    assert.equal(setSpeed(1), true);
    tick();
    assert.equal(state.d, 77);
    assert.equal(plan.qa.status, 'passed', 'the normal production tick finishes validated QA');
    assert.equal(releaseReadiness(state, plan).qaPassed, true);
    assert.equal(runtime.speed, 0, 'game clock pauses at the QA completion hand-off');
    assert.equal(runtime.timer, null);
    assert.ok(cleared.includes(timers[0]), 'running clock interval is cleared');

    const gate = pendingDecision(state);
    assert.equal(gate.kind, 'release-setup');
    assert.equal(gate.area, 'releases');
    assert.match(gate.message, /QA passed for/);
    assert.match(gate.message, /Complete banner setup in Release Planner/);
    assert.equal(liveAttentionTabs(state).qa, undefined, 'QA indicator clears on completion');
    assert.ok(liveAttentionTabs(state).releases.some(message => /choose whether/.test(message)));
    assert.match(liveScreen(), /Release Planner<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
    R();
    assert.equal(state.salesReports.pending[0]?.kind, 'week');
    assert.match(fields.get('#md').innerHTML, /Weekly sales report/);
    mc(0);
    assert.equal(state.salesReports.pending.length, 0);
    R();
    assert.match(fields.get('#hint').innerHTML, /Time paused[\s\S]*QA passed for/);
    assert.equal(setSpeed(2), false, '3x cannot skip post-QA setup');
    assert.equal(state.d, 77);

    assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
    assert.equal(pendingDecision(state)?.area, 'banners',
      'choosing Yes makes a complete banner lineup the next required step');
    assert.ok(liveAttentionTabs(state).banners.some(message => /banner lineup/.test(message)));
    assert.equal(setSpeed(1), false);
    assert.equal(setReleaseBannerChoice(state, plan.id, false).ok, true,
      'choosing no optional Live banners is allowed');
    assert.equal(pendingDecision(state)?.area, 'releases');
    assert.match(pendingDecision(state).message, /Choose its release week/);
    hud();
    assert.ok(fields.get('#hint').innerHTML.includes('openReleaseSchedule('+plan.id+')'));
    assert.equal(setSpeed(1), false, 'release week remains required');

    const week = Math.floor(state.d / 7) + 1;
    const schedule = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
      contentKeys: [...plan.contentKeys], bannerChoice: false, bannerIds: [],
      targetWeek: week + 2, autoPublish: true }, plan.id);
    assert.equal(schedule.ok, true, schedule.error);
    assert.equal(pendingDecision(state), null, 'banner decision and future release week resolve the hand-off');
    assert.equal(liveAttentionTabs(state).releases, undefined);
    assert.equal(liveAttentionTabs(state).banners, undefined);
    assert.equal(setSpeed(1), true);
    tick();
    assert.equal(runtime.speed, 1, 'QA completion does not trigger a repeated pause once setup is done');
    assert.equal(state.d, 78);
    assert.equal(setSpeed(0), true);
  } finally {
    clearInterval(runtime.timer);
    runtime.timer = null;
    runtime.speed = 0;
    globalThis.setInterval = oldSetInterval;
    globalThis.clearInterval = oldClearInterval;
  }
});

test('post-QA pause clears after linking chosen banners; scheduling alone is insufficient', t => {
  const { state, fields } = gameFixture(t, 3);
  const plan = enableLegacyPostQABanners(state);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(updateProgress(state,plan),'Banner setup required');
  state.ui.tab='live'; state.ui.liveTab='releases';
  hud();
  assert.ok(fields.get('#hint').innerHTML.includes("selectLiveTab('banners')"));
  assert.equal(pendingDecision(state)?.area, 'banners');
  const targetWeek = Math.floor(state.d / 7) + 3;
  assert.equal(saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: true,
    targetWeek, autoPublish: true }, plan.id).ok, true);
  assert.equal(pendingDecision(state)?.area, 'banners',
    'a future automatic date cannot bypass a selected unfinished banner lineup');

  state.items.push({ id: 101, n: 'Moonlight', t: '5c', r: 5, bannerTier:'limited',
    done: 1, pw: 80, role: 'Damage', type: 'Sword' });
  state.items.push(...[102,103,104].map(id=>({id,n:'Hero '+id,t:'4c',r:4,done:1})));
  const banner = saveBanner(state, { kind: 'limited', name: 'Moonlight debut',
    pool: [101,102,103,104], s: targetWeek, w: 3 });
  assert.equal(banner.ok, true, banner.error);
  const linked = setReleaseBannerLinked(state, plan.id, banner.banner.id, true);
  assert.equal(linked.ok, true, linked.error);
  assert.equal(updateProgress(state,plan),'Auto-release scheduled');
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
  assert.equal(pendingDecision(state), null,
    'completed linked banners and an automatic week release the QA hand-off');
});

test('post-QA pause ignores published, cancelled and prelaunch releases', t => {
  const { state } = gameFixture(t, 3);
  const plan = enableLegacyPostQABanners(state);
  assert.equal(pendingDecision(state)?.kind, 'release-setup');
  plan.status = 'cancelled';
  assert.equal(pendingDecision(state), null);
  plan.status = 'published';
  assert.equal(pendingDecision(state), null);
  state.ph = 2;
  plan.status = 'ready';
  assert.notEqual(pendingDecision(state)?.kind, 'release-setup');
});

function eventReleaseAwaitingSetup(state, { delayed = false } = {}) {
  const week = Math.floor(state.d / 7) + 1;
  const plan = legacyFeatureDraft(state, 'Festival season', week + 6);
  state.updates ||= [];
  state.updates.push({ id: 61, type: 'event', name: 'Festival season kickoff', bonus: 4,
    done: false, commissionPlanId: plan.id });
  state.jobs['u:61'] = { need: 12, prog: delayed ? 8 : 12, lb: 'Festival season kickoff',
    roles: ['eng'], releaseManaged: true };
  assert.equal(saveReleasePlan(state, { name: plan.name, notes: '', contentKeys: ['u:61'] }, plan.id).ok, true);
  if (delayed) {
    state.d = (plan.targetWeek - 2) * 7;
    assert.equal(acknowledgeReleaseDelay(state, plan.id).ok, true);
    state.jobs['u:61'].prog = state.jobs['u:61'].need;
  } else state.d = (plan.targetWeek - 1) * 7;
  assert.equal(completeReleaseContent(state,'u:61',state.jobs['u:61']),true);
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  const qa=state.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:1}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  return plan;
}

test('passed QA never auto-releases an unscheduled event; event calendar and banners are required',t=>{
  const {state,fields}=gameFixture(t,3);
  const plan=eventReleaseAwaitingSetup(state);
  assert.equal(releaseReadiness(state,plan).qaPassed,true);
  assert.equal(releaseReadiness(state,plan).eventsReady,false);
  assert.equal(releaseReadiness(state,plan).eventSchedule.count,1);
  assert.equal(releaseReadiness(state,plan).eventSchedule.scheduled,0);
  assert.equal(pendingDecision(state)?.area,'releases','explicit banner decision is first');
  assert.deepEqual(processScheduledReleases(state),[],'scheduler must not bypass banner choice');
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  assert.equal(pendingDecision(state)?.area,'events','unscheduled packaged event pauses time');
  assert.equal(updateProgress(state,plan),'Schedule events');
  state.ui.tab='live'; state.ui.liveTab='releases';
  hud();
  assert.ok(fields.get('#hint').innerHTML.includes("selectLiveTab('events')"));
  assert.ok(pendingDecision(state).message.includes('a date. Schedule from week '+plan.targetWeek+' in Events.'));
  assert.ok(liveAttentionTabs(state).events.some(message=>/schedule/.test(message)));
  assert.match(releasePlannerScreen(),/data-release-event-setup="1"/);
  assert.match(releasePlannerScreen(),/0 \/ 1 scheduled/);
  assert.equal(setSpeed(1),false,'clock remains stopped until the event is scheduled');
  assert.deepEqual(processScheduledReleases(state),[],'QA and banners cannot waive event dates');
  assert.equal(load(JSON.stringify(state)),true,'paused post-QA setup survives save/load');
  const restored=runtime.S, restoredPlan=restored.releasePlans[0];
  assert.equal(pendingDecision(restored)?.area,'events');
  assert.equal(setEventWeek(restored,61,restoredPlan.targetWeek).ok,true);
  assert.equal(releaseReadiness(restored,restoredPlan).eventsReady,true);
  assert.equal(pendingDecision(restored),null);
  assert.equal(processScheduledReleases(restored).length,1,'scheduled version ships exactly once');
  assert.equal(restoredPlan.status,'published');
  assert.deepEqual(processScheduledReleases(restored),[]);
});

test('a delayed version also waits after QA and publishes on the extended date after banner and event setup',t=>{
  const {state}=gameFixture(t,3),plan=eventReleaseAwaitingSetup(state,{delayed:true});
  const delayedWeek=plan.targetWeek;
  assert.ok(Math.floor(state.d/7)+1<delayedWeek,'extension still has time remaining');
  assert.equal(plan.delayCount,1);
  assert.equal(releaseReadiness(state,plan).qaPassed,true);
  assert.equal(pendingDecision(state)?.area,'releases','delay does not auto-pick No banners');
  assert.equal(plan.bannerChoice,null);
  assert.deepEqual(processScheduledReleases(state),[]);
  assert.equal(plan.bannerChoice,null,'scheduler never silently changes banner decision');
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  assert.equal(pendingDecision(state)?.area,'events','delay does not waive event planning');
  assert.equal(processScheduledReleases(state).length,0);
  assert.equal(setEventWeek(state,61,delayedWeek).ok,true);
  assert.equal(pendingDecision(state),null);
  assert.deepEqual(processScheduledReleases(state),[],'finished QA respects the extended date');
  state.d=(delayedWeek-1)*7;
  const published=processScheduledReleases(state);
  assert.equal(published.length,1,'publish when the extended date arrives');
  assert.equal(plan.publishedWeek,delayedWeek);
});
