import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';
import { recommendBannerLineup } from '../src/advisor-engine.js';
import { askStudioAdvisor, applyStudioAdvisor } from '../src/advisor-ui.js';
import { characterBannerTier, characterBannerTierInfo,
  characterBannerTierLabel, characterBannerTierBadge } from '../src/character-banner-tier.js';

test('character banner tags are distinct from rarity; legacy heroes default to Standard', () => {
  assert.equal(characterBannerTier({ t:'5c', r:5 }), 'standard');
  assert.equal(characterBannerTier({ t:'4c', r:4, bannerTier:'limited' }), 'limited');
  assert.equal(characterBannerTier({ t:'5c', r:5, bannerTier:'special' }), 'special');
  assert.equal(characterBannerTier({ t:'5w', r:5, bannerTier:'special' }), null);
  assert.equal(characterBannerTierLabel({ t:'5c', bannerTier:'special' }), 'Special (Archon-tier)');
  assert.equal(characterBannerTierLabel({ t:'5c' }), 'Standard');
  assert.equal(characterBannerTierInfo({ t:'5c', bannerTier:'invalid' }).id, 'standard');
  assert.match(characterBannerTierBadge({ t:'5c', bannerTier:'special' }), /is-special/);
  assert.equal(characterBannerTierBadge({ t:'5w' }), '');
});

test('new tier metadata survives save/load and malformed tiers cannot be imported', t => {
  const { state } = gameFixture(t, 3);
  state.items = [
    { id:1, t:'5c', r:5, n:'Old hero', done:1 },
    { id:2, t:'5c', r:5, n:'Celestia', done:1, bannerTier:'special' },
    { id:3, t:'4c', r:4, n:'Spark', done:1, bannerTier:'limited' },
    { id:4, t:'5w', r:5, n:'Sword', done:1 }
  ];
  state.iid = 4;
  const original = JSON.stringify(state);
  assert.equal(load(original), true);
  assert.equal(runtime.S.items[1].bannerTier, 'special');
  assert.equal(runtime.S.items[2].bannerTier, 'limited');
  assert.equal(characterBannerTier(runtime.S.items[0]), 'standard');
  for (const invalid of ['rare', '', 1, ['special']]) {
    const copy = JSON.parse(original);
    copy.items[1].bannerTier = invalid;
    assert.equal(load(JSON.stringify(copy)), false, 'invalid '+JSON.stringify(invalid));
  }
  const weapon = JSON.parse(original);
  weapon.items[3].bannerTier = 'special';
  assert.equal(load(JSON.stringify(weapon)), false, 'weapons cannot carry a character banner tag');
});

test('an expert advisor chooses tags suitable to Standard, Limited, Beginner and Weapon banners', t => {
  const { state } = gameFixture(t, 3);
  state.staff = { employees: [{ id:1, name:'Cora', role:'advisor', skill:5 }] };
  state.items = [
    { id:1, t:'5c', r:5, n:'Evergreen', done:1, bannerTier:'standard' },
    { id:2, t:'5c', r:5, n:'Festival', done:1, bannerTier:'limited' },
    { id:3, t:'5c', r:5, n:'Celestial Ruler', done:1, bannerTier:'special' },
    { id:4, t:'4c', r:4, n:'Starter', done:1, bannerTier:'standard' },
    { id:5, t:'5w', r:5, n:'Ruler Oath', done:1, signatureCharacterId:3 },
    { id:6, t:'5w', r:5, n:'Common Blade', done:1 },
    { id:7, t:'5c', r:5, n:'Unpublished', done:1, bannerTier:'special', releasePending:true }
  ];
  const snapshot = JSON.stringify(state);
  const standard = recommendBannerLineup(state,'standard');
  assert.equal(standard.kind,'standard');
  assert.equal(standard.pool[0], 1);
  assert.match(standard.reason,/permanent pool/);
  const limited = recommendBannerLineup(state,'limited');
  assert.equal(limited.id,3);
  assert.equal(limited.tier,'special');
  assert.match(limited.reason,/Special/);
  assert.equal(limited.pool.includes(7),false);
  const beginner = recommendBannerLineup(state,'beginner');
  assert.ok(beginner.pool.includes(4));
  assert.match(beginner.reason,/Standard/);
  const weapon = recommendBannerLineup(state,'weapon');
  assert.equal(weapon.id,5);
  assert.match(weapon.reason,/Celestial Ruler/);
  assert.equal(recommendBannerLineup(state, 'nonexistent'), null);
  assert.equal(JSON.stringify(state),snapshot,'advice must not mutate the simulation');
  state.staff.employees = [];
  assert.equal(recommendBannerLineup(state,'limited'),null,'an advisor must be hired');
});

test('banner advisor previews and applies a Special lineup without saving or charging', t => {
  const { state, fields } = gameFixture(t, 2);
  state.staff = { employees: [{ id: 1, name: 'Selene', role: 'advisor', skill: 5 }] };
  state.items = [
    { id: 1, t: '5c', r: 5, n: 'Ordinary Star', done: 1, bannerTier: 'standard' },
    { id: 2, t: '5c', r: 5, n: 'Festival Star', done: 1, bannerTier: 'limited' },
    { id: 3, t: '5c', r: 5, n: 'Archon Star', done: 1, bannerTier: 'special' }
  ];
  fields.set('#banner-editor', { dataset: { bannerSession: 'abc' } });
  fields.set('#banner-kind', { value: 'limited' });
  fields.set('#bi', { value: '', disabled: false });
  const panel = { innerHTML: '', isConnected: true, querySelector: () => null };
  fields.set('#advisor-result', panel);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let refreshes = 0;
  globalThis.window = { refreshBannerEditor: token => {
    assert.equal(token, 'abc'); refreshes++; return true;
  } };
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete globalThis.window;
  });
  const prior = { cash: state.cash, banners: JSON.stringify(state.bans), items: JSON.stringify(state.items) };
  assert.equal(askStudioAdvisor('banner'), true);
  assert.match(panel.innerHTML, /Special/);
  assert.match(panel.innerHTML, /Archon Star/);
  assert.match(panel.innerHTML, /Apply to editor/);
  assert.equal(applyStudioAdvisor(), true);
  assert.equal(fields.get('#bi').value, '3');
  assert.equal(refreshes, 1);
  assert.equal(state.cash, prior.cash);
  assert.equal(JSON.stringify(state.bans), prior.banners);
  assert.equal(JSON.stringify(state.items), prior.items);

  fields.get('#banner-kind').value = 'standard';
  const controls = state.items.map(item => ({ id: 'banner-pool-' + item.id, checked: false }));
  document.querySelectorAll = () => controls;
  assert.equal(askStudioAdvisor('banner'), true);
  assert.match(panel.innerHTML, /Standard banner/);
  const expected = new Set(recommendBannerLineup(state, 'standard').pool);
  assert.equal(applyStudioAdvisor(), true);
  assert.deepEqual(controls.filter(control => control.checked).map(control =>
    Number(control.id.slice('banner-pool-'.length))), [...expected].sort((a, b) => a - b).length ?
    controls.filter(control => expected.has(Number(control.id.slice('banner-pool-'.length)))).map(control =>
      Number(control.id.slice('banner-pool-'.length))) : []);
  assert.equal(refreshes, 2);
  assert.equal(state.cash, prior.cash);
});
