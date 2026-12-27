import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { RESEARCH, unlockResearch } from '../src/research.js';
import { researchScreen } from '../src/training-ui.js';

test('Studio research presents grouped upgrade cards without mutating saved state', t => {
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  state.ui.researchFocus='studio';
  const snapshot = structuredClone(state);
  const html = researchScreen();
  assert.match(html, /Available research points/);
  assert.match(html, /ready to research/);
  assert.doesNotMatch(html, /research-lab-recommendation|NEXT RESEARCH PATH|AVAILABLE NOW|Remaining path total/);
  assert.match(html, /Studio research/);
  assert.doesNotMatch(html, /research-budget|research-lab-branch-grid/);
  assert.match(html, /onclick="researchTopic\('roster-expansion'\)"/);
  assert.match(html, /onclick="researchTopic\('events'\)"/);
  assert.match(html, /View unlock path/);
  assert.equal((html.match(/class="research-compact-card /g) || []).length, RESEARCH.filter(topic=>!topic.track).length);
  assert.deepEqual(state, snapshot);
});

test('research rows move from ready to completed and preserve prerequisite gates', t => {
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  state.ui.researchFocus='studio';
  let html = researchScreen();
  assert.match(html, /Requires Live event development/);
  assert.match(html, /class="research-compact-card research-ready"/);
  assert.equal(unlockResearch(state, 'events').ok, true);
  html = researchScreen();
  assert.match(html, /1\/6 learned/);
  assert.match(html, /✓ Unlocked/);
  assert.match(html, /Technology portfolio · 121\/461 unlocked/);
  assert.match(html, /Need 15 more RP/);
  assert.doesNotMatch(html, /onclick="researchTopic\('events'\)" /);
});

test('research screen explains pre-launch lock without granting progress', t => {
  const { state } = gameFixture(t, 2);
  state.research = { points: 40, earned: 40, unlocked: {} };
  const html = researchScreen();
  assert.match(html, /Available after launch/);
  assert.match(html, /40 RP/);
  assert.doesNotMatch(html, /class="research-compact-card research-ready"/);
  assert.deepEqual(state.research.unlocked, {});
});
