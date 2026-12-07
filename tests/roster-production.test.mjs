import { planBeforeCommission } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, RO } from '../src/config.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES, ROSTER_QUALITIES } from '../src/roster-catalog.js';
import { defaultCharacterCommissionPlan, quoteCharacterCommissionPlan } from '../src/roster-commission-plan.js';
import {
  createRosterJob, rosterJobKey, currentRosterStage, rosterCatalog,
  quoteRosterStage, approveRosterStage, rosterQuality, rosterImpact,
  projectedRosterImpact, completeRosterJob, migrateRosterState, rosterProgress
} from '../src/roster-production.js';
import { runtime, init, wk } from '../src/state.js';
import { stageCatalog, approveDesign, designImpact } from '../src/design.js';
import {
  stagedJob, currentStage, prodDone, hire, beginProd, toPost, setMk, setLaunch
} from '../src/development.js';
import { work, live, week, tick, social } from '../src/simulation.js';
import { save, load } from '../src/storage.js';
import { commission } from '../src/roster.js';
import { saveGacha, schedBan } from '../src/gacha.js';
import { saveBanner } from '../src/banners.js';
import { configureRosterStage, refreshRosterStageQuote } from '../src/roster-production-ui.js';
import { mc, stageView } from '../src/ui.js';
import { unlockResearch } from '../src/research.js';

const neutralQuality = { visuals: 60, identity: 60, combat: 60, polish: 60 };
const closeTo = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-8,
  message || `${actual} should equal ${expected}`);

function fresh(phase = 1) {
  init();
  const state = runtime.S;
  state.g = { n: 'Roster Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.ph = phase;
  state.rs = 1234;
  state.st = { des: 5, art: 5, eng: 5, cm: 5 };
  state.inv = Object.fromEntries(ASP.map(([key]) => [key, 1]));
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  return state;
}

function addDesign(state, { id = state.items.length + 1, type = '5c', need = RO[type][3] } = {}) {
  const item = {
    id, t: type, r: RO[type][1], n: `Design ${id}`, e: type[1] === 'w' ? '⚔️' : '✦',
    pw: 0, done: 0, need, cost: RO[type][2], productionCost: RO[type][2],
    complexity: 0, features: [], appeal: 0, role: 'Damage', type: 'Sword'
  };
  state.items.push(item);
  state.iid = Math.max(state.iid, id);
  const key = rosterJobKey(id);
  const job = state.jobs[key] = createRosterJob(item);
  return { item, key, job };
}

function approveCurrent(state, item, priority = 'balanced') {
  const job = state.jobs[rosterJobKey(item.id)];
  const active = currentRosterStage(job);
  assert.ok(active, 'unfinished production should have a current stage');
  const option = rosterCatalog(job, active.index).options[0];
  const result = approveRosterStage(state, item.id, active.index, option.id, priority);
  assert.equal(result.ok, true, result.error);
  return active;
}

function finishDesign(state, item, priority = 'balanced') {
  for (let guard = 0; !item.done && guard < 100; guard++) {
    const active = currentRosterStage(state.jobs[rosterJobKey(item.id)]);
    if (!active.stage.approved) approveCurrent(state, item, priority);
    work();
    state.d += 7;
  }
  assert.equal(item.done, 1, 'a staffed, approved pipeline should finish');
}

test('an eight-stage preplanned character advances through real work and QA without more configuration', () => {
  const state = fresh();
  const { item, key } = addDesign(state);
  const plan = quoteCharacterCommissionPlan(item, defaultCharacterCommissionPlan());
  assert.ok(plan);
  state.jobs[key] = plan.job;
  state.jobs[key].qualityManaged = true;
  const initialCash = state.cash;
  for (let week = 0; !item.done && week < 100; week++) {
    state.d += 7;
    work();
  }
  assert.equal(item.done, 1, 'the character completes with no repeated Configure Stage actions');
  assert.equal(state.cash, initialCash, 'stage fees are not charged a second time');
  assert.equal(item.production.stages.length, 8);
  assert.ok(item.production.stages.every(stage => stage.approved));
  assert.ok(item.production.stages.every(stage => stage.qualityTest?.status === 'passed'),
    'every stage still passes QA after its workload finishes');
});

test('each character and weapon stage offers six usable presets and a free baseline', () => {
  assert.equal(ROSTER_PIPELINES.character.length, 8);
  assert.equal(ROSTER_PIPELINES.weapon.length, 6);
  assert.equal(ROSTER_PRIORITIES.length, 4);
  assert.deepEqual(Object.keys(ROSTER_QUALITIES).sort(), Object.keys(neutralQuality).sort());
  for (const [kind, stages] of Object.entries(ROSTER_PIPELINES)) {
    closeTo(stages.reduce((sum, stage) => sum + stage.weight, 0), 100, kind);
    assert.equal(new Set(stages.map(stage => stage.id)).size, stages.length);
    for (const stage of stages) {
      assert.ok(stage.name && stage.brief && ['des', 'art', 'eng', 'cm'].includes(stage.role));
      assert.equal(stage.options.length, 6, `${kind}:${stage.id}`);
      assert.equal(new Set(stage.options.map(option => option.id)).size, 6);
      assert.equal(stage.options[0].cost, 0);
      assert.equal(stage.options[0].work, 1);
      for (const option of stage.options) {
        assert.ok(option.id && option.label && option.description);
        assert.notEqual(option.id, 'custom');
        assert.ok(Number.isFinite(option.cost) && option.cost >= 0);
        assert.ok(Number.isFinite(option.work) && option.work > 0);
        for (const [quality, value] of Object.entries(option.quality)) {
          assert.ok(Object.hasOwn(ROSTER_QUALITIES, quality));
          assert.ok(Number.isFinite(value));
        }
      }
    }
  }
});

test('roster approval charges the quoted price once and preserves the total workload', () => {
  const state = fresh();
  const { item, job } = addDesign(state);
  const option = rosterCatalog(job, 0).options[1];
  const quote = quoteRosterStage(state, item.id, 0, option.id, 'quality-focus');
  const cash = state.cash, cost = item.productionCost, need = job.need, stageNeed = job.stages[0].need;
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'quality-focus').ok, true);
  closeTo(state.cash, cash - quote.cost);
  closeTo(item.productionCost, cost + quote.cost);
  closeTo(job.stages[0].need, quote.need);
  closeTo(job.need, need - stageNeed + quote.need);
  closeTo(job.stages.reduce((sum, stage) => sum + stage.need, 0), job.need);
  assert.equal(job.stages[0].approved, true);
  assert.equal(job.stages[0].design.optionId, option.id);
  const after = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'quality-focus').ok, false);
  assert.deepEqual(state, after, 'a repeated click must not charge or modify work again');
});

test('invalid, future, unaffordable and wrong-phase roster approvals are atomic', () => {
  const state = fresh();
  const { item, job } = addDesign(state);
  const baseline = rosterCatalog(job, 0).options[0];
  for (const args of [
    [item.id, 0, 'custom', 'balanced'],
    [item.id, 0, baseline.id, 'missing-priority'],
    [item.id, 1, rosterCatalog(job, 1).options[0].id, 'balanced'],
    [999, 0, baseline.id, 'balanced'],
    [item.id, -1, baseline.id, 'balanced']
  ]) {
    const before = structuredClone(state);
    assert.equal(approveRosterStage(state, ...args).ok, false);
    assert.deepEqual(state, before);
  }
  state.cash = 0;
  const before = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, baseline.id, 'quality-focus').ok, false);
  assert.deepEqual(state, before);
  state.cash = 500000;
  state.ph = 0;
  const preproduction = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, baseline.id, 'balanced').ok, false);
  assert.deepEqual(state, preproduction);
});

test('each stage waits for approval and its own specialist before work starts', () => {
  const state = fresh();
  const { item, job } = addDesign(state, { need: 100 });
  work();
  assert.equal(job.prog, 0);
  approveCurrent(state, item);
  state.st = { des: 0, art: 5, eng: 5, cm: 5 };
  work();
  assert.equal(job.prog, 0, 'artists and engineers cannot do the character concept stage');
  state.st.des = 1;
  work();
  assert.equal(job.prog, C.pts);
  while (currentRosterStage(job).index === 0) work();
  const boundary = job.prog;
  assert.equal(currentRosterStage(job).index, 1);
  work();
  assert.equal(job.prog, boundary, 'next stage needs a fresh approval even with its specialist available');
});

test('roster and aspect work share one weekly capacity budget for a specialist', () => {
  const state = fresh();
  state.st = { des: 1, art: 0, eng: 0, cm: 0 };
  const { item, job } = addDesign(state, { need: 100 });
  approveCurrent(state, item);
  const aspect = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  const option = stageCatalog('a:gameplay', aspect, 0).options[0];
  assert.equal(approveDesign(state, 'a:gameplay', 0, option.id, 'balanced').ok, true);
  work();
  closeTo(job.prog, C.pts / 2);
  closeTo(aspect.prog, C.pts / 2);
  closeTo(job.prog + aspect.prog, C.pts);
});

test('quality remains provisional until final QA and completed history is retained once', () => {
  const state = fresh();
  const { item, key, job } = addDesign(state);
  const untouched = addDesign(state, { type: '5w' }).item;
  const globalImpact = designImpact(state);
  assert.equal(completeRosterJob(state, key), null);
  for (let index = 0; index < job.stages.length; index++) {
    assert.equal(currentRosterStage(job).index, index);
    approveCurrent(state, item, 'collector-focus');
    assert.equal(rosterImpact(item).multiplier, 1);
    assert.equal(rosterImpact(item).satisfaction, 0);
    work();
    if (index < job.stages.length - 1) {
      assert.equal(item.done, 0);
      assert.equal(state.jobs[key], job);
    }
  }
  assert.equal(item.done, 1);
  assert.equal(state.jobs[key], undefined);
  assert.equal(item.production.stages.length, 8);
  assert.equal(item.production.stages.filter(stage => stage.design).length, 8);
  assert.deepEqual(item.production.quality, item.quality);
  assert.ok(rosterImpact(item).sales > 0);
  assert.ok(item.pw >= 0 && item.pw <= 100);
  assert.deepEqual(rosterQuality(state, untouched), neutralQuality);
  assert.deepEqual(designImpact(state), globalImpact, 'item quality must not create global design slots');
  const completed = structuredClone(state);
  assert.equal(completeRosterJob(state, key), null);
  assert.deepEqual(state, completed);
});

test('character and weapon production also completes during post-production and live operation', () => {
  for (const [phase, type] of [[2, '4c'], [3, '4w']]) {
    const state = fresh(phase);
    const { item, key } = addDesign(state, { type });
    finishDesign(state, item, 'quality-focus');
    assert.equal(state.jobs[key], undefined);
    assert.equal(item.production.stages.length, type[1] === 'w' ? 6 : 8);
    assert.ok(rosterImpact(item).satisfaction > 0);
  }
});

test('launch production requires every commissioned item to finish without the old shared queue', () => {
  const state = fresh();
  state.gacha = { access: 'Earned and purchased', rate: .8 };
  assert.equal(prodDone(), false);
  const first = addDesign(state, { type: '4c' }).item;
  finishDesign(state, first);
  assert.equal(state.jobs.roster, undefined);
  assert.equal(prodDone(), true);
  const second = addDesign(state, { type: '4w' }).item;
  assert.equal(prodDone(), false);
  finishDesign(state, second);
  assert.equal(prodDone(), true);
});

test('legacy cumulative work is assigned after completed items and migration is idempotent', () => {
  const state = fresh();
  delete state.rosterVersion;
  state.items = [
    { id: 4, t: '4c', r: 4, n: 'Ready character', need: 8, done: 1, pw: 71, cost: 6000 },
    { id: 8, t: '4w', r: 4, n: 'Ready weapon', need: 5, done: 1, pw: 54, cost: 3000 },
    { id: 11, t: '5c', r: 5, n: 'In progress', need: 16, done: 0, pw: 0, cost: 14000 },
    { id: 14, t: '5w', r: 5, n: 'Queued weapon', need: 10, done: 0, pw: 0, cost: 8000 }
  ];
  state.jobs = { roster: { need: 39, prog: 17, lb: 'Roster', roles: ['art', 'des'] } };
  const cash = state.cash;
  migrateRosterState(state);
  assert.equal(state.jobs.roster, undefined);
  assert.equal(state.jobs['r:4'], undefined);
  assert.equal(state.jobs['r:8'], undefined);
  assert.equal(state.items[0].pw, 71);
  assert.equal(state.items[1].pw, 54);
  assert.equal(rosterImpact(state.items[0]).sales, 0);
  closeTo(state.jobs['r:11'].prog, 4);
  assert.equal(state.jobs['r:14'].prog, 0);
  assert.equal(state.cash, cash);
  assert.ok(state.iid >= 14);
  const active = currentRosterStage(state.jobs['r:11']);
  // Four points land exactly after the first two character stages.
  closeTo(active.start, 4);
  assert.notEqual(active.stage.approved, true, 'an untouched boundary stage should still be configurable');
  assert.ok(state.jobs['r:11'].stages.slice(0, active.index).every(stage => stage.approved));
  const migrated = structuredClone(state);
  migrateRosterState(state);
  assert.deepEqual(state, migrated);
});

test('migration preserves partially started stages, missing queues and fully earned completion', () => {
  const state = fresh();
  delete state.rosterVersion;
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Partial', need: 16, done: 0, pw: 0 }];
  state.jobs.roster = { need: 16, prog: 2, roles: ['art', 'des'] };
  migrateRosterState(state);
  const job = state.jobs['r:1'];
  assert.equal(job.prog, 2);
  assert.equal(currentRosterStage(job).stage.approved, true);
  assert.equal(rosterImpact(state.items[0]).multiplier, 1);
  work();
  assert.ok(job.prog > 2, 'already-started legacy work must resume without a new charge');
  const missing = fresh();
  delete missing.rosterVersion;
  missing.items = [{ id: 1, t: '4w', r: 4, n: 'Recovered', need: 5, done: 0, pw: 0 }];
  migrateRosterState(missing);
  assert.equal(missing.jobs['r:1'].prog, 0);
  const earned = fresh();
  delete earned.rosterVersion;
  earned.items = [{ id: 1, t: '4c', r: 4, n: 'Fully worked', need: 8, done: 0, pw: 0 }];
  earned.jobs.roster = { need: 8, prog: 8, roles: ['art', 'des'] };
  migrateRosterState(earned);
  work();
  assert.equal(earned.items[0].done, 1);
  assert.equal(earned.jobs['r:1'], undefined);
});

test('mid-stage save reload preserves quotes, paid approvals, progress and quality forecast', () => {
  const state = fresh();
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  const { item, key, job } = addDesign(state, { need: 100 });
  const option = rosterCatalog(job, 0).options[1];
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'collector-focus').ok, true);
  work();
  const before = structuredClone(state);
  const forecast = rosterQuality(state, item);
  save();
  runtime.S = null;
  assert.equal(load(), true);
  assert.equal(runtime.S.cash, before.cash);
  assert.equal(runtime.S.items[0].productionCost, before.items[0].productionCost);
  assert.deepEqual(runtime.S.jobs[key], before.jobs[key]);
  assert.deepEqual(rosterQuality(runtime.S, runtime.S.items[0]), forecast);
  assert.equal(approveRosterStage(runtime.S, item.id, 0, option.id, 'collector-focus').ok, false);
  assert.equal(runtime.S.cash, before.cash);
  const progress = rosterProgress(runtime.S, runtime.S.items[0]);
  closeTo(progress.prog, before.jobs[key].prog);
  closeTo(progress.need, before.jobs[key].need);
  assert.ok(progress.percent > 0 && progress.percent < 100);
});

function salesFixture(quality, { access = 'Earned and purchased', banner = true, day = 0 } = {}) {
  const state = fresh(3);
  state.d = day;
  state.mau = 10000;
  state.sat = 60;
  state.gacha = { access, rate: .8, cost: 160, mid: 5.1, pity: 90, featured: 50, carry: true };
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Featured', e: '✦', pw: 70, done: 1, quality }];
  state.bans = banner ? [{ id: 1, item: 1, s: 1, w: 5, rate: .8 }] : [];
  return state;
}

test('completed visual appeal changes only featured paid banner revenue, within bounds', () => {
  const baseline = salesFixture(neutralQuality);
  live();
  const control = structuredClone(baseline);
  const improved = salesFixture({ ...neutralQuality, visuals: 95, identity: 85 });
  live();
  assert.ok(improved.bannerRevenue > control.bannerRevenue);
  closeTo(improved.drev - improved.bannerRevenue, control.drev - control.bannerRevenue);
  closeTo(improved.bannerRevenue, improved.playerEconomy.lastReport.revenue, 'cash equals actual wallet purchases');
  assert.ok(rosterImpact(improved.items[0]).multiplier <= 1.25);
  assert.equal(improved.sat, control.sat, 'visual improvements alone must not invent combat reception');
  for (const quality of [
    { visuals: 1000, identity: 1000, combat: 1000, polish: 1000 },
    { visuals: -1000, identity: -1000, combat: -1000, polish: -1000 }
  ]) {
    const impact = projectedRosterImpact(quality);
    assert.ok(impact.sales >= -25 && impact.sales <= 25);
    assert.ok(impact.satisfaction >= -6 && impact.satisfaction <= 6);
    assert.ok(impact.multiplier >= .75 && impact.multiplier <= 1.25);
  }
});

test('unfinished or unfeatured roster quality cannot boost sales and paid-access guards remain', () => {
  const high = { visuals: 100, identity: 100, combat: 100, polish: 100 };
  const pending = { id: 2, t: '5c', n: 'Unreleased', done: 0, quality: high };
  assert.equal(rosterImpact(pending).multiplier, 1);
  assert.equal(rosterImpact(pending).satisfaction, 0);
  const state = salesFixture(neutralQuality);
  state.items.push({ ...pending, done: 1 });
  live();
  const revenue = state.bannerRevenue;
  const control = salesFixture(neutralQuality);
  live();
  closeTo(control.bannerRevenue, revenue, 'an unfeatured item must not stack a global bonus');
  for (const settings of [{ access: 'Earned only' }, { banner: false }]) {
    const guarded = salesFixture(high, settings);
    live();
    assert.equal(guarded.bannerRevenue, 0);
    assert.ok(guarded.drev > 0, 'baseline studio revenue remains separate');
  }
});

test('combat reception starts after seven live banner days and survives a reload', () => {
  function reception(combat, reload) {
    const state = salesFixture({ ...neutralQuality, combat, polish: combat }, { day: 43 });
    state.bans[0].s = 7; // Keep the banner active after the release's six-week stable period.
    live();
    assert.equal(state.bans[0].startedDay, 43);
    const first = state.sat;
    state.d = 49;
    live();
    const sixth = state.sat;
    if (reload) assert.equal(load(JSON.stringify(state)), true);
    runtime.S.d = 50;
    live();
    return { first, sixth, seventh: runtime.S.sat, startedDay: runtime.S.bans[0].startedDay };
  }
  const strong = reception(90, true);
  const weak = reception(30, true);
  closeTo(strong.first, weak.first);
  closeTo(strong.sixth, weak.sixth);
  assert.ok(strong.seventh > weak.seventh);
  assert.equal(strong.startedDay, 43, 'loading must not restart the reception delay');
  const control = reception(90, false);
  closeTo(strong.seventh, control.seventh);
});

test('positive and negative roster reception posts escape commissioned names', () => {
  for (const [quality, sentiment] of [[90, 1], [30, -1]]) {
    const state = salesFixture({ ...neutralQuality, combat: quality, polish: quality });
    state.items[0].n = '<img src=x onerror="window.attacked=1">& "Hero"';
    live();
    state.d = 6;
    social();
    const receptionPosts = () => state.posts.filter(entry => entry.a === 'roster' &&
      /well balanced and polished|more combat tuning and polish/.test(entry.t));
    assert.equal(receptionPosts().length, 0,
      'banner reception must wait for seven live banner days, even if other roster chatter exists');
    state.d = 7;
    social();
    const reactions = receptionPosts();
    assert.equal(reactions.length, 1);
    assert.equal(reactions[0].s, sentiment);
    assert.ok(reactions[0].t.includes('&lt;img src=x onerror=&quot;window.attacked=1&quot;&gt;&amp; &quot;Hero&quot;'));
    assert.doesNotMatch(reactions[0].t, /<img\b/);
    assert.ok(reactions[0].t.includes(sentiment > 0 ? 'well balanced and polished' : 'more combat tuning and polish'));
  }
});

function renderFixture(t) {
  const originals = Object.fromEntries(['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const runtimeBefore = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB };
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md']
    .map(key => [key, { innerHTML: '', hidden: false, style: {} }]));
  const values = {
    '#rn': 'Launch hero', '#rc': '0', '#rr': 'Damage', '#rt': 'Sword', '#rs': 'Heroic', '#rl': 'Launch roster', '#re': 'Flame',
    '#gc': 'Crystals', '#ga': 'Earned and purchased', '#gp': '160', '#gr': '.8', '#gm': '5.1', '#gh': '90', '#gf': '50'
  };
  for (const [key, value] of Object.entries(values)) fields.set(key, { value });
  fields.set('#gy', { checked: true });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false,
    querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  runtime.tab = 'dev';
  runtime.modalOpen = false;
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, runtimeBefore);
  });
  return fields;
}

function approveWaiting(state) {
  for (const [key, job] of Object.entries(state.jobs)) {
    const active = job.stages ? currentStage(job) : null;
    if (!active || active.stage.approved) continue;
    if (key.startsWith('r:')) {
      const option = rosterCatalog(job, active.index).options[0];
      const result = approveRosterStage(state, job.itemId, active.index, option.id, 'balanced');
      assert.equal(result.ok, true, result.error);
    } else {
      const option = stageCatalog(key, job, active.index)?.options.find(option => option.cost === 0);
      if (option) {
        const result = approveDesign(state, key, active.index, option.id, 'balanced');
        assert.equal(result.ok, true, result.error);
      }
    }
  }
}

function configurationFixture(t) {
  const fields = renderFixture(t);
  const state = fresh();
  const { item, job, key } = addDesign(state);
  fields.set('#roster-stage-config', { dataset: { itemId: String(item.id), stageIndex: '0' } });
  fields.set('#roster-stage-quote', { innerHTML: '', textContent: '' });
  fields.set('#roster-stage-error', { textContent: '' });
  fields.set('#md .modal-actions button', { disabled: false });
  fields.set('input[name="roster-approach"]:checked', { value: rosterCatalog(job, 0).options[0].id });
  fields.set('input[name="roster-priority"]:checked', { value: 'balanced' });
  return { fields, state, item, job, key };
}

test('roster configuration previews six approaches and approves exactly the selected quote', t => {
  const { fields, state, item, job, key } = configurationFixture(t);
  assert.match(stageView(job, key), /configureRosterStage\(1,0\)/);
  configureRosterStage(item.id, 0);
  const html = fields.get('#md').innerHTML;
  assert.equal((html.match(/name="roster-approach"/g) || []).length, 6);
  assert.equal((html.match(/name="roster-priority"/g) || []).length, 4);
  assert.match(html, /config-frame/);
  assert.doesNotMatch(html, /Custom approach|roster-custom/);
  fields.get('input[name="roster-priority"]:checked').value = 'collector-focus';
  refreshRosterStageQuote();
  const quote = quoteRosterStage(state, item.id, 0,
    fields.get('input[name="roster-approach"]:checked').value, 'collector-focus');
  const cash = state.cash;
  assert.match(fields.get('#roster-stage-quote').innerHTML, /Projected release quality/);
  assert.match(fields.get('#roster-stage-quote').innerHTML, /Stage workload/);
  mc(0);
  assert.equal(job.stages[0].design.priorityId, 'collector-focus');
  closeTo(job.stages[0].need, quote.need);
  closeTo(state.cash, cash - quote.cost);
  assert.equal(fields.get('#md').hidden, true);
});

test('an unaffordable roster configuration keeps its draft and explanatory error open', t => {
  const { fields, state, item, job } = configurationFixture(t);
  configureRosterStage(item.id, 0);
  state.cash = 0;
  fields.get('input[name="roster-priority"]:checked').value = 'quality-focus';
  refreshRosterStageQuote();
  assert.equal(fields.get('#md .modal-actions button').disabled, true);
  const before = structuredClone(state);
  mc(0);
  assert.deepEqual(state, before);
  assert.notEqual(job.stages[0].approved, true);
  assert.equal(fields.get('#md').hidden, false);
  assert.equal(runtime.modalOpen, true);
  assert.equal(fields.get('input[name="roster-priority"]:checked').value, 'quality-focus');
  assert.match(fields.get('#roster-stage-error').textContent, /cannot afford/);
  assert.match(fields.get('#roster-stage-quote').innerHTML, /more to approve/);
});

test('an affordable staffed game reaches launch and can produce a new live weapon', t => {
  const fields = renderFixture(t);
  const state = fresh(0);
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  state.q = {};
  state.framework = { elements: ['Flame'], roles: ['Damage'], types: ['Sword'], functions: ['Damage'] };
  for (const role of Object.keys(state.st)) hire(role, 1);
  beginProd();
  assert.equal(state.ph, 1);
  commission('5c');
  saveGacha();
  let weeks = 0;
  while (!prodDone() && weeks++ < 80) {
    approveWaiting(state);
    state.d += 7;
    week();
    assert.equal(state.over, 0);
  }
  assert.equal(prodDone(), true, 'initial production must not stall behind a removed shared queue');
  for (let index = 0; index < 7; index++) state.items.push({
    id: state.iid + index + 1, t: index < 2 ? '5c' : '4c', r: index < 2 ? 5 : 4,
    n: 'Additional launch hero ' + index, done: 1, pw: 70
  });
  state.iid += 7;
  assert.ok(weeks >= 8 && weeks < 80);
  toPost();
  assert.equal(state.ph, 2);
  while (!state.qa && weeks++ < 100) {
    approveWaiting(state);
    state.d += 7;
    week();
  }
  assert.equal(state.qa, 1);
  setMk(0);
  fields.set('#launch-week', { value: String(wk() + 1) });
  setLaunch();
  fields.set('#bi', { value: String(state.items[0].id) });
  fields.set('#bs', { value: String(state.lw) });
  fields.set('#bw', { value: '3' });
  assert.equal(schedBan(), true, 'an optional timed banner is planned in post-production');
  const required = saveBanner(state, { kind: 'standard', name: 'Permanent launch banner',
    pool: [state.items[0].id], s: state.lw, w: null });
  assert.equal(required.ok, true, required.error);
  for (let day = 0; day < 8 && state.ph !== 3; day++) tick();
  assert.equal(state.ph, 3);
  assert.ok(state.cash > 0, 'baseline presets should leave an affordable launch runway');
  assert.equal(unlockResearch(state, 'roster-expansion').ok, true);
  runtime.modalOpen = false;
  live();
  assert.ok(state.bannerRevenue > 0);
  fields.get('#rn').value = 'Live weapon';
  fields.delete('#re');
  planBeforeCommission(state, 'roster');
  commission('4w');
  const weapon = state.items.at(-1);
  assert.equal(weapon.element, undefined);
  while (!weapon.done && weeks++ < 120) {
    approveWaiting(state);
    state.d += 7;
    week();
  }
  assert.equal(weapon.done, 1);
  assert.equal(weapon.production.stages.length, 6);
  assert.ok(state.cash > 0);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.items.at(-1).done, 1);
  assert.deepEqual(runtime.S.items.at(-1).quality, weapon.quality);
});
