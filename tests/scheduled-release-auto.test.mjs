import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { enableLegacyPostQABanners } from './helpers/planned-live-work.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { planWatchLivestream } from '../src/watch-model.js';
import { tick } from '../src/simulation.js';
import { LIVESTREAM_COST } from '../src/release-livestream.js';
import { saveReleasePlan, setReleaseBannerChoice, setReleaseLivestream,
  processScheduledReleases, publishReleasePlan, releaseReadiness,
  validReleasePlanningState } from '../src/release-planning.js';

const week = state => Math.floor(state.d / 7) + 1;
function prepared(t) {
  const { state } = gameFixture(t, 3);
  const plan = enableLegacyPostQABanners(state);
  assert.equal(setReleaseBannerChoice(state, plan.id, false).ok, true);
  return { state, plan };
}
function schedule(state, plan, target, autoPublish = true) {
  const result = saveReleasePlan(state, {
    name: plan.name, notes: plan.notes, contentKeys: [...plan.contentKeys],
    bannerChoice: false, bannerIds: [], targetWeek: target, autoPublish
  }, plan.id);
  assert.equal(result.ok, true, result.error);
  return result.plan;
}

test('an organic Watch premiere cannot leave publication waiting for a second hosting attempt',t=>{
  const {state,plan}=prepared(t);
  const target=week(state)+1,day=(target-1)*7;
  schedule(state,plan,target);
  assert.equal(setReleaseLivestream(state,plan.id,true).ok,true);
  const video=planWatchLivestream(state,plan.id,{title:'Community premiere',day,highlights:[]});
  assert.ok(video.ok,video.error);
  state.d=day-1;
  state.cash=LIVESTREAM_COST-1;
  state.finance.lastBalance=state.cash;
  const before=state.finance.id;
  tick();
  assert.equal(video.video.premiered,true);
  assert.ok(plan.livestreamViewers>0);
  assert.ok(!plan.livestreamHosted);
  assert.equal(plan.status,'published');
  assert.equal(state.releases.at(-1).livestreamViewers,plan.livestreamViewers);
  assert.deepEqual(processScheduledReleases(state),[]);
  assert.equal(state.finance.entries.filter(e=>e.id>before&&e.note.includes('Release livestream')).length,0);
});

test('scheduled future Live updates publish automatically on the target in-game week exactly once', t => {
  const { state, plan } = prepared(t);
  const target = week(state) + 2;
  schedule(state, plan, target);
  const before = { releases: state.releases.length, points: state.research.points,
    balance: state.cash, updateDone: state.updates.at(-1).done };
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(plan.autoPublish, true);
  assert.equal(releaseReadiness(state, plan).due, false);
  assert.deepEqual(processScheduledReleases(state), [], 'no early publication');
  assert.equal(state.releases.length, before.releases);
  assert.equal(state.updates.at(-1).done, before.updateDone);
  state.d = (target - 1) * 7;
  assert.equal(releaseReadiness(state, plan).due, true);
  const published = processScheduledReleases(state);
  assert.equal(published.length, 1);
  assert.equal(plan.status, 'published');
  assert.equal(plan.publishedWeek, target);
  assert.equal(state.releases.length, before.releases + 1);
  assert.ok(state.research.points > before.points);
  assert.equal(state.updates.at(-1).done, true);
  assert.equal(state.cash, before.balance, 'automatic publication cannot charge a new content-commission cost');
  assert.deepEqual(processScheduledReleases(state), [], 'no duplicate publication on subsequent days');
  assert.equal(state.releases.length, before.releases + 1);
  assert.equal(validReleasePlanningState(state), true);
});

test('actual game tick fires future release without a second UI click', t => {
  const { state, plan } = prepared(t);
  const target = week(state) + 1;
  schedule(state, plan, target);
  state.d = (target - 1) * 7 - 1;
  const count = state.releases.length;
  tick();
  assert.equal(plan.status, 'published', 'simulation clock invokes the release scheduler');
  assert.equal(state.releases.length, count + 1);
  assert.equal(plan.publishedDay, (target - 1) * 7);
  tick();
  assert.equal(state.releases.length, count + 1);
});

test('automatic releases require Watch and banner setup, and the scheduled premiere charges once', t => {
  const { state, plan } = prepared(t);
  const target = week(state) + 1, releaseDay=(target-1)*7;
  schedule(state, plan, target);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  assert.equal(setReleaseLivestream(state, plan.id, true).ok, true);
  state.d=releaseDay;
  assert.deepEqual(processScheduledReleases(state), []);
  assert.match(plan.autoPublishError,/Schedule the developer livestream/);
  const video=planWatchLivestream(state,plan.id,{title:'Developer program',day:releaseDay,highlights:[]});
  assert.equal(video.ok,true,video.error);
  assert.deepEqual(processScheduledReleases(state), []);
  assert.match(plan.autoPublishError,/Banner setup required/);
  assert.equal(state.releases.length,0);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  const funds=structuredClone(state);
  funds.cash=LIVESTREAM_COST-1;
  assert.deepEqual(processScheduledReleases(funds),[]);
  assert.match(funds.releasePlans[0].autoPublishError,/Not enough funds/);
  const before=state.finance.id;
  state.d=releaseDay-1;
  // The normal clock premieres the stream before publishing the release.
  tick();
  assert.equal(plan.status,'published');
  assert.equal(plan.livestreamHosted,true);
  assert.equal(video.video.premiered,true);
  const charges=()=>state.finance.entries.filter(e=>e.id>before&&e.category==='Live marketing'&&e.note.includes('Release livestream'));
  assert.equal(charges().length,1);
  assert.equal(charges()[0].amount,-LIVESTREAM_COST);
  assert.equal(plan.autoPublishError,undefined);
  assert.deepEqual(processScheduledReleases(state),[]);
  assert.equal(charges().length,1);
});

test('manual scheduling remains opt-in and legacy saved plans cannot auto-publish unexpectedly', t => {
  const { state, plan } = prepared(t);
  const target = week(state) + 1;
  schedule(state, plan, target, false);
  state.d = (target - 1) * 7;
  assert.deepEqual(processScheduledReleases(state), []);
  assert.equal(plan.status, 'ready');
  assert.equal(releaseReadiness(state, plan).ready, true);
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.equal(plan.status, 'published');
  const { state: secondState, plan: secondPlan } = { state, plan };
  assert.equal(secondState.releasePlans.at(-1), secondPlan);
  const old = structuredClone(state);
  delete old.releasePlans[0].autoPublish;
  assert.equal(validReleasePlanningState(old), true, 'old plans without auto flag still load');
});

test('automatic release intent and target week survive saving and reloading', t => {
  const { state, plan } = prepared(t);
  const target = week(state) + 3;
  schedule(state, plan, target);
  const snapshot = JSON.stringify(state);
  assert.equal(load(snapshot), true);
  const restored = runtime.S;
  const queued = restored.releasePlans.find(entry => entry.id === plan.id);
  assert.equal(queued.autoPublish, true);
  assert.equal(queued.targetWeek, target);
  assert.equal(queued.status, 'ready');
  assert.deepEqual(processScheduledReleases(restored), []);
  restored.d = (target - 1) * 7;
  assert.equal(processScheduledReleases(restored).length, 1);
  const total = restored.releases.length;
  assert.equal(validReleasePlanningState(restored), true, 'publication retains a valid planning ledger');
  assert.deepEqual(processScheduledReleases(restored), []);
  assert.equal(restored.releases.length, total);
});

test('save validation rejects non-boolean automatic publication without mutating a draft', t => {
  const { state, plan } = prepared(t);
  const before = structuredClone(state);
  const invalid = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], targetWeek: week(state) + 2, autoPublish: 'yes' }, plan.id);
  assert.equal(invalid.ok, false);
  assert.deepEqual(state, before);
  const malformed = structuredClone(state);
  malformed.releasePlans[0].autoPublish = 'yes';
  assert.equal(validReleasePlanningState(malformed), false);
});
