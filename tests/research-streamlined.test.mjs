import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { RESEARCH, unlockResearch } from '../src/research.js';
import { researchScreen } from '../src/training-ui.js';

test('research screen presents a simple actionable list without mutating saved state', t => {
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  const snapshot = structuredClone(state);
  const html = researchScreen();
  assert.match(html, /Available research points/);
  assert.match(html, /Ready to research/);
  assert.doesNotMatch(html, /research-lab-recommendation|NEXT RESEARCH PATH|AVAILABLE NOW|Remaining path total/);
  assert.match(html, /Technology roadmap/);
  assert.doesNotMatch(html, /research-budget|research-branch/);
  assert.match(html, /onclick="researchTopic\('roster-expansion'\)"/);
  assert.match(html, /onclick="researchTopic\('events'\)"/);
  assert.match(html, /View unlock path/);
  assert.equal((html.match(/class="research-compact-card /g) || []).length, RESEARCH.length);
  assert.deepEqual(state, snapshot);
});

test('research rows move from ready to completed and preserve prerequisite gates', t => {
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  let html = researchScreen();
  assert.match(html, /Requires Live event development/);
  assert.match(html, /class="research-compact-card research-ready"/);
  assert.equal(unlockResearch(state, 'events').ok, true);
  html = researchScreen();
  assert.match(html, /Completed/);
  assert.match(html, /✓ Unlocked/);
  assert.match(html, new RegExp('1/' + RESEARCH.length));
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
