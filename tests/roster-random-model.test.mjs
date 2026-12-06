import test from 'node:test';
import assert from 'node:assert/strict';
import { RO, STYLES, FEATURES } from '../src/config.js';
import { generateRosterField, generateRosterDraft } from '../src/roster-random.js';

const state = () => ({
  cash: 10000000, jobs: {}, items: [],
  framework: { elements: ['Flame', 'Tide'], roles: ['Damage', 'Support'],
    types: ['Sword', 'Orb'], functions: ['Healing', 'Energy'] }
});
function seeded(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}

test('full drafts are reproducible with an injected seed and differ across random sequences', () => {
  const source = state();
  for (const type of Object.keys(RO)) {
    const first = generateRosterDraft(source, type, {}, seeded(23));
    assert.deepEqual(generateRosterDraft(source, type, {}, seeded(23)), first);
    assert.notDeepEqual(generateRosterDraft(source, type, {}, seeded(1223)), first);
  }
});

test('all roster types generate commissionable profile values and valid optional feature indices', () => {
  const source = state();
  for (const type of Object.keys(RO)) for (let seed = 0; seed < 20; seed++) {
    const draft = generateRosterDraft(source, type, {}, seeded(seed));
    assert.ok(draft.name.length > 0 && draft.name.length <= 40);
    assert.ok(draft.lore.length > 0 && draft.lore.length <= 300);
    assert.ok(STYLES.includes(draft.style));
    assert.ok([0, 1, 2].includes(draft.complexity));
    assert.ok(source.framework.types.includes(draft.weaponType));
    assert.equal(new Set(draft.features).size, draft.features.length);
    assert.ok(draft.features.every(index => Number.isInteger(index) && index >= 0 && index < FEATURES.length));
    assert.ok(draft.lore.includes(draft.name));
    assert.ok(draft.lore.includes(draft.role));
    assert.ok(draft.lore.includes(draft.weaponType));
    if (type[1] === 'w') {
      assert.ok(source.framework.functions.includes(draft.role));
      assert.equal(Object.hasOwn(draft, 'element'), false);
    } else {
      assert.ok(source.framework.roles.includes(draft.role));
      assert.ok(source.framework.elements.includes(draft.element));
      assert.ok(draft.lore.includes(draft.element));
    }
  }
});

test('field and full generation never mutate the state, framework or supplied draft', () => {
  const source = freeze(state());
  const draft = freeze({ name: 'Current hero', style: 'Heroic', role: 'Support', element: 'Tide',
    weaponType: 'Orb', complexity: 1, features: [1, 3], lore: 'Keep my notes.' });
  const before = JSON.stringify({ source, draft });
  for (const field of ['name', 'style', 'lore', 'role', 'element', 'weaponType', 'complexity', 'features', 'feature:0']) {
    assert.notEqual(generateRosterField(source, '5c', field, draft, seeded(8)), null);
  }
  const all = generateRosterDraft(source, '5c', draft, seeded(9));
  assert.notEqual(all, draft);
  assert.notEqual(all.features, draft.features);
  assert.equal(JSON.stringify({ source, draft }), before);
});

test('name retries are bounded and suffixes avoid case-insensitive collisions with roster and draft names', () => {
  for (const type of ['4c', '4w']) {
    const source = state();
    const base = generateRosterField(source, type, 'name', {}, () => 0);
    source.items = [{ n: base.toUpperCase() }, ...Array.from({ length: 7 }, (_, index) => ({ n: base + ' ' + (index + 2) }))];
    let calls = 0;
    const name = generateRosterField(source, type, 'name', { name: base.toUpperCase() + ' 9' }, () => { calls++; return 0; });
    assert.equal(name, base + ' 10');
    assert.ok(name.length <= 40);
    assert.equal(calls, 32, 'a constant RNG must reach its suffix fallback after bounded retries');
    const used = new Set(source.items.map(item => item.n.toLowerCase()));
    assert.equal(used.has(name.toLowerCase()), false);
    const next = generateRosterField(source, type, 'name', { name: base }, () => 0);
    assert.notEqual(next.toLowerCase(), base.toLowerCase());
  }
  assert.notEqual(generateRosterField(state(), '4c', 'name', {}, () => 0),
    generateRosterField(state(), '4w', 'name', {}, () => 0), 'weapons and characters use distinct naming vocabularies');
});

test('framework values containing quotes and markup stay exact data in profiles and lore', () => {
  const source = state();
  source.framework = {
    elements: ['Aether <& "Dawn">'], roles: ['Ward & "Weaver"'],
    types: ['Orb <Cerulean>'], functions: ['Protect "allies" & restore']
  };
  for (const type of ['5c', '5w']) {
    const draft = generateRosterDraft(source, type, {}, () => 0);
    assert.equal(draft.weaponType, source.framework.types[0]);
    assert.equal(draft.role, (type[1] === 'w' ? source.framework.functions : source.framework.roles)[0]);
    assert.ok(draft.lore.includes(draft.weaponType));
    assert.ok(draft.lore.includes(draft.role));
    if (type[1] === 'c') assert.equal(draft.element, source.framework.elements[0]);
    assert.doesNotMatch(draft.lore, /&lt;|&amp;|&quot;/, 'escaping is the responsibility of the eventual rendering surface');
  }
});

test('lore-only generation describes the current profile without silently inventing missing selections', () => {
  const source = state();
  const draft = { name: 'My chosen hero', element: 'Tide', role: 'Support', weaponType: 'Orb', style: 'Traditional' };
  const lore = generateRosterField(source, '4c', 'lore', draft, () => 0);
  for (const value of ['My chosen hero', 'Tide', 'Support', 'Orb', 'traditional']) assert.ok(lore.includes(value));
  const partial = generateRosterField(source, '4c', 'lore', { ...draft, role: '' }, () => 0);
  assert.ok(partial.includes('Tide') && partial.includes('Orb'));
  for (const role of source.framework.roles) assert.equal(partial.includes(role), false);
  const weapon = generateRosterField(source, '4w', 'lore', {
    name: 'Mooncrest', element: 'Flame', role: 'Healing', weaponType: 'Orb', style: 'Elegant'
  }, () => 0);
  assert.ok(weapon.includes('Mooncrest') && weapon.includes('Healing') && weapon.includes('Orb'));
  assert.equal(weapon.includes('Flame'), false);
});

test('maximum-length custom categories and draft names remain present within the lore limit', () => {
  const source = state();
  source.framework = { elements: ['E'.repeat(40)], roles: ['R'.repeat(40)],
    types: ['T'.repeat(40)], functions: ['F'.repeat(40)] };
  for (const type of ['5c', '5w']) for (const roll of [0, .2, .4, .6, .8, 1]) {
    const draft = { name: 'N'.repeat(40), style: 'Traditional', element: source.framework.elements[0],
      role: (type[1] === 'w' ? source.framework.functions : source.framework.roles)[0], weaponType: source.framework.types[0] };
    const lore = generateRosterField(source, type, 'lore', draft, () => roll);
    assert.ok(lore.length <= 300);
    for (const value of [draft.name, draft.role, draft.weaponType]) assert.ok(lore.includes(value));
    if (type[1] === 'c') assert.ok(lore.includes(draft.element));
    assert.ok(lore.endsWith('.'), 'the length limit should preserve complete sentences for valid categories');
  }
});

test('individual and grouped feature randomizers return the checkbox value shape', () => {
  assert.equal(generateRosterField(state(), '4c', 'feature:0', {}, () => 0), true);
  assert.equal(generateRosterField(state(), '4c', 'feature:0', {}, () => 1), false);
  assert.deepEqual(generateRosterField(state(), '4w', 'features', {}, () => 0), FEATURES.map((_, index) => index));
  assert.deepEqual(generateRosterField(state(), '4w', 'features', {}, () => 1), []);
  for (const field of ['feature:-1', 'feature:0.5', 'feature:01', 'feature:' + FEATURES.length, 'feature:999999']) {
    assert.equal(generateRosterField(state(), '4c', field, {}, () => 0), null);
  }
});

test('missing or malformed framework lists reject dependent fields without blocking unrelated fields', () => {
  const source = state();
  source.framework.elements = [];
  assert.equal(generateRosterDraft(source, '4c', {}, () => 0), null);
  assert.equal(generateRosterField(source, '4c', 'element', {}, () => 0), null);
  assert.equal(generateRosterField(source, '4c', 'lore', {}, () => 0), null);
  assert.ok(generateRosterDraft(source, '4w', {}, () => 0), 'weapons need no element list');
  delete source.framework.roles;
  assert.ok(generateRosterDraft(source, '4w', {}, () => 0), 'weapons use functions, not combat roles');
  assert.equal(generateRosterField(source, '4c', 'role', {}, () => 0), null);
  for (const value of [null, [], [''], ['   '], [123], ['a'.repeat(41)], Array(31).fill('Sword')]) {
    source.framework.types = value;
    assert.equal(generateRosterDraft(source, '4w', {}, () => 0), null);
    assert.equal(generateRosterField(source, '4w', 'weaponType', {}, () => 0), null);
  }
  for (const field of ['name', 'style', 'complexity', 'features', 'feature:0']) {
    assert.notEqual(generateRosterField({}, '4c', field, {}, () => 0), null);
  }
});

test('invalid requests consume no randomness and RNG boundary values stay in range', () => {
  let calls = 0;
  const random = () => { calls++; return 0; };
  for (const type of ['missing', 'toString', null, 4]) {
    assert.equal(generateRosterField(state(), type, 'name', {}, random), null);
    assert.equal(generateRosterDraft(state(), type, {}, random), null);
  }
  assert.equal(generateRosterField(state(), '4w', 'element', {}, random), null);
  assert.equal(generateRosterField(state(), '4c', 'missing', {}, random), null);
  assert.equal(generateRosterDraft({ framework: {} }, '4c', {}, random), null);
  assert.equal(generateRosterField(state(), '4c', 'style', {}, null), null);
  assert.equal(calls, 0);
  for (const value of [-1, 0, 1, 10, NaN, Infinity]) {
    const draft = generateRosterDraft(state(), '4c', {}, () => value);
    assert.ok(STYLES.includes(draft.style));
    assert.ok([0, 1, 2].includes(draft.complexity));
    assert.ok(state().framework.roles.includes(draft.role));
  }
});
