import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { rerunRequestCandidates, rerunDemandSignals } from '../src/banner-demand.js';
import { rerunForecast, rerunSalesPercent } from '../src/banner-reruns.js';
import { validSocialState, advanceSocialActivity } from '../src/social-model.js';
import { bannerRerunContent } from '../src/banner-ui.js';
import { liveScreen } from '../src/live-ui.js';
import { runPlayerEconomyDay } from '../src/player-economy.js';
import { load } from '../src/storage.js';

function featuredHistory(state) {
  state.d = 73; // Year 1, Week 11; daily organic request cadence.
  state.items = [
    { id: 7, n: 'Starling <Dawn>', t: '5c', r: 5, done: 1, pw: 75, e: '✦' },
    { id: 8, n: 'Nova Saber', t: '5w', r: 5, done: 1, pw: 80, e: '⚔️' }
  ];
  state.bans = [
    { id: 1, kind: 'limited', item: 7, pool: [7], name: 'Starling debut', s: 1, w: 3, rate: .8, startedDay: 0 },
    { id: 2, kind: 'weapon', item: 8, pool: [8], name: 'Nova weapon', s: 2, w: 3, rate: .8, startedDay: 7 }
  ];
  state.bid = 2;
  return state;
}

test('player requests for finished limited and weapon banners appear organically and persist', t => {
  const { state } = gameFixture(t, 3);
  featuredHistory(state);
  const eligible = rerunRequestCandidates(state);
  assert.equal(eligible.length, 2);
  const before = state.posts.length;
  const created = advanceSocialActivity(state);
  const request = created.find(post => post.rerunItemId);
  assert.ok(request, 'player asks for an actual prior featured item');
  assert.ok(['limited', 'weapon'].includes(request.rerunKind));
  assert.match(request.t, /rerun|back on a banner|another chance/i);
  assert.equal(request.sys, 0);
  assert.equal(state.posts.length > before, true);
  assert.equal(validSocialState(state), true);
  assert.equal(advanceSocialActivity(state).length, 0, 'no duplicate posts when day is reprocessed');
  const wanted = rerunDemandSignals(state);
  assert.equal(wanted.length, 1);
  assert.equal(wanted[0].requests, 1);
  assert.ok(wanted[0].engagement >= 0);
  assert.equal(wanted[0].itemId, request.rerunItemId);
  const snapshot = JSON.stringify(state);
  assert.match(bannerRerunContent(), /Players want these reruns/);
  assert.match(bannerRerunContent(), /Consider rerun/);
  assert.match(bannerRerunContent(), /data-banner-rerun-requests="true"/);
  assert.match(liveScreen(), /banner-demand-nav/, 'Banners tab displays a non-blocking request signal');
  assert.equal(JSON.stringify(state), snapshot, 'rendering never generates or edits feedback');
  assert.equal(load(JSON.stringify(state)), true, 'requests and banner history survive a saved game');
  assert.equal(rerunDemandSignals(runtime.S)[0].itemId, wanted[0].itemId);
});

test('rerun requests are advisory, disappear when planned or stale, and never invent unsupported items', t => {
  const { state } = gameFixture(t, 3);
  featuredHistory(state);
  assert.equal(rerunDemandSignals(state).length, 0, 'no requests before player comments exist');
  state.posts.unshift({ id: 501, socialVersion: 1, t: 'Please rerun Nova Saber!', s: 1,
    author: 'pulladdict', topic: 'banner', day: state.d, sys: 0, likes: 320, reposts: 45,
    replies: [], rerunItemId: 8, rerunKind: 'weapon' });
  assert.equal(rerunDemandSignals(state)[0].kind, 'weapon');
  assert.match(bannerRerunContent(), /rerun-weapon/);
  state.bans.push({ id: 3, kind: 'weapon', item: 8, pool: [8], s: 14, w: 3,
    rate: .8, rerun: true, rerunOf: 2, planningPlanId: 2 });
  assert.equal(rerunDemandSignals(state).length, 0, 'a scheduled rerun removes the outstanding request');
  state.bans.pop();
  state.d += 46;
  assert.equal(rerunDemandSignals(state).length, 0, 'old social demand expires');
  state.items = [];
  assert.equal(rerunRequestCandidates(state).length, 0, 'unreleased or missing roster cannot be requested');
});

test('rerun forecasts treat early and overdue reruns differently in paid banner attraction', t => {
  const { state } = gameFixture(t, 3);
  featuredHistory(state);
  const early = rerunForecast(state, { kind: 'limited', item: 7, s: 8, w: 3 });
  const balanced = rerunForecast(state, { kind: 'limited', item: 7, s: 19, w: 3 });
  const late = rerunForecast(state, { kind: 'limited', item: 7, s: 62, w: 3 });
  assert.equal(early.label, 'Too soon');
  assert.equal(balanced.label, 'Good timing');
  assert.equal(late.label, 'Very late');
  assert.ok(rerunSalesPercent(early) < 0);
  assert.ok(rerunSalesPercent(balanced) > 0);
  assert.ok(rerunSalesPercent(late) < 0);
  assert.ok(early.satisfaction < 0 && balanced.satisfaction > 0 && late.satisfaction < 0);
  const same = structuredClone(state);
  same.d = 91; // Week 14, rerun starts in Week 13.
  same.bans.push({ id: 3, kind: 'limited', item: 7, pool: [7], s: 13, w: 3, rate: .8, rerun: true, rerunOf: 1 });
  const unfeatured = structuredClone(same);
  unfeatured.bans.splice(0, 1);
  const actual = runPlayerEconomyDay(same).banners.find(row => row.id === 3);
  assert.ok(actual?.rerunMultiplier > 1, 'banner timing informs the real purchase simulator');
  const firstRun = runPlayerEconomyDay(unfeatured).banners.find(row => row.id === 3);
  assert.ok(firstRun?.attraction < actual.attraction,
    'the timing modifier is applied to player banner attraction');
});
