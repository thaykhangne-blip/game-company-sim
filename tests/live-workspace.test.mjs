import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { TOP_TABS, normalizeNavigation, selectLiveTab, selectDevelopmentTab } from '../src/navigation.js';
import { V, TABS } from '../src/ui.js';
import { liveScreen, liveOverview, liveAlerts, LIVE_TABS } from '../src/live-ui.js';
import { updatesScreen } from '../src/updates-ui.js';
import { marketScreen } from '../src/market-ui.js';
import { financeScreen } from '../src/finance-ui.js';
import { load } from '../src/storage.js';

test('Live Operations is its own top-level workspace; launched Development becomes a read-only archive', t => {
  const { state } = gameFixture(t, 3);
  state.ui.tab = 'live';
  state.ui.liveTab = 'overview';
  assert.deepEqual(TOP_TABS, ['dev','live','finance','market','social','training','settings']);
  assert.deepEqual(Object.keys(TABS), TOP_TABS);
  assert.equal(normalizeNavigation().tab, 'live');
  assert.match(V.live(), /Overview/);
  assert.match(V.live(), /Release planner/);
  const archive = V.dev();
  assert.match(archive, /Development archive/);
  assert.match(archive, /read-only after launch/);
  assert.match(archive, /Open Live Operations/);
  assert.doesNotMatch(archive, /onclick="addItem|onclick="configureStage|onclick="improve\(/);
  assert.match(V.finance(), /Revenue, costs, profit, losses and interest/);
  assert.match(V.market(), /Yearly studio ranking/);
});

test('Live subtabs are Overview, Projects, Roster, Release Planner, Banners and History', t => {
  const { state } = gameFixture(t, 3);
  assert.deepEqual(LIVE_TABS.map(([key]) => key),
    ['overview','projects','roster','releases','banners','history']);
  const titles = LIVE_TABS.map(([, title]) => title);
  assert.equal(titles[0], 'Overview', 'Command Center is renamed');
  for (const [tab, expected] of [
    ['overview', /Live performance|Active players/],
    ['projects', /Production readiness|Character creation/],
    ['roster', /Character &amp; weapon studio/],
    ['releases', /Release planner|Draft a release/],
    ['banners', /Banner lineup/],
    ['history', /Released content history/]
  ]) {
    state.ui.liveTab = tab;
    const before = JSON.stringify(state);
    const html = liveScreen();
    assert.match(html, expected);
    assert.match(html, /aria-label="Live operations sections"/);
    assert.match(html, /onclick="selectLiveTab/);
    assert.equal(JSON.stringify(state), before, 'rendering preserves the game state');
  }
  assert.equal(state.ui.tab, 'dev', 'rendering does not modify saved navigation');
  assert.doesNotMatch(updatesScreen({ includePlans: false, compact: true }), /class="release-planner"/);
});

test('old Development Live/Updates/Banners/Roster destinations migrate to top-level Live', t => {
  const { state } = gameFixture(t, 3);
  for (const [old, expected] of [['live','overview'],['updates','projects'],['banners','banners'],['roster','roster']]) {
    state.ui = { tab: 'dev', devTab: old, liveTab: 'overview' };
    const normalized = normalizeNavigation();
    assert.equal(normalized.tab, 'live');
    assert.equal(normalized.liveTab, expected);
    assert.equal(normalized.devTab, 'overview');
  }
  selectDevelopmentTab('banners');
  assert.equal(runtime.S.ui.tab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'banners');
  selectDevelopmentTab('roster');
  assert.equal(runtime.S.ui.liveTab, 'roster');
  selectLiveTab('history');
  assert.equal(runtime.S.ui.liveTab, 'history');
  const snapshot = JSON.stringify(state);
  assert.equal(load(snapshot), true);
  assert.equal(runtime.S.ui.tab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'history');
});

test('legacy Live saves still preserve their selected subtab after loading', t => {
  const { state } = gameFixture(t, 3);
  state.ui = { tab: 'live', devTab: 'story', liveTab: 'releases' };
  assert.equal(normalizeNavigation().tab, 'live');
  assert.equal(state.ui.liveTab, 'releases');
  assert.match(V.live(), /Release planner/);
  const before = JSON.stringify(state);
  assert.equal(load(before), true);
  assert.equal(runtime.S.ui.tab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'releases');
});

test('the Overview dashboard includes weekly player and revenue charts, without large setup panels', t => {
  const { state } = gameFixture(t, 3);
  state.hist = [{ mau: 1100, rev: 14000, sat: 74 }, { mau: 1250, rev: 16000, sat: 76 }];
  const html = liveOverview(state);
  assert.match(html, /Live performance/);
  assert.match(html, /Active players/);
  assert.match(html, /Weekly revenue/);
  assert.equal((html.match(/class="live-dashboard-chart"/g) || []).length, 2);
  assert.match(html, /selectLiveTab\('projects'\)/);
  assert.doesNotMatch(html, /Launch campaign history|Studio shortcuts/);
});

test('Live Operations remains locked until launch; prelaunch Development is still interactive', t => {
  const { state } = gameFixture(t, 2);
  state.ui.liveTab = 'overview';
  assert.match(liveScreen(), /Live operations begins after launch/);
  assert.match(liveScreen(), /Go to launch readiness/);
  assert.doesNotMatch(liveScreen(), /Publish release/);
  state.ui.devTab = 'overview';
  assert.match(V.dev(), /Production readiness/);
});

test('only the currently blocked live stage is flagged, not future stages', t => {
  const { state } = gameFixture(t, 3);
  state.jobs['u:1'] = { need: 20, prog: 0,
    stages: [{ name: 'Stage 1', need: 10, role: 'des', approved: true },
      { name: 'Stage 2', need: 10, role: 'eng', approved: false }] };
  assert.equal(liveAlerts(state).some(alert => /Development needs a design choice/.test(alert.label)), false);
  state.jobs['u:1'].prog = 10;
  assert.equal(liveAlerts(state).some(alert => /Development needs a design choice/.test(alert.label)), true);
});
