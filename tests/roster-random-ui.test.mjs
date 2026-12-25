import { developmentCost } from '../src/development-costs.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, FEATURES, RO, STYLES } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { addItem, applyCharacterPick, applyWeaponPick, rosterQuote, randomizeRosterField, randomizeRoster, refreshCharacterCommissionPlan,
  refreshRosterCommissionPlan, applyRosterCommissionPreset, toggleHeroSignature,
  toggleRosterSignature, chooseRosterSignature, delItem, rosterDetails,
  reconfigureRosterItem } from '../src/roster.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from '../src/roster-catalog.js';
import { rosterCard } from '../src/roster-production-ui.js';
import { quoteRosterStage, rosterJobKey } from '../src/roster-production.js';
import { stageView } from '../src/ui.js';
import { validSignatureWeapons } from '../src/signature-weapons.js';
import { modal, mc, mclose, setup } from '../src/ui.js';
import { load } from '../src/storage.js';
import { work } from '../src/simulation.js';
import { esc, $f } from '../src/utils.js';

const FRAMEWORK = {
  elements: ['Solar  "Flare" & Spark', 'Moon   <Shade>'],
  roles: ['Burst  "DPS" & Aid', 'Ward   <Keeper>'],
  types: ['Twin  "Blade" & Guard', 'Focus   <Core>'],
  functions: ['Restore  "Energy" & Health', 'Pierce   <Armor>']
};
const decode = value => String(value).replace(/&(?:amp|lt|gt|quot|#39);/g, entity =>
  ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]);

function attributes(source) {
  const result = {};
  for (const match of source.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    result[match[1]] = decode(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return result;
}

function surfaces(t) {
  const originalGlobals = ['document', 'matchMedia', 'localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const before = { S: runtime.S, tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB,
    mem: runtime.mem, timer: runtime.timer, speed: runtime.speed };
  const fields = new Map();
  let modalNodes = new Set(), buttons = [];
  const textOf = html => decode(html.replace(/<[^>]*>/g, ''));
  const lookup = selector => {
    if (fields.has(selector)) return fields.get(selector);
    const checked = /^input\[name=([^\]]+)\]:checked$/.exec(selector);
    if (checked) return [...modalNodes].find(node => node.tagName === 'INPUT' && node.name === checked[1] && node.checked) ?? null;
    return null;
  };
  const node = (tag = 'div', attrs = {}) => {
    let html = '', value = attrs.value ?? '';
    const element = {
      tagName: tag.toUpperCase(), id: attrs.id || '', name: attrs.name || '', type: attrs.type || '',
      attributes: attrs, dataset: Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-'))
        .map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), value])),
      checked: Object.hasOwn(attrs, 'checked'), disabled: Object.hasOwn(attrs, 'disabled'),
      hidden: false, style: {}, textContent: '', isConnected: true, options: [],
      getAttribute: name => attrs[name] ?? null,
      querySelector: selector => lookup(selector),
      querySelectorAll: () => [],
      contains: child => modalNodes.has(child),
      focus() { document.activeElement = this; },
      get innerHTML() { return html; }, set innerHTML(next) { html = String(next); },
      get value() { return value; },
      set value(next) {
        const candidate = String(next);
        value = this.tagName === 'SELECT' && !this.options.some(option => option.value === candidate) ? '' : candidate;
      }
    };
    return element;
  };
  for (const selector of ['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint']) fields.set(selector, node());
  const container = node();
  let modalHTML = '';
  Object.defineProperty(container, 'innerHTML', {
    get: () => modalHTML,
    set: html => {
      modalHTML = String(html);
      for (const old of modalNodes) {
        old.isConnected = false;
        if (old.id && fields.get('#' + old.id) === old) fields.delete('#' + old.id);
      }
      modalNodes = new Set();
      buttons = [];
      const register = element => {
        modalNodes.add(element);
        if (element.id) fields.set('#' + element.id, element);
        return element;
      };
      for (const match of modalHTML.matchAll(/<(div|p|fieldset|form)\b([^>]*)>/g)) {
        const attrs = attributes(match[2]);
        if (attrs.id) register(node(match[1], attrs));
      }
      for (const match of modalHTML.matchAll(/<input\b([^>]*)>/g)) register(node('input', attributes(match[1])));
      for (const match of modalHTML.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
        const element = register(node('select', attributes(match[1])));
        element.options = [...match[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(option => {
          const attrs = attributes(option[1]);
          // Without a value attribute, browsers collapse ASCII whitespace in the
          // option text. Explicit values must preserve custom framework labels.
          const fallback = textOf(option[2]).replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
          return { value: attrs.value ?? fallback, selected: Object.hasOwn(attrs, 'selected') };
        });
        element.value = (element.options.find(option => option.selected) || element.options[0])?.value || '';
      }
      for (const match of modalHTML.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)) {
        const element = register(node('textarea', attributes(match[1])));
        element.value = decode(match[2]);
      }
      for (const match of modalHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const element = register(node('button', attributes(match[1])));
        element.textContent = textOf(match[2]);
        buttons.push(element);
      }
    }
  });
  fields.set('#md', container);
  const stored = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, hidden: false, querySelector: lookup, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key) ?? null
  } });
  init();
  const state = runtime.S;
  Object.assign(state, { ph: 1, rs: 1234,
    g: { n: 'Random roster test', logo: '⭐', col: '#7c5cff', genre: 'Fantasy RPG', mon: 1 },
    st: { des: 1, art: 1, eng: 1, cm: 1 },
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    framework: structuredClone(FRAMEWORK), ui: { tab: 'dev', devTab: 'roster' }
  });
  runtime.tab = 'dev';
  runtime.modalOpen = false;
  runtime.speed = 0;
  t.after(() => {
    clearInterval(runtime.timer);
    for (const [key, descriptor] of originalGlobals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, before);
  });
  return { fields, state, stored, container, buttons: () => buttons,
    token: () => fields.get('#roster-draft')?.dataset.rosterSession };
}

function draft(fields) {
  return {
    name: fields.get('#rn').value, style: fields.get('#rs').value, lore: fields.get('#rl').value,
    role: fields.get('#rr').value, weaponType: fields.get('#rt').value, complexity: +fields.get('#rc').value,
    features: FEATURES.flatMap((_, index) => fields.get('#rf' + index)?.checked ? [index] : []),
    ...(fields.has('#re') ? { element: fields.get('#re').value } : {})
  };
}

function restoreDraft(fields, value) {
  for (const [key, id] of Object.entries({ name: 'rn', style: 'rs', lore: 'rl', role: 'rr', weaponType: 'rt', complexity: 'rc', element: 're' })) {
    if (fields.has('#' + id)) fields.get('#' + id).value = value[key] ?? '';
  }
  FEATURES.forEach((_, index) => { fields.get('#rf' + index).checked = value.features.includes(index); });
}

function ledger(state = runtime.S) {
  return structuredClone({ cash: state.cash, items: state.items, jobs: state.jobs, iid: state.iid,
    bans: state.bans, research: state.research, ph: state.ph, d: state.d });
}

function assertValidDraft(value, state, weapon) {
  assert.ok(value.name.length > 0 && value.name.length <= 40);
  assert.ok(value.lore.length > 0 && value.lore.length <= 300);
  assert.ok(STYLES.includes(value.style));
  assert.ok((weapon ? state.framework.functions : state.framework.roles).includes(value.role));
  assert.ok(state.framework.types.includes(value.weaponType));
  assert.ok([0, 1, 2].includes(value.complexity));
  assert.equal(new Set(value.features).size, value.features.length);
  assert.ok(value.features.every(index => Number.isInteger(index) && index >= 0 && index < FEATURES.length));
  if (weapon) assert.equal(Object.hasOwn(value, 'element'), false);
  else assert.ok(state.framework.elements.includes(value.element));
}

function quote(type, value) {
  const features = value.features.map(index => FEATURES[index]);
  return {
    cost: developmentCost(runtime.S, RO[type][2] * (1 + value.complexity * .5) + features.reduce((sum, feature) => sum + feature[1], 0)),
    need: RO[type][3] * (1 + value.complexity * .5) + features.reduce((sum, feature) => sum + feature[2], 0)
  };
}

test('a new studio starts with $2.5 million while importing an existing game preserves its balance', t => {
  surfaces(t);
  init();
  assert.equal(C.cash, 2500000);
  assert.equal(runtime.S.cash, 2500000);
  const existing = structuredClone(runtime.S);
  existing.cash = 432100;
  existing.g = { n: 'Existing studio', logo: '⭐', col: '#7c5cff', genre: 'Fantasy RPG', mon: 1 };
  assert.equal(load(JSON.stringify(existing)), true);
  assert.equal(runtime.S.cash, 432100);
  assert.equal(runtime.S.g.n, 'Existing studio');
});

test('creating a game from an older empty save grants the new starting fund through the real setup action', t => {
  const { fields } = surfaces(t);
  init();
  runtime.S.cash = 500000;
  assert.equal(load(JSON.stringify(runtime.S)), true);
  assert.equal(runtime.S.cash, 500000, 'import alone preserves even an older empty save');
  setup();
  assert.doesNotMatch(fields.get('#md').innerHTML, /Monetization/);
  assert.equal(runtime.S.cash,500000);
  mc(0);
  assert.equal(runtime.S.cash,2500000);
  setup();
  fields.get('#gn').value = 'New funded studio';
  mc(0);
  mc(0);
  assert.equal(runtime.S.g.n, 'New funded studio');
  assert.equal(runtime.S.g.mon, 1, 'new games use the neutral base monetization policy');
  assert.equal(runtime.S.cash, 2500000);
});

for (const type of ['4c', '5w']) test(`${type} draft exposes accessible reroll controls for each applicable field`, t => {
  const { fields, container, buttons, token } = surfaces(t);
  addItem(type);
  assert.equal(runtime.modalOpen, true);
  assert.ok(token());
  const keys = ['name', 'style', 'lore', 'role', 'weaponType', 'complexity', 'features',
    ...(type[1] === 'w' ? [] : ['element'])];
  for (const key of keys) {
    const button = buttons().find(button => (button.getAttribute('onclick') || '').includes("randomizeRosterField('" + type + "','" + key + "'"));
    assert.ok(button, 'reroll control for ' + key);
    assert.equal(button.getAttribute('type'), 'button');
    assert.match(button.getAttribute('aria-label') || button.textContent, /random/i);
    assert.ok((button.getAttribute('aria-label') || button.textContent).length > 8);
  }
  assert.equal(buttons().filter(button => (button.getAttribute('onclick') || '')
    .includes("randomizeRosterField('" + type + "','features'")).length, 1,
  'one random button controls the whole optional-touches group');
  for (const index of FEATURES.keys()) {
    assert.ok(!buttons().some(button => (button.getAttribute('onclick') || '')
      .includes("randomizeRosterField('" + type + "','feature:" + index + "'")),
      'individual optional-touch checkboxes must not show duplicate random buttons');
  }
  assert.match(container.innerHTML, /Special touches \(optional\)/);
  assert.equal((container.innerHTML.match(/class="roster-feature-option"/g) || []).length, FEATURES.length);
  const all = buttons().find(button => (button.getAttribute('onclick') || '').includes("randomizeRoster('" + type + "'"));
  assert.ok(all);
  assert.equal(all.getAttribute('type'), 'button');
  assert.match(all.getAttribute('aria-label') || all.textContent, /random.*all|all.*random/i);
  for (const id of ['rn', 'rs', 'rl', 'rr', 'rt', 'rc', ...(type[1] === 'w' ? [] : ['re'])]) {
    assert.ok(fields.has('#' + id));
    assert.match(container.innerHTML, new RegExp('<label[^>]+for="' + id + '"'));
  }
  assert.doesNotMatch(container.innerHTML, /<Shade>|<Keeper>|<Core>|<Armor>/);
  if (type[1] === 'w') {
    assert.equal(fields.has('#re'), false);
    assert.ok(!buttons().some(button => (button.getAttribute('onclick') || '').includes(",'element'")));
  } else assert.equal(fields.get('#rr').value, '', 'manual character creation still requires choosing a combat role');
});

test('a field reroll changes only its own draft field, refreshes the quote, and spends no funds', t => {
  const { fields, state, token } = surfaces(t);
  addItem('4c');
  fields.get('#rn').value = 'Handwritten name';
  fields.get('#rl').value = 'Keep this concept when another field changes.';
  const originalLedger = ledger(state);
  for (const key of ['name', 'style', 'lore', 'role', 'element', 'weaponType', 'complexity', 'features', 'feature:0']) {
    const before = draft(fields);
    fields.get('#rq').innerHTML = 'stale quote';
    assert.equal(randomizeRosterField('4c', key, token()), true, key);
    const after = draft(fields);
    for (const field of Object.keys(before)) {
      if (field === key || (key.startsWith('feature:') && field === 'features')) continue;
      assert.deepEqual(after[field], before[field], key + ' preserves ' + field);
    }
    if (key === 'feature:0') assert.deepEqual(after.features.filter(index => index !== 0), before.features.filter(index => index !== 0));
    assert.doesNotMatch(fields.get('#rq').innerHTML, /stale quote/);
    const expected = quote('4c', after);
    assert.match(fields.get('#rq').innerHTML, new RegExp(esc($f(expected.cost)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok(fields.get('#rq').innerHTML.includes(expected.need + ' pts'));
    assert.deepEqual(ledger(state), originalLedger);
  }
});

for (const type of ['5c', '5w']) test(`${type} full reroll is deterministic, valid for custom categories and commissions exactly the reviewed draft`, t => {
  const { fields, state, token } = surfaces(t);
  addItem(type);
  const initial = draft(fields), before = ledger(state);
  state.rs = 81927;
  assert.equal(randomizeRoster(type, token()), true);
  const generated = draft(fields);
  assertValidDraft(generated, state, type[1] === 'w');
  assert.notDeepEqual(generated, initial);
  assert.deepEqual(ledger(state), before);
  restoreDraft(fields, initial);
  state.rs = 81927;
  assert.equal(randomizeRoster(type, token()), true);
  assert.deepEqual(draft(fields), generated);
  assert.deepEqual(ledger(state), before);
  const expected = quote(type, generated);
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.items.length, 1);
  const item = state.items[0];
  assert.equal(item.n, generated.name);
  assert.equal(item.style, generated.style);
  assert.equal(item.lore, generated.lore);
  assert.equal(item.role, generated.role);
  assert.equal(item.type, generated.weaponType);
  assert.equal(item.element, generated.element);
  assert.equal(item.complexity, generated.complexity);
  assert.deepEqual(item.features, generated.features.map(index => FEATURES[index][0]));
  assert.equal(item.cost, expected.cost);
  assert.equal(item.need, expected.need);
  assert.equal(state.cash, before.cash - expected.cost);
  assert.equal(state.jobs['r:' + item.id].stages.length, type[1] === 'w' ? 6 : 8);
  assert.equal(state.jobs['r:' + item.id].prog, 0);
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true);
  assert.deepEqual(runtime.S.items[0], JSON.parse(saved).items[0]);
  assert.equal(runtime.S.cash, before.cash - expected.cost);
  assert.equal(runtime.S.jobs['r:' + item.id].need, expected.need);
});

test('rerolling a name avoids existing names case-insensitively and leaves the rest of the draft intact', t => {
  const { fields, state, token } = surfaces(t);
  addItem('4c');
  fields.get('#rn').value = 'Handwritten name';
  state.rs = 5421;
  assert.equal(randomizeRosterField('4c', 'name', token()), true);
  const occupied = fields.get('#rn').value;
  state.items.push({ id: 1, t: '4c', r: 4, n: occupied.toUpperCase(), need: 8, done: 1, pw: 60 });
  state.iid = 1;
  fields.get('#rn').value = 'Handwritten name';
  const before = draft(fields), beforeLedger = ledger(state);
  state.rs = 5421;
  assert.equal(randomizeRosterField('4c', 'name', token()), true);
  assert.notEqual(fields.get('#rn').value.toLowerCase(), occupied.toLowerCase());
  assert.notEqual(fields.get('#rn').value, 'Handwritten name');
  const after = draft(fields);
  delete before.name;
  delete after.name;
  assert.deepEqual(after, before);
  assert.deepEqual(ledger(state), beforeLedger);
});

test('a character still needs a combat role and an invalid commission keeps the randomizer draft usable', t => {
  const { fields, state, token } = surfaces(t);
  addItem('4c');
  const before = ledger(state);
  assert.equal(fields.get('#rr').value, '');
  randomizeRosterField('4c', 'name', token());
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.deepEqual(ledger(state), before);
  assert.match(fields.get('#roster-commission-error').textContent, /valid categories|combat role/i);
  assert.equal(randomizeRosterField('4c', 'role', token()), true);
  assert.ok(state.framework.roles.includes(fields.get('#rr').value));
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.items.length, 1);
});

test('closed, replaced, wrong-type and obsolete-state roster forms cannot reroll or mutate the game', t => {
  const { fields, state, token } = surfaces(t);
  addItem('4c');
  let activeToken = token();
  const unchanged = action => {
    const beforeDraft = draft(fields), beforeState = structuredClone(runtime.S);
    const quoteBefore = fields.get('#rq').innerHTML;
    assert.equal(action(), false);
    assert.deepEqual(draft(fields), beforeDraft);
    assert.deepEqual(runtime.S, beforeState, 'rejection does not even advance the random seed');
    assert.equal(fields.get('#rq').innerHTML, quoteBefore);
  };
  unchanged(() => randomizeRoster('5w', activeToken));
  unchanged(() => randomizeRosterField('4c', 'unknown', activeToken));
  mclose();
  unchanged(() => randomizeRoster('4c', activeToken));
  addItem('4c');
  const staleToken = activeToken;
  activeToken = token();
  assert.notEqual(activeToken, staleToken);
  unchanged(() => randomizeRoster('4c', staleToken));
  state.framework = structuredClone(state.framework);
  unchanged(() => randomizeRosterField('4c', 'name', activeToken));
  addItem('4c');
  activeToken = token();
  init();
  unchanged(() => randomizeRoster('4c', activeToken));
  const replacement = runtime.S;
  modal('Unrelated dialog', '<p>This is not a roster draft.</p>', [['Close', () => {}]]);
  const before = structuredClone(replacement);
  assert.equal(randomizeRoster('4c', activeToken), false);
  assert.deepEqual(replacement, before);
});


test('weapon creation offers an optional signature pairing with a matching existing hero', t => {
  const { fields, state, container } = surfaces(t);
  addItem('5c');
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rn').value = 'Moon & <Knight>';
  fields.get('#rt').value = state.framework.types[1];
  mc(0);
  assert.equal(state.items.length, 1);
  const hero = state.items[0];
  addItem('5w');
  const checkbox = fields.get('#r-signature-toggle'), characterSelect = fields.get('#r-signature-character');
  assert.ok(checkbox && characterSelect);
  assert.equal(checkbox.disabled, false);
  assert.match(container.innerHTML, /Signature weapon/);
  assert.match(container.innerHTML, /Moon &amp; &lt;Knight&gt;/);
  assert.doesNotMatch(container.innerHTML, /<Knight>/);
  assert.ok(characterSelect.options.some(option => option.value === String(hero.id)));
  checkbox.checked = true;
  assert.equal(toggleRosterSignature('5w'), true);
  assert.equal(fields.get('#r-signature-choice').hidden, false);
  characterSelect.value = String(hero.id);
  assert.equal(chooseRosterSignature('5w'), true);
  assert.equal(fields.get('#rt').value, hero.type, 'signature weapon automatically matches hero weapon type');
  assert.match(fields.get('#rq').innerHTML, /Signature weapon for Moon &amp; &lt;Knight&gt;/);
  fields.get('#rn').value = 'Moonbreaker';
  const cash = state.cash;
  mc(0);
  assert.equal(state.items.length, 2);
  assert.equal(state.items[1].signatureCharacterId, hero.id);
  assert.equal(state.items[1].type, hero.type);
  assert.ok(state.cash < cash);
  assert.match(rosterCard(state.items[1]), /Signature weapon for Moon &amp; &lt;Knight&gt;/);
  rosterDetails(state.items[1].id);
  assert.match(container.innerHTML, /Signature weapon for Moon &amp; &lt;Knight&gt;/);
  assert.equal(validSignatureWeapons(state), true);
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true);
  assert.equal(runtime.S.items[1].signatureCharacterId, hero.id);
});

test('signature weapons cannot target missing heroes or incompatible weapon types', t => {
  const { fields, state } = surfaces(t);
  addItem('4w');
  assert.equal(fields.get('#r-signature-toggle').disabled, true);
  assert.match(fields.get('#md').innerHTML, /Create a hero first/);
  mc(1);
  addItem('4c');
  fields.get('#rn').value = 'Scarlet Knight';
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rt').value = state.framework.types[0];
  mc(0);
  addItem('4w');
  const checkbox = fields.get('#r-signature-toggle');
  checkbox.checked = true;
  toggleRosterSignature('4w');
  fields.get('#r-signature-character').value = String(state.items[0].id);
  chooseRosterSignature('4w');
  // A manual weapon-type change after selecting the hero must not create an unusable signature.
  fields.get('#rt').value = state.framework.types[1];
  const before = ledger(state);
  mc(0);
  assert.deepEqual(ledger(state), before);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#roster-commission-error').textContent, /weapon type must match/);
  fields.get('#rt').value = state.framework.types[0];
  mc(0);
  assert.equal(state.items.at(-1).signatureCharacterId, state.items[0].id);
  const broken = structuredClone(state);
  broken.items.at(-1).signatureCharacterId = 999999;
  const snapshot = structuredClone(runtime.S);
  assert.equal(load(JSON.stringify(broken)), false);
  assert.deepEqual(runtime.S, snapshot);
});

test('ordinary weapons remain unpaired, and removing a hero detaches their signature weapons', t => {
  const { fields, state } = surfaces(t);
  addItem('4c');
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rn').value = 'Aster';
  mc(0);
  addItem('5w');
  fields.get('#r-signature-toggle').checked = true;
  toggleRosterSignature('5w');
  fields.get('#r-signature-character').value = String(state.items[0].id);
  chooseRosterSignature('5w');
  mc(0);
  assert.equal(state.items[1].signatureCharacterId, state.items[0].id);
  state.ph = 0;
  delItem('4c');
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].signatureCharacterId, undefined);
  assert.equal(validSignatureWeapons(state), true);
  state.ph = 1;
  addItem('4w');
  assert.equal(fields.get('#r-signature-toggle').disabled, true);
  mc(0);
  assert.equal(state.items[1].signatureCharacterId, undefined);
});


test('new characters configure and approve all eight development stages inside the commission screen', t => {
  const { fields, state, container } = surfaces(t);
  addItem('5c');
  assert.match(container.innerHTML, /Plan all 8 development steps/);
  assert.match(container.innerHTML, /will not need/);
  for (let index = 0; index < 8; index++) {
    assert.equal(fields.get('#roster-plan-option-' + index).options.length, 6);
    assert.equal(fields.get('#roster-plan-priority-' + index).options.length, 4);
  }
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rn').value = 'Starlight Vanguard';
  const stage0 = ROSTER_PIPELINES.character[0].options[1];
  const stage5 = ROSTER_PIPELINES.character[5].options[2];
  fields.get('#roster-plan-option-0').value = stage0.id;
  fields.get('#roster-plan-priority-0').value = 'quality-focus';
  fields.get('#roster-plan-option-5').value = stage5.id;
  fields.get('#roster-plan-priority-5').value = 'collector-focus';
  const extra = developmentCost(state, stage0.cost + ROSTER_PRIORITIES.find(priority => priority.id === 'quality-focus').cost) +
    developmentCost(state, stage5.cost + ROSTER_PRIORITIES.find(priority => priority.id === 'quality-focus').cost);
  const before = ledger(state), base = quote('5c', draft(fields));
  assert.equal(refreshCharacterCommissionPlan(), true);
  assert.deepEqual(ledger(state), before, 'changing a stage choice never charges or creates a job');
  assert.match(fields.get('#roster-plan-total').textContent, /8 development stages approved/);
  assert.match(fields.get('#roster-plan-option-help-0').textContent, /emotional past|strong goal/i);
  assert.ok(fields.get('#rq').innerHTML.includes($f(base.cost + extra)));
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.items.length, 1);
  const item = state.items[0], job = state.jobs['r:' + item.id];
  assert.equal(state.cash, before.cash - base.cost - extra);
  assert.equal(item.productionCost, base.cost + extra);
  assert.equal(job.stages.length, 8);
  assert.ok(job.stages.every(stage => stage.approved === true));
  assert.equal(job.stages[0].design.optionId, stage0.id);
  assert.equal(job.stages[0].design.priorityId, 'quality-focus');
  assert.equal(job.stages[5].design.optionId, stage5.id);
  assert.equal(job.stages[5].design.priorityId, 'collector-focus');
  assert.equal(job.stages[0].characterRole, item.role);
  assert.equal(job.qualityManaged, true);
  assert.equal(job.prog, 0);
  assert.ok(job.stages.every(stage => !stage.qualityTest), 'QA must still run after each stage');
  assert.ok(Math.abs(job.need - job.stages.reduce((sum, stage) => sum + stage.need, 0)) < 1e-6);
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true, 'preapproved stages survive save/reload');
  assert.deepEqual(runtime.S.jobs['r:' + item.id].stages.map(stage => stage.design),
    job.stages.map(stage => stage.design));
});

test('unaffordable or incomplete character plans never partially charge or create roster jobs', t => {
  const { fields, state } = surfaces(t);
  addItem('4c');
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rn').value = 'Cassia';
  fields.get('#roster-plan-option-2').value = ROSTER_PIPELINES.character[2].options[3].id;
  fields.get('#roster-plan-priority-3').value = 'quality-focus';
  assert.equal(refreshCharacterCommissionPlan(), true);
  state.cash = quote('4c', draft(fields)).cost;
  const before = ledger(state);
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.deepEqual(ledger(state), before);
  assert.match(fields.get('#roster-commission-error').textContent, /Not enough money/);
  fields.get('#roster-plan-option-2').value = 'invalid-choice';
  const beforeBad = ledger(state);
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.deepEqual(ledger(state), beforeBad);
  assert.match(fields.get('#roster-commission-error').textContent, /valid approaches/);
  fields.get('#roster-plan-option-2').value = ROSTER_PIPELINES.character[2].options[0].id;
  fields.get('#roster-plan-priority-3').value = 'balanced';
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.items.length, 1);
  assert.ok(state.jobs['r:1'].stages.every(stage => stage.approved));
});

test('weapon creation now plans and approves all six production stages without another Configure Stage click', t => {
  const { fields, state, container } = surfaces(t);
  addItem('4w');
  assert.equal(fields.has('#roster-character-plan'), false);
  assert.match(container.innerHTML, /Plan all 6 development steps/);
  assert.equal(fields.get('#roster-weapon-plan-option-0').options.length, 6);
  assert.equal(fields.get('#roster-weapon-plan-priority-0').options.length, 4);
  const option = ROSTER_PIPELINES.weapon[2].options[1];
  fields.get('#roster-weapon-plan-option-2').value = option.id;
  fields.get('#roster-weapon-plan-priority-2').value = 'collector-focus';
  const budget = state.cash;
  assert.equal(refreshRosterCommissionPlan(), true);
  assert.ok(fields.get('#rq').innerHTML.includes($f(developmentCost(state, RO['4w'][2]) + developmentCost(state, option.cost + 500))));
  mc(0);
  assert.equal(state.items.length, 1);
  assert.equal(state.jobs['r:1'].stages.length, 6);
  assert.ok(state.jobs['r:1'].stages.every(stage => stage.approved));
  assert.equal(state.jobs['r:1'].stages[2].design.optionId, option.id);
  assert.equal(state.cash, budget - state.items[0].productionCost);
  assert.ok(state.jobs['r:1'].stages.every(stage => !stage.qualityTest));
});

test('one click commissions a 5-star hero plus matching 5-star signature weapon with both complete plans', t => {
  const { fields, state, container } = surfaces(t);
  addItem('5c');
  assert.ok(fields.get('#r-add-signature'));
  assert.equal(fields.get('#r-add-signature').disabled, false);
  fields.get('#rn').value = 'Moon & <Knight>';
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rt').value = state.framework.types[1];
  fields.get('#r-add-signature').checked = true;
  assert.equal(toggleHeroSignature('5c'), true);
  assert.equal(fields.get('#r-hero-signature-details').hidden, false);
  assert.match(container.innerHTML, /Plan all 6 signature weapon steps/);
  fields.get('#r-hero-weapon-name').value = 'Silver & <Oath>';
  fields.get('#r-hero-weapon-function').value = state.framework.functions[1];
  fields.get('#r-hero-weapon-style').value = 'Mysterious';
  const heroExtra = ROSTER_PIPELINES.character[0].options[1];
  const weaponExtra = ROSTER_PIPELINES.weapon[2].options[2];
  fields.get('#roster-plan-option-0').value = heroExtra.id;
  fields.get('#roster-paired-plan-option-2').value = weaponExtra.id;
  fields.get('#r-hero-weapon-complexity').value = '1';
  const before = ledger(state);
  assert.equal(refreshRosterCommissionPlan(), true);
  const heroPrice = developmentCost(state, RO['5c'][2]) + developmentCost(state, heroExtra.cost);
  const weaponPrice = developmentCost(state, RO['5w'][2] * 1.5) + developmentCost(state, weaponExtra.cost);
  assert.ok(fields.get('#rq').innerHTML.includes($f(heroPrice + weaponPrice)));
  assert.match(fields.get('#rq').innerHTML, /2 commissions together/);
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.iid, before.iid + 2);
  assert.equal(state.items.length, 2);
  const [hero, companion] = state.items;
  assert.equal(hero.t, '5c');
  assert.equal(companion.t, '5w');
  assert.equal(hero.r, companion.r);
  assert.equal(companion.signatureCharacterId, hero.id);
  assert.equal(companion.type, hero.type);
  assert.equal(companion.role, state.framework.functions[1]);
  assert.equal(companion.style, 'Mysterious');
  assert.equal(companion.productionCost, weaponPrice);
  assert.equal(hero.productionCost, heroPrice);
  assert.equal(state.cash, before.cash - heroPrice - weaponPrice);
  assert.equal(state.jobs['r:' + hero.id].stages.length, 8);
  assert.equal(state.jobs['r:' + companion.id].stages.length, 6);
  assert.ok(state.jobs['r:' + hero.id].stages.every(stage => stage.approved));
  assert.ok(state.jobs['r:' + companion.id].stages.every(stage => stage.approved));
  assert.ok(state.jobs['r:' + hero.id].stages.every(stage => !stage.qualityTest));
  assert.ok(state.jobs['r:' + companion.id].stages.every(stage => !stage.qualityTest));
  assert.equal(validSignatureWeapons(state), true);
  assert.match(rosterCard(companion), /Signature weapon for Moon &amp; &lt;Knight&gt;/);
  assert.doesNotMatch(rosterCard(companion), /<Knight>/);
  assert.equal(state.finance.entries.filter(e => e.category === 'Roster production').length, 2,
    'the two commissions are separately accounted for without a second click');
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.items[1].signatureCharacterId, hero.id);
  assert.equal(runtime.S.jobs['r:' + hero.id].stages.length, 8);
  assert.equal(runtime.S.jobs['r:' + companion.id].stages.length, 6);
});

test('four-star hero automatically commissions a four-star signature weapon and a suggested name', t => {
  const { fields, state } = surfaces(t);
  addItem('4c');
  fields.get('#rn').value = 'Stella';
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#r-add-signature').checked = true;
  toggleHeroSignature('4c');
  assert.equal(fields.get('#r-hero-weapon-name').value, '');
  const cash = state.cash;
  mc(0);
  assert.equal(state.items.length, 2);
  assert.equal(state.items[0].r, 4);
  assert.equal(state.items[1].r, 4);
  assert.equal(state.items[1].n, "Stella's Oath");
  assert.equal(state.items[1].type, state.items[0].type);
  assert.equal(state.cash, cash - developmentCost(state, RO['4c'][2]) - developmentCost(state, RO['4w'][2]));
  assert.ok(state.jobs['r:' + state.items[1].id].stages.every(stage => stage.approved));
});

test('invalid or unaffordable bundled commissions are all-or-nothing, and cancel remains safe', t => {
  const { fields, state } = surfaces(t);
  addItem('4c');
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#rn').value = 'Riven';
  fields.get('#r-add-signature').checked = true;
  toggleHeroSignature('4c');
  fields.get('#r-hero-weapon-name').value = 'Riven';
  const unchanged = () => ledger(state);
  let before = unchanged();
  mc(0);
  assert.deepEqual(ledger(state), before);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#roster-commission-error').textContent, /unique signature weapon name/);

  fields.get('#r-hero-weapon-name').value = 'Riven Edge';
  fields.get('#roster-paired-plan-option-1').value = 'invalid-stage';
  before = unchanged();
  mc(0);
  assert.deepEqual(ledger(state), before);
  assert.match(fields.get('#roster-commission-error').textContent, /six development-stage/);

  fields.get('#roster-paired-plan-option-1').value = ROSTER_PIPELINES.weapon[1].options[0].id;
  state.cash = RO['4c'][2];
  before = unchanged();
  mc(0);
  assert.deepEqual(ledger(state), before);
  assert.match(fields.get('#roster-commission-error').textContent, /Not enough money/);
  mc(1);
  assert.deepEqual(ledger(state), before, 'cancel creates neither commission nor a charge');
});

test('quick presets apply to all stages without opening repeated configure dialogs', t => {
  const { fields, state } = surfaces(t);
  addItem('5c');
  const before = ledger(state);
  assert.equal(applyRosterCommissionPreset('character', 'collector'), true);
  for (let i = 0; i < 8; i++) {
    assert.equal(fields.get('#roster-plan-priority-' + i).value, 'collector-focus');
  }
  assert.deepEqual(ledger(state), before);
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#r-add-signature').checked = true;
  toggleHeroSignature('5c');
  assert.equal(applyRosterCommissionPreset('paired', 'fast'), true);
  for (let i = 0; i < 6; i++) {
    assert.equal(fields.get('#roster-paired-plan-priority-' + i).value, 'fast-delivery');
  }
  assert.equal(applyRosterCommissionPreset('paired', 'invalid'), false);
  assert.equal(applyRosterCommissionPreset('weapon', 'quality'), false);
  mc(0);
  assert.equal(state.items.length, 2);
  assert.ok(state.jobs['r:' + state.items[0].id].stages.every(stage => stage.approved));
  assert.ok(state.jobs['r:' + state.items[1].id].stages.every(stage => stage.approved));
});

test('the bundled hero and signature weapon finish work and independent QA without stage configuration', t => {
  const { fields, state } = surfaces(t);
  addItem('4c');
  fields.get('#rn').value = 'Iona';
  fields.get('#rr').value = state.framework.roles[0];
  fields.get('#r-add-signature').checked = true;
  toggleHeroSignature('4c');
  mc(0);
  const [hero, signature] = state.items;
  assert.ok(hero && signature);
  const afterCommission = state.cash;
  for (let week = 0; (!hero.done || !signature.done) && week < 100; week++) {
    state.d += 7;
    work();
  }
  assert.equal(hero.done, 1, 'hero becomes usable without separate stage approvals');
  assert.equal(signature.done, 1, 'weapon becomes usable without separate stage approvals');
  assert.equal(state.cash, afterCommission, 'QA completion never bills stage upgrades again');
  assert.ok(hero.production.stages.every(stage => stage.qualityTest?.status === 'passed'));
  assert.ok(signature.production.stages.every(stage => stage.qualityTest?.status === 'passed'));
  assert.equal(validSignatureWeapons(state), true);
});

test('character creation saves the selected banner tag without changing rarity or production', t => {
  const { state, fields, container } = surfaces(t);
  addItem('5c');
  assert.match(container.innerHTML, /Banner classification/);
  assert.match(container.innerHTML, /Standard/);
  assert.match(container.innerHTML, /Limited/);
  assert.match(container.innerHTML, /role="radiogroup" aria-labelledby="r-banner-tier-label"/);
  assert.doesNotMatch(container.innerHTML, /Archon|<select id="r-banner-tier"/);
  assert.equal(fields.get('#r-banner-tier-standard').checked, true);
  assert.equal(fields.get('#r-banner-tier-limited').checked, false);
  assert.equal(fields.get('#r-banner-tier-special').checked, false);
  fields.get('#rn').value = 'Astra Regent';
  fields.get('#rr').value = FRAMEWORK.roles[0];
  const cash = state.cash;
  fields.get('#r-banner-tier-standard').value = 'invalid';
  mc(0);
  assert.equal(state.items.length, 0);
  assert.equal(state.cash, cash);
  assert.match(fields.get('#roster-commission-error').textContent, /Standard, Limited or Special/);
  fields.get('#r-banner-tier-standard').value = 'standard';
  fields.get('#r-banner-tier-standard').checked = false;
  fields.get('#r-banner-tier-special').checked = true;
  mc(0);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].bannerTier, 'special');
  assert.equal(state.items[0].t, '5c');
  assert.equal(state.items[0].r, 5);
  assert.equal(state.jobs['r:' + state.items[0].id].stages.length, 8);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.items[0].bannerTier, 'special');
  addItem('5w');
  assert.match(container.innerHTML,/aria-labelledby="r-weapon-tier-label"/);
  assert.match(container.innerHTML,/id="r-weapon-tier-limited"/,
    'weapon commissions now have their own Limited classification');
  assert.doesNotMatch(container.innerHTML,/id="r-banner-tier-special"/,
    'weapons keep distinct classification from character-only Special tags');
});

test('Reconfigure opens the prefilled Create Character modal, not the legacy stage-only editor', t => {
  const { fields, state, container } = surfaces(t);
  addItem('5c');
  fields.get('#rn').value = 'Solstice <Guardian> & Co';
  fields.get('#rr').value = FRAMEWORK.roles[0];
  fields.get('#rs').value = STYLES[1];
  fields.get('#rl').value = 'A unique hero with a recorded story.';
  fields.get('#rc').value = '2';
  fields.get('#rf0').checked = true;
  mc(0);
  assert.equal(state.items.length, 1);
  const item = state.items[0], job = state.jobs[rosterJobKey(item.id)];
  const unchanged = ledger(state);
  assert.match(rosterCard(item), new RegExp('reconfigureRosterItem\\(' + item.id + ',0\\)'));
  assert.match(stageView(job, rosterJobKey(item.id)), /reconfigureRosterItem\(1,0\)/);
  assert.equal(reconfigureRosterItem(item.id, 0), true);
  const dialog = container.innerHTML;
  assert.match(dialog, /roster-creation-dialog/);
  assert.match(dialog, /ROSTER RECONFIGURATION/);
  assert.match(dialog, /Reconfigure character/);
  assert.match(dialog, /Identity/);
  assert.match(dialog, /Combat profile/);
  assert.match(dialog, /Special touches/);
  assert.match(dialog, /Production setup/);
  assert.match(dialog, /Current stage editable/);
  assert.doesNotMatch(dialog, /id="roster-stage-config"|name="roster-approach"/);
  assert.doesNotMatch(dialog, /Randomize all roster details/);
  assert.equal(fields.get('#rn').value, item.n);
  assert.equal(fields.get('#rs').value, item.style);
  assert.equal(fields.get('#rl').value, item.lore);
  assert.equal(fields.get('#rc').value, String(item.complexity));
  assert.equal(fields.get('#rr').value, item.role);
  assert.equal(fields.get('#rf0').checked, true);
  assert.equal(fields.get('#rn').disabled, true);
  assert.equal(fields.get('#rs').disabled, true);
  assert.equal(fields.get('#rc').disabled, true);
  assert.equal(fields.get('#rr').disabled, false, 'the first unfinished stage can still revise combat role');
  assert.equal(fields.get('#roster-plan-option-0').disabled, false);
  assert.equal(fields.get('#roster-plan-option-1').disabled, true);
  assert.equal(fields.get('#roster-plan-option-0').value, job.stages[0].design.optionId);
  assert.equal(refreshCharacterCommissionPlan(), false, 'an unchanged approval is not billed twice');
  assert.deepEqual(ledger(state), unchanged);
  const change = ROSTER_PIPELINES.character[0].options[1].id;
  fields.get('#roster-plan-option-0').value = change;
  fields.get('#roster-plan-priority-0').value = 'quality-focus';
  const quote = quoteRosterStage(state, item.id, 0, change, 'quality-focus', item.role);
  assert.equal(refreshCharacterCommissionPlan(), true);
  assert.match(fields.get('#rq').innerHTML, /Review changes/);
  assert.ok(fields.get('#rq').innerHTML.includes($f(quote.cost)));
  assert.deepEqual(ledger(state), unchanged, 'preview is read-only');
  mc(0);
  assert.equal(runtime.modalOpen, false);
  assert.equal(state.items.length, 1);
  assert.equal(state.iid, unchanged.iid, 'reconfiguring must never commission another hero');
  assert.equal(state.cash, unchanged.cash - quote.cost);
  assert.equal(job.stages[0].design.optionId, change);
  assert.equal(job.stages[0].design.priorityId, 'quality-focus');
  assert.equal(job.stages[0].revisions, 1);
  assert.equal(item.n, 'Solstice <Guardian> & Co');
  assert.equal(item.style, STYLES[1]);
  assert.equal(item.complexity, 2);
  assert.equal(item.lore, 'A unique hero with a recorded story.');
  assert.equal(item.productionCost, unchanged.items[0].productionCost + quote.cost);
  assert.equal(job.stages[1].design.optionId, unchanged.jobs[rosterJobKey(item.id)].stages[1].design.optionId);
});

test('Weapon Reconfigure uses the same creation modal and preserves revision rework after work starts', t => {
  const { state, fields, container } = surfaces(t);
  addItem('4w');
  fields.get('#rn').value = 'Night Oath';
  fields.get('#rl').value = 'A blade of old vows.';
  fields.get('#rc').value = '1';
  mc(0);
  const item = state.items[0], job = state.jobs[rosterJobKey(item.id)];
  job.prog = .35; // Work on the first stage has begun.
  const before = ledger(state);
  assert.match(rosterCard(item), /reconfigureRosterItem\(1,0\)/);
  assert.equal(reconfigureRosterItem(item.id, 0), true);
  assert.match(container.innerHTML, /Reconfigure weapon/);
  assert.match(container.innerHTML, /roster-weapon-plan-option-0/);
  assert.doesNotMatch(container.innerHTML, /id="roster-stage-config"/);
  assert.equal(fields.get('#rn').value, item.n);
  assert.equal(fields.get('#rl').value, item.lore);
  assert.equal(fields.get('#rc').value, '1');
  assert.equal(fields.get('#rr').disabled, true, 'weapon functions are immutable once commissioned');
  assert.equal(fields.get('#roster-weapon-plan-option-0').disabled, false);
  assert.equal(fields.get('#roster-weapon-plan-option-1').disabled, true);
  assert.equal(fields.get('#roster-weapon-plan-option-0').value, job.stages[0].design.optionId);
  assert.equal(refreshRosterCommissionPlan(), false, 'opening the edit modal has no side effects');
  fields.get('#roster-weapon-plan-priority-0').value = 'collector-focus';
  const quote = quoteRosterStage(state, item.id, 0,
    job.stages[0].design.optionId, 'collector-focus');
  assert.equal(refreshRosterCommissionPlan(), true);
  assert.ok(quote.reworkWork > 0, 'a started stage adds rework when changed');
  assert.match(fields.get('#rq').innerHTML, /Added rework/);
  assert.deepEqual(ledger(state), before);
  mc(1);
  assert.equal(runtime.modalOpen, false);
  assert.deepEqual(ledger(state), before, 'canceling preserves all recorded production choices');
  assert.equal(reconfigureRosterItem(item.id, 0), true);
  fields.get('#roster-weapon-plan-priority-0').value = 'collector-focus';
  mc(0);
  assert.equal(job.stages[0].design.priorityId, 'collector-focus');
  assert.equal(job.stages[0].revisions, 1);
  assert.equal(job.stages[0].reworkWork, quote.reworkWork);
  assert.equal(job.prog, .35, 'already completed work is retained');
  assert.equal(state.cash, before.cash - quote.cost);
  assert.equal(state.items.length, 1);
  assert.equal(job.stages[1].design.priorityId, 'balanced');
});

test('Reconfiguration cannot reopen completed steps or create new roster work in Live Operations', t => {
  const { state, fields, container } = surfaces(t);
  addItem('4c');
  fields.get('#rn').value = 'Elara';
  fields.get('#rr').value = FRAMEWORK.roles[0];
  mc(0);
  const item = state.items[0], job = state.jobs[rosterJobKey(item.id)];
  job.prog = job.stages[0].need + .01;
  assert.equal(reconfigureRosterItem(item.id, 0), false, 'completed first stage is locked');
  assert.equal(reconfigureRosterItem(item.id, 1), true, 'unfinished next stage remains editable');
  assert.equal(fields.get('#rr').disabled, true, 'combat role is locked after the first stage');
  assert.equal(fields.get('#roster-plan-option-0').disabled, true);
  assert.equal(fields.get('#roster-plan-option-1').disabled, false);
  assert.match(container.innerHTML, /Complete · locked/);
  mc(1);
  state.ph = 3;
  const before = ledger(state);
  assert.equal(reconfigureRosterItem(item.id, 1), true,
    'current unfinished stage remains editable even without an active new release plan');
  assert.deepEqual(ledger(state), before);
  assert.equal(refreshCharacterCommissionPlan(), false);
  mc(0);
  assert.equal(runtime.modalOpen, true, 'an unchanged approval cannot be charged or resubmitted');
  assert.deepEqual(ledger(state), before);
  mc(1);
  assert.equal(runtime.modalOpen, false);
});


test('using the roster pick is editable, preserves paid scope and leaves the game untouched',t=>{
  const {fields,state,container,token}=surfaces(t);
  const before=structuredClone(state);
  addItem('4c');
  const first=token();
  fields.get('#rn').value='My hero';
  fields.get('#rl').value='My own notes';
  fields.get('#rc').value='1';
  fields.get('#rf3').checked=true;
  assert.ok(applyCharacterPick('4c',first));
  assert.match(container.innerHTML,/Use pick/);
  assert.match(fields.get('#character-preview').innerHTML,/coverage-meter/);
  assert.doesNotMatch(fields.get('#character-preview').innerHTML,/<Shade>|<Keeper>|<Core>/);
  const reviewed=draft(fields);
  assert.ok(state.framework.roles.includes(reviewed.role));
  assert.equal(reviewed.name,'My hero');
  assert.equal(reviewed.lore,'My own notes');
  assert.equal(reviewed.complexity,1);
  assert.deepEqual(reviewed.features,[3]);
  assert.deepEqual(state,before);
  assert.ok(randomizeRoster('4c',first));
  const regenerated=draft(fields);
  assert.ok(regenerated.lore.includes(regenerated.role));
  assert.equal(regenerated.complexity,1);
  assert.deepEqual(regenerated.features,[3]);
  mc(1);
  addItem('4c');
  assert.equal(applyCharacterPick('4c',first),false);
  assert.equal(fields.get('#rr').value,'');
  assert.deepEqual(ledger(state),ledger(before));
});

test('recommended signature function follows combat changes until manually overridden',t=>{
  const {fields,state}=surfaces(t);
  state.framework={roles:['Damage','Healer','Shielder'],elements:['Fire'],
    types:['Bow'],functions:['Damage','Healing','Defense']};
  addItem('5c');
  fields.get('#rr').value='Healer';
  fields.get('#r-add-signature').checked=true;
  assert.equal(toggleHeroSignature('5c'),true);
  const fn=fields.get('#r-hero-weapon-function');
  assert.equal(fn.value,'Healing');
  fields.get('#rr').value='Shielder';
  rosterQuote('5c');
  assert.equal(fn.value,'Defense');
  fn.value='Damage';
  fn.dataset.manual='true';
  fields.get('#rr').value='Healer';
  rosterQuote('5c');
  assert.equal(fn.value,'Damage');
  mc(0);
  assert.equal(state.items[1].role,'Damage');
  assert.equal(state.items[1].signatureCharacterId,state.items[0].id);
});

test('weapon picks are editable, escape custom labels and keep notes, extras and all six stage choices', t=>{
  const {state,fields,token}=surfaces(t);
  const before=structuredClone(state);
  addItem('4w');
  const original=draft(fields), first=token();
  const preview=fields.get('#weapon-preview');
  assert.equal((preview.innerHTML.match(/class="coverage-meter"/g)||[]).length,2);
  assert.doesNotMatch(preview.innerHTML,/<Core>|<Armor>/);
  fields.get('#rn').value='Glass Garden';
  fields.get('#rl').value='A living archive';
  fields.get('#rc').value='2';
  fields.get('#rf1').checked=true;
  fields.get('#rr').value=state.framework.functions.find(value=>value!==original.role);
  fields.get('#rt').value=state.framework.types.find(value=>value!==original.weaponType);
  assert.ok(applyRosterCommissionPreset('weapon','quality'));
  assert.ok(applyWeaponPick('4w',first));
  assert.deepEqual(draft(fields),{...original,name:'Glass Garden',lore:'A living archive',complexity:2,features:[1]});
  assert.match(fields.get('#rq').innerHTML,/Weapon work/);
  assert.match(fields.get('#rq').innerHTML,/Weapon appeal/);
  assert.equal(fields.get('#roster-weapon-plan-priority-5').value,'quality-focus');
  assert.deepEqual(state,before);
  assert.ok(randomizeRoster('4w',first));
  assert.deepEqual(draft(fields).features,[1]);
  assert.equal(draft(fields).complexity,2);
  assert.equal(draft(fields).role,original.role);
  assert.ok(draft(fields).lore.includes(original.weaponType));
  mc(1);
  addItem('4w');
  assert.equal(applyWeaponPick('4w',first),false,'old modal cannot replace the new draft');
});

test('signature picks match a planned hero, preserve manual function edits and unlock on detachment',t=>{
  const {state,fields,token}=surfaces(t);
  state.framework={roles:['Healer','Main DPS'],elements:['Wind'],
    types:['Bow','Sword'],functions:['Damage','Healing','Energy']};
  for (const [role,type] of [['Healer','Bow'],['Main DPS','Sword']]) {
    addItem('4c');
    fields.get('#rr').value=role;
    fields.get('#rt').value=type;
    mc(0);
  }
  addItem('5w');
  const checkbox=fields.get('#r-signature-toggle'), target=fields.get('#r-signature-character');
  checkbox.checked=true;
  target.value=String(state.items[0].id);
  assert.ok(toggleRosterSignature('5w'));
  assert.equal(fields.get('#rt').disabled,true);
  assert.equal(fields.get('#rr').value,'Healing');
  assert.equal(randomizeRosterField('5w','weaponType',token()),false);
  fields.get('#rr').value='Energy';
  fields.get('#rr').dataset.manual='true';
  target.value=String(state.items[1].id);
  chooseRosterSignature('5w');
  assert.equal(fields.get('#rt').value,'Sword');
  assert.equal(fields.get('#rr').value,'Energy');
  assert.ok(randomizeRoster('5w',token()));
  assert.match(fields.get('#rl').value,/Sword built for Energy/);
  assert.ok(applyWeaponPick('5w',token()));
  assert.equal(fields.get('#rr').value,'Damage');
  checkbox.checked=false;
  toggleRosterSignature('5w');
  assert.equal(fields.get('#rt').disabled,false);
  mc(0);
  assert.equal(state.items[2].signatureCharacterId,undefined);
});
