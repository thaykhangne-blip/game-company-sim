import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { marketingFatigue, marketingExpectationRisk, quoteMarketingActivity,
  marketingActivitiesStatus, MARKETING_ACTIVITIES, validMarketingActivities } from '../src/marketing-activities.js';
import { initialFinance, recordFinance, validFinanceState } from '../src/finance-model.js';
import { operatingPulse } from '../src/operating-pulse.js';
import { liveOverview } from '../src/live-ui.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';
import { live } from '../src/simulation.js';
import { liveSocialAcquisition } from '../src/social-publicity.js';
import { marketingActivityScreen } from '../src/marketing-activity-ui.js';

test('fresh marketing remains effective but campaign repetition reduces future hype', t => {
  const { state } = gameFixture(t, 3);
  state.d = 280;
  const fresh = quoteMarketingActivity(state, 'press-preview');
  assert.ok(fresh.ok);
  const types = ['dev-diary', 'fan-art-contest', 'paid-ads', 'gameplay-teaser'];
  state.marketingActivities.history = Array.from({length:10}, (_,i) => {
    const type = MARKETING_ACTIVITIES.find(row => row.id === types[i % types.length]);
    const day = 195 + i * 8;
    return {id:i+1,type:type.id,day,endDay:day+type.days,phase:3,cost:type.cost,gain:10};
  }).reverse();
  state.marketingActivities.nextId = 10;
  assert.equal(validMarketingActivities(state), true);
  const repeated = quoteMarketingActivity(state, 'press-preview');
  assert.equal(repeated.ok, true);
  assert.ok(marketingFatigue(state) > .15);
  assert.ok(marketingFatigue(state) <= .42);
  assert.ok(repeated.gain < fresh.gain, 'repeated ads provide less extra hype');
  assert.equal(marketingActivitiesStatus(state).fatigue, marketingFatigue(state));
  assert.match(marketingActivityScreen(state), /Repeated ads have less impact/);
  state.d += 90;
  assert.equal(marketingFatigue(state), 0, 'campaign fatigue expires naturally');
  assert.equal(quoteMarketingActivity(state, 'press-preview').gain, fresh.gain);
});

test('hype expectation risk exists only for unhappy, overpromoted live games', t => {
  const { state } = gameFixture(t, 3);
  state.sat = 38; state.socialPublicity.hype = 90;
  const risk = marketingExpectationRisk(state);
  assert.match(marketingActivityScreen(state), /Players expect more from your game/);
  assert.ok(risk.risk > 0);
  assert.ok(risk.churnMultiplier > 1 && risk.churnMultiplier <= 1.18);
  assert.ok(risk.paidDemandMultiplier < 1 && risk.paidDemandMultiplier >= .83);
  assert.ok(risk.satisfactionPenalty > 0 && risk.satisfactionPenalty <= 3);
  state.sat = 82;
  assert.equal(marketingExpectationRisk(state).risk, 0,
    'good player experiences are not punished for successful marketing');
  state.sat = 38; state.socialPublicity.hype = 0;
  assert.equal(marketingExpectationRisk(state).risk, 0,
    'no hype is not subject to unmet-marketing expectations');
  state.ph = 2; state.socialPublicity.hype = 90;
  assert.equal(marketingExpectationRisk(state).risk, 0,
    'there is no live-player trust penalty before launch');
});

test('Studio check-in only reports observed money and never invents past finance data', t => {
  const { state } = gameFixture(t, 3);
  const initial = structuredClone(state);
  assert.equal(operatingPulse(state).money, null);
  assert.match(liveOverview(state), /Studio check-in/);
  assert.match(liveOverview(state), /Gathering data/);
  assert.deepEqual(state,initial,'merely reading the overview must not change the game');
  state.d = 95;
  state.finance = initialFinance(state, 200000);
  state.cash = 200000;
  for(let day = 96; day <= 123; day++){
    state.d=day;
    state.cash += 200;
    recordFinance(state,200,'revenue','Base game sales','Daily shop receipts');
    state.cash -= 500;
    recordFinance(state,-500,'expense','Live marketing','Marketing expense');
  }
  assert.equal(validFinanceState(state),true);
  const before = JSON.stringify(state);
  const pulse = operatingPulse(state);
  assert.equal(pulse.days,28);
  assert.equal(pulse.money.revenue,5600);
  assert.equal(pulse.money.expense,14000);
  assert.equal(pulse.money.profit,-8400);
  assert.ok(pulse.reserveWeeks >= 0);
  assert.equal(pulse.signals[0].title,'Costs are higher than income');
  assert.match(liveOverview(state),/data-simulation-pulse="true"/);
  assert.match(liveOverview(state),/Costs are higher than income/);
  assert.match(liveOverview(state),/View finances/);
  assert.equal(JSON.stringify(state),before,'financial advice is never a mutation');
  assert.equal(load(before),true,'finance observations remain compatible with the save validator');
});

test('Studio check-in responds to player loss and high-hype disappointment', t => {
  const {state} = gameFixture(t,3);
  state.socialPublicity.hype=92;
  state.sat=35;
  state.liveAnalytics = {version:1,lastDay:state.d,eras:[
    {key:'example',version:'1.1.0',days:7,acquiredPlayers:150,lostPlayers:600}
  ]};
  const original = JSON.stringify(state);
  const pulse=operatingPulse(state);
  assert.ok(pulse.signals.some(x => x.title === 'More players left than joined'));
  assert.ok(pulse.signals.some(x => x.title === 'High hype is raising expectations'));
  assert.match(liveOverview(state),/Improve retention/);
  assert.equal(JSON.stringify(state),original);
});

test('market saturation also limits newly advertised players, not only organic growth', t => {
  const { state } = gameFixture(t, 3);
  state.d = 75; state.mau = 380000; state.sat = 80;
  state.socialPublicity.hype = 100;
  const promoted = structuredClone(state);
  const quiet = structuredClone(state);
  quiet.socialPublicity.hype = 0;
  runtime.S = quiet;
  live();
  const quietReach = quiet.liveAnalytics.eras.at(-1).acquiredPlayers;
  runtime.S = promoted;
  const rawHypeReach = liveSocialAcquisition(promoted);
  live();
  const extraReach = promoted.liveAnalytics.eras.at(-1).acquiredPlayers - quietReach;
  assert.ok(rawHypeReach > 0);
  assert.ok(extraReach > 0, 'marketing still helps good games');
  assert.ok(extraReach < rawHypeReach * .7,
    'a crowded audience and rival releases substantially limit paid publicity reach');
  assert.ok(Number.isFinite(promoted.mau) && promoted.mau >= 0);
  assert.ok(promoted.drev >= 0 && promoted.finance.entries.length >= 1,
    'all resulting income remains recorded, not invented');
});

