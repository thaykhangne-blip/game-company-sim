import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { developmentScreen } from '../src/ui.js';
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
  assert.match(archive, /Development archive/);
  assert.doesNotMatch(archive, /data-readiness-tab="roster"|readiness-circle-alert/,
    'original launch warnings are not rendered in the post-launch Development archive');
});
