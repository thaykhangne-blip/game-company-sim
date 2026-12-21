import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFixture} from './helpers/game-fixture.mjs';
import {runtime} from '../src/state.js';
import {hud} from '../src/ui.js';
import {createUpdatePlan} from '../src/release-planning.js';
import {pendingDecision} from '../src/pending-decision.js';
import {premiereWindow,planWatchLivestream} from '../src/watch-model.js';

test('a required livestream displays an actionable global pause notification',t=>{
  const {state,fields}=gameFixture(t,3);
  const plan=createUpdatePlan(state,'Autumn reveal','major','minor',
    Math.floor(state.d/7)+9).plan;
  plan.livestream=true;
  assert.equal(pendingDecision(state)?.kind,'watch-livestream');
  runtime.speed=0;
  hud();
  const html=fields.get('#hint').innerHTML;
  assert.match(html,/data-time-pause-kind="watch-livestream"/);
  assert.match(html,/Time paused · Action required/);
  assert.match(html,/Schedule the developer livestream/);
  assert.match(html,/onclick="selectSocialTab\('watch'\);openWatchPlanner\('livestream'\)"/);
  const ready=planWatchLivestream(state,plan.id,{title:'Version reveal',
    day:premiereWindow(state,plan).release,highlights:[]});
  assert.equal(ready.ok,true);
  hud();
  assert.doesNotMatch(fields.get('#hint').innerHTML,/data-time-pause-kind="watch-livestream"/);
});

test('manual pause without a pending action does not create false warnings',t=>{
  const {fields}=gameFixture(t,3);
  runtime.speed=0;
  hud();
  assert.doesNotMatch(fields.get('#hint').innerHTML,/time-pause-notice/);
});

test('other release blockers display the reason and navigation control',t=>{
  const {state,fields}=gameFixture(t,3);
  createUpdatePlan(state,'Regular update','major','minor',Math.floor(state.d/7)+8);
  runtime.speed=0;
  hud();
  assert.match(fields.get('#hint').innerHTML,/time-pause-notice/);
  assert.match(fields.get('#hint').innerHTML,/Open Release Planner/);
});
