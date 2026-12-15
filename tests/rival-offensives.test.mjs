import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { YEAR_DAYS } from '../src/finance-model.js';
import { MARKET_STUDIOS, rivalDailyRevenue, rivalGrowthFactor,
  rivalOffensiveAt, rivalOffensives } from '../src/market-model.js';
import { marketCompetition } from '../src/market-competition.js';
import { livePressure } from '../src/live-pressure.js';
import { marketTrends, marketSharePanel } from '../src/market-ui.js';

const launch = { id:1, key:'launch', type:'launch', day:70, version:'1.0.0' };

test('rival offensive calendar is deterministic, forecastable and date-bounded', () => {
  const calendar = rivalOffensives(0, 2 * YEAR_DAYS, 45);
  assert.ok(calendar.length >= 50, 'rivals run recurring commercial offensives');
  assert.deepEqual(rivalOffensives(0, 2 * YEAR_DAYS, 45), calendar);
  assert.equal(new Set(calendar.map(row => row.id)).size, calendar.length);
  assert.ok(calendar.some(row => row.status === 'ended'));
  assert.ok(calendar.some(row => row.status === 'upcoming'));
  assert.ok(calendar.some(row => row.status === 'active'));
  for (const row of calendar) {
    assert.ok(row.startDay <= 2 * YEAR_DAYS && row.endDay >= 0);
    assert.ok(['advertising','price-war','exclusive','expansion'].includes(row.kind));
    assert.equal(row.status, 45 < row.startDay ? 'upcoming' :
      45 > row.endDay ? 'ended' : 'active');
    const studio = MARKET_STUDIOS.find(studio => studio.id === row.studioId);
    assert.ok(studio);
    const atStart = rivalOffensiveAt(studio, row.startDay);
    assert.equal(atStart.id, row.id);
    assert.equal(rivalOffensiveAt(studio, row.endDay)?.id, row.id);
    assert.notEqual(rivalOffensiveAt(studio, row.endDay + 1)?.id, row.id);
  }
  const month = rivalOffensives(20, 45, 45);
  assert.ok(month.every(row => row.startDay <= 45 && row.endDay >= 20));
  assert.ok(month.every(row => calendar.some(full => full.id === row.id)));
  assert.equal(rivalOffensiveAt(MARKET_STUDIOS[0], MARKET_STUDIOS[0].offset), null);
});

test('rival revenue compounds with age and reflects live offensives without RNG state', () => {
  for (const studio of MARKET_STUDIOS) {
    const average = start => Array.from({length:YEAR_DAYS}, (_, index) =>
      rivalDailyRevenue(studio,start + index)).reduce((sum,value) => sum + value,0) / YEAR_DAYS;
    const early = average(0);
    const mature = average(4 * YEAR_DAYS);
    assert.ok(mature > early * 1.25, studio.name + ' reinvests in stronger sales');
    assert.ok(rivalGrowthFactor(studio,4 * YEAR_DAYS) > rivalGrowthFactor(studio,0));
    assert.equal(rivalDailyRevenue(studio,100),rivalDailyRevenue(studio,100));
    assert.ok(early > 0 && Number.isFinite(mature));
  }
  const studio = MARKET_STUDIOS[0];
  const start = studio.offset + 10;
  assert.equal(rivalOffensiveAt(studio,start)?.kind,'advertising');
  assert.equal(rivalOffensiveAt(studio,start + 12),null);
});

test('offensives hurt matching games more and have distinct bounded economic effects', t => {
  const {state} = gameFixture(t,3);
  state.d = MARKET_STUDIOS[0].offset + 10;
  state.mau = 25000; state.bans = []; state.releases = [];
  state.g.theme = 'fantasy'; state.g.mechanics = 'action-rpg';
  const before = JSON.stringify(state);
  const matched = marketCompetition(state);
  const solstice = matched.offensives.find(row => row.studioId === 'solstice');
  assert.ok(solstice && solstice.kind === 'advertising');
  assert.ok(solstice.weight > 0);
  assert.ok(matched.acquisitionMultiplier < 1);
  assert.ok(matched.churnMultiplier > 1);
  assert.ok(matched.demandMultiplier < 1);
  assert.equal(matched.ownBanners,0);
  assert.ok(matched.level >= 0 && matched.level < 8);
  assert.equal(JSON.stringify(state),before,'evaluating competitors does not mutate saves');
  state.g.theme = 'dark-fantasy';state.g.mechanics = 'turn-based-rpg';
  const distant = marketCompetition(state);
  assert.ok(solstice.weight > distant.offensives.find(row => row.studioId === 'solstice').weight);
  assert.ok(matched.level > distant.level);
  assert.ok(matched.demandMultiplier < distant.demandMultiplier);
  const realPressure = livePressure(state);
  assert.equal(realPressure.marketRevenueMultiplier,distant.demandMultiplier,
    'base spending is affected by the same calculated competition as gacha demand');
  assert.equal(realPressure.rivalOffensives,distant.offensives.length);
});

test('market leaders trigger stronger retaliation while polished updates can counter it',t => {
  const {state} = gameFixture(t,3);
  state.d = 70 + 3 * YEAR_DAYS;
  state.g.theme = 'fantasy';state.g.mechanics = 'action-rpg';
  state.bans = [];state.releases = [launch];state.mau = 25000;
  const small = marketCompetition(state);
  state.mau = 900000;
  const leader = marketCompetition(state);
  assert.ok(leader.retaliation > small.retaliation);
  assert.ok(leader.level > small.level,'leader success makes rivals fight harder');
  const strong = { id:2, key:'update:2', type:'feature', day:state.d-1,
    planId:2, contentKeys:['u:1','u:2','u:3','u:4','e:1','r:1'],
    majorFeatureCount:4, polishScore:93 };
  state.releases.push(strong);
  const defended = marketCompetition(state);
  assert.equal(defended.releaseQuality.impressive,true);
  assert.ok(defended.level < leader.level);
  assert.ok(defended.acquisitionMultiplier > leader.acquisitionMultiplier);
  assert.ok(defended.churnMultiplier < leader.churnMultiplier);
});

test('market pressure is neutral before launch and forecast is visible in market research',t=>{
  const {state} = gameFixture(t,3);
  state.d = 24;state.bans = [];state.releases = [];
  state.ui.marketTab = 'trends';
  const model = marketCompetition(state);
  assert.ok(model.offensives.length >= 1);
  assert.match(marketTrends(state),/Rival offensives/);
  assert.match(marketTrends(state),/weaker purchase demand/);
  assert.match(marketSharePanel(state),/active rival offensives/);
  state.ph = 2;
  const preview = marketCompetition(state);
  assert.equal(preview.level,0);
  assert.equal(preview.acquisitionMultiplier,1);
  assert.equal(preview.churnMultiplier,1);
  assert.equal(preview.demandMultiplier,1);
  assert.equal(preview.satisfactionPenalty,0);
});
