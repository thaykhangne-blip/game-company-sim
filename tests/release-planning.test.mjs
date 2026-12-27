import { unpackagedReleaseContent } from '../src/production-phase.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C } from '../src/config.js';
import { createRosterJob } from '../src/roster-production.js';
import { releaseSatisfaction } from '../src/release-satisfaction.js';
import { stageCatalog } from '../src/design.js';
import { initialLaunchRelease } from '../src/releases.js';
import { initialFinance } from '../src/finance-model.js';
import { planWatchLivestream, advanceWatch } from '../src/watch-model.js';
import { livestreamQuote, hostReleaseLivestream, LIVESTREAM_COST } from '../src/release-livestream.js';
import { activeBanners, bannerPlanningStatus, removeBanner, bannerState } from '../src/banners.js';
import { createBannerDraft, scheduleBannerDraft, bannerDrafts } from '../src/banner-drafts.js';
import { bannerCalendarScreen, bannerScheduleContent } from '../src/banner-ui.js';
import { finishReleaseQATest } from '../src/quality.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { availableReleaseContent, previewReleaseVersion, releaseReadiness, saveReleasePlan, cancelReleasePlan, startReleaseQA,
  completeReleaseQA, completeReleaseContent, publishReleasePlan, setReleaseBannerChoice,
  setReleaseBannerLinked, setReleaseLivestream, migrateReleasePlanning,
  reconcileReleasePlanning, validReleasePlanningState } from '../src/release-planning.js';

function fixture() {
  const state = { ph: 3, d: 14, cash: 100000, g: { n: 'Release fixture' }, sat: 60, mau: 1000,
    jobs: {}, items: [], updates: [], bans: [], q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    designDelivered: {}, research: { points: 0, earned: 0, unlocked: {} }, releases: [], reviews: [],
    reviewKeys: {}, releaseVersion: 1 };
  migrateReleasePlanning(state);
  initialLaunchRelease(state);
  return state;
}

function addUpdate(state, id = 1, type = 'patch', finished = true) {
  state.updates.push({ id, type, name: type + ' ' + id, bonus: type === 'event' ? 5 : 3, done: false });
  const job = { need: 10, prog: finished ? 10 : 2, roles: ['eng'], lb: type + ' ' + id,
    designGroup: 'update:' + type, releaseManaged: true };
  state.jobs['u:' + id] = job;
  return job;
}

function addImprovement(state, aspect = 'gameplay', id = 1) {
  const job = { need: 10, prog: 10, lb: aspect, roles: [], releaseManaged: true,
    releaseKey: 'improvement:' + aspect + ':' + id,
    stages: [{ name: 'Core mechanics', role: 'des', need: 10, approved: true }] };
  const catalog = stageCatalog('i:' + aspect, job, 0);
  job.stages[0].design = { catalogKey: aspect + ':0', optionId: catalog.options[0].id, priorityId: 'balanced' };
  state.jobs['i:' + aspect] = job;
  return job;
}

function addRoster(state, id = 1, type = '5c') {
  const item = { id, t: type, r: type[0] === '5' ? 5 : 4, n: 'Roster ' + id, e: '🌟', role: 'Damage',
    type: 'Sword', lore: 'A finished playable design.', need: 10, cost: 100, done: 0, appeal: 2 };
  state.items.push(item);
  const job = createRosterJob(item, 10);
  job.stages.forEach(stage => { stage.approved = true; });
  job.releaseManaged = true;
  state.jobs['r:' + id] = job;
  return { item, job };
}

function hold(state, key) {
  assert.equal(completeReleaseContent(state, key, state.jobs[key]), true, key + ' should be held');
}

const deferredSetup = new WeakMap();
function draft(state, keys, extra = {}) {
  const { targetWeek, bannerIds = [], livestream = false, ...packageDetails } = extra;
  const result = saveReleasePlan(state, { name: 'A measured update', notes: 'New content and fixes.',
    contentKeys: keys, ...packageDetails, targetWeek: null });
  assert.equal(result.ok, true, result.error);
  deferredSetup.set(result.plan, { targetWeek: targetWeek ?? Math.floor(state.d / 7) + 1,
    bannerIds, livestream });
  return result.plan;
}
function finishSetup(state, plan, overrides = {}) {
  const details = { ...deferredSetup.get(plan), ...overrides }, ids = details.bannerIds || [];
  const result = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: ids.length > 0,
    bannerIds: ids, livestream: details.livestream === true,
    targetWeek: details.targetWeek ?? Math.floor(state.d / 7) + 1 }, plan.id);
  assert.equal(result.ok, true, result.error);
  for (const update of (state.updates || []).filter(row =>
    row.type === 'event' && plan.contentKeys.includes('u:' + row.id)))
    assert.equal(setEventWeek(state, update.id, result.plan.targetWeek).ok, true);
  return result;
}
function passQA(state, plan) {
  const started = startReleaseQA(state, plan.id);
  assert.equal(started.ok, true, started.error);
  const job = state.jobs['releaseqa:' + plan.id];
  job.prog = job.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  assert.equal(completeReleaseQA(state, plan.id).ok, true);
  finishSetup(state, plan);
}

function ledger(state) {
  return structuredClone({ q: state.q, sat: state.sat, updateBoost: state.updateBoost,
    design: state.designDelivered, research: state.research, releases: state.releases, reviews: state.reviews, cash: state.cash });
}

test('managed roster, update and improvement production waits without applying live effects', () => {
  const state = fixture(), before = ledger(state), update = addUpdate(state), improvement = addImprovement(state);
  const { item, job } = addRoster(state);
  hold(state, 'u:1'); hold(state, 'i:gameplay'); hold(state, 'r:1');
  assert.deepEqual(ledger(state), before);
  assert.equal(item.done, 1);
  assert.equal(item.releasePending, true);
  assert.ok(item.quality);
  assert.ok(item.production.stages.length);
  assert.equal(state.jobs['r:1'], undefined);
  assert.equal(update.releaseReady, true);
  assert.equal(improvement.releaseReady, true);
  assert.equal(state.updates[0].done, false);
  assert.equal(state.updates[0].ready, true);
  assert.deepEqual(availableReleaseContent(state).map(item => [item.key, item.ready]).sort(),
    [['improvement:gameplay:1', true], ['r:1', true], ['u:1', true]]);
  const serialized = JSON.stringify(state);
  assert.equal(completeReleaseContent(state, 'r:1', job), true);
  assert.equal(completeReleaseContent(state, 'u:1', update), true);
  assert.equal(JSON.stringify(state), serialized, 'repeated completion does not recalculate quality or award rewards');
});

test('legacy jobs and launch production are never captured by migration or the live planner', () => {
  const state = fixture(), legacy = addUpdate(state);
  delete legacy.releaseManaged;
  const before = JSON.stringify(state);
  assert.equal(completeReleaseContent(state, 'u:1', legacy), false);
  assert.deepEqual(availableReleaseContent(state), []);
  migrateReleasePlanning(state); migrateReleasePlanning(state);
  assert.equal(JSON.stringify(state), before);
  legacy.releaseManaged = true; state.ph = 2;
  const prelaunch = JSON.stringify(state);
  assert.equal(completeReleaseContent(state, 'u:1', legacy), false);
  assert.equal(saveReleasePlan(state, { name: 'Early', contentKeys: ['u:1'] }).ok, false);
  assert.equal(JSON.stringify(state), prelaunch);
});

test('unfinished scopes can be reserved, but duplicate reservations and malformed drafts are atomic failures', () => {
  const state = fixture(); addUpdate(state, 1, 'event', false); addUpdate(state, 2, 'patch', false);
  const plan = draft(state, ['u:1'], { targetWeek: null });
  const readiness = releaseReadiness(state, plan);
  assert.equal(readiness.remaining, 8);
  assert.deepEqual(readiness.unfinished, ['u:1']);
  assert.equal(readiness.contentReady, false);
  const before = JSON.stringify(state);
  const bad = [
    { name: 'Duplicate reservation', contentKeys: ['u:1'] },
    { name: 'Duplicates', contentKeys: ['u:2', 'u:2'] },
    { name: 'Missing', contentKeys: ['u:999'] },
    { name: 'Wrong week', contentKeys: ['u:2'], targetWeek: '4' },
    { name: 'Past', contentKeys: ['u:2'], targetWeek: 1 },
    { name: new String('wrapped'), contentKeys: ['u:2'] },
    { name: 'Wrong notes', contentKeys: ['u:2'], notes: {} },
    { name: 'Unknown banner', contentKeys: ['u:2'], bannerIds: [19] },
    { name: 'No content', contentKeys: [] }
  ];
  for (const input of bad) {
    assert.equal(saveReleasePlan(state, input).ok, false);
    assert.equal(JSON.stringify(state), before);
  }
  assert.equal(startReleaseQA(state, plan.id).ok, false);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), before);
});

test('release QA is finite engineer work and freezes production while testing and after passing', () => {
  const state = fixture(); addUpdate(state); addUpdate(state, 2); hold(state, 'u:1'); hold(state, 'u:2');
  const plan = draft(state, ['u:1']);
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const qa = state.jobs['releaseqa:' + plan.id];
  assert.equal(qa.need, 10); assert.deepEqual(qa.roles, ['eng']);
  qa.prog = 5;
  const before = JSON.stringify(state);
  assert.match(saveReleasePlan(state,{...plan,contentKeys:['u:2']},plan.id).error,/locked/);
  assert.match(saveReleasePlan(state,{name:'Bypass',contentKeys:['u:2']}).error,/locked/);
  assert.equal(completeReleaseQA(state, plan.id).ok, false);
  assert.equal(startReleaseQA(state, plan.id).ok, false);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), before);
  qa.prog = qa.need;
  assert.equal(completeReleaseQA(state, plan.id).ok, false, 'work alone cannot bypass the saved testing gate');
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  assert.equal(completeReleaseQA(state, plan.id).ok, true);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  const passed = JSON.stringify(state);
  assert.equal(completeReleaseQA(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), passed);
  const edited = saveReleasePlan(state, { ...plan, name: 'Renamed', targetWeek: 5 }, plan.id);
  assert.equal(edited.plan, plan, 'editor keeps object identity');
  assert.equal(releaseReadiness(state, plan).qaPassed, true, 'metadata and date edits preserve QA');
  const scheduled = JSON.stringify(state);
  assert.match(saveReleasePlan(state,{...plan,contentKeys:['u:1','u:2']},plan.id).error,/locked/);
  assert.equal(JSON.stringify(state),scheduled);
  assert.equal(releaseReadiness(state,plan).qaPassed,true);
});

test('unpackaged commissions must be resolved before QA and legacy post-QA saves stay schedulable',()=>{
  const state=fixture();
  addUpdate(state);addUpdate(state,2);
  hold(state,'u:1');hold(state,'u:2');
  const plan=draft(state,['u:1']);
  state.updates[1].commissionPlanId=plan.id;
  assert.match(startReleaseQA(state,plan.id).error,/Edit package/);
  assert.equal(plan.status,'draft');
  delete state.updates[1].commissionPlanId;
  passQA(state,plan);
  state.updates[1].commissionPlanId=plan.id;
  assert.equal(unpackagedReleaseContent(state,plan).length,0);
  assert.equal(publishReleasePlan(state,plan.id).ok,true);
  assert.equal(state.updates[1].done,false);
});

test('a mixed publication applies content once, earns one summed reward and creates one game version', () => {
  const state = fixture(); addUpdate(state, 1, 'event'); addImprovement(state); const { item } = addRoster(state);
  hold(state, 'u:1'); hold(state, 'i:gameplay'); hold(state, 'r:1');
  const plan = draft(state, ['u:1', 'improvement:gameplay:1', 'r:1'], { notes: 'A'.repeat(1200) });
  const before = ledger(state); passQA(state, plan);
  assert.deepEqual(ledger(state), before, 'QA consumes work without releasing content');
  const published = publishReleasePlan(state, plan.id);
  assert.equal(published.ok, true, published.error);
  assert.equal(published.release.version, '1.1.0');
  assert.equal(published.release.researchPoints, 18 + 10 + 12);
  assert.equal(state.research.points, 80); assert.equal(state.releases.length, 2); assert.equal(state.reviews.length, 6);
  assert.deepEqual(published.release.contentKeys, plan.contentKeys);
  assert.equal(published.release.notes.join(''), plan.notes, 'long release notes are retained in the version history');
  assert.equal(state.q.gameplay, 4);
  assert.ok(state.sat > 60 && state.sat < 70, 'publication awards a bounded satisfaction gain');
  assert.equal(published.release.satisfactionGain, Number((state.sat - 60).toFixed(2)));
  assert.deepEqual(published.release.satisfactionFactors, plan.satisfactionFactors);
  assert.ok(state.designDelivered['gameplay:0']);
  assert.equal(item.releasePending, false); assert.equal(item.releasedWeek, 3);
  assert.equal(state.updates[0].done, true); assert.equal(state.updates[0].releasePending, false);
  assert.deepEqual(state.jobs, {}); assert.deepEqual(availableReleaseContent(state), []);
  assert.equal(validReleasePlanningState(state), true);
  const saved = JSON.stringify(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(saveReleasePlan(state, { ...plan, name: 'Rewrite history' }, plan.id).ok, false);
  assert.equal(cancelReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), saved);
  const restored = JSON.parse(saved); migrateReleasePlanning(restored);
  assert.equal(publishReleasePlan(restored, plan.id).ok, false);
  assert.equal(JSON.stringify(restored), saved);
});

test('manual publication waits for target week and late delivery shifts linked banners with offsets', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1');
  state.items = [{ id: 1, t: '5c', n: 'Released hero', done: 1 }, { id: 2, t: '5w', n: 'Released weapon', done: 1 }];
  state.bans = [{ id: 1, kind: 'limited', name: 'Hero', pool: [1], item: 1, s: 5, w: 2, rate: .8 },
    { id: 2, kind: 'weapon', name: 'Weapon', pool: [2], item: 2, s: 7, w: 3, rate: .8 }];
  const plan = draft(state, ['u:1'], { targetWeek: 8, bannerIds: [1, 2] });
  assert.deepEqual(state.bans.map(banner => [banner.s, banner.w]), [[5, 2], [7, 3]], 'QA runs before the banner lineup is attached');
  passQA(state, plan);
  assert.deepEqual(state.bans.map(banner => [banner.s, banner.w]), [[8, 2], [10, 3]]);
  const before = JSON.stringify(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), before);
  state.d = 70;
  assert.equal(activeBanners(state).length, 0, 'missed release week cannot start an unpublished banner');
  assert.equal(plan.status, 'ready', 'publication is explicit, even after the date');
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.deepEqual(state.bans.map(banner => [banner.s, banner.w]), [[11, 2], [13, 3]]);
  assert.equal(activeBanners(state).length, 1);
});

test('banner edits after QA preserve content QA but block invalid lineups, and pending heroes must be in the release', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1');
  const { item } = addRoster(state); hold(state, 'r:1');
  state.items.push({ id: 2, t: '4c', n: 'Original hero', done: 1 });
  state.bans.push({ id: 1, kind: 'standard', name: 'Pool', pool: [item.id], item: item.id, s: 5, w: null, rate: .8 });
  const before = JSON.stringify(state);
  assert.equal(saveReleasePlan(state, { name: 'Missing hero', contentKeys: ['u:1'], bannerIds: [1] }).ok, false);
  assert.equal(JSON.stringify(state), before);
  const plan = draft(state, ['r:1', 'u:1'], { bannerIds: [1], targetWeek: 5 });
  passQA(state, plan);
  state.bans[0].pool.push(999);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  state.bans[0].pool.pop();
  state.bans[0].pool.push(2);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
});

test('cancelling keeps developed work and banners on hold, and a later plan can claim both', () => {
  const state = fixture(); const { item } = addRoster(state); hold(state, 'r:1');
  state.bans = [{ id: 1, kind: 'limited', name: 'New hero', pool: [item.id], item: item.id, s: 5, w: 2, rate: .8 }];
  const plan = draft(state, ['r:1'], { bannerIds: [1], targetWeek: 5 });
  passQA(state, plan);
  const before = ledger(state);
  assert.equal(cancelReleasePlan(state, plan.id).ok, true);
  assert.equal(state.jobs['releaseqa:' + plan.id], undefined);
  assert.equal(item.done, 1); assert.equal(item.releasePending, true);
  assert.deepEqual(ledger(state), before);
  assert.equal(availableReleaseContent(state)[0].reservedBy, null);
  assert.equal(state.bans[0].releasePlanId, plan.id);
  state.d = 70; assert.deepEqual(activeBanners(state), []);
  assert.equal(bannerPlanningStatus(state).editable, false, 'cancelled releases cannot unlock banner planning');
  const replacement = draft(state, ['r:1'], { bannerIds: [1], targetWeek: 12 });
  passQA(state, replacement);
  assert.equal(state.bans[0].releasePlanId, replacement.id);
  assert.equal(state.bans[0].s, 12);
  assert.equal(validReleasePlanningState(state), true);
});

test('framework reset invalidates missing selected sources but preserves historical publication', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1'); addRoster(state); hold(state, 'r:1');
  const plan = draft(state, ['r:1']); passQA(state, plan);
  state.items = []; delete state.releaseContent['r:1'];
  reconcileReleasePlanning(state);
  assert.equal(plan.qa.status, 'idle');
  assert.deepEqual(releaseReadiness(state, plan).missing, ['r:1']);
  const before = ledger(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false); assert.deepEqual(ledger(state), before);
  assert.equal(saveReleasePlan(state, { ...plan, contentKeys: ['u:1'] }, plan.id).ok, true);
  passQA(state, plan); assert.equal(publishReleasePlan(state, plan.id).ok, true);
  state.updates = []; state.releaseContent = {};
  assert.equal(validReleasePlanningState(state), true, 'archived plans do not require live source rows');
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
});

test('missing sources or banner scheduling conflicts fail before any partial delivery', () => {
  const state = fixture(); addUpdate(state); addImprovement(state); hold(state, 'u:1'); hold(state, 'i:gameplay');
  const plan = draft(state, ['u:1', 'improvement:gameplay:1']); passQA(state, plan);
  delete state.jobs['i:gameplay'];
  const before = JSON.stringify(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), before);
  assert.equal(state.updates[0].done, false);

  const other = fixture(); addUpdate(other); hold(other, 'u:1');
  other.items = [{ id: 1, t: '5c', n: 'Hero', done: 1 }];
  other.bans = [{ id: 1, kind: 'limited', pool: [1], item: 1, s: 5, w: 2, rate: .8 },
    { id: 2, kind: 'limited', pool: [1], item: 1, s: 10, w: 2, rate: .8 }];
  const linked = draft(other, ['u:1'], { bannerIds: [1], targetWeek: 5 }); passQA(other, linked);
  other.d = 63;
  const unchanged = JSON.stringify(other);
  assert.equal(publishReleasePlan(other, linked.id).ok, false);
  assert.equal(JSON.stringify(other), unchanged);
});

test('validation rejects corrupt planner data while old saves and historical missing references remain valid', () => {
  assert.equal(validReleasePlanningState({}), true);
  const state = fixture(); addUpdate(state); hold(state, 'u:1'); const plan = draft(state, ['u:1']); passQA(state, plan);
  assert.equal(validReleasePlanningState(state), true);
  const badStates = [
    { releasePlans: {} }, { releaseContent: [] }, { releasePlanId: '1' }, { releasePlanningVersion: 7 },
    { releasePlans: [null] }, { releasePlans: [plan, null] }, { releasePlans: [{ ...plan, contentKeys: ['u:1', 'u:1'] }] },
    { releasePlans: [{ ...plan, targetWeek: NaN }] }, { releasePlans: [{ ...plan, qa: { status: 'passed', need: 10 } }] },
    { releasePlans: [plan, { ...plan, id: 2 }] },
    { releaseContent: { 'u:1': { ...state.releaseContent['u:1'], job: { need: 10, prog: 1, releaseManaged: true } } } }
  ];
  for (const bad of badStates) assert.equal(validReleasePlanningState({ ...state, ...bad }), false);
  const before = JSON.stringify(state);
  availableReleaseContent(state); releaseReadiness(state, plan); validReleasePlanningState(state);
  assert.equal(JSON.stringify(state), before, 'render-time helpers are read-only');
});


test('release packages auto-number versions from selected content without reserving version IDs at draft time', () => {
  const state = fixture();
  addUpdate(state, 1, 'patch', true);
  addUpdate(state, 2, 'feature', false);
  assert.equal(previewReleaseVersion(state, []), '1.0.1');
  assert.equal(previewReleaseVersion(state, ['u:1']), '1.0.1');
  assert.equal(previewReleaseVersion(state, ['u:2']), '1.1.0');
  assert.equal(previewReleaseVersion(state, ['u:1','u:2']), '1.1.0');
  const before = JSON.stringify(state);
  const plan = draft(state, ['u:1','u:2'], { name: 'The chosen name' });
  assert.equal(plan.name, 'The chosen name');
  assert.equal(plan.version, undefined, 'only publication assigns an actual version');
  assert.equal(previewReleaseVersion(state, plan.contentKeys), '1.1.0');
  assert.equal(state.releases.length, 1);
  assert.equal(state.releases[0].version, '1.0.0');
});

test('optional livestream costs money at premiere and is not charged again when publishing', () => {
  const state = fixture();
  state.posts = [];
  state.socialPostId = 0;
  state.finance = initialFinance(state);
  const key = 'u:1';
  addUpdate(state, 1, 'patch', true);
  hold(state, key);
  const plan = draft(state, [key], { name: 'Crescent Festival', livestream: true,
    targetWeek: Math.floor(state.d / 7) + 1 });
  const original = structuredClone(state);
  assert.equal(plan.livestream, false, 'livestream is unavailable until QA passes');
  assert.ok(livestreamQuote(state, true).viewers >= 600);
  assert.equal(livestreamQuote(state, false).cost, 0);
  assert.deepEqual(state, original, 'drafting a livestream does not pay or create posts');
  passQA(state, plan);
  assert.equal(plan.livestream, true, 'post-QA setup enables the livestream');
  const cash = state.cash, beforePosts = state.posts.length;
  const scheduled=planWatchLivestream(state,plan.id,{title:plan.name,day:state.d,highlights:[]});
  assert.equal(scheduled.ok,true,scheduled.error);
  assert.deepEqual(advanceWatch(state),[scheduled.video]);
  const hosted=hostReleaseLivestream(state,{name:plan.name,version:'1.0.1'});
  assert.ok(hosted);
  plan.livestreamHosted=true;
  plan.livestreamViewers=hosted.viewers;
  assert.deepEqual(advanceWatch(state),[]);
  state.d += 7;
  const result = publishReleasePlan(state, plan.id);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.release.version, '1.0.1');
  assert.equal(result.release.name, 'Crescent Festival');
  assert.equal(plan.livestreamHosted, true);
  assert.equal(result.release.livestream, true);
  assert.ok(result.release.livestreamViewers > 0);
  assert.equal(state.cash, cash - LIVESTREAM_COST);
  assert.equal(state.posts.length, beforePosts + 2,
    'livestream publicity and official release announcement are distinct saved posts');
  assert.equal(state.posts.filter(post => post.autoKind === 'release').length, 1);
  const announcement = state.posts.find(post => post.autoKind === 'release');
  assert.match(announcement.t, /Crescent Festival/);
  assert.match(announcement.t, /1\.0\.1/);
  assert.equal(state.socialPublicity.hype, 14);
  assert.equal(state.finance.entries.filter(entry => entry.category === 'Live marketing').length, 1);
  assert.equal(state.finance.entries.find(entry => entry.category === 'Live marketing').amount, -LIVESTREAM_COST);
  assert.equal(publishReleasePlan(state, plan.id).ok, false, 'publishing again is rejected');
  assert.equal(state.cash, cash - LIVESTREAM_COST, 'no double spending');
  assert.equal(state.posts.length, beforePosts + 2, 'no duplicate livestream or release announcement posts');
  assert.equal(validReleasePlanningState(state), true);
});

test('unaffordable livestream blocks publication atomically and can be turned off without resetting QA', () => {
  const state = fixture();
  state.posts = [];
  state.socialPostId = 0;
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { livestream: true, targetWeek: Math.floor(state.d / 7) + 1 });
  passQA(state, plan);
  state.d += 7;
  state.cash = LIVESTREAM_COST - 1;
  const before = JSON.stringify(state);
  const blocked = publishReleasePlan(state, plan.id);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /funds|livestream/i);
  assert.equal(JSON.stringify(state), before, 'failed livestream cannot partially publish work, rewards, or versions');
  const changed = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: plan.contentKeys, bannerIds: [], targetWeek: plan.targetWeek,
    livestream: false }, plan.id);
  assert.equal(changed.ok, true, changed.error);
  assert.equal(releaseReadiness(state, plan).qaPassed, true, 'changing marketing preference keeps QA passed');
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.equal(state.posts.length, 1, 'publication posts the automatic release announcement without hosting a livestream');
  assert.equal(state.posts[0].autoKind, 'release');
  assert.equal(state.cash, LIVESTREAM_COST - 1);
});

test('livestream input validates booleans and historic release saves remain optional', () => {
  const state = fixture();
  addUpdate(state);
  assert.equal(saveReleasePlan(state, { name: 'Bad preference', notes: '',
    contentKeys: ['u:1'], targetWeek: 4, livestream: 'yes' }).ok, false);
  const older = draft(state, ['u:1']);
  assert.equal(older.livestream, false);
  delete older.livestream;
  assert.equal(validReleasePlanningState(state), true, 'old plans with no livestream field remain valid');
});

test('release setup cannot be forged before QA and a fresh plan requires an explicit banner decision', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: null });
  assert.equal(plan.bannerChoice, null);
  const before = JSON.stringify(state);
  const base = { name: plan.name, notes: plan.notes, contentKeys: plan.contentKeys };
  for (const options of [
    { targetWeek: 5 }, { bannerChoice: false }, { bannerChoice: true },
    { bannerIds: [1] }
  ]) {
    const result = saveReleasePlan(state, { ...base, ...options }, plan.id);
    assert.equal(result.ok, false, 'release options must not be configured before QA');
    assert.match(result.error, /QA/);
    assert.equal(JSON.stringify(state), before, 'a blocked decision must not change state');
  }
  const packageStream=saveReleasePlan(state,{...base,livestream:true},plan.id);
  assert.equal(packageStream.ok,true,'livestream may be chosen in Edit package before QA');
  assert.equal(plan.livestream,true);
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, false);
  assert.equal(setReleaseLivestream(state, plan.id, true).ok, false);
  assert.equal(setReleaseBannerLinked(state, plan.id, 1, true).ok, false);
});

test('post-QA Yes requires a real linked banner, while No skips banners without losing QA', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1');
  state.items.push({ id: 1, t: '5c', r: 5, done: 1, n: 'Featured hero' });
  state.bans.push({ id: 1, kind: 'limited', name: 'Featured lineup',
    pool: [1], item: 1, s: 5, w: 2, rate: .8 });
  const plan = draft(state, ['u:1'], { targetWeek: null });
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const job = state.jobs['releaseqa:' + plan.id]; job.prog = job.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  assert.equal(completeReleaseQA(state, plan.id).ok, true);
  const signature = plan.qa.signature;
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  assert.match(releaseReadiness(state, plan).reason, /Yes or No/);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  assert.match(releaseReadiness(state, plan).reason, /Banner setup required/);
  const schedule = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: plan.contentKeys, targetWeek: 5 }, plan.id);
  assert.equal(schedule.ok, true, schedule.error);
  assert.equal(releaseReadiness(state, plan).ready, false);
  assert.equal(setReleaseBannerLinked(state, plan.id, 100, true).ok, false);
  assert.equal(setReleaseBannerLinked(state, plan.id, 1, true).ok, true);
  assert.equal(state.bans[0].releasePlanId, plan.id);
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
  assert.equal(plan.qa.signature, signature);
  state.bans[0].pool.push(999);
  assert.equal(releaseReadiness(state, plan).qaPassed, true, 'invalid banner does not reset content QA');
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  state.bans[0].pool.pop();
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
  assert.equal(setReleaseBannerChoice(state, plan.id, false).ok, true);
  assert.deepEqual(plan.bannerIds, []);
  assert.equal(state.bans[0].releasePlanId, undefined);
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(setReleaseLivestream(state, plan.id, true).ok, true);
  assert.equal(setReleaseLivestream(state, plan.id, false).ok, true);
  state.d = 28;
  const published = publishReleasePlan(state, plan.id);
  assert.equal(published.ok, true, published.error);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
});

test('legacy banner-inclusive QA signatures migrate to content-only without losing passed QA', () => {
  const state = fixture(); addUpdate(state); hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: null });
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const job = state.jobs['releaseqa:' + plan.id]; job.prog = job.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  assert.equal(completeReleaseQA(state, plan.id).ok, true);
  const modern = plan.qa.signature;
  plan.qa.signature = JSON.stringify({ ...JSON.parse(modern), banners: [[1, 'limited', [9], 9, .8, 3]] });
  delete plan.bannerChoice;
  assert.equal(releaseReadiness(state, plan).qaPassed, true, 'matching legacy content remains valid');
  migrateReleasePlanning(state);
  assert.equal(plan.bannerChoice, false, 'old no-banner plans keep their original meaning');
  assert.equal(plan.qa.signature, modern);
  assert.equal(validReleasePlanningState(state), true);
  const tampered = JSON.parse(modern); tampered.content[0][2] = -1;
  plan.qa.signature = JSON.stringify({ ...tampered, banners: [] });
  assert.equal(releaseReadiness(state, plan).qaPassed, false, 'changing signed content still invalidates QA');
});


test('events belonging to a published release stay off the next version picker', () => {
  const state = fixture();
  addUpdate(state, 1, 'patch'); hold(state, 'u:1');
  const previous = draft(state, ['u:1']);
  passQA(state, previous);
  assert.equal(publishReleasePlan(state, previous.id).ok, true);
  addUpdate(state, 2, 'event');
  state.updates.find(update => update.id === 2).commissionPlanId = previous.id;
  state.updates.find(update => update.id === 2).eventStartWeek = 12;
  hold(state, 'u:2');
  addUpdate(state, 3, 'event'); hold(state, 'u:3');
  assert.deepEqual(availableReleaseContent(state).map(item => item.key), ['u:3']);
  const snapshot = JSON.stringify(state);
  assert.equal(saveReleasePlan(state, { name: 'Old event', contentKeys: ['u:2'] }).ok, false);
  assert.equal(JSON.stringify(state), snapshot);
  const next = draft(state, ['u:3']);
  assert.equal(releaseReadiness(state, next).contentReady, true);
});

test('update reception depends on aspects, content choices and publication quality', () => {
  const state = fixture();
  const job = addUpdate(state, 1, 'event');
  job.stages = [{ name: 'Event design', need: 10, role: 'des', approved: true,
    design: { catalogKey: 'update:event:0', optionId: 'exploration-trail', priorityId: 'player-care' } }];
  const entry = { type: 'event', updateId: 1, jobKey: 'u:1', job };
  const plan = { updateKind: 'major', qa: { status: 'passed' } };
  const excellent = releaseSatisfaction(state, plan, [entry]);
  job.stages[0].design = { catalogKey: 'update:event:0', optionId: 'task-sprint', priorityId: 'fast-delivery' };
  const rushed = releaseSatisfaction(state, plan, [entry]);
  assert.ok(excellent.potential > rushed.potential);
  const weakAspects = structuredClone(state);
  Object.keys(weakAspects.q).forEach(key => { weakAspects.q[key] = 1; });
  assert.ok(releaseSatisfaction(state, plan, [entry]).potential >
    releaseSatisfaction(weakAspects, plan, [entry]).potential);
  assert.ok(releaseSatisfaction(state, plan, [entry,
    { type: 'patch', jobKey: 'u:2', job: { stages: [] } }]).potential > rushed.potential);
  state.sat = 99.5;
  assert.equal(releaseSatisfaction(state, plan, [entry]).gain, .5);
  assert.equal(releaseSatisfaction(state, plan, []).gain, 0);
});


test('post-QA banner placement auto-links at the release week and unscheduling restores the queue', () => {
  const state = fixture();
  state.gacha = { rate: .8 };
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: 5 });
  passQA(state, plan);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  state.items.push({ id: 61, t: '5w', r: 5, done: 1, n: 'First Blade', weaponTier: 'limited' });
  const created = createBannerDraft(state, { kind: 'weapon', name: 'First Blade', pool: [61], w: 3 });
  assert.equal(created.ok, true, created.error);
  const funds = state.cash;
  const placed = scheduleBannerDraft(state, created.draft.id, 5, 0);
  assert.equal(placed.ok, true, placed.error);
  assert.equal(placed.banner.s, 5);
  assert.equal(placed.banner.releasePlanId, plan.id);
  assert.deepEqual(plan.bannerIds, [placed.banner.id]);
  assert.equal(bannerState(state, placed.banner), 'scheduled');
  assert.equal(bannerDrafts(state).length, 0);
  const removed = removeBanner(state, placed.banner.id);
  assert.equal(removed.ok, true, removed.error);
  assert.equal(state.cash, funds);
  assert.deepEqual(plan.bannerIds, []);
  assert.equal(plan.bannerOffsets[placed.banner.id], undefined);
  assert.equal(state.bans.length, 0);
  assert.deepEqual(bannerDrafts(state)[0].pool, [61]);
  assert.equal(bannerDrafts(state)[0].name, 'First Blade');
  const placedAgain = scheduleBannerDraft(state, bannerDrafts(state)[0].id, 6, 1);
  assert.equal(placedAgain.ok, true, placedAgain.error);
  assert.equal(placedAgain.banner.s, 6);
  assert.equal(placedAgain.banner.slot, 1);
  assert.deepEqual(plan.bannerIds, [placedAgain.banner.id]);
  assert.equal(releaseReadiness(state,plan).bannersReady,true);
});

test('first limited weapon banner can be placed beside an already linked limited character banner', () => {
  const state=fixture();
  state.gacha={rate:.8};
  addUpdate(state);
  hold(state,'u:1');
  const plan=draft(state,['u:1'],{targetWeek:5});
  passQA(state,plan);
  assert.equal(setReleaseBannerChoice(state,plan.id,true).ok,true);
  state.items.push(
    {id:71,t:'5c',r:5,done:1,n:'Hero',bannerTier:'limited'},
    {id:72,t:'5w',r:5,done:1,n:'Hero signature',weaponTier:'limited',signatureCharacterId:71},
    {id:73,t:'4c',r:4,done:1,n:'Support A'},
    {id:74,t:'4c',r:4,done:1,n:'Support B'},
    {id:75,t:'4c',r:4,done:1,n:'Support C'}
  );
  const character=createBannerDraft(state,{kind:'limited',name:'Character',pool:[71,73,74,75],w:3});
  assert.equal(character.ok,true,character.error);
  const charPlaced=scheduleBannerDraft(state,character.draft.id,5,0);
  assert.equal(charPlaced.ok,true,charPlaced.error);
  const weapon=createBannerDraft(state,{kind:'weapon',name:'Signature',pool:[72],w:3});
  assert.equal(weapon.ok,true,weapon.error);
  const before=state.cash;
  const placed=scheduleBannerDraft(state,weapon.draft.id,5,0);
  assert.equal(placed.ok,true,placed.error);
  assert.equal(state.cash,before-C.bannerCost);
  assert.deepEqual(plan.bannerIds,[charPlaced.banner.id,placed.banner.id]);
  assert.equal(placed.banner.kind,'weapon');
  assert.equal(placed.banner.releasePlanId,plan.id);
  assert.equal(releaseReadiness(state,plan).bannersReady,true);
});

test('first weapon banner uses free row when an earlier update still has a weapon banner running', () => {
  const state=fixture();
  state.gacha={rate:.8};
  addUpdate(state);
  hold(state,'u:1');
  const plan=draft(state,['u:1'],{targetWeek:5});
  passQA(state,plan);
  assert.equal(setReleaseBannerChoice(state,plan.id,true).ok,true);
  state.items.push(
    {id:71,t:'5c',r:5,done:1,n:'Hero',bannerTier:'limited'},
    {id:72,t:'5w',r:5,done:1,n:'Hero signature',weaponTier:'limited',signatureCharacterId:71},
    {id:73,t:'4c',r:4,done:1,n:'Support A'},
    {id:74,t:'4c',r:4,done:1,n:'Support B'},
    {id:75,t:'4c',r:4,done:1,n:'Support C'},
    {id:91,t:'5w',r:5,done:1,n:'Earlier weapon',weaponTier:'limited'}
  );
  // Its release is already published, but the weapon banner continues into
  // the current plan's release week. The current-update calendar must show it.
  state.releasePlans.push({id:91,status:'published'});
  state.bans.push({id:91,kind:'weapon',name:'Earlier blade',pool:[91],item:91,
    s:4,w:3,slot:0,rate:.8,releasePlanId:91});
  state.bid=91;
  const char=createBannerDraft(state,{kind:'limited',name:'Character',pool:[71,73,74,75],w:3});
  assert.equal(char.ok,true,char.error);
  const charPlaced=scheduleBannerDraft(state,char.draft.id,5,0);
  assert.equal(charPlaced.ok,true,charPlaced.error);
  const weapon=createBannerDraft(state,{kind:'weapon',name:'New signature',pool:[72],w:3});
  assert.equal(weapon.ok,true,weapon.error);
  const funds=state.cash;
  const placed=scheduleBannerDraft(state,weapon.draft.id,5,0);
  assert.equal(placed.ok,true,placed.error);
  assert.equal(placed.banner.slot,1,'the first weapon of this update uses the free second lane');
  assert.equal(placed.banner.releasePlanId,plan.id);
  assert.equal(state.cash,funds-C.bannerCost);
  assert.equal(releaseReadiness(state,plan).bannersReady,true);
  const html=bannerCalendarScreen(state,undefined,'version');
  assert.match(html,/Earlier update/);
  assert.match(html,/is-outside-version/);
  assert.deepEqual(plan.bannerIds,[charPlaced.banner.id,placed.banner.id]);
});

test('third simultaneous weapon still blocks an unrelated version without paying or losing its draft',()=>{
  const state=fixture();
  state.gacha={rate:.8};
  addUpdate(state);
  hold(state,'u:1');
  const plan=draft(state,['u:1'],{targetWeek:5});
  passQA(state,plan);
  assert.equal(setReleaseBannerChoice(state,plan.id,true).ok,true);
  state.releasePlans.push({id:91,status:'published'});
  state.items.push({id:91,t:'5w',r:5,done:1,n:'Old blade A',weaponTier:'limited'},
    {id:92,t:'5w',r:5,done:1,n:'Old blade B',weaponTier:'limited'},
    {id:93,t:'5w',r:5,done:1,n:'New blade',weaponTier:'limited'});
  state.bans.push({id:91,kind:'weapon',name:'Old A',pool:[91],item:91,
      s:4,w:3,slot:0,rate:.8,releasePlanId:91},
    {id:92,kind:'weapon',name:'Old B',pool:[92],item:92,
      s:4,w:3,slot:1,rate:.8,releasePlanId:91});
  state.bid=92;
  const draftCreated=createBannerDraft(state,{kind:'weapon',name:'New blade',pool:[93],w:3});
  assert.equal(draftCreated.ok,true,draftCreated.error);
  const before=structuredClone(state);
  const placed=scheduleBannerDraft(state,draftCreated.draft.id,5,0);
  assert.equal(placed.ok,false);
  assert.match(placed.error,/No free Weapon banner row/);
  assert.deepEqual(state,before,'a blocked slot cannot charge or consume the draft');
});

test('a failed release association never consumes a draft or charges the studio', () => {
  const state = fixture();
  state.gacha = { rate: .8 };
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: 5 });
  passQA(state,plan);
  assert.equal(setReleaseBannerChoice(state,plan.id,true).ok,true);
  state.items.push({ id: 62, t: '5w', r: 5, done: 1, n: 'Unpackaged Blade',
    weaponTier: 'limited', releasePending: true });
  const created = createBannerDraft(state, { kind: 'weapon', name: 'Unpackaged Blade', pool: [62], w: 3 });
  assert.equal(created.ok,true,created.error);
  const before = structuredClone(state);
  const placed = scheduleBannerDraft(state,created.draft.id,5);
  assert.equal(placed.ok,false);
  assert.match(placed.error,/unreleased roster member/i);
  assert.deepEqual(state,before);
});


test('an older removed banner cannot block placing a new Limited lineup in release Week 129', () => {
  const state = fixture();
  state.d = 123 * 7; // Current Week 124.
  state.gacha = { rate: .8 };
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: 129 });
  passQA(state, plan);
  assert.equal(plan.targetWeek, 129);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  const roster = [
    { id: 70, t: '5c', r: 5, done: 1, n: 'Limited Star', bannerTier: 'limited' },
    { id: 71, t: '4c', r: 4, done: 1, n: 'Four One' },
    { id: 72, t: '4c', r: 4, done: 1, n: 'Four Two' },
    { id: 73, t: '4c', r: 4, done: 1, n: 'Four Three' }
  ];
  state.items.push(...roster);
  const created = createBannerDraft(state, { kind: 'limited', name: 'Release-week heroes',
    pool: [70, 71, 72, 73], w: 12 });
  assert.equal(created.ok, true, created.error);
  // Reproduce the old Remove bug: calendar record deleted, planner IDs kept.
  plan.bannerIds = [800];
  plan.bannerOffsets = { 800: 0 };
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  const page = bannerCalendarScreen(state, undefined, 'version');
  assert.match(page, /banner-timeline-week is-release"><b>WEEK 129<\/b><small>Release week/);
  assert.match(page, /Release week: 129/);
  const funds = state.cash;
  const placed = scheduleBannerDraft(state, created.draft.id, 129, 0);
  assert.equal(placed.ok, true, placed.error);
  assert.equal(placed.banner.s, 129, 'calendar placement must keep the selected release week');
  assert.equal(placed.banner.releasePlanId, plan.id);
  assert.deepEqual(plan.bannerIds, [placed.banner.id], 'the missing old banner is pruned');
  assert.deepEqual(plan.bannerOffsets, { [placed.banner.id]: 0 });
  assert.equal(bannerDrafts(state).length, 0);
  assert.equal(state.cash, funds - 3000);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, true);
  assert.equal(validReleasePlanningState(state), true);
});

test('old missing banner links are migrated without resetting QA or banner choice', () => {
  const state = fixture();
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: 5 });
  passQA(state, plan);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  plan.bannerIds = [401, 402];
  plan.bannerOffsets = { 401: 0, 402: 3 };
  const oldQA = structuredClone(plan.qa);
  migrateReleasePlanning(state);
  assert.deepEqual(plan.bannerIds, []);
  assert.deepEqual(plan.bannerOffsets, {});
  assert.equal(plan.bannerChoice, true, 'a required banner selection must remain required');
  assert.deepEqual(plan.qa, oldQA);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(releaseReadiness(state, plan).bannersReady, false);
  migrateReleasePlanning(state);
  assert.deepEqual(plan.bannerIds, [], 'repair is idempotent');
});

test('calendar displays banner placement failures beside the active timeline', () => {
  const state = fixture();
  state.d = 123 * 7;
  addUpdate(state);
  hold(state, 'u:1');
  const plan = draft(state, ['u:1'], { targetWeek: 129 });
  passQA(state, plan);
  state.ui = { bannerError: 'Include the unreleased character <Alpha> in the release.' };
  const html = bannerScheduleContent(state);
  assert.match(html, /class="bad banner-calendar-feedback" role="alert"/);
  assert.match(html, /Include the unreleased character &lt;Alpha&gt; in the release/);
  assert.match(html, /banner-timeline-week is-release"><b>WEEK 129<\/b>/);
});
