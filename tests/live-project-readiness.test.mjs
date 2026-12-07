import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveProjectDashboard, liveScreen, openLiveProject } from '../src/live-ui.js';
import { runtime } from '../src/state.js';

test('live Projects shows four clickable zero-percent commission circles before any work', t => {
  const { state } = gameFixture(t, 3);
  const dashboard = liveProjectReadiness(state);
  assert.equal(dashboard.active, 0);
  assert.equal(dashboard.percent, 0);
  assert.deepEqual(dashboard.tiles.map(tile => tile.type), ['patch', 'event', 'chapter', 'feature']);
  assert.ok(dashboard.tiles.every(tile => tile.percent === 0 && !tile.pending));
  const html = liveProjectDashboard(state);
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 4);
  assert.match(html, /openLiveProject\('commission',0,'patch'\)/);
  assert.match(html, /Project production readiness/);
  assert.doesNotMatch(html, /readiness-circle-alert/);
});

test('active live projects are calculated from actual stages, with pending alert and completion', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [
    { id: 1, type: 'patch', name: 'Reliability pass', done: false },
    { id: 2, type: 'event', name: 'Holiday event', done: false },
    { id: 3, type: 'chapter', name: 'Published chapter', done: true },
    { id: 4, type: 'feature', name: 'Ready feature', done: false, ready: true }
  ];
  state.jobs['u:1'] = { need: 20, prog: 5,
    stages: [{ need: 10, name: 'Triage', approved: true }, { need: 10, name: 'Repair', approved: false }] };
  state.jobs['u:2'] = { need: 10, prog: 4,
    stages: [{ need: 10, name: 'Event pitch', approved: false }] };
  const board = liveProjectReadiness(state);
  assert.equal(board.active, 3, 'published content is excluded');
  assert.equal(board.pending, 1, 'only current unapproved stages are pending');
  assert.deepEqual(board.tiles.map(tile => tile.percent), [25, 40, 100]);
  assert.equal(board.percent, 55);
  assert.match(board.tiles[0].status, /in production/);
  assert.match(board.tiles[1].status, /needs approval/);
  assert.match(board.tiles[2].status, /Ready to package/);
  assert.match(liveProjectDashboard(state), /has-pending/);
  assert.match(liveProjectDashboard(state), /openLiveProject\('update',2\)/);
  state.jobs['u:1'].prog = 10;
  assert.equal(liveProjectReadiness(state).pending, 2, 'future stage blocks only after it becomes current');
  state.ui.liveTab = 'projects';
  assert.match(liveScreen(), /Project production readiness/);
  assert.match(liveScreen(), /id="live-projects"/);
});

test('roster and aspect improvement jobs are tracked without changing their production data', t => {
  const { state } = gameFixture(t, 3);
  state.items = [{ id: 9, n: 'Solar Scout', t: '4c', done: 0 },
    { id: 10, n: 'Released', t: '5c', done: 1 }];
  state.jobs['r:9'] = { need: 20, prog: 10,
    stages: [{ need: 20, name: 'Build', approved: true }] };
  state.jobs['i:gameplay'] = { need: 12, prog: 3,
    stages: [{ need: 12, name: 'Mechanics', approved: true }] };
  const original = JSON.stringify(state);
  const board = liveProjectReadiness(state);
  assert.deepEqual(board.tiles.map(tile => tile.name), ['Solar Scout', 'gameplay improvement']);
  assert.deepEqual(board.tiles.map(tile => tile.percent), [50, 25]);
  assert.match(liveProjectDashboard(state), /openLiveProject\('roster'\)/);
  assert.match(liveProjectDashboard(state), /openLiveProject\('aspect',0,'gameplay'\)/);
  assert.equal(JSON.stringify(state), original, 'render and progress calculations never mutate saved jobs');
});

test('project circle navigation validates type and scrolls to the active project when present', t => {
  const { state } = gameFixture(t, 3);
  state.ui.devTab = 'live'; state.ui.liveTab = 'projects';
  let scrolled;
  const documentRef = globalThis.document;
  globalThis.document = { ...documentRef,
    querySelector(selector) {
      if (selector === '[data-live-project-id="3"]' ||
        selector === '[data-live-project-type="patch"]') {
        return { scrollIntoView(options) { scrolled = { selector, options }; } };
      }
      return documentRef.querySelector(selector);
    }
  };
  assert.equal(openLiveProject('update', 3), true);
  assert.equal(scrolled.selector, '[data-live-project-id="3"]');
  assert.equal(scrolled.options.behavior, 'smooth');
  assert.equal(openLiveProject('commission', 0, 'patch'), true);
  assert.equal(scrolled.selector, '[data-live-project-type="patch"]');
  assert.equal(openLiveProject('commission', 0, 'unknown'), false);
  assert.equal(openLiveProject('update', -1), false);
  assert.equal(openLiveProject('aspect', 0, 'script'), false);
  assert.equal(openLiveProject('roster'), true);
  assert.equal(runtime.S.ui.devTab, 'roster');
});

test('live project dashboard is omitted before launch', t => {
  const { state } = gameFixture(t, 2);
  assert.equal(liveProjectReadiness(state).tiles.length, 0);
  assert.doesNotMatch(liveScreen(), /Project production readiness/);
});
