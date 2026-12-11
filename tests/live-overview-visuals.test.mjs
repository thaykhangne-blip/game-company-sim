import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveOverview } from '../src/live-ui.js';
import { liveOverviewMetrics, liveTrendChart, liveSustainabilityVisuals, livePulseVisuals } from '../src/live-overview-visuals.js';
import { liveOperationsPressure } from '../src/live-operations-balance.js';

test('Live Overview visualizations use existing simulation records without mutating saves', t => {
  const {state} = gameFixture(t, 3);
  state.d = 91;
  state.hist = [
    {mau:8000,rev:12000,sat:73},
    {mau:9000,rev:11000,sat:70},
    {mau:10000,rev:16000,sat:72}
  ];
  const before = JSON.stringify(state);
  const html = liveOverview(state);
  assert.match(html,/data-live-trend="mau"/);
  assert.match(html,/data-live-trend="rev"/);
  assert.match(html,/data-live-trend="sat"/);
  assert.match(html,/Weekly revenue/);
  assert.match(html,/W\d+/);
  assert.match(html,/data-live-gauge="reach"/);
  assert.match(html,/data-live-gauge="survival"/);
  assert.match(html,/data-live-meter="content-fatigue"/);
  assert.match(html,/data-live-pulse="finance"/);
  assert.match(html,/data-live-pulse="players"/);
  assert.match(html,/data-live-pulse="hype"/);
  assert.match(html,/data-live-pulse="reserve"/);
  assert.equal(JSON.stringify(state),before,'Overview only reads data');
});

test('Charts show genuine empty states and safe sparse history',t=>{
  const {state} = gameFixture(t,3);
  const before = JSON.stringify(state);
  assert.match(liveTrendChart(state,'rev','Weekly revenue',v=>'$'+v),/after the first completed week/);
  assert.match(liveOverviewMetrics(state,{daysSinceSubstantial:3,overdueDays:0}),/Trend pending/);
  state.hist=[{rev:0,mau:0,sat:100}];
  assert.match(liveTrendChart(state,'sat','Satisfaction',v=>v+'%'),/<svg/);
  assert.doesNotMatch(liveTrendChart(state,'sat','Satisfaction',v=>v+'%'),/NaN|Infinity/);
  assert.notEqual(JSON.stringify(state),before,'test history changed');
});

test('Missing analytics display unavailable daily survival instead of a fabricated percentage',t=>{
  const {state} = gameFixture(t,3);
  const html = liveSustainabilityVisuals(state,liveOperationsPressure(state),0);
  assert.match(html,/data-live-gauge="survival"/);
  assert.match(html,/Awaiting tracked player-days/);
  assert.match(html,/tracking not available/);
});

test('Pulse bars use recorded totals and preserve seven-day revenue threshold',t=>{
  const before={
    days:4,money:null,players:null,marketing:{score:38},reserveWeeks:null
  };
  const initial=livePulseVisuals(before);
  assert.match(initial,/after seven days/);
  assert.doesNotMatch(initial,/data-motion-chart="live:overview:inflows"/);
  const pulse={
    days:7,money:{revenue:1000,interest:5,refunds:0,expense:900,profit:105},
    players:{since:'1.1.0',days:7,gained:80,lost:45,net:35},
    marketing:{score:44},reserveWeeks:6
  };
  const html=livePulseVisuals(pulse);
  assert.match(html,/data-motion-chart="live:overview:inflows"/);
  assert.match(html,/data-motion-chart="live:overview:costs"/);
  assert.match(html,/data-motion-chart="live:overview:acquired"/);
  assert.match(html,/data-motion-chart="live:overview:lost"/);
  assert.match(html,/aria-valuenow="44"/);
  assert.deepEqual(pulse.players,{since:'1.1.0',days:7,gained:80,lost:45,net:35});
});
