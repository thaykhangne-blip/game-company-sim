import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { LIVE_FEATURES } from '../src/config.js';
import { featureCards } from '../src/updates-ui.js';
import { commissionUpdate } from '../src/simulation.js';
import { createUpdatePlan } from '../src/release-planning.js';

const recurringIds = ['gear-sets','map-expansion','new-dungeon','new-boss',
  'enemy-expansion','endgame-rotation','exploration-quests','gear-upgrade'];

test('each renewable feature button sends its own feature ID to the commission handler', t => {
  const { state } = gameFixture(t,3);
  state.cash = 1000000;
  state.research.unlocked['feature-lab'] = true;
  state.research.unlocked['world-expansion'] = true;
  const created = createUpdatePlan(state,'The next season','major');
  assert.equal(created.ok,true,created.error);
  const html = featureCards();
  for (const id of recurringIds) {
    const row = html.match(new RegExp('<article data-live-feature="' + id + '"[\\s\\S]*?<\\/article>'))?.[0];
    assert.ok(row,'catalog contains ' + id);
    assert.match(row,new RegExp('onclick="commissionUpdate\\(\\x27feature\\x27,\\x27' + id + '\\x27\\)"'),
      id + ' button must pass its catalog ID');
    assert.doesNotMatch(row, /onclick="commissionUpdate\('feature'\)"/);
  }
  assert.match(html,/onclick="commissionUpdate\('patch'\)"/,
    'the recurring quality patch continues to use the patch pipeline');
  assert.match(html,/onclick="commissionUpdate\('chapter'\)"/,
    'the recurring story chapter continues to use the chapter pipeline');
});

test('map expansion and every new renewable feature start the correct production pipeline', t => {
  const { state } = gameFixture(t,3);
  state.cash = 1000000;
  state.research.unlocked['feature-lab'] = true;
  const created = createUpdatePlan(state,'World expansion','major');
  assert.equal(created.ok,true,created.error);
  for (const id of recurringIds) {
    const catalog = LIVE_FEATURES.find(feature => feature.id === id);
    const before = state.cash;
    assert.equal(commissionUpdate('feature',id),true,id + ': ' + state.ui?.updateError);
    const entry = state.updates.at(-1);
    assert.equal(entry.featureId,id);
    assert.equal(entry.commissionPlanId,created.plan.id,
      'recurring work belongs to the current version');
    assert.equal(entry.name,catalog.name);
    const job = state.jobs['u:'+entry.id];
    assert.ok(job && job.prog === 0 && job.need > 0);
    assert.deepEqual(job.stages.map(stage => stage.name),catalog.stages.map(stage => stage[0]));
    assert.ok(state.cash < before,'commission costs money');
    assert.equal(commissionUpdate('feature',id),false,'one commission per version');
    assert.match(state.ui.updateError,/already in development or released/);
  }
  assert.equal(state.updates.length,recurringIds.length);
  const map = state.updates.find(update => update.featureId === 'map-expansion');
  assert.ok(map && state.jobs['u:'+map.id],
    'Map expansion shows as active work instead of a predefined-feature error');
});
