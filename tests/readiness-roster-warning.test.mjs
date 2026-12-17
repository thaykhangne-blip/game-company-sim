import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { developmentScreen, R } from '../src/ui.js';
import { pendingDesignTabs } from '../src/navigation.js';
import { launchRosterStatus } from '../src/launch-roster.js';

const rosterButton = html => {
  const match = html.match(/<button[^>]*data-readiness-tab="roster"[^>]*>[\s\S]*?<\/button>/);
  assert.ok(match, 'Roster readiness circle remains a clickable Development shortcut');
  return match[0];
};

test('Production Roster circle shows a red ! with the missing 3 five-star / 5 four-star launch counts', t => {
  const { state } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  state.items = [{ id: 1, t: '5c', done: 1, n: 'Launch Hero', need: 80 }];
  const before = structuredClone({ items: state.items, jobs: state.jobs, cash: state.cash });
  let button = rosterButton(developmentScreen());
  assert.match(button, /has-pending/);
  assert.match(button, /readiness-circle-alert" aria-hidden="true">!<\/span>/);
  assert.match(button, /5★ characters 1\/3 · 4★ characters 0\/5/);
  assert.match(button, /aria-label="Roster, 12% complete\. Launch character requirement incomplete/);
  assert.match(button, /selectDevelopmentTab\('roster'\)/);
  assert.deepEqual({ items: state.items, jobs: state.jobs, cash: state.cash }, before,
    'rendering the readiness warning does not modify commissioned work or funds');

  state.items = Array.from({ length: 8 }, (_, index) => ({
    id: index + 1, t: index < 3 ? '5c' : '4c', n: 'Hero ' + index, done: 1, need: 80
  }));
  assert.equal(launchRosterStatus(state).ready, true);
  button = rosterButton(developmentScreen());
  assert.match(button, /is-complete/);
  assert.match(button, /data-completion="100"/);
  assert.doesNotMatch(button, /has-pending|readiness-circle-alert/);
  assert.match(button, /5★ characters 3\/3 · 4★ characters 5\/5/);
});

test('Post-production Roster warning remains until launch counts are complete, then does not affect live state', t => {
  const { state } = gameFixture(t, 2);
  state.ui.devTab = 'overview';
  state.items = Array.from({ length: 3 }, (_, index) => ({
    id: index + 1, t: '5c', n: 'Hero ' + index, done: 1, need: 50
  }));
  let button = rosterButton(developmentScreen());
  assert.match(button, /has-pending/);
  assert.match(button, /readiness-circle-alert/);
  assert.match(button, /5★ characters 3\/3 · 4★ characters 0\/5/);
  state.ph = 3;
  const archive = developmentScreen();
  assert.match(archive, /Launch-a-Game archive/);
  assert.doesNotMatch(archive, /data-readiness-tab="roster"|readiness-circle-alert/,
    'original launch warnings are not rendered in the post-launch Launch-a-Game archive');
});

const rosterSubtab = html => {
  const match = html.match(/<button[^>]*onclick="selectDevelopmentTab\('roster'\)"[^>]*>[\s\S]*?<\/button>/);
  assert.ok(match, 'Development Roster subtab is still available');
  return match[0];
};

test('Development Roster subtab and parent both warn about launch quota without fabricating a design task', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  state.jobs = {};
  state.items = [{ id: 1, t: '5c', done: 1, n: 'One five-star', need: 20 }];
  const missing = rosterSubtab(developmentScreen());
  assert.match(missing, /Roster<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  assert.match(missing, /aria-label="Roster: Launch roster incomplete/);
  assert.match(missing, /5★ characters 1\/3 · 4★ characters 0\/5/);
  assert.doesNotMatch(missing, /design approval/i);
  assert.deepEqual(pendingDesignTabs(state), {}, 'no stage designs are waiting');
  R();
  assert.match(fields.get('#nav').innerHTML, /Launch-a-Game: Launch roster incomplete/);
  assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
  assert.match(rosterSubtab(fields.get('#main').innerHTML), /pending-design-mark/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /active design approvals required/);

  state.items = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1, t: i < 3 ? '5c' : '4c', done: 1, n: 'Hero ' + i, need: 20
  }));
  const ready = rosterSubtab(developmentScreen());
  assert.doesNotMatch(ready, /pending-design-mark|Launch roster incomplete/);
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /Launch roster incomplete/);
  assert.match(fields.get('#nav').innerHTML, /Production complete. Start post-production/);
  assert.doesNotMatch(rosterSubtab(fields.get('#main').innerHTML), /pending-design-mark/);
  assert.doesNotMatch(rosterButton(fields.get('#main').innerHTML), /readiness-circle-alert/);
});

test('Roster subtab stays marked for actual unapproved stage even after launch quota is satisfied', t => {
  const { state } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  state.items = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1, t: i < 3 ? '5c' : '4c', done: 1, n: 'Ready hero ' + i, need: 20
  }));
  state.jobs['r:33'] = { need: 20, prog: 0,
    stages: [{ need: 20, approved: false, name: 'Concept' }] };
  const pending = pendingDesignTabs(state);
  assert.equal(pending.roster, 1);
  const button = rosterSubtab(developmentScreen());
  assert.match(button, /pending-design-mark/);
  assert.match(button, /Roster: 1 design approval required/);
  assert.doesNotMatch(button, /Launch roster incomplete/);
  state.jobs['r:33'].stages[0].approved = true;
  assert.doesNotMatch(rosterSubtab(developmentScreen()), /pending-design-mark/);
});

test('Launch-shortage subtab warning exists in post-production but not preproduction or live archive', t => {
  const { state, fields } = gameFixture(t, 0);
  state.ui.devTab = 'overview';
  assert.doesNotMatch(rosterSubtab(developmentScreen()), /pending-design-mark/);
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /Launch roster incomplete/);
  state.ph = 2;
  assert.match(rosterSubtab(developmentScreen()), /pending-design-mark/);
  R();
  assert.match(fields.get('#nav').innerHTML, /Launch roster incomplete/);
  state.ph = 3;
  assert.match(developmentScreen(), /Launch-a-Game archive/);
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /Launch roster incomplete/);
});
