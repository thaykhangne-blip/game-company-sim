import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { RESEARCH, unlockResearch } from '../src/research.js';
import { researchScreen } from '../src/training-ui.js';

test('retired Studio research redirects to feature tiers without mutating saved state',t=>{
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  state.ui.researchFocus='studio';
  const snapshot = structuredClone(state);
  const html = researchScreen();
  assert.match(html, /Available research points/);
  assert.match(html, /data-research-track/);
  assert.doesNotMatch(html, /research-lab-recommendation|NEXT RESEARCH PATH|AVAILABLE NOW|Remaining path total/);
  assert.doesNotMatch(html, /Studio research/);
  assert.doesNotMatch(html, /research-budget|research-lab-branch-grid/);
  assert.doesNotMatch(html, /roster-expansion|feature-lab|cosmetic-design|endgame-operations/);
  assert.ok(RESEARCH.every(t=>t.track));
  assert.match(html, /View unlock path/);
  assert.equal((html.match(/class="research-compact-card /g) || []).length, RESEARCH.filter(topic=>!topic.track).length);
  assert.deepEqual(state, snapshot);
});

test('research rows move from ready to completed and preserve prerequisite gates', t => {
  const { state } = gameFixture(t, 3);
  state.research = { points: 40, earned: 40, unlocked: {} };
  state.ui.researchFocus='studio';
  let html = researchScreen();
  assert.match(html,/data-research-tech="learn-ticket-alerts"/);
  assert.doesNotMatch(html,/data-research-tech="learn-boss-rush"/);
  assert.ok(unlockResearch(state,'learn-ticket-alerts').ok);
  html=researchScreen();
  assert.match(html, /1\/3 learned/);
  assert.match(html, /Support notifications ✓/);
  assert.match(html, /Technology portfolio · 121\/431 learned/);
  assert.doesNotMatch(html,/data-research-tech="learn-ticket-alerts"/);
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
