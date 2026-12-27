import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { planCost } from '../src/development.js';
import { improvementQuote } from './legacy-improvement.mjs';
import { quoteDesign } from '../src/design.js';
import { quoteRosterCommissionPlan, defaultRosterCommissionPlan } from '../src/roster-commission-plan.js';
import { researchProductionQuote, validResearchProductionSnapshot } from '../src/research-progression.js';
import { developmentCost, developmentCostMultiplier, developmentYear } from '../src/development-costs.js';
import { UPDATE_TYPES } from '../src/config.js';

test('development costs start higher and compound annually on 336-day years', () => {
  assert.equal(developmentYear({ d: 0 }), 1);
  assert.equal(developmentYear({ d: 335 }), 1);
  assert.equal(developmentYear({ d: 336 }), 2);
  assert.equal(developmentYear({ d: 672 }), 3);
  assert.equal(developmentCost({ d: 0 }, 10000), 15000);
  assert.equal(developmentCost({ d: 335 }, 10000), 15000);
  assert.equal(developmentCost({ d: 336 }, 10000), 17250);
  assert.equal(developmentCost({ d: 672 }, 10000), 19837);
  assert.equal(developmentCost({ d: 672 }, 0), 0);
  assert.ok(Number.isNaN(developmentCost({ d: 672 }, -1)));
  assert.ok(developmentCostMultiplier({ d: 9000 }) > developmentCostMultiplier({ d: 0 }));
  assert.equal(developmentCost({ d: 50000 }, 10000), developmentCost({ d: 7000 }, 10000),
    'far-future cost growth is capped');
});

test('initial game investment quotes rise with each in-game year', t => {
  const { state } = gameFixture(t, 0);
  state.inv = { gameplay: 2, story: 2, art: 2, audio: 2, tech: 2, comm: 2 };
  state.d = 0;
  const first = planCost();
  assert.equal(first, 360000);
  state.d = 336;
  assert.equal(planCost(), 414000);
  assert.equal(runtime.S, state);
});

test('preplanned character and weapon stage costs are fixed at the commissioning year', () => {
  const hero = { id: 1, t: '5c', n: 'Aurora', role: 'Damage', need: 16 };
  const choices = defaultRosterCommissionPlan('character');
  const custom = structuredClone(choices);
  const sample = quoteRosterCommissionPlan(hero, custom, { d: 0 });
  const after = quoteRosterCommissionPlan(hero, custom, { d: 336 * 4 });
  assert.ok(sample && after);
  assert.ok(after.extraCost >= sample.extraCost);
  assert.equal(sample.job.stages.length, 8);
  assert.ok(sample.job.stages.every(stage => stage.approved && stage.cost >= 0));
  const expensive = choices.map(choice => ({ ...choice, priorityId: 'quality-focus' }));
  const yr1 = quoteRosterCommissionPlan(hero, expensive, { d: 0 });
  const yr2 = quoteRosterCommissionPlan(hero, expensive, { d: 336 });
  assert.ok(yr1.extraCost > 0);
  assert.ok(yr2.extraCost > yr1.extraCost);
  assert.equal(yr1.job.stages[0].cost, yr1.summary[0].price);
  assert.equal(yr2.job.stages[0].cost, yr2.summary[0].price);
});

test('inflated research quotes preserve locked historical cost after calendar advances', t => {
  const { state } = gameFixture(t, 3);
  state.d = 672;
  const quote = researchProductionQuote(state, 'event',
    developmentCost(state, UPDATE_TYPES.event.cost), UPDATE_TYPES.event.need);
  assert.ok(quote.cost > UPDATE_TYPES.event.cost);
  assert.equal(validResearchProductionSnapshot(quote), true);
  state.d = 336 * 9;
  assert.equal(validResearchProductionSnapshot(quote), true);
  assert.equal(quote.cost, quote.baseCost * quote.costMultiplier);
});

test('live improvements use increasing development prices with annual growth', t => {
  const { state } = gameFixture(t, 3);
  state.q.gameplay = 3;
  state.d = 0;
  const early = improvementQuote(state, 'gameplay');
  state.d = 336;
  const later = improvementQuote(state, 'gameplay');
  assert.ok(early && later);
  assert.ok(later.cost > early.cost);
  assert.equal(later.need, early.need);
});
