import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { V, developmentScreen } from '../src/ui.js';
import { rosterCompositionCard } from '../src/quality-ui.js';

test('prelaunch Roster places Create roster immediately below Combat framework', t => {
  const { state } = gameFixture(t, 1);
  const html = V.ros();
  const framework = html.indexOf('<h3>Combat framework</h3>');
  const create = html.indexOf('<h3>Create roster</h3>');
  const columns = html.indexOf('class="development-roster-columns"');
  const composition = html.indexOf('<h3>Roster composition</h3>');
  const roster = html.indexOf('<h3>Roster</h3>');
  assert.ok(framework !== -1 && framework < create && create < columns);
  assert.ok(columns < composition && composition < roster);
  assert.match(html, /roster-commission-row/);
  assert.match(html, /addItem\(\'4c\'\)/);
  assert.doesNotMatch(html, /Commission more/);
  assert.match(html, /0 ready · 0 planned/);
  assert.match(html, /Launch roster: 5★ 0\/3 · 4★ 0\/5/);
  assert.match(html, /No roster members yet\. Use Create roster above/);
  assert.equal(state.items.length, 0);
});

test('composition shows concise coverage rows while keeping full effects accessible', t => {
  const { state } = gameFixture(t, 1);
  state.framework = {
    elements: ['Flame', 'Frost'], roles: ['Damage', 'Support'],
    types: ['Blade', 'Bow'], functions: ['Damage', 'Healing']
  };
  const html = rosterCompositionCard();
  assert.match(html, /roster-composition-card/);
  assert.match(html, /roster-composition-stats/);
  assert.match(html, /Combat roles/);
  assert.match(html, /Hero weapons/);
  assert.match(html, /data-composition-action="kind:weapon"/);
  assert.match(html, /data-composition-action="filter:gap"/);
  assert.match(html, /data-composition-action="draft:4c"/);
  assert.match(html, /0 \/ 2/);
  assert.equal((html.match(/class="roster-coverage-row"/g) || []).length, 3);
  assert.match(html, /<details class="roster-composition-details"/);
  assert.match(html, /Satisfaction/);
  assert.match(html, /Purchase interest/);
  assert.match(html, /data-missing-category="Flame"/);
  assert.match(html, /data-missing-category="Frost"/);
  assert.match(html, /±3 satisfaction points and ±5% purchase interest/);
  assert.doesNotMatch(html.split('<details class="roster-composition-details"')[0],
    /±3 satisfaction points and ±5% purchase interest/, 'complex explanations should be tucked away');
});

test('pre-production keeps the existing framework and roster lock', t => {
  gameFixture(t, 0);
  const html = V.ros();
  assert.match(html, /Combat framework/);
  assert.match(html, /Roster is locked/);
  assert.doesNotMatch(html, /<h3>Create roster<\/h3>/);
});

test('Development route uses the new Roster layout only for this subtab', t => {
  const { state } = gameFixture(t, 1);
  state.ui.devTab = 'roster';
  const roster = developmentScreen();
  assert.match(roster, /development-roster-columns/);
  state.ui.devTab = 'overview';
  assert.doesNotMatch(developmentScreen(), /development-roster-columns/);
});

test('roster columns are side by side on desktop and stack on smaller screens', () => {
  const css = readFileSync(new URL('../src/workspace.css', import.meta.url), 'utf8');
  assert.match(css, /\.development-roster-columns\{display:grid;grid-template-columns:minmax\(330px,\.8fr\) minmax\(0,1\.45fr\)/);
  assert.match(css, /@media\(max-width:1100px\)\{\s*\.development-roster-columns\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /\.development-roster-columns>\.c\{min-width:0;margin-bottom:0\}/);
});
