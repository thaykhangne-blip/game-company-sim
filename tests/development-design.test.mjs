import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, ASPECT_STAGES, GACHA_STAGES, UPDATE_TYPES } from '../src/config.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from '../src/design-catalog.js';
import {
  stageDesignKey, stageCatalog, quoteDesign, approveDesign,
  releaseDesigns, designImpact
} from '../src/design.js';
import { runtime, init } from '../src/state.js';
import { stagedJob, currentStage, launchGame } from '../src/development.js';
import { work, live } from '../src/simulation.js';
import { save, load } from '../src/storage.js';

function fresh(phase = 1) {
  init();
  const state = runtime.S;
  state.g = { n: 'Design Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.ph = phase;
  state.cash = 500000;
  state.rs = 1234;
  state.st = { des: 5, art: 5, eng: 5, cm: 5 };
  state.inv = Object.fromEntries(ASP.map(([key]) => [key, 1]));
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  return state;
}

function catalogJob(stages, label, designGroup) {
  const list = stages.map(([name, role, weight]) => ({ name, role, need: weight / 5 }));
  return { lb: label, designGroup, stages: list, roles: [], prog: 0, need: list.reduce((sum, stage) => sum + stage.need, 0) };
}

function optionFor(key, job, index = 0) {
  return stageCatalog(key, job, index).options[0];
}

function completedJob(key, priorityId = 'balanced') {
  const job = stagedJob('gameplay', 20, 'Gameplay');
  job.prog = job.need;
  job.stages.forEach((stage, index) => {
    stage.approved = true;
    stage.design = {
      catalogKey: stageDesignKey(key, job, index),
      optionId: optionFor(key, job, index).id,
      priorityId
    };
  });
  return job;
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-8, message ?? `${actual} should equal ${expected}`);
}

test('every production, gacha, QA and update stage has six usable predefined approaches', () => {
  const expected = Object.entries(ASPECT_STAGES).flatMap(([key, stages]) => stages.map((_, index) => `${key}:${index}`));
  expected.push(...GACHA_STAGES.map((_, index) => `gacha:${index}`), 'qa:0');
  for (const [type, update] of Object.entries(UPDATE_TYPES).filter(([type]) => type !== 'cosmetic')) expected.push(...update.stages.map((_, index) => `update:${type}:${index}`));
  assert.deepEqual(Object.keys(STAGE_DESIGNS).sort(), expected.sort());
  assert.equal(expected.length, 51);
  for (const [key, entry] of Object.entries(STAGE_DESIGNS)) {
    assert.ok(entry.brief.trim(), `${key} needs a design brief`);
    assert.equal(entry.options.length, 6, key);
    assert.equal(new Set(entry.options.map(option => option.id)).size, 6, key);
    assert.ok(entry.options.some(option => option.cost === 0), `${key} needs an affordable baseline`);
    for (const option of entry.options) {
      assert.ok(option.id && option.label && option.description, key);
      assert.notEqual(option.id.toLowerCase(), 'custom');
      assert.notEqual(option.label.toLowerCase(), 'custom');
      for (const field of ['cost', 'work', 'satisfaction', 'sales']) assert.ok(Number.isFinite(option[field]), `${key}.${option.id}.${field}`);
      assert.ok(option.cost >= 0 && option.work > 0, key);
    }
  }
  assert.deepEqual(DESIGN_PRIORITIES.map(priority => priority.id).sort(), ['balanced', 'collector-focus', 'fast-delivery', 'player-care']);
});

test('approval matches its quote and charges the current stage exactly once', () => {
  const state = fresh();
  const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  const option = optionFor('a:gameplay', job);
  const quote = quoteDesign(state, 'a:gameplay', 0, option.id, 'player-care');
  const oldCash = state.cash, oldStageNeed = job.stages[0].need, oldTotal = job.need;
  const result = approveDesign(state, 'a:gameplay', 0, option.id, 'player-care');
  assert.equal(result.ok, true);
  closeTo(state.cash, oldCash - quote.cost);
  closeTo(job.stages[0].need, quote.need);
  closeTo(job.need, oldTotal - oldStageNeed + quote.need);
  closeTo(job.stages.reduce((sum, stage) => sum + stage.need, 0), job.need);
  assert.equal(job.stages[0].approved, true);
  assert.equal(job.stages[0].design.optionId, option.id);
  const after = structuredClone(state);
  assert.equal(approveDesign(state, 'a:gameplay', 0, option.id, 'player-care').ok, false);
  assert.deepEqual(state, after);
});

test('unknown options, future stages and unaffordable approvals leave the game unchanged', () => {
  const state = fresh();
  const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  const option = optionFor('a:gameplay', job);
  for (const args of [
    ['a:gameplay', 0, 'custom', 'balanced'],
    ['a:gameplay', 0, option.id, 'invented-priority'],
    ['a:gameplay', 1, optionFor('a:gameplay', job, 1).id, 'balanced'],
    ['missing-job', 0, option.id, 'balanced']
  ]) {
    const before = structuredClone(state);
    assert.equal(approveDesign(state, ...args).ok, false);
    assert.deepEqual(state, before);
  }
  state.cash = 0;
  const before = structuredClone(state);
  assert.equal(approveDesign(state, 'a:gameplay', 0, option.id, 'collector-focus').ok, false);
  assert.deepEqual(state, before);
});

test('choices gate weekly work and activate only when the whole aspect ships', () => {
  const state = fresh();
  const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  work();
  assert.equal(job.prog, 0);
  for (let index = 0; index < job.stages.length; index++) {
    assert.equal(job.stages.indexOf(currentStage(job).stage), index);
    assert.equal(approveDesign(state, 'a:gameplay', index, optionFor('a:gameplay', job, index).id, 'player-care').ok, true);
    assert.equal(designImpact(state).count, 0);
    assert.equal(designImpact(state, { planned: true }).pendingCount, index + 1);
    const end = job.stages.slice(0, index + 1).reduce((sum, stage) => sum + stage.need, 0);
    work();
    closeTo(job.prog, end);
    if (index < job.stages.length - 1) {
      assert.equal(designImpact(state).count, 0);
      const progress = job.prog;
      work();
      closeTo(job.prog, progress);
    }
  }
  assert.equal(state.jobs['a:gameplay'], undefined);
  assert.equal(designImpact(state).count, 5);
  assert.ok(designImpact(state).satisfaction > 0);
});

test('gacha and QA stages require their own approval before work can advance', () => {
  for (const [key, phase, job] of [
    ['gacha', 1, catalogJob(GACHA_STAGES, 'Gacha system')],
    ['qa', 2, catalogJob([['QA and polish', 'eng', 100]], 'QA and polish')]
  ]) {
    const state = fresh(phase);
    state.jobs[key] = job;
    work();
    assert.equal(job.prog, 0, key);
    assert.equal(approveDesign(state, key, 0, optionFor(key, job).id, 'balanced').ok, true, key);
    work();
    assert.ok(job.prog > 0, key);
  }
});

test('live event implementation uses its namespaced preset and can finish', () => {
  const state = fresh(3);
  const job = state.jobs['u:1'] = catalogJob(UPDATE_TYPES.event.stages, 'Seasonal event', 'update:event');
  state.updates = [{ id: 1, name: 'Seasonal event', bonus: 5, done: false }];
  job.stages[0].approved = job.stages[1].approved = true;
  job.prog = job.stages[0].need + job.stages[1].need;
  assert.equal(stageDesignKey('u:1', job, 2), 'update:event:2');
  const waiting = job.prog;
  work();
  assert.equal(job.prog, waiting);
  for (const index of [2, 3]) {
    assert.equal(approveDesign(state, 'u:1', index, optionFor('u:1', job, index).id, 'balanced').ok, true);
    work();
  }
  assert.equal(state.jobs['u:1'], undefined);
  assert.equal(state.updates[0].done, true);
  assert.equal(designImpact(state).count, 2);
});

test('releasing the same aspect again replaces choices without stacking bonuses', () => {
  const state = fresh(3);
  const original = completedJob('a:gameplay', 'player-care');
  releaseDesigns(state, 'a:gameplay', original);
  const first = designImpact(state);
  releaseDesigns(state, 'a:gameplay', original);
  assert.deepEqual(designImpact(state), first);
  const replacement = completedJob('i:gameplay', 'collector-focus');
  releaseDesigns(state, 'i:gameplay', replacement);
  const changed = designImpact(state);
  assert.equal(changed.count, 5);
  assert.ok(changed.sales > first.sales);
  assert.ok(changed.satisfaction < first.satisfaction);
  const independent = fresh(3);
  releaseDesigns(independent, 'i:gameplay', replacement);
  assert.deepEqual(designImpact(independent), changed);
});

test('unfinished jobs cannot deliver effects and repeated event releases replace their type', () => {
  const state = fresh(3);
  const job = catalogJob(UPDATE_TYPES.event.stages, 'Seasonal event', 'update:event');
  job.stages.forEach((stage, index) => {
    stage.approved = true;
    stage.design = { catalogKey: `update:event:${index}`, optionId: optionFor('u:1', job, index).id, priorityId: 'player-care' };
  });
  releaseDesigns(state, 'u:1', job);
  assert.equal(designImpact(state).count, 0);
  job.prog = job.need;
  releaseDesigns(state, 'u:1', job);
  const first = designImpact(state);
  releaseDesigns(state, 'u:2', job);
  assert.deepEqual(designImpact(state), first);
  assert.equal(first.count, 4);
});

function liveFixture(priorityId, access = 'Earned and purchased', withBanner = true, day = 43) {
  const state = fresh(3);
  state.d = day; // Satisfaction responds only after the six-week grace window.
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 4]));
  state.mau = 10000;
  state.sat = 60;
  state.act = withBanner ? 1 : 0;
  state.hype = 50;
  state.gacha = { access, rate: 0.8, cost: 160, mid: 5.1, pity: 90, featured: 50, carry: true };
  state.items = [{ id: 1, n: 'Featured hero', e: '✦', pw: 70, t: '5c', r: 5, done: 1 }];
  state.bans = withBanner ? [{ id: 1, item: 1, s: day === 0 ? 1 : 7, w: 3, rate: 0.8 }] : [];
  releaseDesigns(state, 'a:gameplay', completedJob('a:gameplay', priorityId));
  live();
  return structuredClone(state);
}

test('player care raises satisfaction while collector focus increases actual paid banner sales', () => {
  const care = liveFixture('player-care');
  const collectors = liveFixture('collector-focus');
  assert.ok(care.sat > collectors.sat, 'player-care priority should raise live satisfaction: ' + care.sat + ' vs ' + collectors.sat);
  // Separate sales-effect timing from the six-week satisfaction grace period.
  const launchCare = liveFixture('player-care', 'Earned and purchased', true, 0);
  const launchCollectors = liveFixture('collector-focus', 'Earned and purchased', true, 0);
  assert.ok(launchCollectors.bannerRevenue > launchCare.bannerRevenue);
  assert.ok(launchCollectors.drev > launchCare.drev);
  closeTo(launchCollectors.drev - launchCollectors.bannerRevenue,
    launchCare.drev - launchCare.bannerRevenue, 'design sales effects must not multiply base revenue');
  closeTo(launchCollectors.cash - launchCare.cash, launchCollectors.bannerRevenue - launchCare.bannerRevenue);
});

test('design sales effects cannot create paid banner revenue without a paid active banner', () => {
  for (const [access, withBanner] of [['Earned only', true], ['Earned and purchased', false]]) {
    const care = liveFixture('player-care', access, withBanner);
    const collectors = liveFixture('collector-focus', access, withBanner);
    assert.equal(care.bannerRevenue, 0);
    assert.equal(collectors.bannerRevenue, 0);
    closeTo(care.drev, collectors.drev);
  }
});

test('aggregate effects stay bounded and imported numeric bonuses are not trusted', () => {
  for (const [field, priorityId, cap] of [['satisfaction', 'player-care', 20], ['sales', 'collector-focus', 50]]) {
    const state = fresh(3);
    state.designDelivered = Object.fromEntries(Object.entries(STAGE_DESIGNS).map(([catalogKey, catalog]) => {
      const option = [...catalog.options].sort((a, b) => b[field] - a[field])[0];
      return [catalogKey, { catalogKey, optionId: option.id, priorityId, satisfaction: 1e9, sales: 1e9 }];
    }));
    const impact = designImpact(state);
    assert.equal(impact[field], cap);
    assert.ok(Math.abs(impact.satisfaction) <= 20 && Math.abs(impact.sales) <= 50);
    assert.ok(impact.multiplier >= 0.5 && impact.multiplier <= 1.5);
    const clean = structuredClone(state);
    for (const record of Object.values(clean.designDelivered)) { delete record.satisfaction; delete record.sales; }
    assert.deepEqual(designImpact(clean), impact);
    state.designDelivered['unknown:0'] = { catalogKey: 'unknown:0', optionId: 'invented', priorityId: 'balanced', sales: 1e9 };
    assert.deepEqual(designImpact(state), impact);
  }
});

test('save reload preserves released effects and pending decisions without charging again', () => {
  const state = fresh(3);
  releaseDesigns(state, 'a:gameplay', completedJob('a:gameplay', 'player-care'));
  const job = state.jobs['i:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  assert.equal(approveDesign(state, 'i:gameplay', 0, optionFor('i:gameplay', job).id, 'collector-focus').ok, true);
  const snapshot = structuredClone(state);
  const released = designImpact(state), planned = designImpact(state, { planned: true });
  save();
  runtime.S = null;
  assert.equal(load(), true);
  assert.equal(runtime.S.cash, snapshot.cash);
  assert.equal(runtime.S.jobs['i:gameplay'].need, snapshot.jobs['i:gameplay'].need);
  assert.equal(runtime.S.jobs['i:gameplay'].prog, snapshot.jobs['i:gameplay'].prog);
  assert.deepEqual(runtime.S.jobs['i:gameplay'].stages.map(stage => [stage.need, stage.design]), snapshot.jobs['i:gameplay'].stages.map(stage => [stage.need, stage.design]));
  assert.deepEqual(designImpact(runtime.S), released);
  assert.deepEqual(designImpact(runtime.S, { planned: true }), planned);
});

test('legacy custom choices stay neutral and already-started work survives migration', () => {
  const state = fresh();
  const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  job.prog = 1;
  job.stages[0].choice = 'My old custom mechanics';
  state.designChoices = { 'a:gameplay:0': { stage: 'Core mechanics', choice: 'My old custom mechanics', advanced: true } };
  delete state.designDelivered;
  delete state.designVersion;
  assert.equal(load(JSON.stringify(state)), true);
  const migrated = runtime.S.jobs['a:gameplay'];
  assert.equal(migrated.stages[0].choice, 'My old custom mechanics');
  assert.equal(migrated.stages[0].approved, true);
  assert.notEqual(migrated.stages[1].approved, true);
  assert.equal(designImpact(runtime.S).satisfaction, 0);
  assert.equal(designImpact(runtime.S).sales, 0);
  work();
  assert.ok(migrated.prog > 1);
});

function renderSurfaces(t) {
  const originals = Object.fromEntries(['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md'].map(key => [key, { innerHTML: '', hidden: false, style: {} }]));
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  const tab = runtime.tab;
  runtime.tab = 'dev';
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    runtime.tab = tab;
    runtime.modalOpen = false;
  });
}

test('released development decisions affect satisfaction on launch day', t => {
  renderSurfaces(t);
  const readyForLaunch = () => {
    const state = fresh(2);
    state.mk = 0;
    state.qa = 1;
    state.lw = 1;
    state.items = Array.from({ length: 8 }, (_, index) => ({ id: index + 1, t: index < 3 ? '5c' : '4c', r: index < 3 ? 5 : 4, n: 'Launch roster ' + (index + 1), need: 16, done: 1, pw: 70 }));
    state.bans = [{ id: 1, kind: 'standard', name: 'Launch Standard', pool: [1],
      item: 1, s: state.lw, w: null, rate: .8 }];
    return state;
  };
  readyForLaunch();
  launchGame();
  const baseline = runtime.S.sat;
  const state = readyForLaunch();
  releaseDesigns(state, 'a:gameplay', completedJob('a:gameplay', 'player-care'));
  const impact = designImpact(state);
  assert.ok(impact.satisfaction > 0);
  launchGame();
  closeTo(state.sat, baseline + impact.satisfaction);
});
