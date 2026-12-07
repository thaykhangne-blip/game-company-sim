import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { live } from '../src/simulation.js';
import { recordRelease } from '../src/releases.js';
import { freshness, livePressure, satisfactionAfterRelease,
  SATISFACTION_GRACE_DAYS } from '../src/live-pressure.js';

test('satisfaction remains unchanged for the first six weeks after a published release', t => {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  state.sat = 90;
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 70, version: '1.0.0' }];
  const baseline = state.sat;
  for (const day of [70, 77, 98, 111, 112]) {
    state.d = day;
    live();
    assert.equal(state.sat, baseline, 'day ' + day + ' must not change satisfaction');
    assert.equal(freshness(state).overdue, 0);
  }
  assert.equal(SATISFACTION_GRACE_DAYS, 42);
  state.d = 113;
  live();
  assert.ok(state.sat < baseline, 'natural satisfaction decay starts on day 43');
  assert.ok(baseline - state.sat <= .15 + 1e-8, 'decay is capped to a gentle daily amount');
});

test('staleness pressure begins after six weeks and grows much more slowly', t => {
  const { state } = gameFixture(t, 3);
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.0.0' }];
  state.d = 35;
  assert.equal(livePressure(state).stalePenalty, 0, 'the old five-week threshold is gone');
  state.d = 42;
  assert.equal(freshness(state).overdue, 0);
  assert.equal(livePressure(state).stalePenalty, 0);
  state.d = 43;
  assert.equal(freshness(state).overdue, 1);
  assert.ok(livePressure(state).stalePenalty > 0);
  state.d = 49;
  assert.ok(livePressure(state).stalePenalty <= .5, 'one overdue week is not a sharp penalty');
  state.d = 180;
  assert.ok(livePressure(state).stalePenalty <= 10, 'long-term stale pressure remains bounded');
});

test('every published update resets protection, including a cosmetic-only Release Planner bundle', t => {
  const { state } = gameFixture(t, 3);
  state.d = 112;
  state.sat = 81;
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.0.0' }];
  assert.equal(freshness(state).days, 112);
  const first = recordRelease(state, { key: 'plan:7', type: 'cosmetic', planId: 7,
    contentKeys: ['u:7'], researchPoints: 0, name: 'Cosmetic update' });
  assert.ok(first);
  assert.equal(freshness(state).days, 0, 'a published cosmetic bundle counts as an update');
  state.d += 41;
  assert.equal(satisfactionAfterRelease(state, 10), 81);
  state.d += 2;
  assert.ok(satisfactionAfterRelease(state, 10) < 81);
  const second = recordRelease(state, { key: 'plan:8', type: 'patch', planId: 8,
    contentKeys: ['u:8'], researchPoints: 10, name: 'Hotfix' });
  assert.ok(second);
  assert.equal(freshness(state).days, 0);
  assert.equal(satisfactionAfterRelease(state, 0), 81, 'a new publication begins a fresh grace window');
});

test('passive satisfaction changes are slower, but positive feedback can still improve sentiment', () => {
  const state = { d: 43, sat: 80,
    releases: [{ type: 'launch', key: 'launch', day: 0 }] };
  const next = satisfactionAfterRelease(state, 0);
  assert.ok(next < 80);
  assert.ok(next >= 79.85 - 1e-8);
  assert.ok(80 - next < (80 - 0) * .05, 'far slower than the former 5% daily correction');
  assert.ok(satisfactionAfterRelease(state, 10) > next,
    'smoothing the decay cap preserves differences between player decisions');
  assert.ok(satisfactionAfterRelease(state, 100) > 80, 'improvements still influence sentiment');
  assert.equal(state.sat, 80, 'computing a trend never mutates the game');
});

test('unbundled standalone roster records do not reset the main update cadence', () => {
  const state = { d: 100, lw: 1, releases: [
    { type: 'launch', key: 'launch', day: 0 },
    { type: 'character', key: 'roster:1', day: 95 },
    { type: 'weapon', key: 'roster:2', day: 99 }
  ] };
  assert.equal(freshness(state).days, 100);
  state.releases.push({ type: 'weapon', key: 'plan:12', planId: 12, day: 100 });
  assert.equal(freshness(state).days, 0, 'a published package of roster content does reset cadence');
});
