import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { DEVELOPMENT_TABS, selectDevelopmentTab, selectLiveTab } from '../src/navigation.js';
import { developmentScreen } from '../src/ui.js';
import { liveScreen } from '../src/live-ui.js';
import { marketingActivityScreen, startMarketingCampaign } from '../src/marketing-activity-ui.js';
import { MARKETING_ACTIVITIES, initialMarketingActivities, marketingActivitiesStatus,
  quoteMarketingActivity, startMarketingActivity, advanceMarketingActivities,
  validMarketingActivities, hypeDemandMultiplier, marketingHype } from '../src/marketing-activities.js';
import { publishStudioPost, decaySocialPublicity, launchSocialReach,
  liveSocialAcquisition } from '../src/social-publicity.js';
import { load } from '../src/storage.js';
import { live } from '../src/simulation.js';

test('marketing is accessible in Development throughout prelaunch and Live Operations after launch', t => {
  const { state } = gameFixture(t, 0);
  assert.ok(DEVELOPMENT_TABS.some(([id]) => id === 'marketing'));
  for (const phase of [0, 1, 2]) {
    state.ph = phase;
    selectDevelopmentTab('marketing');
    assert.equal(state.ui.devTab, 'marketing');
    const html = developmentScreen();
    assert.match(html, /data-marketing-hype="true"/);
    assert.match(html, /data-marketing-activity="dev-diary"/);
    assert.match(html, /Marketing/);
  }
  state.ph = 3;
  selectDevelopmentTab('marketing');
  assert.equal(state.ui.liveTab, 'marketing');
  assert.equal(runtime.tab, 'live');
  selectLiveTab('marketing');
  assert.match(liveScreen(), /aria-current="page" onclick="selectLiveTab\('marketing'\)"/);
  assert.match(liveScreen(), /data-marketing-hype="true"/);
  assert.match(liveScreen(), /Version reveal livestream/);
});

test('marketing activities have phase rules, real costs, cooldowns, active slots and finance entries', t => {
  const { state } = gameFixture(t, 0);
  const cash = state.cash, ledgerCount = state.finance.entries.length;
  assert.equal(quoteMarketingActivity(state, 'cinematic-trailer').ok, false);
  assert.equal(quoteMarketingActivity(state, 'preregistration').ok, true);
  const first = startMarketingActivity(state, 'preregistration');
  assert.ok(first.ok);
  assert.equal(state.cash, cash - first.activity.cost);
  assert.equal(state.finance.entries.length, ledgerCount + 1);
  assert.ok(first.gain > 0);
  assert.equal(marketingActivitiesStatus(state).active.length, 1);
  assert.equal(startMarketingActivity(state, 'preregistration').ok, false);
  assert.equal(state.cash, cash - first.activity.cost, 'no repeated charge on rejected campaign');
  const second = startMarketingActivity(state, 'dev-diary');
  assert.ok(second.ok);
  assert.equal(marketingActivitiesStatus(state).active.length, 2);
  assert.equal(startMarketingActivity(state, 'studio-reveal').ok, false);
  assert.ok(validMarketingActivities(state));
});

test('public hype fades on inactive days but running campaigns sustain it without infinite boosts', t => {
  const { state } = gameFixture(t, 0);
  assert.equal(marketingHype(state), 0);
  startMarketingActivity(state, 'studio-reveal');
  const starting = marketingHype(state);
  assert.equal(starting, 0, 'no one-time hype on campaign creation');
  state.d += 1;
  decaySocialPublicity(state);
  const afterDecay = marketingHype(state);
  advanceMarketingActivities(state);
  assert.ok(marketingHype(state) > afterDecay, 'campaign work builds hype every day');
  const firstDay = marketingHype(state);
  const progress = marketingActivitiesStatus(state).active[0];
  assert.equal(progress.progress, 10);
  assert.ok(progress.delivered > 0 && progress.delivered < progress.gain);
  advanceMarketingActivities(state);
  assert.equal(marketingHype(state), firstDay, 'daily campaign effect is not duplicated');
  for (let i = 0; i < 9; i++) {
    state.d++;
    decaySocialPublicity(state);
    advanceMarketingActivities(state);
  }
  const peak = marketingHype(state);
  assert.ok(peak > firstDay, 'hype grew throughout production');
  assert.equal(marketingActivitiesStatus(state).active.length, 0);
  for (let i = 0; i < 20; i++) {
    state.d++;
    decaySocialPublicity(state);
    advanceMarketingActivities(state);
  }
  const faded = marketingHype(state);
  assert.ok(faded < peak, 'hype fades once campaigns end');
  assert.equal(marketingActivitiesStatus(state).active.length, 0);
  assert.ok(MARKETING_ACTIVITIES.length >= 10, 'a varied marketing catalog is available');
});

test('Social posts and campaigns share hype; launch and live outcomes respond within bounds', t => {
  const { state } = gameFixture(t, 0);
  const originalLaunch = launchSocialReach(state);
  const originalDemand = hypeDemandMultiplier(state);
  startMarketingActivity(state, 'studio-reveal');
  state.d++;
  advanceMarketingActivities(state);
  const campaignHype = marketingHype(state);
  assert.ok(campaignHype > 0);
  const post = publishStudioPost(state, 'hype');
  assert.ok(post.ok);
  assert.ok(marketingHype(state) > campaignHype);
  assert.ok(launchSocialReach(state) > originalLaunch);
  assert.ok(hypeDemandMultiplier(state) > originalDemand);
  assert.ok(hypeDemandMultiplier(state) <= 1.18);
  state.ph = 3;
  state.mau = 50000;
  const discovery = liveSocialAcquisition(state);
  assert.ok(discovery > 0);
  assert.ok(discovery < 1000, 'hype cannot create unbounded new players');
  assert.equal(state.marketingActivities.history.length, 1);
});

test('active marketing campaigns and hype survive save/load; older saves migrate with no free rewards', t => {
  const { state } = gameFixture(t, 1);
  const result = startMarketingActivity(state, 'gameplay-teaser');
  assert.equal(result.ok, true);
  const earned = marketingHype(state), cost = state.cash;
  const original = JSON.stringify(state);
  assert.equal(load(original), true);
  assert.equal(marketingHype(runtime.S), earned);
  assert.equal(runtime.S.cash, cost);
  assert.equal(runtime.S.marketingActivities.history.length, 1);
  assert.equal(startMarketingCampaign('gameplay-teaser'), false);
  assert.equal(runtime.S.cash, cost);
  const old = JSON.parse(original);
  delete old.marketingActivities;
  assert.equal(load(JSON.stringify(old)), true);
  assert.deepEqual(runtime.S.marketingActivities, initialMarketingActivities());
  assert.equal(marketingHype(runtime.S), earned, 'legacy Social hype is retained');
  assert.equal(runtime.S.cash, cost, 'migration never recharges campaigns');
});

test('hype affects genuine live revenue and player acquisition without creating free cash', t => {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  const low = structuredClone(state), high = structuredClone(state);
  low.socialPublicity.hype = 0;
  high.socialPublicity.hype = 85;
  runtime.S = low;
  live();
  const lowSales = low.drev, lowPlayers = low.mau;
  runtime.S = high;
  live();
  assert.ok(high.drev > lowSales, 'marketing hype improves simulated paid activity');
  assert.ok(high.mau > lowPlayers, 'marketing hype increases player discovery');
  const lowRecorded = low.finance.entries.filter(entry => entry.kind === 'revenue' &&
    entry.day === low.d).reduce((sum, entry) => sum + entry.amount, 0);
  const highRecorded = high.finance.entries.filter(entry => entry.kind === 'revenue' &&
    entry.day === high.d).reduce((sum, entry) => sum + entry.amount, 0);
  assert.ok(Math.abs(lowRecorded - low.drev) < .02);
  assert.ok(Math.abs(highRecorded - high.drev) < .02);
});
