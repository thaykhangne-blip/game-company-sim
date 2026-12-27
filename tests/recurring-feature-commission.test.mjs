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
  Object.assign(state.research.unlocked,{'feature-lab':true,'endgame-operations':true,events:true});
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
  Object.assign(state.research.unlocked,{'feature-lab':true,'endgame-operations':true,events:true});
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

test('new live systems require their own research, including recurring End-game work',async t=>{
  const {unlockResearch,canDevelopLive}=await import('../src/research.js');
  const {liveScreen}=await import('../src/live-ui.js');
  const {state}=gameFixture(t);
  state.research={points:40,earned:40,unlocked:{}};
  const created=createUpdatePlan(state,'System studies','major');
  assert.ok(created.ok);
  assert.ok(!unlockResearch(state,'signature-weapons').ok);
  assert.ok(!unlockResearch(state,'cosmetic-design').ok);
  assert.ok(!unlockResearch(state,'endgame-operations').ok);
  assert.ok(unlockResearch(state,'roster-expansion').ok);
  assert.ok(canDevelopLive(state,'weapon'));
  assert.ok(!canDevelopLive(state,'signature'));
  assert.ok(unlockResearch(state,'signature-weapons').ok);
  assert.ok(unlockResearch(state,'events').ok);
  assert.equal(state.research.points,10);
  state.research.points=state.research.earned=600;
  assert.ok(unlockResearch(state,'feature-lab').ok);
  const cash=state.cash;
  state.ui.liveTab='cosmetics';
  assert.match(liveScreen(),/openReleaseResearch\('cosmetic-design'\)/);
  assert.ok(!commissionUpdate('cosmetic','profile-card'));
  assert.ok(!commissionUpdate('feature','endgame-rotation'));
  assert.equal(state.cash,cash);
  assert.equal(state.updates?.length||0,0);
  assert.ok(unlockResearch(state,'cosmetic-design').ok);
  assert.ok(commissionUpdate('cosmetic','profile-card'));
  assert.ok(!commissionUpdate('feature','endgame-rotation'));
  assert.ok(unlockResearch(state,'endgame-operations').ok);
  assert.ok(commissionUpdate('feature','endgame-rotation'));
});
