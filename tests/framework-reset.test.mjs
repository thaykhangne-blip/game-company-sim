import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { resetRosterForFramework } from '../src/roster-framework.js';
import { frameworkEditor, saveFramework } from '../src/roster.js';
import { stagedJob, launchGame, launchRosterReady } from '../src/development.js';
import { createRosterJob } from '../src/roster-production.js';
import { tick } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { mc, modal } from '../src/ui.js';

function fresh(phase = 1) {
  init();
  const state = runtime.S;
  state.ph = phase;
  state.g = { n: 'Framework Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  state.inv = Object.fromEntries(ASP.map(([key]) => [key, 1]));
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  state.framework = { elements: ['Flame'], roles: ['Damage'], types: ['Sword'], functions: ['Support'] };
  return state;
}

function populated(phase = 1) {
  const state = fresh(phase);
  state.items = [
    { id: 3, t: '5c', r: 5, n: 'Released character', need: 16, done: 1, pw: 80, role: 'Damage' },
    { id: 7, t: '4w', r: 4, n: 'Planned weapon', need: 5, done: 0, pw: 0, role: 'Support' },
    { id: 9, t: '4c', r: 4, n: 'Working character', need: 8, done: 0, pw: 0, role: 'Damage' }
  ];
  state.jobs['r:7'] = createRosterJob(state.items[1]);
  state.jobs['r:9'] = createRosterJob(state.items[2], 1);
  state.jobs.roster = { need: 29, prog: 17, roles: ['art', 'des'] };
  state.jobs['a:story'] = stagedJob('story', 20, 'Story');
  state.jobs.gacha = { need: 30, prog: 0, roles: ['des'] };
  state.bans = [{ id: 6, item: 3, s: 1, w: 3, rate: .8 }, { id: 8, item: 3, s: 4, w: 3, rate: .8 }];
  state.act = 6;
  state.hype = 70;
  state.bannerRevenue = 1200;
  state.iid = 21;
  state.bid = 14;
  state.ui = { err: 'Old banner error', bs: 8, bi: 3, bw: 3, rosterError: 'Old roster error', rosterDraft: {}, lw: 12 };
  return state;
}

function surfaces(t) {
  const originals = ['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const runtimeBefore = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB };
  const fields = new Map(['#md', '#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#framework-error']
    .map(key => [key, { innerHTML: '', textContent: '', hidden: false, style: {} }]));
  for (const [key, value] of Object.entries({ elements: 'Flame, Tide', roles: 'Damage, Healer', types: 'Sword', functions: 'Support' })) {
    fields.set('#fw-' + key, { value });
  }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [], documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  runtime.tab = 'ros';
  runtime.modalOpen = false;
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, runtimeBefore);
  });
  return fields;
}

test('confirmed framework reset removes every roster dependency but preserves the studio and spent funds', () => {
  const state = populated(3);
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', rate: .8 };
  state.designDelivered = { 'story:0': { optionId: 'retained' } };
  state.wr = 9000;
  const before = structuredClone(state);
  assert.deepEqual(resetRosterForFramework(state), { items: 3, banners: 2, jobs: 3 });
  assert.deepEqual(state.items, []);
  assert.deepEqual(state.bans, []);
  assert.equal(state.act, 0);
  assert.equal(state.hype, 0);
  assert.equal(state.bannerRevenue, 0);
  assert.deepEqual(Object.keys(state.jobs).sort(), ['a:story', 'gacha']);
  for (const key of ['ph', 'cash', 'st', 'inv', 'q', 'g', 'gacha', 'framework', 'iid', 'bid', 'wr', 'designDelivered']) {
    assert.deepEqual(state[key], before[key], key);
  }
  assert.deepEqual(state.ui, { lw: 12 });
  const cleared = structuredClone(state);
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.items, []);
  assert.deepEqual(runtime.S.bans, []);
  assert.equal(runtime.S.cash, cleared.cash);
  assert.equal(runtime.S.iid, cleared.iid);
  assert.equal(runtime.S.bid, cleared.bid);
});

test('first framework setup opens directly and saves the entered categories', t => {
  const fields = surfaces(t);
  const state = fresh();
  delete state.framework;
  const cash = state.cash;
  frameworkEditor();
  assert.match(fields.get('#md').innerHTML, /Choose a starting set/);
  assert.doesNotMatch(fields.get('#md').innerHTML, /Reset roster and edit/);
  mc(0);
  assert.deepEqual(state.framework.roles, ['Damage', 'Healer']);
  assert.deepEqual(state.framework.elements, ['Flame', 'Tide']);
  assert.equal(state.cash, cash);
  assert.equal(runtime.modalOpen, false);
});

test('canceling an existing-framework warning preserves the whole game, including saved empty frameworks', t => {
  const fields = surfaces(t);
  for (const empty of [false, true]) {
    const state = populated();
    if (empty) state.framework = { elements: [], roles: [], types: [], functions: [] };
    const before = structuredClone(state);
    frameworkEditor();
    const html = fields.get('#md').innerHTML;
    assert.match(html, /all roster members/);
    assert.match(html, /planned, in-progress and completed characters and weapons/);
    assert.match(html, /banners/);
    assert.match(html, /not be refunded/);
    assert.doesNotMatch(html, /id="fw-roles"/);
    mc(1);
    assert.deepEqual(state, before);
    assert.equal(runtime.modalOpen, false);
  }
});

test('confirming the warning resets immediately and canceling the editor cannot resurrect the roster', t => {
  const fields = surfaces(t);
  const state = populated();
  const framework = structuredClone(state.framework), cash = state.cash;
  frameworkEditor();
  mc(0);
  assert.deepEqual(state.items, []);
  assert.deepEqual(state.bans, []);
  assert.equal(state.jobs['r:7'], undefined);
  assert.equal(state.jobs.roster, undefined);
  assert.match(fields.get('#md').innerHTML, /id="fw-roles"/);
  assert.match(fields.get('#md').innerHTML, />Damage<\/textarea>/);
  assert.equal(runtime.modalOpen, true);
  mc(1);
  assert.deepEqual(state.items, []);
  assert.deepEqual(state.framework, framework);
  assert.equal(state.cash, cash);
  assert.equal(runtime.modalOpen, false);
});

test('invalid framework input retains the authorized draft and a later valid save closes it', t => {
  const fields = surfaces(t);
  const state = populated();
  const before = structuredClone(state.framework);
  frameworkEditor();
  mc(0);
  fields.get('#fw-roles').value = 'x'.repeat(41);
  mc(0);
  assert.deepEqual(state.framework, before);
  assert.equal(fields.get('#fw-roles').value.length, 41);
  assert.match(fields.get('#framework-error').textContent, /40 characters/);
  assert.equal(runtime.modalOpen, true);
  fields.get('#fw-roles').value = 'Tank, Healer, Tank';
  mc(0);
  assert.deepEqual(state.framework.roles, ['Tank', 'Healer']);
  assert.equal(runtime.modalOpen, false);
  const saved = structuredClone(state);
  fields.get('#fw-roles').value = 'Unconfirmed rewrite';
  assert.equal(saveFramework(), false);
  assert.deepEqual(state, saved);
  assert.match(fields.get('#md').innerHTML, /Reset roster and edit/);
});

test('direct and stale framework saves cannot bypass a fresh reset warning', t => {
  const fields = surfaces(t);
  const state = populated();
  const before = structuredClone(state);
  fields.get('#fw-roles').value = 'Unconfirmed role';
  assert.equal(saveFramework(), false);
  assert.deepEqual(state, before);
  mc(0);
  const staleSave = runtime.MB[0];
  mc(1);
  // A new roster was commissioned after leaving the authorized editor.
  state.items.push({ id: 22, t: '4c', r: 4, n: 'New design', need: 8, done: 0, pw: 0 });
  const newRoster = structuredClone(state);
  assert.equal(staleSave(), false);
  assert.deepEqual(state, newRoster);
  assert.match(fields.get('#md').innerHTML, /Reset roster and edit/);
  mc(1);
  frameworkEditor();
  mc(0);
  const displacedSave = runtime.MB[0];
  modal('Different dialog', '', [['Close', () => {}]]);
  assert.equal(displacedSave(), false);
  assert.match(fields.get('#md').innerHTML, /Reset roster and edit/);
});

test('a stale reset confirmation cannot erase a replacement game state', t => {
  surfaces(t);
  populated();
  frameworkEditor();
  const confirmOldGame = runtime.MB[0];
  const replacement = populated(3), before = structuredClone(replacement);
  confirmOldGame();
  assert.deepEqual(runtime.S, before);
});

test('resetting a post-production roster blocks both launch paths until a replacement is ready', t => {
  surfaces(t);
  const state = populated(2);
  state.jobs = {};
  state.d = 1;
  state.qa = 1;
  state.mk = 0;
  state.lw = 1;
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', rate: .8 };
  assert.equal(launchRosterReady(), false, 'existing small rosters do not satisfy the new minimum');
  resetRosterForFramework(state);
  assert.equal(launchRosterReady(), false);
  const before = structuredClone(state);
  launchGame();
  assert.deepEqual(state, before, 'direct launch must not bypass roster readiness');
  tick();
  assert.equal(state.ph, 2, 'the clock must also wait for a replacement roster');
  const pending = { id: 23, t: '4c', r: 4, n: 'Pending', need: 8, done: 0, pw: 0 };
  state.items.push(pending);
  state.jobs['r:23'] = createRosterJob(pending);
  assert.equal(launchRosterReady(), false);
  state.items.push({ id: 24, t: '4w', r: 4, n: 'Ready replacement weapon', need: 5, done: 1, pw: 55 });
  assert.equal(launchRosterReady(), false, 'a replacement weapon is not a launch character');
  for (let index = 0; index < 8; index++) state.items.push({
    id: 25 + index, t: index < 3 ? '5c' : '4c', r: index < 3 ? 5 : 4,
    n: 'Replacement character ' + index, done: 1, pw: 65
  });
  assert.equal(launchRosterReady(), true);
  state.bans.push({ id: 15, kind: 'standard', name: 'Replacement Standard pool',
    item: 25, pool: [25], s: state.lw, w: null, rate: .8 });
  launchGame();
  assert.equal(state.ph, 3);
  assert.ok(state.jobs['r:23'], 'optional later commissions may continue after launch');
});
