import test from 'node:test';
import assert from 'node:assert/strict';
import { stagedJob } from '../src/development.js';
import { ASP } from '../src/config.js';
import { readinessSnapshot, fraction, activeStage } from '../src/readiness-dashboard.js';
import { gameFixture } from './helpers/game-fixture.mjs';

import * as ui from '../src/ui.js';

const find = (snapshot, id) => snapshot.tiles.find(tile => tile.id === id);

test('readiness snapshots show nine Development areas and reserve the post-production QA circle', t => {
  const { state } = gameFixture(t, 0);
  const before = structuredClone(state);
  const board = readinessSnapshot(state);
  assert.deepEqual(board.tiles.map(tile => tile.id),
    [...ASP.map(([id]) => id), 'economy', 'roster', 'banners']);
  assert.equal(board.tiles.length, 9);
  assert.equal(board.required, 6, 'future and optional areas do not block planning');
  assert.equal(board.ready, 6, 'all six preproduction investments are planned in fixture');
  assert.equal(board.percent, 100);
  assert.equal(find(board, 'economy').percent, 0);
  assert.equal(find(board, 'roster').percent, 0);
  assert.equal(find(board, 'banners').required, false);
  assert.equal(find(board, 'updates'), undefined, 'Updates belongs in Live Operations');
  assert.deepEqual(state, before, 'rendering data never charges work or changes the save');
  delete state.inv.story;
  const unplanned = readinessSnapshot(state);
  assert.equal(unplanned.ready, 5);
  assert.equal(find(unplanned, 'story').percent, 50,
    'legacy concept is complete, but the Story investment is still missing');
  assert.equal(unplanned.percent, 92);
});

test('pre-production Story and Gameplay rings require their own concept selection and investment', t => {
  const { state } = gameFixture(t, 0);
  state.g = { n: 'New studio', logo: '⭐', col: '#7c5cff', mon: 1, theme: null, mechanics: null };
  let board = readinessSnapshot(state);
  assert.equal(find(board, 'story').percent, 50, 'budget alone is only half of Story readiness');
  assert.equal(find(board, 'gameplay').percent, 50, 'budget alone is only half of Gameplay readiness');
  assert.equal(find(board, 'story').status, 'Choose world theme');
  assert.equal(find(board, 'gameplay').status, 'Choose RPG mechanics');
  assert.equal(board.ready, 4);
  state.g.theme = 'urban';
  board = readinessSnapshot(state);
  assert.equal(find(board, 'story').percent, 100);
  assert.equal(find(board, 'gameplay').percent, 50);
  state.g.mechanics = 'adventure-rpg';
  board = readinessSnapshot(state);
  assert.equal(find(board, 'story').percent, 100);
  assert.equal(find(board, 'gameplay').percent, 100);
  assert.equal(board.ready, 6);
  delete state.inv.story;
  assert.equal(find(readinessSnapshot(state), 'story').percent, 50,
    'world theme selection does not substitute for the Story investment plan');
});

test('production rings track required launch-character rarity and Gacha approvals', t => {
  const { state } = gameFixture(t, 1);
  state.gacha = null;
  state.jobs['a:gameplay'] = stagedJob('gameplay', 40, 'Gameplay');
  state.jobs['a:gameplay'].prog = 10;
  state.items = [{ id: 1, t: '5c', done: 0, need: 100, n: 'Mira' }];
  state.jobs['r:1'] = { need: 100, prog: 40,
    stages: [{ name: 'Concept', need: 100, approved: true }] };
  const board = readinessSnapshot(state);
  assert.equal(board.required, 8);
  assert.equal(find(board, 'gameplay').percent, 25);
  assert.equal(find(board, 'roster').percent, 5,
    'one partially developed five-star hero represents 0.4 of eight required launch heroes');
  assert.equal(find(board, 'roster').status, '5★ characters 0/3 · 4★ characters 0/5');
  assert.equal(find(board, 'roster').alert, true,
    'a missing launch roster displays the red exclamation independently of design approvals');
  assert.equal(find(board, 'economy').percent, 0);
  assert.equal(find(board, 'economy').pending, 1);
  assert.equal(board.percent, 66);
  assert.equal(find(board, 'banners').status, 'Unlocks in post-production');
  assert.equal(find(board, 'updates'), undefined);

  state.gacha = { currency: 'Crystals', cost: 160, rate: .8, mid: 5, pity: 90, featured: 50,
    access: 'Earned and purchased', carry: true };
  state.jobs.gacha = { need: 30, prog: 18, stages: [
    { name: 'Design', need: 12, approved: true }, { name: 'Testing', need: 18, approved: false }] };
  const configured = readinessSnapshot(state);
  assert.equal(find(configured, 'economy').percent, 60);
  assert.match(find(configured, 'economy').status, /Stage 2\/2 needs design/);
  assert.equal(find(configured, 'economy').pending, 1);
  state.jobs.gacha.stages[1].approved = true;
  const approved = readinessSnapshot(state);
  assert.equal(find(approved, 'economy').pending, 0);
  assert.match(find(approved, 'economy').status, /in progress/);
});

test('readiness respects completed work and never rounds incomplete progress up to 100%', t => {
  const { state } = gameFixture(t, 1);
  state.jobs = {};
  state.items = [{ id: 1, t: '5c', done: 1, need: 80, n: 'Astra' }];
  let board = readinessSnapshot(state);
  assert.equal(board.required, 8);
  assert.equal(board.ready, 7);
  assert.equal(board.percent, 89);
  assert.equal(find(board, 'roster').percent, 12,
    'one finished five-star hero cannot satisfy three five-star and five four-star launch slots');
  assert.equal(find(board, 'roster').alert, true);
  assert.equal(fraction(9999, 10000), 99);
  assert.equal(fraction(0, 30), 0);
  assert.equal(fraction(-50, 30), 0);
  assert.equal(fraction(Infinity, NaN), 0);
  assert.equal(fraction(100, 100), 100);
  assert.equal(activeStage({ prog: 100, stages: [{ need: 100, name: 'Done' }] }), null);
});

test('live circles show optional banners and active update jobs without inventing completion for idle work', t => {
  const { state } = gameFixture(t, 3);
  state.items = [{ id: 1, t: '5w', done: 1, need: 80, n: 'Sword' }];
  state.bans = [{ id: 1, kind: 'standard', name: 'Permanent' }];
  state.jobs['i:story'] = stagedJob('story', 20, 'Story');
  state.jobs['i:story'].prog = 10;
  state.jobs['u:2'] = { need: 40, prog: 12,
    stages: [{ name: 'Patch', role: 'eng', need: 40, approved: true }] };
  state.releasePlans = [{ id: 2, status: 'draft', name: 'V1.1' }];
  const before = structuredClone(state);
  let board = readinessSnapshot(state);
  assert.equal(find(board, 'story').percent, 50);
  assert.equal(find(board, 'banners').percent, 100);
  assert.equal(find(board, 'updates'), undefined, 'Live update progress must not appear in Development readiness');
  assert.equal(board.required, 8);
  assert.deepEqual(state, before);
  delete state.jobs['u:2'];
  board = readinessSnapshot(state);
  assert.equal(find(board, 'updates'), undefined);
  state.releasePlans = [];
  board = readinessSnapshot(state);
  assert.equal(find(board, 'updates'), undefined);
});


test('post-production adds required QA circle, real progress and design alert, then hides it after launch', t => {
  const { state } = gameFixture(t, 2);
  state.qa = 0;
  state.jobs.qa = { need: 30, prog: 10, stages: [{ name: 'Final QA', need: 30, approved: false }] };
  const before = structuredClone(state);
  let board = readinessSnapshot(state);
  assert.equal(board.tiles.length, 10);
  assert.equal(board.required, 10, 'QA and the Standard launch banner are required in post-production');
  assert.equal(find(board, 'banners').required, true);
  assert.equal(find(board, 'banners').alert, true);
  assert.ok(board.tiles.some(tile => tile.id === 'qa'));
  assert.equal(find(board, 'qa').percent, 33);
  assert.equal(find(board, 'qa').pending, 1);
  assert.equal(find(board, 'qa').destination, 'qa');
  assert.equal(find(board, 'qa').pending, 1);
  assert.equal(find(board, 'qa').required, true);
  assert.equal(board.pendingCount >= 1, true);
  assert.deepEqual(state, before, 'the QA ring uses a read-only snapshot');

  state.jobs.qa.stages[0].approved = true;
  board = readinessSnapshot(state);
  assert.equal(find(board, 'qa').pending, 0);
  state.jobs.qa.prog = 30;
  board = readinessSnapshot(state);
  assert.equal(find(board, 'qa').percent, 99, 'QA is not counted as complete until QA passes');
  state.qa = 1;
  board = readinessSnapshot(state);
  assert.equal(find(board, 'qa').percent, 100);
  assert.match(find(board, 'qa').status, /passed/);
  state.ph = 3;
  assert.equal(readinessSnapshot(state).tiles.some(tile => tile.id === 'qa'), false,
    'the launch QA ring disappears after post-production ends');
  state.ph = 1;
  assert.equal(readinessSnapshot(state).tiles.some(tile => tile.id === 'qa'), false,
    'QA does not appear during initial production');
});

test('launch roster ring requires three completed 5-star and five completed 4-star characters', t => {
  const { state } = gameFixture(t, 1);
  state.items = [];
  state.jobs = {};
  let nextId = 1;
  const make = (type, count, done = 1) => Array.from({ length: count }, (_, index) =>
    ({ id: nextId++, t: type, n: type + ' ' + index, done, need: 20 }));
  let board = readinessSnapshot(state);
  let tile = find(board, 'roster');
  assert.equal(tile.percent, 0);
  assert.equal(tile.alert, true);
  assert.equal(tile.status, '5★ characters 0/3 · 4★ characters 0/5');

  state.items = [...make('5c', 3), ...make('4c', 4), ...make('5w', 9)];
  const before = structuredClone(state);
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.percent, 87);
  assert.equal(tile.alert, true);
  assert.equal(tile.status, '5★ characters 3/3 · 4★ characters 4/5');
  assert.deepEqual(state, before, 'overview readiness must not modify characters or funds');

  state.items.push({ id: 100, t: '4c', done: 1, n: 'Fifth four-star', need: 20 });
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.percent, 100);
  assert.equal(tile.alert, false);
  assert.equal(tile.status, '5★ characters 3/3 · 4★ characters 5/5');

  state.items.push({ id: 101, t: '4w', done: 0, n: 'Optional weapon in progress', need: 20 });
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.percent, 99,
    'finishing all required characters does not falsely report all commissioned work finished');
  assert.equal(tile.alert, false, 'extra weapons do not affect the launch rarity requirement');
  state.items.at(-1).done = 1;
  assert.equal(find(readinessSnapshot(state), 'roster').percent, 100);
});

test('unfinished and unpublished heroes cannot satisfy launch requirements', t => {
  const { state } = gameFixture(t, 2);
  state.items = Array.from({ length: 8 }, (_, index) => ({
    id: index + 1, t: index < 3 ? '5c' : '4c', done: 1, need: 20, n: 'Hero ' + index
  }));
  let tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.percent, 100);
  assert.equal(tile.alert, false);

  state.items[0].releasePending = true;
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.alert, true);
  assert.equal(tile.percent, 87);
  assert.match(tile.status, /5★ characters 2\/3/);

  state.items[0].releasePending = false;
  state.items[4].done = 0;
  state.jobs['r:5'] = { need: 20, prog: 10,
    stages: [{ name: 'Create hero', need: 20, approved: true }] };
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.alert, true);
  assert.ok(tile.percent >= 90 && tile.percent < 100);
  assert.match(tile.status, /4★ characters 4\/5/);

  state.ph = 3;
  tile = find(readinessSnapshot(state), 'roster');
  assert.equal(tile.alert, undefined,
    'initial launch minimums do not reappear as warnings after launch');
});


test('post-production QA and launch setup ! marks clear individually as checks are completed', t => {
  const { state, fields } = gameFixture(t,2);
  const { developmentNav, developmentScreen, R } = ui;
  state.qa = 0;
  state.mk = null;
  state.lw = null;
  state.jobs.qa = { need: 30, prog: 4, roles: ['eng'],
    stages: [{ name: 'Final QA', role:'eng', need:30, approved:true }] };
  state.ui.devTab = 'overview';
  R();
  assert.match(developmentNav(), /Release Planner<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  assert.match(developmentNav(), /Release QA<span class="pending-design-mark"/);
  assert.equal(find(readinessSnapshot(state), 'qa').alert, true);
  assert.match(developmentScreen(), /data-readiness-tab="marketing"[^>]*Launch campaign required/);
  assert.match(developmentScreen(), /Release week<span class="pending-design-mark"/);
  assert.match(developmentScreen(), /data-readiness-tab="banners"[^>]*Standard launch banner required/);
  state.mk = 1;
  state.lw = 14;
  state.qa = 1;
  R();
  assert.equal(find(readinessSnapshot(state), 'qa').alert, false);
  assert.doesNotMatch(developmentNav(), /Release Planner<span class="pending-design-mark"/);
  assert.doesNotMatch(developmentNav(), /Release QA<span class="pending-design-mark"/);
  const html = developmentScreen();
  assert.doesNotMatch(html, /data-readiness-tab="marketing"[^>]*Launch campaign required/);
  assert.doesNotMatch(html, /Release week<span class="pending-design-mark"/);
});
