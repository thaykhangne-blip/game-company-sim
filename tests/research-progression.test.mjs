import test from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH, migrateResearchState, canDevelopLive } from '../src/research.js';
import { RELEASE_REWARDS } from '../src/releases.js';
import { RESEARCH_BRANCHES, ADVANCED_FEATURES, researchProductionModifiers,
  requiredFeatureResearch, researchBranch, researchUnlockBudget } from '../src/research-progression.js';

const catalog=RESEARCH;
const stateOf = (ids = [], points = 0, ph = 3) => ({ ph, research: {
  points, earned: points, unlocked: Object.fromEntries(ids.map(id => [id, true])) } });
const allIds = () => catalog.map(topic => topic.id);
const firstGenerationEffects = ['production-tooling', 'roster-tooling', 'event-operations', 'qa-automation'];

function freezeDeep(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freezeDeep); }
  return value;
}

test('only tier studies are purchasable and none depend on Studio research',()=>{
  const covered=RESEARCH_BRANCHES.flatMap(b=>b.topics);
  assert.deepEqual(covered.sort(),allIds().sort());
  for(const study of RESEARCH){
    const previous=RESEARCH.filter(t=>t.track===study.track && t.tier===study.tier-1);
    assert.ok(study.track && [1,2,3].includes(study.tier));
    assert.deepEqual(study.requires,previous.map(t=>t.id));
    assert.equal(researchBranch(study.id).id,study.branch);
  }
  assert.equal(new Set(ADVANCED_FEATURES.map(f=>f.id)).size,10);
  for(const feature of ADVANCED_FEATURES){
    assert.equal(requiredFeatureResearch(feature.id),null);
    assert.equal(feature.stages.reduce((n,stage)=>n+stage[2],0),100);
  }
});

test('production benefits are bounded, scoped and compositional without modifying saved jobs', () => {
  const state = stateOf(firstGenerationEffects, 12);
  state.jobs = { 'r:1': { need: 40, prog: 20 }, 'releaseqa:1': { need: 12, prog: 4 } };
  state.cash = 12000;
  const before = JSON.stringify(state);
  for (const kind of ['character', 'weapon', 'roster']) {
    const effects = researchProductionModifiers(state, kind);
    assert.equal(effects.workMultiplier, .874);
    assert.equal(effects.costMultiplier, 1);
    assert.deepEqual(effects.sources, ['production-tooling', 'roster-tooling']);
  }
  for (const kind of ['patch', 'feature', 'chapter', 'improvement']) {
    assert.equal(researchProductionModifiers(state, kind).workMultiplier, .95);
    assert.equal(researchProductionModifiers(state, kind).costMultiplier, 1);
  }
  const event = researchProductionModifiers(state, 'event');
  assert.equal(event.workMultiplier, .95); assert.equal(event.costMultiplier, .9);
  const qa = researchProductionModifiers(state, 'release-qa');
  assert.equal(qa.workMultiplier, .9); assert.equal(qa.costMultiplier, 1);
  assert.deepEqual(qa.sources, ['qa-automation'], 'generic production tooling does not stack onto release QA');
  assert.equal(JSON.stringify(state), before, 'commissioning integration captures benefits; reads never resize current jobs');
});

test('unresearched, invalid and prelaunch kinds remain neutral and queries work on frozen state', () => {
  const neutral = { workMultiplier: 1, costMultiplier: 1, sources: [], descriptions: [] };
  assert.deepEqual(researchProductionModifiers(stateOf(), 'event'), neutral);
  assert.deepEqual(researchProductionModifiers(stateOf(allIds(), 0, 2), 'character'), neutral);
  for (const kind of ['qa', 'roster:1', 'unknown', null, new String('character'), {}]) {
    assert.deepEqual(researchProductionModifiers(stateOf(allIds()), kind), neutral);
  }
  for (const state of [null, {}, { ph: 3, research: { unlocked: [] } },
    { ph: 3, research: { unlocked: { 'production-tooling': 1, 'event-operations': 'true' } } }]) {
    assert.deepEqual(researchProductionModifiers(state, 'event'), neutral);
  }
  const state = freezeDeep(stateOf([...firstGenerationEffects,'endless-content'], 100));
  assert.equal(researchProductionModifiers(state, 'event').costMultiplier, .9);
  assert.equal(researchUnlockBudget(state, 'endless-content', catalog).totalCost, 0);
});

test('each benefit applies only to its own scope and returned descriptions match the catalog', () => {
  const single = [
    ['production-tooling', 'patch', .95, 1], ['roster-tooling', 'character', .92, 1],
    ['event-operations', 'event', 1, .9], ['qa-automation', 'release-qa', .9, 1]
  ];
  for (const [id, kind, work, cost] of single) {
    const effects = researchProductionModifiers(stateOf([id]), kind);
    assert.equal(effects.workMultiplier, work); assert.equal(effects.costMultiplier, cost);
    assert.ok(effects.descriptions[0].length>0);
    assert.deepEqual(effects.sources, [id]);
  }
  assert.equal(researchProductionModifiers(stateOf(['roster-tooling']), 'patch').workMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['event-operations']), 'chapter').costMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['qa-automation']), 'feature').workMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['production-tooling']), 'release-qa').workMultiplier, 1);
});

test('budget counts each earlier feature once, skips owned studies and respects reservations',()=>{
  const s=stateOf(['learn-qhd'],200);
  const before=JSON.stringify(s);
  const quote=researchUnlockBudget(s,'learn-uhd',catalog);
  assert.ok(quote.ok && quote.affordable);
  assert.deepEqual(quote.path,['learn-fps90','learn-hdr','learn-fsr','learn-uhd']);
  assert.deepEqual(quote.pathCosts.map(t=>t.cost),[11,16,21,32]);
  assert.equal(quote.totalCost,80);
  assert.equal(quote.prerequisiteCost,48);
  assert.equal(JSON.stringify(s),before);
  assert.equal(researchUnlockBudget(s,'learn-qhd',catalog).totalCost,0);
});

test('budget rejects invalid or cyclic catalogs without throwing, spending or changing unlocks', () => {
  const state = stateOf([], 100), before = JSON.stringify(state);
  const invalid = [null, [], [...catalog, catalog[0]], [{ id: 'a', cost: NaN, requires: [] }],
    [{ id: 'a', cost: 1, requires: ['missing'] }],
    [{ id: 'a', cost: 1, requires: ['b'] }, { id: 'b', cost: 1, requires: ['a'] }],
    [{ id: 'a', cost: 1, requires: {} }], [null]];
  for (const topics of invalid) assert.equal(researchUnlockBudget(state, 'a', topics).ok, false);
  assert.equal(researchUnlockBudget(state, {}, catalog).ok, false);
  assert.equal(researchUnlockBudget(state, 'unknown', catalog).ok, false);
  assert.equal(JSON.stringify(state), before);
});

test('sustained paths use existing release income and never gate free research access to patches', () => {
  const state = stateOf([], RELEASE_REWARDS.launch);
  assert.equal(researchUnlockBudget(state,'learn-rt',catalog).affordable,false);
  for (const feature of catalog.filter(t=>t.tier===3)) {
    const budget = researchUnlockBudget(state, feature.id, catalog);
    assert.ok(budget.shortfall > 0, 'advanced content spans more than the initial launch allowance');
    const patches = Math.ceil(budget.shortfall / RELEASE_REWARDS.patch);
    const funded = stateOf([], state.research.points + patches * RELEASE_REWARDS.patch);
    assert.equal(researchUnlockBudget(funded,feature.id,catalog).affordable,true);
    assert.equal(canDevelopLive(state, 'patch'), true);
    assert.equal(canDevelopLive(state, 'improvement'), false);
  }
  assert.equal(researchUnlockBudget(stateOf([],999,2),'learn-hdr',catalog).affordable,false);
});

test('research migration preserves old balances and unlocks without granting new topics or replaying effects', () => {
  const state = stateOf(['events', 'feature-lab'], 26);
  state.research.earned = 100;
  state.research.legacyStarterGranted = true;
  const before = JSON.stringify(state);
  migrateResearchState(state);
  assert.deepEqual(state.research,{...JSON.parse(before).research,upgradesCompleted:0});
  const migrated=JSON.stringify(state);
  migrateResearchState(state);
  assert.equal(JSON.stringify(state),migrated);
  assert.equal(researchProductionModifiers(state, 'event').workMultiplier, 1);
  assert.equal(researchProductionModifiers(state, 'event').costMultiplier, 1);
  assert.ok(RESEARCH.every(topic => state.research.unlocked[topic.id] !== true));
  state.research.unlocked['production-tooling'] = true;
  state.research.upgradesCompleted++;
  const restored = JSON.parse(JSON.stringify(state)); migrateResearchState(restored);
  assert.equal(researchProductionModifiers(restored, 'event').workMultiplier, .95);
  assert.equal(restored.research.points, 26); assert.equal(restored.research.earned, 100);
});
