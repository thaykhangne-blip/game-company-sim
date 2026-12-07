import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { ASP, RO } from '../src/config.js';
import { SPENDING_PROFILES, MAX_DAILY_PULLS, runPlayerEconomyDay, validatePlayerEconomyState } from '../src/player-economy.js';
import { refreshCandidates, recruitEmployee, migrateStaffState, trainEmployee, advanceStaffWeek,
  staffPayroll, staffSummary, validStaffState } from '../src/studio-staff.js';
import { stagedJob } from '../src/development.js';
import { stageCatalog, quoteDesign, approveDesign } from '../src/design.js';
import { marketPeriod, competitorCalendar, marketTrend, initialMarket,
  advanceMarket, validMarketState } from '../src/market-model.js';
import { YEAR_DAYS } from '../src/finance-model.js';

const near = (a, b, label) => assert.ok(Math.abs(a - b) < Math.max(.02, Math.abs(b) * 1e-8),
  label + ': ' + a + ' should equal ' + b);

function economyScenario(access, pullCost, satisfaction) {
  return {
    rs: 48121, d: 0, ph: 3, g: { n: 'Balance matrix', mon: 1 }, mau: 15000,
    sat: satisfaction, cash: 200000, gacha: { currency: 'Crystals', access, cost: pullCost,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true },
    items: [
      { id: 1, t: '5c', r: RO['5c'][1], n: 'Featured hero', done: 1, pw: 70 },
      { id: 2, t: '4c', r: RO['4c'][1], n: 'Support hero', done: 1, pw: 50 }
    ],
    bans: [{ id: 1, kind: 'limited', name: 'Featured', pool: [1], item: 1, s: 1, w: 12, rate: .8 }],
    jobs: {}, releasePlans: []
  };
}

test('18 monetization and satisfaction scenarios reconcile sales, pulls and budgets for two live weeks', () => {
  for (const access of ['Earned and purchased', 'Earned only', 'Tickets only']) {
    for (const pullCost of [80, 160, 320]) {
      for (const satisfaction of [35, 85]) {
        const state = economyScenario(access, pullCost, satisfaction);
        let total = 0;
        for (let day = 0; day < 14; day++) {
          state.d = day;
          const report = runPlayerEconomyDay(state);
          assert.equal(report.processed, true);
          assert.equal(report.day, day);
          near(report.byBanner.reduce((sum, row) => sum + row.revenue, 0), report.revenue, 'banner revenue');
          near(report.profiles.reduce((sum, row) => sum + row.revenue, 0), report.revenue, 'spender revenue');
          near(report.packSales.reduce((sum, row) => sum + row.revenue, 0), report.revenue, 'store pack revenue');
          assert.ok(report.samplePulls <= 64 * MAX_DAILY_PULLS);
          assert.equal(new Set(report.orders.map(order => order.id)).size, report.orders.length);
          if (access === 'Earned only') {
            assert.equal(report.revenue, 0);
            assert.equal(report.purchasedCurrency, 0);
            assert.equal(report.purchasedTickets, 0);
          }
          if (access === 'Tickets only') {
            assert.equal(report.earnedCurrency, 0);
            assert.equal(report.purchasedCurrency, 0);
          }
          total += report.revenue;
          const snapshot = JSON.stringify(state.playerEconomy);
          assert.equal(runPlayerEconomyDay(state).processed, false, 'no same-day double spending');
          assert.equal(JSON.stringify(state.playerEconomy), snapshot);
          assert.ok(validatePlayerEconomyState(state));
        }
        near(state.playerEconomy.totals.revenue, total, 'two-week purchase ledger');
        for (const wallet of state.playerEconomy.wallets) {
          const profile = SPENDING_PROFILES.find(profile => profile.id === wallet.profileId);
          assert.ok(wallet.budgetCents >= 0 && wallet.budgetCents <= profile.weeklyBudgetCap * 100);
          assert.ok(wallet.spentCents >= 0 && wallet.earned >= 0 && wallet.paid >= 0);
        }
      }
    }
  }
});

test('staffing, training, salaries and automatic raises remain stable across three studio years', () => {
  const state = { d: 0, ph: 1, cash: 350000, g: { n: 'Career studio' },
    st: { des: 0, art: 0, eng: 0, cm: 0 }, jobs: {}, q: { gameplay: 3 } };
  migrateStaffState(state);
  assert.equal(refreshCandidates(state).ok, true);
  const team = [['eng', 3], ['marketing', 2], ['advisor', 1]].map(([role, skill]) => {
    const profile = state.staff.candidates.find(candidate => candidate.role === role && candidate.skill === skill);
    const hired = recruitEmployee(state, profile.id);
    assert.equal(hired.ok, true);
    return hired.employee;
  });
  const baseline = staffPayroll(state);
  const engineer = team[0];
  assert.equal(trainEmployee(state, engineer.id).ok, true);
  state.d = 14;
  assert.equal(advanceStaffWeek(state).completed.length, 1);
  assert.equal(engineer.skill, 4);
  assert.equal(engineer.salary, 1400);
  const trainedPay = staffPayroll(state);
  assert.ok(trainedPay > baseline);
  let previous = trainedPay;
  for (const year of [1, 2, 3]) {
    state.d = year * YEAR_DAYS;
    const result = advanceStaffWeek(state);
    assert.equal(result.ok, true);
    assert.equal(result.raises.length, team.length);
    assert.ok(staffPayroll(state) > previous);
    for (const member of team) assert.equal(member.raiseCount, year);
    assert.equal(advanceStaffWeek(state).changed, false, 'annual payroll is not raised twice');
    assert.equal(validStaffState(state), true);
    previous = staffPayroll(state);
  }
  assert.equal(staffSummary(state).headcount, 3);
});

test('all four design priorities offer actual distinct work, satisfaction and sales tradeoffs', t => {
  const { state } = gameFixture(t, 1);
  const choices = ['balanced', 'player-care', 'collector-focus', 'fast-delivery'];
  const previews = {};
  for (const priority of choices) {
    const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 30, 'Gameplay');
    const option = stageCatalog('a:gameplay', job, 0).options.find(option => option.cost === 0);
    const quote = quoteDesign(state, 'a:gameplay', 0, option.id, priority);
    assert.ok(quote);
    previews[priority] = quote;
    const beforeCash = state.cash;
    const applied = approveDesign(state, 'a:gameplay', 0, option.id, priority);
    assert.equal(applied.ok, true);
    near(state.cash, beforeCash - quote.cost, priority + ' design fee');
    near(job.need, job.stages.reduce((sum, stage) => sum + stage.need, 0),
      priority + ' workload continuity');
    assert.equal(job.stages[0].design.priorityId, priority);
    const approved = structuredClone(state.jobs['a:gameplay']);
    assert.equal(approveDesign(state, 'a:gameplay', 0, option.id, priority).ok, false);
    assert.deepEqual(state.jobs['a:gameplay'], approved, priority + ' cannot charge twice');
    delete state.jobs['a:gameplay'];
  }
  assert.ok(previews['player-care'].satisfaction > previews.balanced.satisfaction);
  assert.ok(previews['collector-focus'].sales > previews.balanced.sales);
  assert.ok(previews['fast-delivery'].need < previews.balanced.need);
});

test('rival calendar day/month/year queries agree on event identity and status across five years', () => {
  for (const day of [0, 27, 28, 335, 336, 337, 672, 1000, 5 * YEAR_DAYS]) {
    const year = marketPeriod('year', day), month = marketPeriod('month', day), today = marketPeriod('day', day);
    assert.ok(year.from <= month.from && month.to <= year.to);
    assert.ok(month.from <= today.from && today.to <= month.to);
    const yearly = competitorCalendar(year.from, year.to, day);
    const monthly = competitorCalendar(month.from, month.to, day);
    const daily = competitorCalendar(today.from, today.to, day);
    const yearlyMap = new Map(yearly.map(item => [item.id, item]));
    assert.equal(yearlyMap.size, yearly.length, 'competitor event IDs are unique');
    assert.ok(monthly.every(item => yearlyMap.has(item.id)));
    assert.ok(daily.every(item => yearlyMap.has(item.id) && item.status === 'today'));
    assert.ok(yearly.every(item => item.day < day ? item.status === 'past' :
      item.day === day ? item.status === 'today' : item.status === 'upcoming'));
    assert.deepEqual(competitorCalendar(month.from, month.to, day), monthly,
      'calendar generation does not use gameplay randomness');
    assert.ok(marketTrend(day).content);
  }
  const state = { d: 5 * YEAR_DAYS, rs: 1234, market: initialMarket() };
  advanceMarket(state);
  assert.equal(validMarketState(state), true);
  assert.equal(state.rs, 1234);
  const snapshot = structuredClone(state.market);
  advanceMarket(state);
  assert.deepEqual(state.market, snapshot, 'historical simulated revenue never processes twice');
});
