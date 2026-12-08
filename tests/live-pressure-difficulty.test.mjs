import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { recordLiveRelease, advanceLiveHealth, livePressure, characterControversy,
  initialLiveHealth, validLiveHealth } from '../src/live-pressure.js';
import { pendingDecision } from '../src/pending-decision.js';
import { salaryFor, advanceStaffWeek, migrateStaffState, staffPayroll } from '../src/studio-staff.js';
import { generateWeeklyConversation } from '../src/social-model.js';
import { recordPlayerReview } from '../src/releases.js';
import { runtime } from '../src/state.js';
import { setSpeed, tick } from '../src/simulation.js';

test('content drought starts after six weeks and lowers revenue and retention incentives', t => {
  const { state } = gameFixture(t);
  state.liveHealth = initialLiveHealth();
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.0.0' }];
  state.d = 21;
  const before = livePressure(state);
  state.d = 120;
  const stale = livePressure(state);
  assert.equal(before.stalePenalty, 0);
  assert.ok(stale.stalePenalty > 0);
  assert.ok(stale.satisfactionDelta < before.satisfactionDelta);
  assert.ok(stale.stalePenalty > before.stalePenalty);
  // Compare the same market day to avoid unrelated rival events masking freshness.
  state.releases.push({ id: 2, key: 'update:2', type: 'patch', day: state.d, version: '1.0.1' });
  const refreshed = livePressure(state);
  assert.ok(refreshed.stalePenalty>0,
    'a hotfix cannot erase a 120-day substantial-content drought');
  assert.ok(refreshed.stalePenalty<stale.stalePenalty,
    'maintenance provides a small, temporary relief without renewing a six-week grace');
  assert.ok(stale.satisfactionDelta < refreshed.satisfactionDelta);
});

test('released defects are persistent, discovered once and removed by patches', t => {
  const { state } = gameFixture(t);
  state.liveHealth = initialLiveHealth();
  state.d = 7;
  state.q.tech = 0;
  const result = recordLiveRelease(state, { type: 'feature', key: 'feature:one', day: 7 });
  assert.ok(result.added >= 1);
  assert.ok(validLiveHealth(state));
  let found = 0;
  for (let day = 8; day < 150; day++) {
    state.d = day;
    found += advanceLiveHealth(state).length;
  }
  assert.ok(found >= 1);
  assert.equal(advanceLiveHealth(state).length, 0, 'same day cannot discover twice');
  assert.ok(livePressure(state).bugPenalty > 0);
  const patch = recordLiveRelease(state, { type: 'patch', key: 'patch:one', day: 150 });
  assert.ok(patch.fixed > 0);
  assert.ok(validLiveHealth(state));
});

test('specific character/weapon/role combinations cause banner backlash', t => {
  const { state } = gameFixture(t);
  const hero = { id: 81, done: 1, t: '5c', n: 'Ashen Medic', r: 5, element: 'Flame',
    role: 'Healer', type: 'Greatsword', style: 'Heroic', pw: 76 };
  const issue = characterControversy(hero);
  assert.match(issue.reason, /mismatched/);
  state.items = [hero];
  state.bans = [{ id: 1, item: hero.id, s: 1, w: 200, rate: 0.8, kind: 'limited',
    pool: [hero.id], startedDay: state.d }];
  assert.ok(livePressure(state).backlash > 0);
});

test('pending design stages pause before a running clock consumes another day', t => {
  const { state } = gameFixture(t, 1);
  state.gacha = null;
  assert.equal(pendingDecision(state).kind, 'design');
  assert.equal(setSpeed(1), false);
  assert.equal(runtime.speed, 0);
  state.gacha = { currency: 'Gems', access: 'Earned and purchased', cost: 160,
    rate: 0.8, mid: 5.1, pity: 90, featured: 50 };
  state.jobs = { 'a:story': { need: 10, prog: 0, stages: [
    { name: 'Narrative', role: 'des', need: 10, approved: false }
  ] } };
  assert.equal(setSpeed(2), false);
  state.jobs['a:story'].stages[0].approved = true;
  assert.equal(setSpeed(2), true);
  state.jobs['a:story'].stages[0].approved = false;
  const before = state.d;
  tick();
  assert.equal(state.d, before);
  assert.equal(runtime.speed, 0);
  assert.equal(setSpeed(3), false, '10x is no longer allowed');
});

test('yearly raises increase real payroll while training preserves the pay multiplier', t => {
  const { state } = gameFixture(t, 1);
  state.d = 0; state.st = { des: 1, art: 0, eng: 0, cm: 0 };
  migrateStaffState(state);
  const employee = state.staff.employees[0];
  const original = staffPayroll(state);
  state.d = 7 * 49;
  const result = advanceStaffWeek(state);
  assert.ok(result.raises.length > 0);
  assert.ok(staffPayroll(state) > original);
  assert.equal(employee.raiseCount, 1);
  assert.equal(employee.salary, Math.round(salaryFor(employee.skill) * 1.045));
});

test('situation-specific social feedback and reviews reflect the current downturn', t => {
  const { state } = gameFixture(t);
  state.liveHealth = initialLiveHealth();
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.0.0' }];
  state.d = 210;
  state.sat = 32;
  for (let index = 0; index < 5; index++) {
    state.d += 7;
    generateWeeklyConversation(state);
    recordPlayerReview(state, { key: 'story:' + index, rating: 1 });
  }
  const sentences = state.posts.slice(0, 5).map(post => post.t);
  assert.equal(new Set(sentences).size, sentences.length);
  assert.ok(state.reviews.every(review => review.rating === 1));
  assert.ok(new Set(state.reviews.map(review => review.text)).size >= 3);
});
