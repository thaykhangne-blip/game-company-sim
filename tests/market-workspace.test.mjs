import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { YEAR_DAYS, dayYear, recordFinance } from '../src/finance-model.js';
import { MARKET_STUDIOS, marketTrend, marketPeriod, competitorCalendar,
  advanceMarket, migrateMarket, validMarketState, studioRankings } from '../src/market-model.js';
import { marketScreen, marketRanking, marketCalendar, marketTrends } from '../src/market-ui.js';

test('competitors have stable daily revenue without using gameplay random seeds', t => {
  const { state } = gameFixture(t, 3);
  const beforeSeed = state.rs;
  state.d = 70;
  const first = advanceMarket(state);
  const cached = structuredClone(first);
  advanceMarket(state);
  assert.deepEqual(first, cached);
  assert.equal(state.rs, beforeSeed);
  assert.equal(first.lastDay, 70);
  assert.equal(MARKET_STUDIOS.length, 7);
  assert.equal(studioRankings(state, 1).length, 8);
  assert.ok(studioRankings(state, 1).every(row => row.revenue >= 0));
  assert.equal(validMarketState(state), true);
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true);
  assert.deepEqual(runtime.S.market, JSON.parse(saved).market);
});

test('annual studio ranking compares revenue only, not savings or interest', t => {
  const { state } = gameFixture(t, 3);
  state.d = 90;
  advanceMarket(state);
  const pre = studioRankings(state, 1);
  const own = pre.find(row => row.player);
  assert.equal(own.revenue, 0);
  state.cash += 100000000;
  recordFinance(state, 100000000, 'revenue', 'Base game sales');
  const rank = studioRankings(state, 1);
  assert.equal(rank[0].player, true);
  assert.equal(rank[0].rank, 1);
  assert.equal(rank[0].revenue, 100000000);
  const snapshot = JSON.stringify(state);
  assert.match(marketRanking(state), /Yearly studio ranking/);
  assert.match(marketRanking(state), /Your annual sales/);
  assert.equal(JSON.stringify(state), snapshot, 'opening ranking is read-only');
});

test('rival release calendar includes historical, current and upcoming releases for all date views', () => {
  const upcoming = competitorCalendar(0, 2 * YEAR_DAYS, 80);
  assert.ok(upcoming.length > 50);
  assert.equal(new Set(upcoming.map(item => item.id)).size, upcoming.length);
  assert.ok(upcoming.some(item => item.status === 'past'));
  assert.ok(upcoming.some(item => item.status === 'upcoming'));
  assert.ok(upcoming.some(item => item.kind === 'patch'));
  for (const mode of ['day', 'month', 'year']) {
    const period = marketPeriod(mode, 80);
    assert.ok(period.from <= 80 && period.to >= 80);
    assert.ok(period.step > 0);
    const displayed = competitorCalendar(period.from, period.to, 80);
    assert.ok(displayed.every(item => item.day >= period.from && item.day <= period.to));
  }
  const todayEvent = upcoming[5];
  assert.equal(competitorCalendar(todayEvent.day, todayEvent.day, todayEvent.day)[0].status, 'today');
});

test('consumer preferences update monthly and guide specific update work', t => {
  const { state } = gameFixture(t, 3);
  const current = marketTrend(state.d);
  const next = marketTrend(state.d + 28);
  assert.notEqual(current.content, next.content);
  assert.ok(['event', 'patch', 'chapter', 'feature'].includes(current.content));
  assert.ok(current.themeLabel && current.mechanicsLabel && current.contentReason);
  state.ui.marketTab = 'trends';
  const page = marketScreen();
  assert.match(page, /What players want right now/);
  assert.match(page, /onclick="openNewLiveUpdate\(\)">Create new update/);
  assert.doesNotMatch(page, /selectLiveTab\('overview'\)/);
  assert.match(page, /Looking ahead/);
  state.ui.marketTab = 'releases';
  state.ui.marketView = 'year';
  assert.match(marketCalendar(state), /Competitor releases &amp; updates/);
  assert.match(marketCalendar(state), /Release|Expansion|Chapter|Event/);
  state.ui.marketTab = 'ranking';
  assert.match(marketScreen(), /Ranking/);
});

test('legacy market migration backfills bounded fictional rivals without fake studio sales', t => {
  const { state } = gameFixture(t, 3);
  delete state.market;
  state.d = 2 * YEAR_DAYS + 100;
  migrateMarket(state);
  assert.equal(state.market.lastDay, state.d);
  assert.ok(Object.keys(state.market.years).length >= 3);
  assert.ok(studioRankings(state, 1).some(row => !row.player && row.revenue > 0));
  assert.equal(studioRankings(state, 1).find(row => row.player).revenue, 0);
  const invalid = structuredClone(state);
  invalid.market.years['1'].orbit = -50;
  assert.equal(load(JSON.stringify(invalid)), false);
});
