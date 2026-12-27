import { setSpeed, tick } from '../src/simulation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { launchGame } from '../src/development.js';
import { saveBanner, removeBanner, launchStandardBannerStatus,
  launchStandardBannerNeedsAttention, launchStandardBannerSummary } from '../src/banners.js';
import { pendingDesignTabs } from '../src/navigation.js';
import { readinessSnapshot } from '../src/readiness-dashboard.js';
import { developmentScreen, R } from '../src/ui.js';
import { bannerScheduleContent } from '../src/banner-ui.js';

const heroes = () => Array.from({ length: 8 }, (_, index) => ({
  id: index + 1, t: index < 3 ? '5c' : '4c', r: index < 3 ? 5 : 4,
  n: 'Launch hero ' + index, done: 1, pw: 70, bannerTier: index===2 ? 'limited' : 'standard'
}));
const standard = (state, week = state.lw) => saveBanner(state, {
  name: 'Permanent starting pool', kind: 'standard', pool: [1, 2], s: week, w: null
});
const tile = state => readinessSnapshot(state).tiles.find(entry => entry.id === 'banners');

test('only a valid Standard banner scheduled for launch with completed pool members satisfies launch gate', t => {
  const { state } = gameFixture(t, 2);
  state.lw = 12; state.items = heroes();
  assert.equal(launchStandardBannerStatus(state).ready, false);
  assert.equal(launchStandardBannerNeedsAttention(state), true);
  const limited = saveBanner(state, { name: 'Limited hero', kind: 'limited', pool: [3,4,5,6], s: 12, w: 3 });
  assert.equal(limited.ok, true, limited.error);
  assert.equal(launchStandardBannerStatus(state).ready, false, 'a Limited banner is optional, not a substitute');
  const later = standard(state, 13);
  assert.equal(later.ok, true, later.error);
  assert.equal(launchStandardBannerStatus(state).ready, false, 'a Standard that starts after launch does not count');
  later.banner.s = 12;
  assert.equal(launchStandardBannerStatus(state).ready, true);
  assert.match(launchStandardBannerSummary(launchStandardBannerStatus(state)),
    /Standard banner 1\/1 · Launch week 12 · Limited optional/);
  state.items[0].done = 0;
  assert.equal(launchStandardBannerStatus(state).ready, false, 'unfinished pool members invalidate the lineup');
  state.items[0].done = 1;
  state.items[1].releasePending = true;
  assert.equal(launchStandardBannerStatus(state).ready, false, 'unreleased members cannot appear in launch pool');
  state.items[1].releasePending = false;
  assert.equal(launchStandardBannerStatus(state).ready, true);
  const deleted = removeBanner(state, later.banner.id);
  assert.equal(deleted.ok, true);
  assert.equal(launchStandardBannerNeedsAttention(state), true, 'removing the last Standard restores the warning');
  state.ph = 3;
  assert.equal(launchStandardBannerNeedsAttention(state), false, 'original launch minimum does not reappear live');
  state.ph = 1;
  assert.equal(launchStandardBannerNeedsAttention(state), false, 'pre-production banners are not yet required');
});

test('Banners circle and subtab both show red ! in post-production until Standard pool is planned', t => {
  const { state, fields } = gameFixture(t, 2);
  state.lw = 12; state.items = heroes();
  state.ui.devTab = 'overview';
  const first = tile(state);
  assert.equal(first.required, true);
  assert.equal(first.percent, 0);
  assert.equal(first.alert, true);
  assert.equal(first.pending, 0, 'launch shortage is not a design approval');
  assert.match(first.status, /Standard banner 0\/1/);
  assert.equal(pendingDesignTabs(state).banners, undefined);
  R();
  assert.match(fields.get('#main').innerHTML, /data-readiness-tab="banners"/);
  assert.match(fields.get('#main').innerHTML,
    /aria-label="Banners, 0% complete\. Standard launch banner required/);
  assert.match(fields.get('#main').innerHTML,
    /Banners<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  assert.match(fields.get('#nav').innerHTML, /Standard launch banner required/);
  assert.match(developmentScreen(), /data-readiness-tab="banners"[^>]*Required area/);
  assert.match(developmentScreen(), /Standard launch banner/);
  state.ui.devTab = 'banners';
  assert.match(bannerScheduleContent(), /Required before launch/);
  assert.match(bannerScheduleContent(), /Create Standard banner/);
  const created = standard(state);
  assert.equal(created.ok, true, created.error);
  assert.equal(tile(state).percent, 100);
  assert.equal(tile(state).alert, false);
  assert.equal(tile(state).required, true);
  state.ui.devTab = 'overview';
  R();
  const circle = fields.get('#main').innerHTML.match(/<button[^>]*data-readiness-tab="banners"[\s\S]*?<\/button>/)?.[0];
  assert.ok(circle);
  assert.match(circle, /data-completion="100"/);
  assert.doesNotMatch(circle, /readiness-circle-alert/);
  assert.doesNotMatch(fields.get('#nav').innerHTML, /Standard launch banner required/);
  assert.match(developmentScreen(), /Standard banner 1\/1/);
  state.ui.devTab = 'banners';
  assert.match(bannerScheduleContent(), /Launch requirement met/);
  assert.doesNotMatch(bannerScheduleContent(), /Banners are optional: your game can launch with an empty lineup/);
  state.ph = 3;
  assert.equal(tile(state).required, false, 'post-launch banners remain optional for live updates');
});

test('initial launch rejects no banners and Limited-only banners even with roster, marketing and QA', t => {
  const { state } = gameFixture(t, 2);
  state.lw = Math.floor(state.d / 7) + 1;
  state.qa = 1; state.mk = 0; state.items = heroes();
  const before = structuredClone(state);
  assert.equal(launchGame(), false);
  assert.deepEqual(state, before, 'failed launch has no financial or release side effects');
  const limited = saveBanner(state, { name: 'Limited debut', kind: 'limited', pool: [3,4,5,6], s: state.lw, w: 3 });
  assert.equal(limited.ok, true, limited.error);
  assert.equal(launchGame(), false, 'a Limited-only lineup does not pass the gate');
  const scheduled = standard(state);
  assert.equal(scheduled.ok, true, scheduled.error);
  assert.equal(launchGame(), true, 'a Standard plus an optional Limited is allowed');
  assert.equal(runtime.S.ph, 3);
});

test('1.0.0 launch displays the same release results box with real launch stats and first reviews', t => {
  const { state, fields } = gameFixture(t, 2);
  state.g.n = 'The <First> Game';
  state.items = heroes();
  state.qa = 1;
  state.mk = 0;
  state.lw = Math.floor(state.d / 7) + 1;
  const permanent = standard(state);
  const limited = saveBanner(state, { name: 'Opening limited', kind: 'limited',
    pool: [3,4,5,6], s: state.lw, w: 3 });
  assert.equal(permanent.ok, true, permanent.error);
  assert.equal(limited.ok, true, limited.error);

  assert.equal(launchGame(), true);
  assert.equal(state.ph, 3);
  assert.equal(runtime.speed, 0, 'launch pauses time while the results are open');
  assert.equal(runtime.modalOpen, true);
  assert.equal(state.releases.length, 1);
  assert.equal(state.releases[0].type, 'launch');
  assert.equal(state.releases[0].version, '1.0.0');
  assert.equal(state.reviews.filter(review => review.version === '1.0.0').length, 3);
  const html = fields.get('#md').innerHTML;
  assert.match(html, /release-result-dialog/);
  assert.match(html, /LAUNCH DAY/);
  assert.match(html, /v1\.0\.0 · ⭐ The &lt;First&gt; Game/);
  assert.match(html, /Game quality/);
  assert.match(html, /3\.0\/5/);
  assert.match(html, /Launch satisfaction/);
  assert.match(html, /Starting players/);
  assert.match(html, /Starting roster<\/small><strong>8/);
  assert.match(html, /Launch banners<\/small><strong>2/);
  assert.match(html, /Marketing<\/small><strong>Organic launch/);
  assert.match(html, /Launch QA<\/small><strong>Passed/);
  assert.match(html, /Research earned/);
  assert.match(html, /First player reviews/);
  assert.doesNotMatch(html, /Satisfaction change|Bugs fixed|Polish<\/small>/,
    'launch results do not invent post-release metrics');
  assert.equal(launchGame(), false, 'opening the results never repeats the launch');
  assert.equal(state.releases.length, 1);
});

test('post-production clock needs a Standard booked for launch week, including before QA and after removal',t=>{
  const {state}=gameFixture(t,2);
  state.items=heroes();
  state.lw=14;
  state.jobs={};
  state.qa=0;
  state.mk=0;
  const day=state.d;
  assert.equal(setSpeed(1),false);
  const later=standard(state,15);
  assert.ok(later.ok);
  assert.equal(setSpeed(2),false);
  later.banner.s=14;
  assert.equal(setSpeed(2),true);
  assert.ok(removeBanner(state,later.banner.id).ok);
  tick();
  assert.equal(runtime.speed,0);
  assert.equal(state.d,day);
  state.qa=1;
  assert.equal(setSpeed(1),false);
  assert.ok(standard(state).ok);
  assert.equal(setSpeed(1),true);
});
