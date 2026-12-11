import { enablePostQABanners } from './helpers/planned-live-work.mjs';
import { cancelReleasePlan } from '../src/release-planning.js';
import { removeBannerDraft, bannerDrafts } from '../src/banner-drafts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/config.js';
import {
  BANNER_TYPES, bannerPlanningStatus, bannerState, bannerPool, activeBanners,
  saveBanner, removeBanner, migrateBannerState, rescheduleLaunchBanners
} from '../src/banners.js';

function fixture(overrides = {}) {
  return { ph: 2, d: 14, lw: 6, cash: 100000, gacha: { rate: .8 }, jobs: {}, bans: [], bid: 0,
    items: [
      { id: 1, t: '5c', r:5, n: 'Aster', done: 1, bannerTier:'limited' }, { id: 2, t: '4c', r:4, n: 'Mira', done: true },
      { id: 3, t: '5w', r: 5, n: 'Dawn Oath', done: 1, weaponTier:'limited' }, { id: 4, t: '4w', n: 'Mooncrest', done: 1 },
      { id: 5, t: '5c', r:5, n: 'Unfinished', done: 0 },
      {id:6,t:'4c',r:4,n:'Four 2',done:1},
      {id:7,t:'4c',r:4,n:'Four 3',done:1},
      {id:9,t:'5c',r:5,n:'Nova',done:1,bannerTier:'special'},
      {id:10,t:'5c',r:5,n:'Standard Hero',done:1,bannerTier:'standard'}
    ], ...overrides };
}
const plan = (kind = 'limited', overrides = {}) => ({ name: kind + ' plan', kind,
  pool: kind === 'weapon' ? [3] : kind === 'standard' || kind === 'beginner' ? [1, 2, 3] : [1,2,6,7],
  s: 6, w: kind === 'standard' ? null : 3, ...overrides });
const activeJob = { need: 20, prog: 2, roles: ['eng'] };

test('planning opens after a launch week is chosen and only during unfinished live content work', () => {
  for (const ph of [0, 1]) assert.equal(bannerPlanningStatus(fixture({ ph })).editable, false);
  const state = fixture({ lw: 0 });
  assert.equal(bannerPlanningStatus(state).editable, false);
  assert.match(bannerPlanningStatus(state).reason, /launch week/);
  state.lw = 6;
  assert.deepEqual(bannerPlanningStatus(state), { editable: true, minWeek: 6, reason: '' });
  state.ph = 3;
  assert.equal(bannerPlanningStatus(state).editable, false);
  for (const key of ['u:1', 'r:2', 'i:gameplay']) {
    state.jobs = { [key]: { ...activeJob } };
    assert.equal(bannerPlanningStatus(state).editable, false, 'new production is not enough to unlock banners');
  }
  state.jobs = {};
  const release = enablePostQABanners(state);
  assert.deepEqual(bannerPlanningStatus(state), { editable: true, minWeek: 3, reason: '' });
  assert.equal(cancelReleasePlan(state, release.id).ok, true);
  assert.equal(bannerPlanningStatus(state).editable, false);
});

test('each type saves its finished pool, compatible fields and configured rate for one charge', () => {
  const state = fixture();
  assert.deepEqual(BANNER_TYPES.map(type => type.id), ['standard', 'limited', 'weapon', 'beginner']);
  for (const type of BANNER_TYPES) {
    const result = saveBanner(state, plan(type.id, { rate: 99 }));
    assert.equal(result.ok, true, result.error);
    assert.equal(result.cost, C.bannerCost);
    assert.equal(result.banner.rate, state.gacha.rate, 'submitted rates cannot override the gacha system');
    assert.equal(result.banner.item, result.banner.pool[0]);
    assert.equal(result.banner.w, type.persistent ? null : 3);
    assert.deepEqual(bannerPool(state, result.banner).map(item => item.id), result.banner.pool);
  }
  assert.equal(state.cash, 100000 - C.bannerCost * 4);
  assert.equal(state.bid, 4);
  assert.equal(state.bans.length, 4, 'different types may share the same calendar weeks');
});

test('invalid names, categories, pool members, numeric inputs and insufficient funds are atomic', () => {
  const invalid = [
    null, [], plan('toString'), plan('constructor'), plan(new String('limited')),
    plan('limited', { name: '' }), plan('limited', { name: 'x'.repeat(61) }),
    plan('limited', { pool: [] }), plan('limited', { pool: [1, 1] }), plan('limited', { pool: [1, 2] }),
    plan('limited', { pool: [3] }), plan('weapon', { pool: [1] }), plan('beginner', { pool: [1, 5] }),
    plan('standard', { pool: [999] }), plan('limited', { pool: ['1'] }), plan('limited', { item: 2 }),
    plan('limited', { s: '6' }), plan('limited', { s: 5 }), plan('limited', { s: 6.5 }),
    plan('limited', { s: Infinity }), plan('limited', { w: 0 }), plan('limited', { w: 13 }),
    plan('limited', { w: '3' }), plan('limited', { w: 1.5 }), plan('standard', { w: 3 })
  ];
  for (const input of invalid) {
    const state = fixture(), before = structuredClone(state);
    assert.equal(saveBanner(state, input).ok, false);
    assert.deepEqual(state, before);
  }
  for (const overrides of [{ cash: C.bannerCost - 1 }, { gacha: { rate: 0 } }, { ph: 3 }]) {
    const state = fixture(overrides), before = structuredClone(state);
    assert.equal(saveBanner(state, plan()).ok, false);
    assert.deepEqual(state, before);
  }
});

test('same-type overlap is rejected while adjacent finite banners and different types are allowed', () => {
  const state = fixture();
  assert.equal(saveBanner(state, plan()).ok, true);
  const before = structuredClone(state);
  assert.equal(saveBanner(state, plan('limited', { s: 8, w: 2 })).ok, false);
  assert.deepEqual(state, before);
  assert.equal(saveBanner(state, plan('limited', { s: 9, w: 1, pool: [9,2,6,7] })).ok, true);
  assert.equal(saveBanner(state, plan('weapon', { s: 7, w: 12 })).ok, true);
  assert.equal(saveBanner(state, plan('standard')).ok, true);
  const persistent = structuredClone(state);
  assert.equal(saveBanner(state, plan('standard', { s: 100 })).ok, false);
  assert.deepEqual(state, persistent);
});

test('scheduled edits replace settings without another charge and still check conflicts', () => {
  const state = fixture();
  const first = saveBanner(state, plan()).banner;
  saveBanner(state, plan('limited', { s: 10, pool: [9,2,6,7] }));
  const cash = state.cash;
  const edited = saveBanner(state, plan('limited', { name: 'Aster "returns" <&>', s: 7, w: 3, pool: [9,2,6,7] }), first.id);
  assert.equal(edited.ok, true);
  assert.equal(edited.cost, 0);
  assert.equal(edited.banner, first);
  assert.equal(first.name, 'Aster "returns" <&>');
  assert.equal(first.item, 9);
  assert.equal(state.cash, cash);
  const before = structuredClone(state);
  assert.equal(saveBanner(state, plan('limited', { s: 8, w: 3, pool:[9,2,6,7] }), first.id).ok, false);
  assert.deepEqual(state, before);
  assert.equal(saveBanner(state, plan(), String(first.id)).ok, false);
  assert.equal(saveBanner(state, plan(), 999).ok, false);
});

test('free edits remain available during a temporary deficit while new purchases stay blocked', () => {
  const state = fixture();
  const scheduled = saveBanner(state, plan()).banner;
  const standard = saveBanner(state, plan('standard')).banner;
  state.cash = -5000;
  assert.equal(saveBanner(state, plan('limited', { name: 'Revised without spending', pool: [9,2,6,7] }), scheduled.id).ok, true);
  assert.equal(state.cash, -5000);
  Object.assign(state, { ph: 3, d: 35, jobs: { 'u:1': { ...activeJob } } });
  enablePostQABanners(state);
  assert.equal(saveBanner(state, { name: 'Free permanent pool edit', pool: [2, 4] }, standard.id).ok, true);
  assert.equal(state.cash, -5000);
  const before = structuredClone(state);
  assert.equal(saveBanner(state, plan('weapon')).ok, false);
  assert.deepEqual(state, before);
});

test('active standard edits preserve start and runtime state while finite releases stay locked', () => {
  const state = fixture();
  const standard = saveBanner(state, plan('standard')).banner;
  const limited = saveBanner(state, plan()).banner;
  Object.assign(state, { ph: 3, d: 42, jobs: { 'u:1': { ...activeJob } } });
  enablePostQABanners(state);
  Object.assign(standard, { startedDay: 35, hype: 61, releasedPool: [1, 2, 3] });
  state.gacha.rate = 1.2;
  const cash = state.cash;
  const edit = saveBanner(state, { kind: 'standard', name: 'Permanent pool refresh', pool: [2, 4] }, standard.id);
  assert.equal(edit.ok, true, edit.error);
  assert.equal(standard.s, 6);
  assert.equal(standard.w, null);
  assert.equal(standard.rate, .8);
  assert.equal(standard.startedDay, 35);
  assert.equal(standard.hype, 61);
  assert.deepEqual(standard.releasedPool, [1, 2, 3]);
  assert.deepEqual(standard.pool, [2, 4]);
  assert.equal(state.cash, cash);
  const before = structuredClone(state);
  assert.equal(saveBanner(state, plan('standard', { s: 10 }), standard.id).ok, false);
  assert.equal(saveBanner(state, plan(), limited.id).ok, false);
  assert.equal(removeBanner(state, standard.id).ok, false);
  assert.deepEqual(state, before);
  state.d = 63;
  assert.equal(bannerState(state, limited), 'ended');
  assert.equal(saveBanner(state, plan('limited', { s: 12 }), limited.id).ok, false);
});

test('the live planning window closes when content finishes and does not stop scheduled banners', () => {
  const state = fixture();
  const banner = saveBanner(state, plan('standard')).banner;
  Object.assign(state, { ph: 3, d: 35, jobs: { 'r:9': { ...activeJob } } });
  const release = enablePostQABanners(state);
  assert.equal(bannerState(state, banner), 'active');
  assert.equal(saveBanner(state, { name: 'Updated pool', pool: [1, 4] }, banner.id).ok, true);
  state.jobs['r:9'].prog = 20;
  assert.equal(cancelReleasePlan(state, release.id).ok, true);
  const before = structuredClone(state);
  assert.equal(saveBanner(state, { name: 'Too late', pool: [1] }, banner.id).ok, false);
  assert.equal(saveBanner(state, plan('weapon', { s: 6 })).ok, false);
  assert.deepEqual(state, before);
  assert.deepEqual(activeBanners(state), [banner]);
  state.jobs['i:art'] = { ...activeJob };
  assert.equal(saveBanner(state, { name: 'Still locked', pool: [1] }, banner.id).ok, false);
  enablePostQABanners(state);
  assert.equal(saveBanner(state, { name: 'Next update', pool: [1] }, banner.id).ok, true);
});

test('only unstarted plans can be removed and their refund cannot be replayed or retargeted', () => {
  const state = fixture();
  const first = saveBanner(state, plan()).banner;
  assert.equal(removeBanner(state, first.id).refund, C.bannerCost);
  assert.equal(state.cash, 100000);
  const before = structuredClone(state);
  assert.equal(removeBanner(state, first.id).ok, false);
  assert.deepEqual(state, before);
  // A removed calendar placement is restored to the editable draft shelf.
  assert.equal(state.ui.bannerDrafts.length, 1);
  assert.deepEqual(state.ui.bannerDrafts[0].pool, [1,2,6,7]);
  state.ui.bannerDrafts = []; // Explicitly discard the restored commission.
  assert.equal(bannerDrafts(state).length, 1, 'unscheduling restores the original banner to the draft queue');
  assert.equal(removeBannerDraft(state, bannerDrafts(state)[0].id).ok, true);
  const second = saveBanner(state, plan()).banner;
  assert.ok(second.id > first.id);
  assert.equal(removeBanner(state, first.id).ok, false);
  Object.assign(state, { ph: 3, d: 35, jobs: { 'u:1': { ...activeJob } } });
  assert.equal(removeBanner(state, second.id).ok, false);
  state.d = 70;
  assert.equal(removeBanner(state, second.id).ok, false);
  assert.equal(state.cash, 100000 - C.bannerCost);
});

test('status and active pools use half-open dates, persistent standards and completed eligible members', () => {
  const state = fixture();
  const standard = saveBanner(state, plan('standard')).banner;
  const limited = saveBanner(state, plan()).banner;
  const weapon = saveBanner(state, plan('weapon')).banner;
  state.d = 100;
  assert.equal(bannerState(state, limited), 'scheduled', 'prelaunch plans never start before the game does');
  state.ph = 3;
  state.d = 28;
  assert.equal(activeBanners(state).length, 0);
  state.d = 35;
  assert.deepEqual(activeBanners(state), [standard, limited, weapon]);
  state.d = 56;
  assert.equal(bannerState(state, limited), 'ended');
  assert.deepEqual(activeBanners(state), [standard]);
  const incomplete = { kind: 'limited', item: 5, pool: [5], s: 6, w: 1 };
  assert.deepEqual(bannerPool(state, incomplete), []);
  assert.deepEqual(bannerPool(state, { kind: 'weapon', pool: [1, 3, 3] }).map(item => item.id), [3]);
});

test('legacy migration preserves identity, schedule, rates, cash and runtime reception without charges', () => {
  const state = fixture({ ph: 3, d: 35, bid: 0, cash: 1200, act: 7, hype: 72,
    bans: [
      { id: 7, item: 1, s: 6, w: 4, rate: .6, startedDay: 35, hype: 72, custom: 'keep' },
      { id: 8, item: 3, s: 10, w: 2, rate: 1.1 }
    ] });
  const original = structuredClone(state.bans);
  migrateBannerState(state);
  assert.equal(state.bans[0].kind, 'limited');
  assert.equal(state.bans[1].kind, 'weapon');
  assert.deepEqual(state.bans.map(banner => banner.pool), [[1], [3]]);
  for (let index = 0; index < original.length; index++) for (const [key, value] of Object.entries(original[index])) {
    assert.deepEqual(state.bans[index][key], value, key);
  }
  assert.equal(state.cash, 1200);
  assert.equal(state.act, 7);
  assert.equal(state.hype, 72);
  assert.equal(state.bid, 8);
  const migrated = structuredClone(state);
  migrateBannerState(state);
  assert.deepEqual(state, migrated);
  const restored = JSON.parse(JSON.stringify(state));
  migrateBannerState(restored);
  assert.deepEqual(restored, migrated);
});

test('legacy banner reads work before migration without mutating their data', () => {
  const state = fixture({ ph: 3, d: 35,
    bans: [{ id: 1, item: 3, s: 6, w: 2, rate: .8 }] });
  const before = structuredClone(state);
  assert.equal(bannerState(state, state.bans[0]), 'active');
  assert.deepEqual(bannerPool(state, state.bans[0]).map(item => item.id), [3]);
  assert.equal(activeBanners(state).length, 1);
  assert.deepEqual(state, before);
});

test('launch changes shift every plan together while keeping duration, offsets and costs', () => {
  const state = fixture();
  saveBanner(state, plan('standard'));
  saveBanner(state, plan('limited', { s: 8, w: 2 }));
  saveBanner(state, plan('weapon', { s: 7, w: 12 }));
  const cash = state.cash;
  assert.equal(rescheduleLaunchBanners(state, 6, 10), 3);
  assert.deepEqual(state.bans.map(banner => banner.s), [10, 12, 11]);
  assert.deepEqual(state.bans.map(banner => banner.w), [null, 2, 12]);
  assert.equal(state.cash, cash);
  assert.equal(rescheduleLaunchBanners(state, 10, 7), 3);
  assert.deepEqual(state.bans.map(banner => banner.s), [7, 9, 8]);
  state.ph = 3;
  const before = structuredClone(state);
  assert.equal(rescheduleLaunchBanners(state, 7, 9), 0);
  assert.deepEqual(state, before);
});

test('banner edits, migration and refunds remain stable after serialization', () => {
  const state = fixture();
  const original = saveBanner(state, { name: 'Featured hero', kind: 'limited', item: 1, pool:[1,2,6,7], s: 6, w: 12 }).banner;
  const restored = JSON.parse(JSON.stringify(state));
  migrateBannerState(restored);
  assert.equal(saveBanner(restored, plan('limited', { name: 'Edited after reload', w: 12 }), original.id).ok, true);
  assert.equal(restored.cash, 100000 - C.bannerCost);
  assert.equal(removeBanner(restored, original.id).ok, true);
  const again = JSON.parse(JSON.stringify(restored));
  migrateBannerState(again);
  assert.equal(removeBanner(again, original.id).ok, false);
  assert.equal(again.cash, 100000);
});

test('new Limited banners reject Standard headliners and incomplete featured pools',()=>{
  const state=fixture();
  for(const pool of [[10,2,6,7],[1,2,6],[1,2,6,3],[1,2,2,7]]){
    const before=structuredClone(state);
    const result=saveBanner(state,plan('limited',{pool}));
    assert.equal(result.ok,false);
    assert.deepEqual(state,before);
  }
  const good=saveBanner(state,plan('limited'));
  assert.equal(good.ok,true,good.error);
  assert.deepEqual(good.banner.pool,[1,2,6,7]);
});

test('an empty schedule is a valid optional choice throughout launch and live operation', () => {
  const state = fixture();
  migrateBannerState(state);
  assert.deepEqual(state.bans, []);
  assert.deepEqual(activeBanners(state), []);
  state.ph = 3;
  assert.deepEqual(activeBanners(state), []);
  assert.equal(state.cash, 100000);
});
