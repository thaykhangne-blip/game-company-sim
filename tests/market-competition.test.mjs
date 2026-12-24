import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { tick } from '../src/simulation.js';
import { livePressure } from '../src/live-pressure.js';
import { MARKET_STUDIOS, competitorCalendar, marketPeriod, validMarketState } from '../src/market-model.js';
import { MARKET_SHARE_HISTORY_LIMIT, rivalBanners, rivalAudience, marketPosition,
  marketCompetition, recordMarketShare } from '../src/market-competition.js';
import { marketScreen, marketBanners, marketRanking, marketTrends } from '../src/market-ui.js';

test('competing banner schedules are deterministic, unique and have an accurate active window', () => {
  const day = 35, year = marketPeriod('year', day), month = marketPeriod('month', day);
  const full = rivalBanners(year.from, year.to, day);
  assert.ok(full.length >= 40, 'each of seven rival studios runs several banners each game year');
  assert.equal(new Set(full.map(event => event.id)).size, full.length);
  const current = rivalBanners(month.from, month.to, day);
  const known = new Set(full.map(event => event.id));
  assert.ok(current.every(event => known.has(event.id)));
  assert.ok(current.some(event => event.status === 'active'));
  assert.ok(current.some(event => event.status === 'upcoming'));
  assert.ok(current.some(event => event.status === 'ended'));
  for (const event of full) {
    assert.ok(event.startDay <= year.to && event.endDay >= year.from);
    assert.equal(event.status, day < event.startDay ? 'upcoming' :
      day > event.endDay ? 'ended' : 'active');
    assert.ok(MARKET_STUDIOS.some(studio => studio.id === event.studioId));
    assert.ok(event.hero && event.title.includes(event.hero));
  }
  const single = rivalBanners(day, day, day);
  assert.ok(single.every(event => event.startDay <= day && event.endDay >= day));
  assert.deepEqual(rivalBanners(year.from, year.to, day), full);
  for (const yearDay of [0, 1, 336, 672, 1000, 6 * 336]) {
    const period = marketPeriod('year', yearDay);
    const banners = rivalBanners(period.from, period.to, yearDay);
    assert.equal(new Set(banners.map(event => event.id)).size, banners.length);
  }
});

test('market position uses simulated audience, never spends cash or consumes the RNG', t => {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  state.g.theme = 'fantasy'; state.g.mechanics = 'action-rpg';
  state.mau = 21000;
  const snapshot = JSON.stringify(state);
  const position = marketPosition(state);
  assert.equal(position.rivals.length, MARKET_STUDIOS.length);
  assert.ok(position.rivalTotal > 0);
  assert.ok(position.sharePercent > 0 && position.sharePercent < 100);
  assert.equal(position.rankTotal, MARKET_STUDIOS.length + 1);
  assert.equal(position.totalAudience, position.rivalTotal + position.player);
  assert.equal(position.rivals[0].audience > 0, true);
  assert.equal(rivalAudience(MARKET_STUDIOS[0], 70), rivalAudience(MARKET_STUDIOS[0], 70));
  assert.ok(marketCompetition(state).acquisitionMultiplier <= 1);
  assert.equal(JSON.stringify(state), snapshot, 'market previews must not change stored game state');
});

test('matched rival launches and banners add measurable player churn and reduce acquisition', t => {
  const { state } = gameFixture(t, 3);
  state.d = MARKET_STUDIOS[0].offset + 6;
  state.mau = 15000;
  state.bans = []; state.releases = [];
  state.g.theme = 'fantasy'; state.g.mechanics = 'action-rpg';
  const matched = marketCompetition(state);
  const matchLaunch = matched.launches.find(row => row.studioId === 'solstice');
  const matchBanner = matched.banners.find(row => row.studioId === 'solstice');
  assert.ok(matchLaunch && matchBanner);
  assert.ok(matchLaunch.momentum >= .7 && matchLaunch.momentum <= 1.5);
  assert.ok(matchBanner.momentum >= .7 && matchBanner.momentum <= 1.5);
  state.g.theme = 'urban'; state.g.mechanics = 'turn-based-rpg';
  const distant = marketCompetition(state);
  assert.ok(matchLaunch.weight > distant.launches.find(row => row.studioId === 'solstice').weight);
  assert.ok(matchBanner.weight > distant.banners.find(row => row.studioId === 'solstice').weight);
  assert.ok(matched.level > 0);
  assert.ok(matched.acquisitionMultiplier < 1);
  assert.ok(matched.churnMultiplier > 1);
  assert.ok(matched.demandMultiplier < 1);
  const pressure = livePressure(state);
  assert.ok(pressure.rivalPressure > 0);
  assert.ok(pressure.marketShare >= 0);
  assert.ok(pressure.rivalBanners > 0);
  assert.ok(pressure.acquisitionMultiplier < 1);
  assert.ok(pressure.churnMultiplier > 1);
});

test('publishing a timely update and scheduling a featured banner reduce rival impact', t => {
  const { state } = gameFixture(t, 3);
  state.d = MARKET_STUDIOS[0].offset + 6;
  state.mau = 12000;
  state.g.theme = 'fantasy'; state.g.mechanics = 'action-rpg';
  state.releases = []; state.bans = [];
  const baseline = marketCompetition(state);
  state.releases = [{ id: 4, key: 'feature:4', type: 'feature', name: 'Explorer update', day: state.d - 1 }];
  const updated = marketCompetition(state);
  assert.ok(updated.response > 0);
  assert.ok(updated.level < baseline.level);
  assert.ok(updated.acquisitionMultiplier > baseline.acquisitionMultiplier);
  assert.ok(updated.churnMultiplier < baseline.churnMultiplier);
  state.items = [{ id: 7, t: '5c', r: 5, n: 'Aurora', done: 1 }];
  state.bans = [{ id: 8, kind: 'limited', item: 7, pool: [7], s: 3, w: 3, rate: .8 }];
  const banner = marketCompetition(state);
  assert.ok(banner.ownBanners > 0);
  assert.ok(banner.response > updated.response);
  assert.ok(banner.level < updated.level);
  assert.ok(banner.level >= 0 && banner.level <= 8);
  state.d += 50;
  const expired = marketCompetition(state);
  assert.equal(expired.recentPlayerRelease, null);
  assert.equal(expired.ownBanners, 0);
});

test('market share is recorded exactly once per live day and remains bounded across long saves', t => {
  const { state } = gameFixture(t, 3);
  state.market.shareHistory = [];
  const seed = state.rs;
  for (let day = 0; day < MARKET_SHARE_HISTORY_LIMIT + 18; day++) {
    state.d = day; state.mau = 800 + day * 3;
    assert.equal(recordMarketShare(state), true);
    assert.equal(recordMarketShare(state), true);
  }
  assert.equal(state.market.shareHistory.length, MARKET_SHARE_HISTORY_LIMIT);
  assert.equal(state.market.shareHistory[0].day, 18);
  assert.equal(state.market.shareHistory.at(-1).day, MARKET_SHARE_HISTORY_LIMIT + 17);
  assert.ok(state.market.shareHistory.every(point => point.share >= 0 && point.share <= 100));
  assert.equal(state.rs, seed);
  assert.equal(validMarketState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.market.shareHistory, state.market.shareHistory);
  const invalid = structuredClone(state);
  invalid.market.shareHistory[1].day = invalid.market.shareHistory[0].day;
  assert.equal(load(JSON.stringify(invalid)), false, 'duplicate history dates are rejected');
  const badShare = structuredClone(state);
  badShare.market.shareHistory[0].share = -1;
  assert.equal(load(JSON.stringify(badShare)), false);
  const huge = structuredClone(state);
  huge.market.shareHistory.push({ day: state.d, share: 4, player: 100, rivalTotal: 900 });
  assert.equal(load(JSON.stringify(huge)), false, 'oversized histories do not get imported');
});

test('legacy saves safely initialize share history and new studio days record market share', t => {
  const { state } = gameFixture(t, 3);
  delete state.market.shareHistory;
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.market.shareHistory, []);
  const migrated = runtime.S;
  const previousDay = migrated.d;
  tick();
  assert.equal(migrated.d, previousDay + 1);
  assert.equal(migrated.market.shareHistory.length, 1);
  assert.equal(migrated.market.shareHistory[0].day, migrated.d);
  assert.ok(migrated.market.shareHistory[0].player >= 0);
  assert.equal(validMarketState(migrated), true);
});

test('Market screens expose audience share, named rival banners and actionable responses', t => {
  const { state } = gameFixture(t, 3);
  state.d = 37; state.mau = 18000;
  state.g.theme = 'fantasy'; state.g.mechanics = 'action-rpg';
  recordMarketShare(state);
  state.d++; recordMarketShare(state);
  state.ui.marketTab = 'ranking';
  const baseline = JSON.stringify(state);
  let html = marketRanking(state);
  assert.match(html, /Your market position/);
  assert.match(html, /Audience share/);
  assert.match(html, /market-share-chart/);
  assert.match(html, /<details class="market-context-note">/);
  assert.match(html, /About the simulated ranking/);
  assert.match(html, /Competitor revenue is generated inside this fictional simulation/);
  state.ui.marketTab = 'banners';
  html = marketScreen();
  assert.match(html, /Competing banner schedules/);
  assert.match(html, /Rival banners/);
  assert.match(html, /Previous month/);
  assert.match(html, /Day|Month|Year/);
  assert.match(html, /market-rival-banner/);
  assert.match(html, /openNewLiveUpdate\(\)">Create new update/);
  state.ui.marketTab = 'trends';
  html = marketTrends(state);
  assert.match(html, /Competitive pressure/);
  assert.match(html, /Suggested response/);
  assert.match(html, /About these forecasts/);
  assert.match(html, /Trends change monthly and do not guarantee sales/);
  assert.doesNotMatch(html, /selectLiveTab\('projects'\)/,
    'market decisions should link to the new release-first Live Operations screen');
  state.ui.marketTab = 'ranking';
  assert.equal(JSON.stringify(state), baseline);
});
