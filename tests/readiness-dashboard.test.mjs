import test from 'node:test';
import assert from 'node:assert/strict';
import { stagedJob } from '../src/development.js';
import { ASP } from '../src/config.js';
import { readinessSnapshot, fraction, activeStage } from '../src/readiness-dashboard.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const find = (snapshot, id) => snapshot.tiles.find(tile => tile.id === id);

test('readiness snapshots always include exactly the ten Development destinations, not Overview', t => {
  const { state } = gameFixture(t, 0);
  const before = structuredClone(state);
  const board = readinessSnapshot(state);
  assert.deepEqual(board.tiles.map(tile => tile.id),
    [...ASP.map(([id]) => id), 'economy', 'roster', 'banners', 'updates']);
  assert.equal(board.tiles.length, 10);
  assert.equal(board.required, 6, 'future and optional areas do not block planning');
  assert.equal(board.ready, 6, 'all six preproduction investments are planned in fixture');
  assert.equal(board.percent, 100);
  assert.equal(find(board, 'economy').percent, 0);
  assert.equal(find(board, 'roster').percent, 0);
  assert.equal(find(board, 'banners').required, false);
  assert.equal(find(board, 'updates').required, false);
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

test('production rings show real stage work, Gacha approvals and weighted roster progress', t => {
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
  assert.equal(find(board, 'roster').percent, 40);
  assert.equal(find(board, 'roster').status, '0 of 1 developed');
  assert.equal(find(board, 'economy').percent, 0);
  assert.equal(find(board, 'economy').pending, 1);
  assert.equal(board.percent, 71);
  assert.equal(find(board, 'banners').status, 'Unlocks in post-production');
  assert.equal(find(board, 'updates').status, 'Unlocks after launch');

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
  assert.equal(board.ready, 8);
  assert.equal(board.percent, 100);
  assert.equal(find(board, 'roster').percent, 100);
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
  assert.equal(find(board, 'updates').percent, 30);
  assert.match(find(board, 'updates').status, /1 active update pipeline/);
  assert.equal(board.required, 8);
  assert.deepEqual(state, before);
  delete state.jobs['u:2'];
  board = readinessSnapshot(state);
  assert.equal(find(board, 'updates').percent, 100);
  assert.match(find(board, 'updates').status, /awaiting QA\/publication/);
  state.releasePlans = [];
  board = readinessSnapshot(state);
  assert.equal(find(board, 'updates').percent, 0);
  assert.match(find(board, 'updates').status, /Plan your next update/);
});
