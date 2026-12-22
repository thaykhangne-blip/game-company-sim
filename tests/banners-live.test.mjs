import { planBeforeCommission, enableLegacyPostQABanners } from './helpers/planned-live-work.mjs';
import { cancelReleasePlan } from '../src/release-planning.js';
import { baseSalesFactor } from './helpers/sales-expectations.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, MON, RO } from '../src/config.js';
import { runtime, init, wk } from '../src/state.js';
import { launchGame, setLaunch, currentStage } from '../src/development.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { saveBanner, bannerPlanningStatus, bannerState, activeBanners } from '../src/banners.js';
import { live, tick, work, commissionUpdate } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { observeCash, resetCashFeedback } from '../src/cash-feedback.js';
import { hud } from '../src/ui.js';
import { publishReadyContent } from './helpers/release-workflow.mjs';

const closeTo = (actual, expected, label = '') => assert.ok(Math.abs(actual - expected) < 1e-7,
  `${label}: ${actual} should equal ${expected}`);
const quality = (visuals = 60, combat = 60) => ({ visuals, identity: visuals, combat, polish: combat });

function fixture(t, phase = 2) {
  const originals = Object.fromEntries(['document', 'matchMedia', 'localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const previous = { S: runtime.S, tab: runtime.tab, speed: runtime.speed, timer: runtime.timer,
    modalOpen: runtime.modalOpen, MB: runtime.MB, mem: runtime.mem };
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md']
    .map(key => [key, { innerHTML: '', hidden: false, style: {} }]));
  fields.set('#launch-week', { value: '3' });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, activeElement: null, querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [], documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  const saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => saved.set(key, value), getItem: key => saved.get(key) ?? null
  } });
  resetCashFeedback();
  init();
  const state = runtime.S;
  Object.assign(state, { ph: phase, rs: 1234, d: 0, lw: 3, qa: 1, mk: 0,
    g: { n: 'Banner studio', logo: '⭐', col: '#7c5cff', genre: 'Fantasy RPG', mon: 1 },
    st: { des: 5, art: 5, eng: 5, cm: 5 },
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true },
    ui: { tab: 'dev', devTab: 'overview', socialTab: 'media' },
    items: ['5c', '4c', '5w', '4w'].map((type, index) => ({
      id: index + 1, t: type, r: RO[type][1], n: ['Aster', 'Mira', 'Dawn Oath', 'Mooncrest'][index],
      e: type[1] === 'w' ? '⚔️' : '✦', done: 1, need: RO[type][3], pw: 70, quality: quality(),
      ...(index===0?{bannerTier:'limited'}:{}),
      ...(index===2?{weaponTier:'limited'}:{})
    })).concat(Array.from({ length: 6 }, (_, index) => ({
      id: index + 5, t: index < 2 ? '5c' : '4c', r: index < 2 ? 5 : 4,
      n: 'Additional launch hero ' + (index + 1), e: '✦', done: 1, need: 16, pw: 70, quality: quality()
    }))), iid: 10
  });
  runtime.tab = 'dev';
  runtime.modalOpen = false;
  runtime.speed = 0;
  t.after(() => {
    clearInterval(runtime.timer);
    resetCashFeedback();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, previous);
  });
  return { state, fields };
}

function plan(state, kind, pool, overrides = {}) {
  const selected=kind==='limited'&&pool.length===1?[pool[0],2,7,8]:pool;
  const result = saveBanner(state, { name: kind + ' lineup', kind, pool:selected, s: state.lw,
    w: kind === 'standard' ? null : 12, ...overrides });
  assert.equal(result.ok, true, result.error);
  return result.banner;
}

function launch(state) {
  state.d = (state.lw - 1) * 7;
  assert.equal(launchGame(), true);
  assert.equal(state.ph, 3);
  runtime.modalOpen = false;
}

function completeUpdate(state, key) {
  for (let count = 0; state.jobs[key] && !state.jobs[key].releaseReady && count < 50; count++) {
    const job = state.jobs[key], active = currentStage(job);
    assert.ok(active);
    if (!active.stage.approved) {
      const option = stageCatalog(key, job, active.index).options.find(option => option.cost === 0);
      const result = approveDesign(state, key, active.index, option.id, 'balanced');
      assert.equal(result.ok, true, result.error);
    }
    state.d += 7;
    work();
  }
  publishReadyContent(state, key);
  assert.equal(state.jobs[key], undefined);
}

test('a launch lineup runs four banner types while counting baseline revenue exactly once', t => {
  const { state } = fixture(t);
  plan(state, 'standard', [1, 2, 3]);
  plan(state, 'limited', [1]);
  plan(state, 'weapon', [3]);
  plan(state, 'beginner', [2, 4]);
  const afterPlanning = state.cash;
  assert.equal(afterPlanning, C.cash - C.bannerCost * 4);
  launch(state);
  assert.equal(state.cash, afterPlanning);
  const baseline = state.mau * .15 * MON[state.g.mon][1] * (.6 + state.sat / 125) *
    baseSalesFactor(state);
  live();
  assert.deepEqual(state.activeBannerIds, state.bans.map(banner => banner.id));
  assert.equal(activeBanners(state).length, 4);
  for (const banner of state.bans) {
    const row = state.playerEconomy.lastReport.byBanner.find(entry=>entry.id===banner.id);
    assert.ok(row, banner.kind + ' is included in the wallet report');
    assert.equal(banner.dailyRevenue,row.revenue);
    assert.ok(banner.dailyRevenue>=0);
    assert.equal(banner.startedDay, state.d);
  }
  const bannerTotal = state.bans.reduce((sum, banner) => sum + banner.dailyRevenue, 0);
  assert.ok(bannerTotal>0);
  closeTo(state.bannerRevenue, bannerTotal, 'individual banner total');
  closeTo(state.drev, baseline + bannerTotal, 'baseline is counted once');
  closeTo(state.cash - afterPlanning, state.drev, 'actual daily cash change');
  closeTo(state.wr, state.drev, 'weekly revenue ledger');
});

test('earned-only access produces no paid revenue even with every banner type active', t => {
  const { state } = fixture(t);
  for (const [kind, pool] of [['standard', [1, 3]], ['limited', [1]], ['weapon', [3]], ['beginner', [2, 4]]]) {
    plan(state, kind, pool);
  }
  state.gacha.access = 'Earned only';
  launch(state);
  const balance = state.cash, baseline = state.mau * .15 * (.6 + state.sat / 125) *
    baseSalesFactor(state);
  live();
  assert.equal(state.activeBannerIds.length, 4);
  assert.equal(state.bannerRevenue, 0);
  assert.ok(state.bans.every(banner => banner.dailyRevenue === 0));
  closeTo(state.cash - balance, baseline);
  closeTo(state.drev, baseline);
});

test('standard pools use averaged quality demand without stacking equivalent members', t => {
  const { state } = fixture(t);
  state.items[0].quality = quality(100);
  state.items[1].quality = quality(0);
  state.items[2].quality = quality(100);
  const base = structuredClone(state);
  const revenue = pool => {
    runtime.S = structuredClone(base);
    const current = runtime.S;
    plan(current, 'standard', pool);
    launch(current);
    live();
    return current.bannerRevenue;
  };
  const strongest = revenue([1]), weakest = revenue([2]), mixed = revenue([1, 2]);
  assert.ok(strongest > weakest && weakest > 0);
  assert.ok(mixed >= weakest && mixed <= strongest, 'averaged appeal stays between the extreme pools; purchases follow wallet budgets');
  closeTo(revenue([1, 3]), strongest, 'two equivalent premium members do not double the modifier');
});

test('post-QA banner planning keeps production locked until the next update', t => {
  const { state } = fixture(t);
  const standard = plan(state, 'standard', [1, 3]);
  const limited = plan(state, 'limited', [1]);
  launch(state);
  live();
  assert.equal(bannerPlanningStatus(state).editable, false);
  const balance = state.cash;
  assert.equal(saveBanner(state, { name: 'Locked', pool: [2] }, standard.id).ok, false);
  assert.equal(state.cash, balance);
  const release = enableLegacyPostQABanners(state);
  assert.equal(commissionUpdate('patch'), false);
  assert.match(state.ui.updateError,/post-production/);
  assert.equal(state.cash,balance);
  assert.equal(bannerPlanningStatus(state).editable, true);
  const started = { s: standard.s, w: standard.w, rate: standard.rate, startedDay: standard.startedDay, hype: standard.hype };
  const beforeEdit = state.cash;
  const edit = saveBanner(state, { name: 'Updated permanent pool', pool: [2, 4] }, standard.id);
  assert.equal(edit.ok, true, edit.error);
  assert.equal(state.cash, beforeEdit);
  for (const [key, value] of Object.entries(started)) assert.equal(standard[key], value, key);
  assert.deepEqual(standard.pool, [2, 4]);
  assert.equal(saveBanner(state, { name: 'Cannot replace live hero', kind: 'limited', pool: [2], s: limited.s, w: limited.w }, limited.id).ok, false);
  assert.equal(cancelReleasePlan(state, release.id).ok, true);
  assert.equal(bannerPlanningStatus(state).editable, false);
  assert.equal(saveBanner(state, { name: 'Too late', pool: [1] }, standard.id).ok, false);
  planBeforeCommission(state,'patch');
  assert.equal(commissionUpdate('patch'), true);
  assert.equal(bannerPlanningStatus(state).editable, false);
  const update = state.updates.at(-1);
  completeUpdate(state, 'u:' + update.id);
  assert.equal(update.done, true);
  enableLegacyPostQABanners(state);
  assert.equal(commissionUpdate('patch'), false);
  assert.equal(bannerPlanningStatus(state).editable, true);
  assert.equal(saveBanner(state, { name: 'Next update pool', pool: [1, 4] }, standard.id).ok, true);
});

test('changing the launch date and actually launching late preserve banner offsets and durations', t => {
  const { state, fields } = fixture(t);
  state.lw = 4;
  state.d = 7;
  plan(state, 'standard', [1, 3]);
  plan(state, 'limited', [1], { s: 6, w: 2 });
  plan(state, 'weapon', [3], { s: 5, w: 4 });
  plan(state, 'beginner', [2, 4], { s: 4, w: 1 });
  const balance = state.cash;
  fields.get('#launch-week').value = '8';
  setLaunch();
  assert.equal(state.lw, 8);
  assert.deepEqual(state.bans.map(banner => banner.s), [8, 10, 9, 8]);
  state.d = 70;
  assert.equal(launchGame(), true);
  assert.equal(state.lw, 11);
  assert.deepEqual(state.bans.map(banner => banner.s), [11, 13, 12, 11]);
  assert.deepEqual(state.bans.map(banner => banner.w), [null, 2, 4, 1]);
  assert.equal(state.cash, balance);
  assert.deepEqual(state.bans.map(banner => bannerState(state, banner)), ['active', 'scheduled', 'scheduled', 'active']);
});

test('legacy active banner migration preserves cash, hype, reception age and the next simulation tick', t => {
  const { state } = fixture(t, 3);
  Object.assign(state, { d: 20, lw: 1, mau: 10000, sat: 54, act: 9, hype: 47.5,
    bans: [{ id: 9, item: 1, s: 1, w: 8, rate: .7, startedDay: 13 }], bid: 9 });
  state.items[0].quality = quality(90, 90);
  delete state.releaseVersion;
  delete state.research;
  delete state.releases;
  delete state.reviews;
  const saved = JSON.stringify(state), balance = state.cash;
  const result = current => ({ cash: current.cash, mau: current.mau, sat: current.sat, act: current.act,
    hype: current.hype, bannerRevenue: current.bannerRevenue, drev: current.drev,
    wr: current.wr, lr: current.lr, lc: current.lc, startedDay: current.bans[0].startedDay,
    bannerHype: current.bans[0].hype, dailyRevenue: current.bans[0].dailyRevenue,
    activeBannerIds: current.activeBannerIds });
  tick();
  const uninterrupted = result(state);
  assert.equal(load(saved), true);
  const restored = runtime.S;
  assert.equal(restored.cash, balance);
  assert.equal(restored.act, 9);
  assert.equal(restored.hype, 47.5);
  assert.equal(restored.bans[0].kind, 'limited');
  assert.deepEqual(restored.bans[0].pool, [1]);
  assert.equal(restored.bans[0].startedDay, 13);
  assert.equal(restored.bans[0].rate, .7);
  runtime.modalOpen = false;
  tick();
  assert.deepEqual(result(restored), uninterrupted);
});

test('typed permanent banners round-trip and malformed banner imports preserve the current game', t => {
  const { state } = fixture(t);
  const banner = plan(state, 'standard', [1, 2, 3]);
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S;
  assert.equal(restored.bans[0].w, null);
  assert.equal(restored.bans[0].kind, 'standard');
  assert.deepEqual(restored.bans[0].pool, banner.pool);
  const before = JSON.stringify(restored);
  for (const change of [{ kind: 'custom' }, { pool: {} }, { pool: [1, 1] }, { pool: ['1'] }, { pool: [] }, { w: 2 }]) {
    const corrupted = JSON.parse(before);
    Object.assign(corrupted.bans[0], change);
    assert.equal(load(JSON.stringify(corrupted)), false);
    assert.equal(runtime.S, restored);
    assert.equal(JSON.stringify(restored), before);
  }
});

test('a real weekly tick reports daily sales and payroll as separate cash changes without duplicates', t => {
  const { state } = fixture(t);
  plan(state, 'standard', [1, 3]);
  launch(state);
  state.d = 20;
  resetCashFeedback();
  assert.deepEqual(observeCash(state), []);
  const balance = state.cash;
  tick();
  assert.equal(state.d, 21);
  const events = observeCash(state);
  assert.equal(events.length, 2);
  const sales = events.find(event => event.reason === 'Sales');
  const payroll = events.find(event => event.reason === 'Payroll, interns, contractors, hosting and operations');
  assert.ok(sales?.amount > 0);
  assert.ok(payroll?.amount < 0);
  closeTo(sales.amount, state.drev);
  closeTo(payroll.amount, -state.lc);
  closeTo(state.cash - balance, sales.amount + payroll.amount, 'both changes reconcile to the balance');
  const ids = events.map(event => event.id);
  hud();
  hud();
  assert.deepEqual(observeCash(state).map(event => event.id), ids, 'rendering does not count the transactions again');
});

test('the real launch rejects an empty lineup and starts after scheduling a Standard banner', t => {
  const { state } = fixture(t);
  assert.deepEqual(state.bans, []);
  state.d = (state.lw - 1) * 7;
  assert.equal(launchGame(), false, 'an empty banner lineup is no longer launch-ready');
  plan(state, 'standard', [1, 2]);
  launch(state);
  assert.equal(state.ph, 3);
  const balance = state.cash;
  live();
  assert.ok(state.bannerRevenue >= 0);
  assert.ok(state.drev > 0);
  closeTo(state.cash - balance, state.drev);
});
