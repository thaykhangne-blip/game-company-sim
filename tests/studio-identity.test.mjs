import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime, init } from '../src/state.js';
import { setup, mc, hud, developmentScreen } from '../src/ui.js';
import { load, save } from '../src/storage.js';
import { COMPANY_NAME_LIMIT, CEO_NAME_LIMIT, normalizeStudioField,
  validStudioIdentity } from '../src/studio-identity.js';
import { readFileSync } from 'node:fs';

test('company and CEO names have independent, bounded identity validation', () => {
  assert.equal(COMPANY_NAME_LIMIT, 40);
  assert.equal(CEO_NAME_LIMIT, 60);
  assert.equal(normalizeStudioField('  Aurora   Interactive  ', 40), 'Aurora Interactive');
  assert.equal(normalizeStudioField('CEO\nAlice', 60), 'CEO Alice');
  assert.equal(normalizeStudioField('x'.repeat(90), 40).length, 40);
  assert.equal(validStudioIdentity({ name: 'North Star Games', ceo: 'Alex Morgan' }), true);
  for (const studio of [null, [], {}, { name: '', ceo: 'Alex' }, { name: 'Studio', ceo: ' ' },
    { name: 'N'.repeat(41), ceo: 'Alex' }, { name: 'Studio', ceo: 'Z'.repeat(61) },
    { name: 'Untrimmed ', ceo: 'Alex' }, { name: 'Studio', ceo: 123 },
    { name: 'Studio\n<script>', ceo: 'Alex' }]) {
    assert.equal(validStudioIdentity(studio), false);
  }
});

test('Create Game keeps separate company, CEO, and game fields and refuses blank leadership', t => {
  const { fields } = gameFixture(t, 0);
  init(); // A new studio is created from the title screen, not an existing saved game.
  const originalCash = runtime.S.cash;
  const studioInput = { value: '   Moonlight  Interactive  ' };
  const ceoInput = { value: '' };
  const gameInput = { value: 'Celestial Chronicles' };
  fields.set('#studio-name', studioInput);
  fields.set('#ceo-name', ceoInput);
  fields.set('#gn', gameInput);
  fields.set('#studio-create-error', { textContent: '' });
  fields.set('input[name=lg]:checked', { value: '⭐' });
  fields.set('input[name=cl]:checked', { value: '#7c5cff' });
  setup();
  const form = fields.get('#md').innerHTML;
  assert.match(form, /Company name/);
  assert.match(form, /CEO name/);
  assert.doesNotMatch(form, /Game title|Department pitches|Game logo/);
  assert.match(form, /studio-create-field/);
  assert.equal(runtime.S.studio, null);
  mc(0);
  assert.equal(runtime.S.g, null);
  assert.equal(runtime.S.cash, originalCash);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#studio-create-error').textContent, /company name and CEO name/);
  ceoInput.value = ' Morgan   Vale ';
  mc(0);
  assert.equal(runtime.S.g,null);
  assert.equal(runtime.modalOpen,false);
  setup();
  assert.match(fields.get('#md').innerHTML, /Game title/);
  assert.doesNotMatch(fields.get('#md').innerHTML,/Company name|CEO name/);
  gameInput.value=' ';
  mc(0);
  assert.match(fields.get('#studio-create-error').textContent,/Enter a game title/);
  gameInput.value='Celestial Chronicles';
  mc(0);
  mc(0);
  assert.deepEqual(runtime.S.studio, { name: 'Moonlight Interactive', ceo: 'Morgan Vale' });
  assert.equal(runtime.S.g.n, 'Celestial Chronicles');
  assert.equal(runtime.S.g.logo, '⭐');
  assert.equal(runtime.S.cash, originalCash);
  assert.equal(runtime.modalOpen, false);
  assert.match(fields.get('#top').innerHTML, /Moonlight Interactive/);
  assert.match(fields.get('#top').innerHTML, /CEO Morgan Vale/);
  assert.match(fields.get('#top').innerHTML, /Celestial Chronicles/);
  assert.match(developmentScreen(), /Moonlight Interactive/);
});

test('studio identity roundtrips through save/load and untrusted strings are HTML escaped', t => {
  const { state, fields } = gameFixture(t, 3);
  state.studio = { name: '<Nova & Co>', ceo: 'Ace "Orbit"' };
  assert.equal(validStudioIdentity(state.studio), true);
  assert.equal(save({ force: true }), true);
  const snap = JSON.stringify(state);
  assert.equal(load(snap), true);
  assert.deepEqual(runtime.S.studio, state.studio);
  hud();
  const top = fields.get('#top').innerHTML;
  assert.match(top, /&lt;Nova &amp; Co&gt;/);
  assert.match(top, /Ace &quot;Orbit&quot;/);
  assert.doesNotMatch(top, /<Nova & Co>/);
});

test('older saves without company data remain loadable and keep the game name in HUD', t => {
  const { state, fields } = gameFixture(t, 3);
  const oldSave = structuredClone(state);
  delete oldSave.studio;
  assert.equal(load(JSON.stringify(oldSave)), true);
  assert.equal(runtime.S.studio, undefined);
  hud();
  assert.match(fields.get('#top').innerHTML, /Roadmap studio/);
  assert.doesNotMatch(fields.get('#top').innerHTML, /CEO /);
  const malformed = structuredClone(oldSave);
  malformed.studio = { name: 'Legit Studio', ceo: '<invalid>\u0000' };
  assert.equal(load(JSON.stringify(malformed)), false);
  assert.equal(runtime.S.studio, undefined, 'a rejected import keeps the existing state');
});

test('bright gold is the h3 section-heading accent without changing h2/body color', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /--heading-gold:#ffda81/);
  assert.match(css, /h3\{color:var\(--heading-gold\)\}/);
  assert.match(css, /--tx:#f1efff/);
  assert.doesNotMatch(css, /h2\{color:var\(--heading-gold\)\}/);
});
