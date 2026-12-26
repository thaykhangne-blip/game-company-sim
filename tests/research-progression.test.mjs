import test from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH, migrateResearchState, canDevelopLive } from '../src/research.js';
import { RELEASE_REWARDS } from '../src/releases.js';
import { RESEARCH_BRANCHES, ADVANCED_RESEARCH, ADVANCED_FEATURES, researchProductionModifiers,
  requiredFeatureResearch, researchBranch, researchUnlockBudget } from '../src/research-progression.js';

const advancedIds = new Set(ADVANCED_RESEARCH.map(topic => topic.id));
const catalog = [...RESEARCH.filter(topic => !advancedIds.has(topic.id)), ...ADVANCED_RESEARCH];
const stateOf = (ids = [], points = 0, ph = 3) => ({ ph, research: {
  points, earned: points, unlocked: Object.fromEntries(ids.map(id => [id, true])) } });
const allIds = () => catalog.map(topic => topic.id);
const firstGenerationEffects = ['production-tooling', 'roster-tooling', 'event-operations', 'qa-automation'];

function freezeDeep(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freezeDeep); }
  return value;
}

test('22 advanced technologies form prerequisite branches with ten distinct feature pipelines', () => {
  assert.equal(ADVANCED_RESEARCH.length, 22);
  assert.equal(ADVANCED_FEATURES.length, 10);
  assert.equal(RESEARCH_BRANCHES.length, 14);
  for (const id of ['graphics','sound','languages']) {
    const topics=RESEARCH_BRANCHES.find(branch=>branch.id===id).topics.map(key=>RESEARCH.find(t=>t.id===key));
    for(const tier of [1,2,3])assert.ok(topics.filter(topic=>topic.tier===tier).length>=3);
  }
  assert.equal(new Set(allIds()).size, catalog.length);
  for (const topic of catalog) {
    const branch = researchBranch(topic.id);
    assert.ok(branch, topic.id + ' has a displayed branch');
    if (advancedIds.has(topic.id)) {
      assert.equal(topic.branch, branch.id);
      assert.ok(topic.cost >= 35 && topic.cost <= 100);
      assert.ok(topic.effectDescription.length > 20);
    }
    const budget = researchUnlockBudget(stateOf(), topic.id, catalog);
    assert.equal(budget.ok, true, budget.reason);
    assert.equal(budget.path.at(-1), topic.id);
    for (const id of budget.path) {
      const entry = catalog.find(topic => topic.id === id);
      for (const required of entry.requires) assert.ok(budget.path.indexOf(required) < budget.path.indexOf(id));
    }
  }
  for (const feature of ADVANCED_FEATURES) {
    const topic = ADVANCED_RESEARCH.find(topic => topic.featureId === feature.id);
    assert.ok(topic);
    assert.equal(requiredFeatureResearch(feature.id), topic.id);
    assert.deepEqual(feature.requires, ['feature-lab', topic.id]);
    assert.equal(feature.stages.length, 4);
    assert.equal(feature.stages.reduce((sum, [, , weight]) => sum + weight, 0), 100);
    assert.ok(feature.stages.every(([name, role, weight]) => name && ['des', 'art', 'eng', 'cm'].includes(role) && weight > 0));
  }
  assert.equal(requiredFeatureResearch('team-loadouts'), null, 'original feature access stays with feature-lab');
  assert.equal(requiredFeatureResearch('unknown'), null);
  assert.equal(researchBranch('unknown'), null);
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
    assert.deepEqual(effects.descriptions, [ADVANCED_RESEARCH.find(topic => topic.id === id).effectDescription]);
    assert.deepEqual(effects.sources, [id]);
  }
  assert.equal(researchProductionModifiers(stateOf(['roster-tooling']), 'patch').workMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['event-operations']), 'chapter').costMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['qa-automation']), 'feature').workMultiplier, 1);
  assert.equal(researchProductionModifiers(stateOf(['production-tooling']), 'release-qa').workMultiplier, 1);
});

test('budget includes unique remaining prerequisites in purchase order and counts existing unlocks once', () => {
  const state = stateOf([], 40);
  const budget = researchUnlockBudget(state, 'character-bonds', catalog);
  assert.deepEqual(budget.path, ['roster-expansion', 'production-tooling', 'roster-tooling', 'events', 'feature-lab', 'character-bonds']);
  assert.deepEqual(budget.pathCosts.map(row=>row.cost), [5,40,55,20,55,75]);
  assert.equal(budget.totalCost, 250);
  assert.equal(budget.prerequisiteCost, 175);
  assert.equal(budget.shortfall, 210);
  assert.equal(budget.affordable, false);
  const existing = stateOf(['roster-expansion', 'production-tooling', 'events', 'feature-lab'], 140);
  const remaining = researchUnlockBudget(existing, 'character-bonds', catalog);
  assert.deepEqual(remaining.path, ['roster-tooling', 'character-bonds']);
  assert.deepEqual(remaining.pathCosts.map(row=>row.cost), [65,75]);
  assert.equal(remaining.totalCost, 140);
  assert.equal(remaining.shortfall, 0);
  assert.equal(remaining.affordable, true);
  assert.deepEqual(remaining.missing, ['roster-tooling']);
  const done = researchUnlockBudget(stateOf(['character-bonds']), 'character-bonds', catalog);
  assert.equal(done.unlocked, true); assert.deepEqual(done.path, []);
  assert.equal(done.totalCost, 0); assert.equal(done.affordable, false);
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

test('sustained paths use existing release income and never gate free research access to patches or improvements', () => {
  const state = stateOf([], RELEASE_REWARDS.launch);
  assert.equal(researchUnlockBudget(state, 'production-tooling', catalog).affordable, true);
  for (const feature of ADVANCED_FEATURES) {
    const budget = researchUnlockBudget(state, feature.research, catalog);
    assert.ok(budget.shortfall > 0, 'advanced content spans more than the initial launch allowance');
    const patches = Math.ceil(budget.shortfall / RELEASE_REWARDS.patch);
    const funded = stateOf([], state.research.points + patches * RELEASE_REWARDS.patch);
    assert.equal(researchUnlockBudget(funded, feature.research, catalog).affordable, true);
    assert.equal(canDevelopLive(state, 'patch'), true);
    assert.equal(canDevelopLive(state, 'improvement'), true);
  }
  assert.equal(researchUnlockBudget(stateOf([], 999, 2), 'production-tooling', catalog).affordable, false);
});

test('research migration preserves old balances and unlocks without granting new topics or replaying effects', () => {
  const state = stateOf(['events', 'feature-lab'], 26);
  state.research.earned = 100;
  state.research.legacyStarterGranted = true;
  const before = JSON.stringify(state);
  migrateResearchState(state);
  assert.deepEqual(state.research,{...JSON.parse(before).research,upgradesCompleted:2});
  const migrated=JSON.stringify(state);
  migrateResearchState(state);
  assert.equal(JSON.stringify(state),migrated);
  assert.equal(researchProductionModifiers(state, 'event').workMultiplier, 1);
  assert.equal(researchProductionModifiers(state, 'event').costMultiplier, 1);
  assert.ok(ADVANCED_RESEARCH.every(topic => state.research.unlocked[topic.id] !== true));
  state.research.unlocked['production-tooling'] = true;
  state.research.upgradesCompleted++;
  const restored = JSON.parse(JSON.stringify(state)); migrateResearchState(restored);
  assert.equal(researchProductionModifiers(restored, 'event').workMultiplier, .95);
  assert.equal(restored.research.points, 26); assert.equal(restored.research.earned, 100);
});
