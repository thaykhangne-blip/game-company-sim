import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveProjectDashboard, liveScreen, openLiveProject } from '../src/live-ui.js';
import { releasedUpdatesScreen } from '../src/updates-ui.js';
import { runtime } from '../src/state.js';

test('Live Projects starts with five category circles, including character creation and release QA', t => {
  const { state } = gameFixture(t, 3);
  const board = liveProjectReadiness(state);
  assert.equal(board.active, 0);
  assert.equal(board.percent, 0);
  assert.deepEqual(board.tiles.map(tile => tile.id),
    ['updates', 'characters', 'weapons', 'improvements', 'qa']);
  assert.ok(board.tiles.every(tile => tile.percent === 0 && !tile.pending));
  const html = liveProjectDashboard(state);
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 5);
  assert.match(html, /Character creation/);
  assert.match(html, /openLiveProject\('category',0,'characters'\)/);
  assert.match(html, /Production readiness/);
  assert.doesNotMatch(html, /readiness-circle-alert/);
});

test('live pipeline percentages are calculated from actual stages and grouped under their own bars', t => {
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
  assert.equal(board.active, 3);
  assert.equal(board.pending, 1);
  assert.deepEqual(board.groups.updates.map(tile => tile.percent), [25, 40, 100]);
  assert.equal(board.percent, 55);
  assert.equal(board.tiles[0].percent, 55);
  assert.match(board.groups.updates[0].status, /in progress/);
  assert.match(board.groups.updates[1].status, /needs approval/);
  assert.match(board.groups.updates[2].status, /Ready for release/);
  assert.match(liveProjectDashboard(state), /has-pending/);
  state.ui.liveTab = 'projects';
  const html = liveScreen();
  assert.match(html, /id="live-projects"/);
  assert.match(html, /data-live-category="updates"/);
  assert.match(html, /data-live-work-key="update:2"/);
  assert.match(html, /live-work-bar/);
  assert.doesNotMatch(html, /Published chapter/);
  state.jobs['u:1'].prog = 10;
  assert.equal(liveProjectReadiness(state).pending, 2);
});

test('roster characters, weapons and improvements each get their own readiness category and bars', t => {
  const { state } = gameFixture(t, 3);
  state.items = [
    { id: 9, n: 'Solar Scout', t: '4c', done: 0 },
    { id: 10, n: 'Released Hero', t: '5c', done: 1 },
    { id: 11, n: 'Dawn Lance', t: '5w', done: 0 }
  ];
  state.jobs['r:9'] = { need: 20, prog: 10,
    stages: [{ need: 20, name: 'Build', approved: true }] };
  state.jobs['r:11'] = { need: 30, prog: 9,
    stages: [{ need: 30, name: 'Forge', approved: true }] };
  state.jobs['i:gameplay'] = { need: 12, prog: 3,
    stages: [{ need: 12, name: 'Mechanics', approved: true }] };
  const board = liveProjectReadiness(state);
  assert.equal(board.groups.characters[0].name, 'Solar Scout');
  assert.equal(board.groups.weapons[0].name, 'Dawn Lance');
  assert.equal(board.groups.improvements[0].name, 'gameplay improvement');
  assert.deepEqual([board.tiles[1].percent, board.tiles[2].percent, board.tiles[3].percent], [50, 30, 25]);
  state.ui.liveTab = 'projects';
  const before = JSON.stringify(state);
  const html = liveScreen();
  assert.match(html, /data-live-category="characters"/);
  assert.match(html, /data-live-category="weapons"/);
  assert.match(html, /data-live-category="improvements"/);
  assert.match(html, /openLiveProject\('roster',9,''\)/);
  assert.match(html, /openLiveProject\('aspect',0,'gameplay'\)/);
  assert.equal(JSON.stringify(state), before, 'rendering does not change production state');
});

test('progress bars and readiness circles open the matching in-frame live pipeline', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'projects';
  let scrolled;
  const previousDocument = globalThis.document;
  globalThis.document = { ...previousDocument,
    querySelector(selector) {
      if (['[data-live-project-detail="3"]','[data-live-project-type="patch"]',
          'details[data-live-roster-detail="9"]',
          'details[data-detail-key="live:new-characters"]',
          '[data-live-category="qa"]'].includes(selector)) {
        return { tagName: 'DETAILS', open: false,
          scrollIntoView(options) { scrolled = { selector, options }; } };
      }
      return previousDocument.querySelector(selector);
    }
  };
  assert.equal(openLiveProject('update', 3), true);
  assert.equal(scrolled.selector, '[data-live-project-detail="3"]');
  assert.equal(scrolled.options.behavior, 'smooth');
  assert.equal(openLiveProject('commission', 0, 'patch'), true);
  assert.equal(scrolled.selector, '[data-live-project-type="patch"]');
  assert.equal(openLiveProject('commission', 0, 'unknown'), false);
  assert.equal(openLiveProject('update', -1), false);
  assert.equal(openLiveProject('aspect', 0, 'script'), false);
  assert.equal(openLiveProject('roster', 9), true);
  assert.equal(scrolled.selector, 'details[data-live-roster-detail="9"]');
  assert.equal(state.ui.liveTab, 'projects', 'roster work opens inside Projects');
  assert.equal(openLiveProject('commission-roster', 0, 'characters'), true);
  assert.equal(scrolled.selector, 'details[data-detail-key="live:new-characters"]');
  assert.equal(openLiveProject('commission-roster', 0, 'bad'), false);
  assert.equal(openLiveProject('category', 0, 'qa'), true);
  assert.equal(scrolled.selector, '[data-live-category="qa"]');
  assert.equal(state.ui.liveTab, 'projects', 'QA ring also stays on Projects');
});

test('history keeps released updates separate from active Projects', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [
    { id: 1, type: 'patch', name: 'Released fix', done: true },
    { id: 2, type: 'event', name: 'Seasonal event', done: false }
  ];
  state.ui.liveTab = 'projects';
  const projects = liveScreen();
  assert.match(projects, /Seasonal event/);
  assert.doesNotMatch(projects, /Released fix/);
  state.ui.liveTab = 'history';
  const history = liveScreen();
  assert.match(history, /Released content history/);
  assert.match(history, /Released fix/);
  assert.doesNotMatch(history, /data-live-category="updates"/);
  assert.match(releasedUpdatesScreen(), /released-update-history/);
});

test('the production board is not displayed before launch', t => {
  const { state } = gameFixture(t, 2);
  assert.equal(liveProjectReadiness(state).active, 0);
  assert.doesNotMatch(liveScreen(), /data-live-category=/);
  assert.doesNotMatch(liveScreen(), /Production readiness/);
});
