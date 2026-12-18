import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime, init } from '../src/state.js';
import { RO } from '../src/config.js';
import {
  createRosterJob, rosterJobKey, currentRosterStage, rosterCatalog, characterRoleOptions,
  quoteRosterStage, approveRosterStage, migrateRosterState
} from '../src/roster-production.js';
import { work } from '../src/simulation.js';
import { save, load } from '../src/storage.js';
import {
  configureRosterStage, refreshRosterStageQuote, rosterCard, rosterQualityPanel, rosterStageSummary
} from '../src/roster-production-ui.js';
import { mc } from '../src/ui.js';

function fixture(type = '5c') {
  init();
  const state = runtime.S;
  state.g = { n: 'Role Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  state.ph = 1;
  state.st = { des: 5, art: 5, eng: 5, cm: 5 };
  state.framework = {
    elements: ['Flame'], roles: ['Main DPS', 'Support', 'Healer'],
    types: ['Sword'], functions: ['Energy recharge', 'Damage']
  };
  const item = {
    id: 1, t: type, r: RO[type][1], n: 'Role design', e: type[1] === 'w' ? '⚔️' : '🔥',
    done: 0, pw: 0, need: RO[type][3], cost: RO[type][2], productionCost: RO[type][2],
    role: type[1] === 'w' ? 'Energy recharge' : 'Main DPS', type: 'Sword',
    element: type[1] === 'w' ? undefined : 'Flame', features: [], appeal: 0
  };
  state.items.push(item);
  state.iid = item.id;
  const job = state.jobs[rosterJobKey(item.id)] = createRosterJob(item);
  return { state, item, job, option: rosterCatalog(job, 0).options[0] };
}

test('concept role selection is previewed without mutation and survives approval, delivery and reload', t => {
  // Include real storage round trips instead of falling back to a stale memory save.
  gameFixture(t,1);
  const { state, item, job, option } = fixture();
  const before = structuredClone(state);
  const original = quoteRosterStage(state, item.id, 0, option.id, 'quality-focus');
  const quote = quoteRosterStage(state, item.id, 0, option.id, 'quality-focus', 'Support');
  assert.equal(quote.characterRole, 'Support');
  assert.deepEqual(state, before, 'a role preview must not modify the commissioned role');
  assert.deepEqual(quote.projectedQuality, original.projectedQuality, 'a role label must not add an invented quality bonus');
  const result = approveRosterStage(state, item.id, 0, option.id, 'quality-focus', 'Support');
  assert.equal(result.ok, true, result.error);
  assert.equal(item.role, 'Support');
  assert.equal(job.stages[0].characterRole, 'Support');
  assert.equal(state.cash, before.cash - quote.cost);
  work();
  assert.equal(save(), true);
  assert.equal(load(), true);
  const restored = runtime.S.items[0];
  assert.equal(restored.role, 'Support');
  assert.equal(runtime.S.jobs['r:1'].stages[0].characterRole, 'Support');
  for (let guard = 0; !restored.done && guard < 20; guard++) {
    const activeJob = runtime.S.jobs['r:1'];
    const active = currentRosterStage(activeJob);
    if (!active.stage.approved) {
      const baseline = rosterCatalog(activeJob, active.index).options[0];
      assert.equal(approveRosterStage(runtime.S, restored.id, active.index, baseline.id).ok, true);
    }
    work();
  }
  assert.equal(restored.done, 1);
  assert.equal(restored.production.characterRole, 'Support');
  assert.equal(restored.production.stages[0].characterRole, 'Support');
  assert.equal(save(), true);
  assert.equal(load(), true);
  assert.equal(runtime.S.items[0].production.characterRole, 'Support');
});

test('invalid and unaffordable role approvals leave role, cash and work untouched', () => {
  const { state, item, job, option } = fixture();
  for (const role of ['', 'Unknown role', '   ', null, 42]) {
    const before = structuredClone(state);
    assert.equal(quoteRosterStage(state, item.id, 0, option.id, 'balanced', role), null);
    assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', role).ok, false);
    assert.deepEqual(state, before);
  }
  state.cash = 0;
  const before = structuredClone(state);
  const result = approveRosterStage(state, item.id, 0, option.id, 'quality-focus', 'Healer');
  assert.equal(result.ok, false);
  assert.match(result.error, /cannot afford/);
  assert.deepEqual(state, before);
  assert.equal(item.role, 'Main DPS');
  assert.equal(job.stages[0].approved, undefined);
});

test('combat role can be revised during concept work but duplicate and later-stage changes remain blocked', () => {
  const { state, item, job, option } = fixture();
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Support').ok, true);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Healer').ok, true);
  assert.equal(item.role, 'Healer');
  assert.equal(job.stages[0].revisions, 1);
  assert.equal(job.stages[0].reworkWork, 0, 'unstarted concept revisions need no rework');
  const approved = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Healer').ok, false);
  assert.deepEqual(state, approved);
  work();
  assert.equal(currentRosterStage(job).index, 1);
  const next = rosterCatalog(job, 1).options[0];
  const before = structuredClone(state);
  assert.equal(approveRosterStage(state, item.id, 1, next.id, 'balanced', 'Support').ok, false);
  assert.deepEqual(state, before);
  assert.equal(approveRosterStage(state, item.id, 1, next.id, 'balanced', 'Healer').ok, true);
  assert.equal(job.stages[1].characterRole, 'Healer');
});

test('saved roles remain available after framework edits and legacy unspecified work can continue', () => {
  const { state, item, job, option } = fixture();
  state.framework.roles = ['Healer', 'Healer'];
  assert.deepEqual(new Set(characterRoleOptions(state, item)), new Set(['Healer', 'Main DPS']));
  assert.equal(characterRoleOptions(state, item).length, 2);
  delete state.framework;
  assert.deepEqual(characterRoleOptions(state, item), ['Main DPS']);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Main DPS').ok, true);
  assert.equal(job.stages[0].characterRole, 'Main DPS');

  const legacy = fixture();
  delete legacy.item.role;
  delete legacy.state.framework;
  delete legacy.state.rosterVersion;
  legacy.state.jobs = { roster: { need: legacy.item.need, prog: 1, roles: ['art', 'des'] } };
  migrateRosterState(legacy.state);
  const migrated = legacy.state.jobs['r:1'];
  assert.equal(currentRosterStage(migrated).stage.approved, true);
  work();
  assert.equal(currentRosterStage(migrated).index, 1);
  assert.equal(approveRosterStage(legacy.state, legacy.item.id, 1, rosterCatalog(migrated, 1).options[0].id).ok, true);
  assert.equal(legacy.item.role, undefined);
});

test('weapon functions cannot be overwritten with a character combat role', () => {
  const { state, item, job, option } = fixture('5w');
  assert.deepEqual(characterRoleOptions(state, item), []);
  const before = structuredClone(state);
  assert.equal(quoteRosterStage(state, item.id, 0, option.id, 'balanced', 'Support'), null);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Support').ok, false);
  assert.deepEqual(state, before);
  assert.equal(approveRosterStage(state, item.id, 0, option.id).ok, true);
  assert.equal(item.role, 'Energy recharge');
  assert.equal(job.stages[0].characterRole, undefined);
});

function uiFixture(t, type = '5c') {
  const originals = Object.fromEntries(['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const oldRuntime = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB };
  const data = fixture(type);
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md', '#roster-stage-quote', '#roster-stage-error']
    .map(key => [key, { innerHTML: '', textContent: '', hidden: true, style: {} }]));
  fields.set('#roster-stage-config', { dataset: { itemId: '1', stageIndex: '0' } });
  fields.set('#md .modal-actions button', { disabled: false });
  fields.set('input[name="roster-approach"]:checked', { value: data.option.id });
  fields.set('input[name="roster-priority"]:checked', { value: 'balanced' });
  if (type[1] !== 'w') fields.set('#roster-character-role', { value: data.item.role });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  runtime.tab = 'ros';
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, oldRuntime);
  });
  return { ...data, fields };
}

test('the concept selector previews and commits an escaped custom combat role through the real UI action', t => {
  const { state, item, job, fields } = uiFixture(t);
  const role = '<b>Healer</b>& "Support"';
  const escaped = '&lt;b&gt;Healer&lt;/b&gt;&amp; &quot;Support&quot;';
  state.framework.roles.push(role);
  configureRosterStage(item.id, 0);
  const html = fields.get('#md').innerHTML;
  assert.match(html, /id="roster-character-role"/);
  assert.match(html, /Team needed/);
  assert.ok(html.includes('value="' + escaped + '"'));
  assert.doesNotMatch(html, /<b>Healer<\/b>/);
  const before = structuredClone(state);
  fields.get('#roster-character-role').value = role;
  refreshRosterStageQuote();
  assert.deepEqual(state, before);
  assert.ok(fields.get('#roster-stage-quote').innerHTML.includes(escaped));
  mc(1);
  assert.deepEqual(state, before, 'cancel must not commit the selected role');

  fields.get('#roster-character-role').value = item.role;
  configureRosterStage(item.id, 0);
  fields.get('#roster-character-role').value = role;
  mc(0);
  assert.equal(item.role, role);
  assert.equal(job.stages[0].characterRole, role);
  for (const report of [rosterCard(item), rosterQualityPanel(item), rosterStageSummary(job.stages[0], job, 0)]) {
    assert.ok(report.includes(escaped));
    assert.doesNotMatch(report, /<b>Healer<\/b>/);
  }
  assert.equal(fields.get('#md').hidden, true);
});

test('unaffordable role configuration keeps the draft open without changing the approved data', t => {
  const { state, item, job, fields } = uiFixture(t);
  configureRosterStage(item.id, 0);
  fields.get('#roster-character-role').value = 'Healer';
  fields.get('input[name="roster-priority"]:checked').value = 'quality-focus';
  state.cash = 0;
  const before = structuredClone(state);
  refreshRosterStageQuote();
  assert.equal(fields.get('#md .modal-actions button').disabled, true);
  mc(0);
  assert.deepEqual(state, before);
  assert.equal(item.role, 'Main DPS');
  assert.equal(job.stages[0].approved, undefined);
  assert.equal(fields.get('#roster-character-role').value, 'Healer');
  assert.equal(fields.get('#md').hidden, false);
  assert.match(fields.get('#roster-stage-error').textContent, /cannot afford/);
});

test('later character stages show the locked role and weapon configuration keeps its function', t => {
  const { state, item, job, option, fields } = uiFixture(t);
  assert.equal(approveRosterStage(state, item.id, 0, option.id, 'balanced', 'Healer').ok, true);
  work();
  fields.get('#roster-stage-config').dataset.stageIndex = '1';
  fields.get('input[name="roster-approach"]:checked').value = rosterCatalog(job, 1).options[0].id;
  fields.delete('#roster-character-role');
  configureRosterStage(item.id, 1);
  assert.match(fields.get('#md').innerHTML, /Healer/);
  assert.doesNotMatch(fields.get('#md').innerHTML, /id="roster-character-role"/);

  const weapon = fixture('4w');
  fields.get('#roster-stage-config').dataset.stageIndex = '0';
  fields.get('input[name="roster-approach"]:checked').value = weapon.option.id;
  configureRosterStage(weapon.item.id, 0);
  assert.match(fields.get('#md').innerHTML, /Weapon function/);
  assert.match(fields.get('#md').innerHTML, /Energy recharge/);
  assert.doesNotMatch(fields.get('#md').innerHTML, /id="roster-character-role"/);
});
