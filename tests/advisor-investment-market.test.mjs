import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { INV, ASP } from '../src/config.js';
import { marketTrend } from '../src/market-model.js';
import { developmentCost } from '../src/development-costs.js';
import { migrateStaffState, hireBaselineEmployee } from '../src/studio-staff.js';
import { advisorStatus, recommendInvestment } from '../src/advisor-engine.js';
import { marketInvestmentSignal, investmentBudget, assessInvestment } from '../src/advisor-investment.js';
import { planCost } from '../src/development.js';
import { load } from '../src/storage.js';

function staffed(t) {
  const fixture = gameFixture(t, 0);
  const { state } = fixture;
  state.d = 0;
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(state);
  assert.equal(hireBaselineEmployee(state, 'advisor').ok, true);
  const staff = state.staff.employees.find(employee => employee.role === 'advisor');
  staff.skill = 5;
  return { ...fixture, advisor: staff };
}

test('experienced advisors use consumer demand and rival overlap instead of a fixed Medium cap', t => {
  const { state } = staffed(t);
  state.cash = 10_000_000;
  const before = structuredClone(state);
  const result = Object.fromEntries(ASP.map(([key]) => [key, recommendInvestment(state, key)]));
  assert.equal(advisorStatus(state).skill, 5);
  assert.ok(Object.values(result).some(choice => choice.index === 3),
    'high-skill advisors recommend High when market demand justifies it');
  assert.ok(new Set(Object.values(result).map(choice => choice.index)).size >= 2,
    'the six aspects should not all receive the same fixed investment tier');
  assert.equal(result.tech.index, 3,
    'reliability-heavy consumer demand favors technology investment at launch');
  assert.equal(result.tech.cost, developmentCost(state, INV[3][1]),
    'displayed advice uses the live year-adjusted production cost');
  assert.match(result.tech.reason, /Market:/);
  assert.match(result.tech.reason, /competitors/);
  assert.match(result.tech.reason, /Year 1 estimated cost/);
  assert.equal(result.tech.market.content, marketTrend(state.d).content);
  assert.deepEqual(state, before, 'asking for advice never spends money or changes saved choices');
});

test('changing simulated consumer preferences changes the investment decision', t => {
  const { state } = staffed(t);
  state.cash = 10_000_000;
  state.d = 0; // Market prefers patches
  const storyBefore = recommendInvestment(state, 'story');
  const techBefore = recommendInvestment(state, 'tech');
  state.d = 56; // Market prefers story chapters
  assert.equal(marketTrend(state.d).content, 'chapter');
  const storyAfter = recommendInvestment(state, 'story');
  assert.ok(storyAfter.priority > storyBefore.priority);
  assert.ok(storyAfter.index > storyBefore.index);
  assert.ok(techBefore.priority > storyBefore.priority);
  assert.notEqual(storyAfter.reason, storyBefore.reason);
  const signal = marketInvestmentSignal(state, 'story');
  assert.ok(signal.competitors > 0 && signal.directCompetitors >= 0);
});

test('annual inflation and staff reserves prevent unaffordable high-tier suggestions', t => {
  const { state } = staffed(t);
  state.cash = 420_000;
  state.d = 0;
  const early = recommendInvestment(state, 'tech');
  const earlyBudget = investmentBudget(state, 'tech');
  assert.equal(early.index, 3, 'Year 1 can safely afford the market-preferred tier');
  assert.equal(early.affordable, true);
  assert.equal(early.cost, 120000);
  assert.ok(early.planCost + early.reserve <= state.cash);
  assert.ok(earlyBudget.payroll > 0);
  state.d = 336 * 4;
  const later = recommendInvestment(state, 'tech');
  assert.ok(later.index < early.index, 'rising costs lower the safe tier for unchanged cash');
  assert.ok(later.cost === developmentCost(state, INV[later.index][1]));
  assert.ok(later.planCost > 0);
  assert.equal(recommendInvestment(state, 'nonexistent'), null);
});

test('advisor investment quote matches the full production charge and legacy saves', t => {
  const { state } = staffed(t);
  state.d = 336;
  state.cash = 10_000_000;
  for (const [aspect] of ASP) {
    const rec = recommendInvestment(state, aspect);
    assert.equal(rec.affordable, true);
    state.inv[aspect] = rec.index;
  }
  const price = developmentCost(state, ASP.reduce((sum, [aspect]) =>
    sum + INV[state.inv[aspect]][1], 0));
  assert.equal(planCost(), price);
  const advice = recommendInvestment(state, 'story');
  const proposedBase = ASP.reduce((sum, [aspect]) =>
    sum + INV[aspect === 'story' ? advice.index : state.inv[aspect]][1], 0);
  assert.equal(advice.planCost, developmentCost(state, proposedBase));
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true);
  assert.equal(runtime.S.inv.tech, state.inv.tech);
  assert.equal(runtime.S.cash, 10_000_000);
});

test('advisor skill affects estimation error, not a hard-coded Low/Medium tier', t => {
  const { state } = staffed(t);
  state.d = 0; state.cash = 10_000_000;
  const wise = assessInvestment(state, 'tech', 5, 0);
  const junior = assessInvestment(state, 'tech', 1, 0);
  assert.equal(wise.index, 3);
  assert.equal(junior.index, 3, 'junior can also see an obviously strong market signal');
  assert.ok(assessInvestment(state, 'story', 3, 11).priority ===
    marketInvestmentSignal(state, 'story').priority);
  assert.equal(assessInvestment(state, 'story', 0), null);
});
