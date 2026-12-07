import test from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/config.js';
import { runtime } from '../src/state.js';
import { setSpeed } from '../src/simulation.js';
import { gameFixture } from './helpers/game-fixture.mjs';

test('1x and 3x simulation speeds use slower, exactly proportional clock intervals', t => {
  const { fields } = gameFixture(t, 3);
  assert.deepEqual(C.tick, [0, 1500, 500]);
  assert.equal(C.tick[1] / C.tick[2], 3, '3x advances exactly three times as fast as 1x');

  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const scheduled = [];
  const cleared = [];
  let lastId = 0;

  globalThis.setInterval = (callback, milliseconds) => {
    const timer = { id: ++lastId };
    scheduled.push({ callback, milliseconds, timer });
    return timer;
  };
  globalThis.clearInterval = timer => { if (timer != null) cleared.push(timer); };

  try {
    assert.equal(setSpeed(1), true);
    assert.equal(runtime.speed, 1);
    assert.equal(scheduled[0].milliseconds, 1500);
    assert.equal(runtime.timer, scheduled[0].timer);
    assert.match(fields.get('#top').innerHTML, /onclick="setSpeed\(1\)"/);
    assert.match(fields.get('#top').innerHTML, /onclick="setSpeed\(2\)"/);

    assert.equal(setSpeed(2), true);
    assert.equal(runtime.speed, 2);
    assert.equal(scheduled[1].milliseconds, 500);
    assert.equal(runtime.timer, scheduled[1].timer);
    assert.ok(cleared.includes(scheduled[0].timer), 'switching speeds clears the old clock');

    assert.equal(setSpeed(0), true);
    assert.equal(runtime.speed, 0);
    assert.equal(runtime.timer, null);
    assert.ok(cleared.includes(scheduled[1].timer), 'pause stops the game clock');
    assert.equal(scheduled.length, 2, 'pause must not create another timer');
  } finally {
    runtime.timer = null;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});
