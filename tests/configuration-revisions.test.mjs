import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, RO } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { stagedJob, currentStage } from '../src/development.js';
import { stageEditStatus } from '../src/stage-edit.js';
import { stageCatalog, canConfigureDesign, quoteDesign, approveDesign, designImpact } from '../src/design.js';
import {
  createRosterJob, currentRosterStage, rosterCatalog, canConfigureRoster,
  quoteRosterStage, approveRosterStage, rosterQuality, rosterImpact
} from '../src/roster-production.js';
import { work } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { configureStage, refreshDesignQuote } from '../src/design-ui.js';
import { configureRosterStage } from '../src/roster-production-ui.js';
import { gachaConfig } from '../src/gacha.js';
import { mc, stageView } from '../src/ui.js';

const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} should equal ${expected}`);

function fresh(phase = 1) {
  init();
  const state = runtime.S;
  state.ph = phase;
  state.g = { n: 'Revision Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  state.inv = Object.fromEntries(ASP.map(([key]) => [key, 1]));
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  state.framework = { elements: ['Flame'], roles: ['Damage', 'Support'], types: ['Sword'], functions: ['Support'] };
  return state;
}

function story(state, need = 80) {
  const key = 'a:story', job = state.jobs[key] = stagedJob('story', need, 'Story');
  const option = stageCatalog(key, job, 0).options.find(option => option.cost === 0);
  return { key, job, option };
}

function roster(state, type = '5c', need = 100) {
  const item = { id: 1, t: type, r: RO[type][1], n: 'Revision item', e: '✦',
    role: type[1] === 'w' ? 'Support' : 'Damage', type: 'Sword', need,
    done: 0, pw: 0, cost: RO[type][2], productionCost: RO[type][2], appeal: 0, features: [] };
  state.items = [item];
  state.iid = item.id;
  const key = 'r:1', job = state.jobs[key] = createRosterJob(item);
  return { item, key, job, option: rosterCatalog(job, 0).options[0] };
}

function finishCurrentStage(state, key) {
  runtime.S = state;
  const initialIndex = currentStage(state.jobs[key]).index;
  let cycles = 0;
  while (state.jobs[key] && currentStage(state.jobs[key])?.index === initialIndex && cycles < 100) {
    work();
    state.d += 7;
    cycles++;
  }
  assert.ok(cycles < 100, 'staffed work should finish the current stage');
  return cycles;
}

function surfaces(t) {
  const originals = ['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const runtimeBefore = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB };
  const fields = new Map(['#md', '#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint',
    '#stage-quote', '#stage-error', '#roster-stage-quote', '#roster-stage-error']
    .map(key => [key, { innerHTML: '', textContent: '', hidden: false, style: {} }]));
  fields.set('#md .modal-actions button', { disabled: false, textContent: '' });
  fields.set('#stage-config', { dataset: { jobKey: 'a:story', stageIndex: '0' } });
  fields.set('#roster-stage-config', { dataset: { itemId: '1', stageIndex: '0' } });
  const selection = { approach: '', priority: 'balanced' };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false,
    querySelector(selector) {
      if (selector === 'input[name="stage-approach"]:checked') return { value: selection.approach };
      if (selector === 'input[name="stage-priority"]:checked') return { value: selection.priority };
      return fields.get(selector) ?? null;
    },
    querySelectorAll: () => [], documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  runtime.tab = 'dev';
  runtime.modalOpen = false;
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, runtimeBefore);
  });
  return { fields, selection };
}

test('completed World/lore stays locked at its old boundary and cannot be reopened with a larger scope', () => {
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  for (const progress of [job.stages[0].need, job.stages[0].need - 5e-9]) {
    job.prog = progress;
    const before = structuredClone(state);
    assert.equal(stageEditStatus(job, 0).complete, true);
    assert.equal(canConfigureDesign(state, key, 0), false);
    assert.equal(quoteDesign(state, key, 0, option.id, 'collector-focus'), null);
    assert.equal(approveDesign(state, key, 0, option.id, 'collector-focus').ok, false);
    assert.deepEqual(state, before);
    assert.equal(canConfigureDesign(state, key, 1), true);
  }
});

test('retained completed QA and removed delivered jobs cannot be configured again', () => {
  const state = fresh(2);
  const job = state.jobs.qa = { lb: 'QA and polish', roles: [], need: 30, prog: 30,
    stages: [{ name: 'QA and polish', role: 'eng', need: 30, baseNeed: 30, approved: true }] };
  state.qa = 1;
  const option = stageCatalog('qa', job, 0).options[0];
  const before = structuredClone(state);
  assert.equal(canConfigureDesign(state, 'qa', 0), false);
  assert.equal(approveDesign(state, 'qa', 0, option.id, 'player-care').ok, false);
  assert.equal(canConfigureDesign(state, 'a:story', 0), false);
  assert.equal(approveDesign(state, 'a:story', 0, option.id).ok, false);
  assert.deepEqual(state, before);
});

test('a started revision preserves earned work and adds a full current-team work cycle even for a faster approach', () => {
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  work();
  const original = structuredClone(state), progress = job.prog, oldNeed = job.stages[0].need;
  const quote = quoteDesign(state, key, 0, option.id, 'fast-delivery');
  assert.equal(quote.revision, true);
  assert.equal(quote.started, true);
  assert.equal(quote.reworkWeeks, 1);
  closeTo(quote.reworkWork, C.pts * state.st.des);
  closeTo(quote.need, Math.max(oldNeed, quote.scopeNeed) + quote.reworkWork);
  const cash = state.cash;
  assert.equal(approveDesign(state, key, 0, option.id, 'fast-delivery').ok, true);
  assert.equal(job.prog, progress);
  closeTo(state.cash, cash - quote.cost);
  closeTo(job.need, job.stages.reduce((sum, stage) => sum + stage.need, 0));
  assert.equal(job.stages[0].revisions, 1);
  const revised = structuredClone(state);
  const originalCycles = finishCurrentStage(original, key);
  const revisedCycles = finishCurrentStage(revised, key);
  assert.equal(revisedCycles, originalCycles + 1);
});

test('an approved but unstarted stage can change without a rework delay while duplicate submission remains free', () => {
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  const quote = quoteDesign(state, key, 0, option.id, 'player-care'), cash = state.cash;
  assert.equal(quote.revision, true);
  assert.equal(quote.started, false);
  assert.equal(quote.reworkWork, 0);
  assert.equal(quote.reworkWeeks, 0);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, true);
  closeTo(state.cash, cash - quote.cost);
  closeTo(job.stages[0].need, quote.scopeNeed);
  const before = structuredClone(state);
  assert.equal(quoteDesign(state, key, 0, option.id, 'player-care').changed, false);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, false);
  assert.deepEqual(state, before);
});

test('repeated revisions accumulate rework and survive save reload without repeating charges', () => {
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  work();
  assert.equal(approveDesign(state, key, 0, option.id, 'fast-delivery').ok, true);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, true);
  assert.equal(job.stages[0].revisions, 2);
  closeTo(job.stages[0].reworkWork, 2 * C.pts);
  assert.equal(job.stages[0].revisionHistory.length, 2);
  const before = structuredClone(state);
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.jobs[key], before.jobs[key]);
  assert.equal(runtime.S.cash, before.cash);
  const afterLoad = structuredClone(runtime.S);
  assert.equal(approveDesign(runtime.S, key, 0, option.id, 'player-care').ok, false);
  assert.deepEqual(runtime.S, afterLoad);
});

test('invalid, future, unaffordable and wrong-phase revisions leave all state unchanged', () => {
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  work();
  for (const [index, approach, priority] of [
    [0, 'unknown', 'balanced'], [0, option.id, 'unknown'],
    [1, stageCatalog(key, job, 1).options[0].id, 'player-care']
  ]) {
    const before = structuredClone(state);
    assert.equal(approveDesign(state, key, index, approach, priority).ok, false);
    assert.deepEqual(state, before);
  }
  state.cash = 0;
  let before = structuredClone(state);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, false);
  assert.deepEqual(state, before);
  state.cash = 500000;
  state.ph = 2;
  before = structuredClone(state);
  assert.equal(canConfigureDesign(state, key, 0), false);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, false);
  assert.deepEqual(state, before);
});

test('legacy started work can be revised and only the final design is released with the completed job', () => {
  const state = fresh(), { key, job, option } = story(state);
  job.stages[0].approved = true;
  job.stages[0].choice = 'Legacy custom world';
  job.prog = 2;
  const quote = quoteDesign(state, key, 0, option.id, 'player-care');
  assert.equal(quote.changed, true);
  assert.equal(quote.reworkWeeks, 1);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, true);
  assert.equal(designImpact(state).count, 0);
  for (let guard = 0; state.jobs[key] && guard < 200; guard++) {
    const active = currentStage(state.jobs[key]);
    if (!active.stage.approved) {
      const next = stageCatalog(key, job, active.index).options[0];
      assert.equal(approveDesign(state, key, active.index, next.id).ok, true);
    }
    work();
  }
  assert.equal(state.jobs[key], undefined);
  assert.equal(state.designDelivered['story:0'].priorityId, 'player-care');
  assert.equal(designImpact(state).count, 5);
  assert.equal(canConfigureDesign(state, key, 0), false);
});

test('a role-only character concept revision counts as rework and the role locks when concept work completes', () => {
  const state = fresh(), { item, job, option } = roster(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Damage').ok, true);
  work();
  const originalQuality = rosterQuality(state, item), progress = job.prog, oldNeed = job.need;
  const quote = quoteRosterStage(state, item.id, 0, option.id, 'balanced', 'Support');
  assert.equal(quote.changed, true);
  assert.equal(quote.reworkWeeks, 1);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Support').ok, true);
  assert.equal(item.role, 'Support');
  assert.equal(job.prog, progress);
  closeTo(job.need, oldNeed + quote.reworkWork);
  assert.deepEqual(rosterQuality(state, item), originalQuality);
  assert.equal(rosterImpact(item).multiplier, 1);
  finishCurrentStage(state, 'r:1');
  assert.equal(canConfigureRoster(state, item.id, 0), false);
  const before = structuredClone(state), next = rosterCatalog(job, 1).options[0];
  assert.equal(approveRosterStage(state, item.id, 1, next.id, 'balanced', 'Damage').ok, false);
  assert.deepEqual(state, before);
});

test('roster revisions keep quality provisional, accumulate costs, and preserve the latest release history', () => {
  const state = fresh(), { item, key, job, option } = roster(state, '5w');
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'quality-focus').ok, true);
  work();
  const budget = item.productionCost, progress = job.prog;
  const quote = quoteRosterStage(state, item.id, 0, option.id, 'collector-focus');
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'collector-focus').ok, true);
  closeTo(item.productionCost, budget + quote.cost);
  assert.equal(job.prog, progress);
  assert.equal(rosterImpact(item).sales, 0);
  assert.equal(designImpact(state).count, 0);
  const before = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'collector-focus').ok, false);
  assert.deepEqual(state, before);
  for (let guard = 0; !item.done && guard < 200; guard++) {
    const active = currentRosterStage(state.jobs[key]);
    if (!active.stage.approved) {
      const next = rosterCatalog(job, active.index).options[0];
      assert.equal(approveRosterStage(state, item.id, active.index, next.id).ok, true);
    }
    work();
  }
  assert.equal(item.done, 1);
  assert.equal(state.jobs[key], undefined);
  assert.equal(item.production.stages[0].design.priorityId, 'collector-focus');
  assert.equal(item.production.stages[0].revisions, 1);
  assert.ok(rosterImpact(item).sales > 0);
  assert.equal(designImpact(state).count, 0);
  assert.equal(canConfigureRoster(state, item.id, 0), false);
});

test('roster revisions reject future, invalid and unaffordable changes atomically', () => {
  const state = fresh(), { item, job, option } = roster(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id).ok, true);
  work();
  for (const [index, approach, priority, role] of [
    [0, 'unknown', 'balanced', 'Damage'], [0, option.id, 'unknown', 'Damage'],
    [0, option.id, 'balanced', 'Invented'], [1, rosterCatalog(job, 1).options[0].id, 'balanced', 'Damage']
  ]) {
    const before = structuredClone(state);
    assert.equal(approveRosterStage(state, item.id, index, approach, priority, role).ok, false);
    assert.deepEqual(state, before);
  }
  state.cash = 0;
  let before = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'quality-focus', 'Support').ok, false);
  assert.deepEqual(state, before);
  state.cash = 500000;
  state.ph = 0;
  before = structuredClone(state);
  assert.equal(canConfigureRoster(state, item.id, 0), false);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'quality-focus').ok, false);
  assert.deepEqual(state, before);
});

test('reconfiguration UI preselects the saved choices, previews rework and applies only a changed configuration', t => {
  const { fields, selection } = surfaces(t);
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id, 'player-care').ok, true);
  work();
  selection.approach = option.id;
  selection.priority = 'player-care';
  const before = structuredClone(state);
  configureStage(key, 0);
  const html = fields.get('#md').innerHTML;
  assert.match(html, /Change design:/);
  assert.ok(html.includes('value="' + option.id + '" checked'));
  assert.match(html, /value="player-care" checked/);
  assert.equal(fields.get('#md .modal-actions button').disabled, true);
  assert.deepEqual(state, before);
  selection.priority = 'collector-focus';
  refreshDesignQuote();
  assert.match(fields.get('#stage-quote').innerHTML, /Added rework/);
  assert.match(fields.get('#stage-quote').innerHTML, /extra (?:production )?week/);
  assert.match(fields.get('#stage-quote').innerHTML, /not refunded/);
  assert.equal(fields.get('#md .modal-actions button').disabled, false);
  const quote = quoteDesign(state, key, 0, option.id, 'collector-focus');
  mc(0);
  assert.equal(runtime.modalOpen, false);
  closeTo(job.stages[0].need, quote.need);
  assert.equal(job.prog, before.jobs[key].prog);
  assert.equal(job.stages[0].design.priorityId, 'collector-focus');
});

test('completed stages and systems expose no configure action and direct modal calls remain closed', t => {
  const { fields } = surfaces(t);
  const state = fresh(), { key, job, option } = story(state);
  assert.equal(approveDesign(state, key, 0, option.id).ok, true);
  job.prog = job.stages[0].need;
  const rows = stageView(job, key);
  assert.match(rows, /Complete · locked/);
  assert.doesNotMatch(rows, /configureStage\('a:story',0\)/);
  assert.match(rows, /configureStage\('a:story',1\)/);
  fields.get('#md').innerHTML = 'unchanged';
  runtime.modalOpen = false;
  configureStage(key, 0);
  assert.equal(fields.get('#md').innerHTML, 'unchanged');
  assert.equal(runtime.modalOpen, false);
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', rate: .8 };
  gachaConfig();
  assert.equal(fields.get('#md').innerHTML, 'unchanged');
  const { item, job: rosterJob, option: rosterOption } = roster(state);
  assert.equal(approveRosterStage(state, item.id, 0, rosterOption.id).ok, true);
  assert.match(stageView(rosterJob, 'r:1'), /Reconfigure stage/);
  rosterJob.prog = rosterJob.stages[0].need;
  configureRosterStage(item.id, 0);
  assert.equal(fields.get('#md').innerHTML, 'unchanged');
  assert.doesNotMatch(stageView(rosterJob, 'r:1'), /configureRosterStage\(1,0\)/);
});
