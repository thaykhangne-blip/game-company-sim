import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { live } from '../src/simulation.js';
import { initialFinance, financeRevenueSeries } from '../src/finance-model.js';

const difference = (actual, expected) => Math.abs(actual - expected) <= .02;
const launch = { id:1, key:'launch', type:'launch', version:'1.0.0', day:28, week:5 };
const update = { id:2, key:'plan:11', planId:11, type:'patch', updateKind:'major',
  versionBump:'minor', version:'1.1.0', day:70, week:11, contentKeys:['u:13'], polishScore:80 };

test('an actual day of Finance sales spikes after a published feature update and then tapers', t => {
  const {state:initial} = gameFixture(t, 3);

  function simulate(day, published) {
    // Identical seeded player population, cash, market and game quality for the
    // same date. No limited banner is needed for the base-game surge to appear.
    const state=structuredClone(initial);
    state.d=day;
    state.mau=10000;
    state.sat=70;
    state.releases=[structuredClone(launch),...(published?[structuredClone(update)]:[])];
    state.bans=[];
    state.finance=initialFinance(state);
    const opening=state.cash;
    runtime.S=state;
    live(); // Real sales simulation, player wallets and Finance recording.
    const report=financeRevenueSeries(state,'day');
    const dayPoint=report.points.at(-1);
    assert.equal(dayPoint.start,day);
    assert.ok(dayPoint.value>0);
    assert.ok(difference(dayPoint.value,state.drev),
      'the Live Report daily point must match real recorded gross sales');
    assert.ok(difference(state.cash-opening,state.drev),
      'sales cash and the Finance ledger must agree');
    assert.equal(state.playerEconomy.lastReport.day,day,
      'real player purchasing must be simulated for the same day');
    assert.equal(state.bannerRevenue,0,'this scenario intentionally isolates base game sales');
    const after=JSON.stringify(state);
    live();
    assert.equal(JSON.stringify(state),after,'a second render cannot create a phantom sale');
    return dayPoint.value;
  }
  const normal=simulate(71,false);
  const opening=simulate(71,true);
  assert.ok(opening>=normal*1.35,
    'feature update published on day 70 must visibly raise Finance sales on first full day');
  const normalLater=simulate(85,false);
  const later=simulate(85,true);
  const openingRatio=opening/normal,lateRatio=later/normalLater;
  assert.ok(lateRatio<openingRatio,
    'update sales uplift must diminish instead of staying permanently high');
  t.diagnostic(JSON.stringify({
    financeDailyRevenue:{
      day71:{noUpdate:normal,afterUpdate:opening,ratio:+openingRatio.toFixed(3)},
      day85:{noUpdate:normalLater,afterUpdate:later,ratio:+lateRatio.toFixed(3)}
    }
  }));
});
