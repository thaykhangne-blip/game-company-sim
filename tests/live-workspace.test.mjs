import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { TOP_TABS, normalizeNavigation, selectLiveTab, selectDevelopmentTab } from '../src/navigation.js';
import { V, TABS } from '../src/ui.js';
import { liveScreen, liveAlerts } from '../src/live-ui.js';
import { updatesScreen } from '../src/updates-ui.js';
import { marketScreen } from '../src/market-ui.js';
import { financeScreen } from '../src/finance-ui.js';
import { load } from '../src/storage.js';

test('Live Operations is nested within Development, with Finance and Market as workspaces', t => {
  const { state } = gameFixture(t, 3);
  state.ui.tab = 'live';
  state.ui.liveTab = 'overview';
  normalizeNavigation();
  assert.deepEqual(TOP_TABS, ['dev', 'finance', 'market', 'social', 'training', 'settings']);
  assert.deepEqual(Object.keys(TABS), TOP_TABS);
  assert.equal(normalizeNavigation().tab, 'dev');
  assert.equal(normalizeNavigation().devTab, 'live');
  assert.match(V.dev(), /Command center/);
  assert.match(V.dev(), /Release planner/);
  assert.match(V.finance(), /Revenue, costs, profit, losses and interest/);
  assert.match(V.market(), /Yearly studio ranking/);
  assert.match(V.social(), /Social/);
  assert.match(V.training(), /HR/);
});

test('live operations separates projects, release planning, banners and player health', t => {
  const { state } = gameFixture(t, 3);
  for (const [tab, expected] of [
    ['overview', /Start development/],
    ['projects', /New game features|Quality patch/],
    ['releases', /Release planner|Draft a release/],
    ['banners', /banner|Banner/],
    ['health', /Player health|Recent player population/]
  ]) {
    state.ui.liveTab = tab;
    const html = liveScreen();
    assert.match(html, expected);
    assert.match(html, /aria-label="Live operations sections"/);
    assert.match(html, /onclick="selectLiveTab/);
  }
  state.ui.liveTab = 'projects';
  assert.doesNotMatch(updatesScreen({ includePlans: false }), /class="release-planner"/);
  state.ui.liveTab = 'releases';
  assert.match(liveScreen(), /Release planner/);
  assert.equal(state.ui.tab, 'dev', 'screen rendering does not modify navigation');
});

test('existing Development links to live banners and updates migrate and stay working', t => {
  const { state } = gameFixture(t, 3);
  state.ui = { tab: 'dev', devTab: 'updates', socialTab: 'media' };
  const normalized = normalizeNavigation();
  assert.equal(normalized.tab, 'dev');
  assert.equal(normalized.liveTab, 'projects');
  assert.equal(normalized.devTab, 'live');
  selectDevelopmentTab('banners');
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(runtime.S.ui.liveTab, 'banners');
  selectDevelopmentTab('roster');
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(runtime.S.ui.devTab, 'roster');
  selectLiveTab('health');
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(runtime.S.ui.liveTab, 'health');
  const saved = JSON.stringify(state);
  assert.equal(load(saved), true);
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(runtime.S.ui.liveTab, 'health');
});

test('legacy Live workspace saves and direct links open Development → Live Operations', t => {
  const { state } = gameFixture(t, 3);
  state.ui = { tab: 'live', devTab: 'story', liveTab: 'releases' };
  assert.equal(normalizeNavigation().tab, 'dev');
  assert.equal(state.ui.devTab, 'live');
  assert.equal(state.ui.liveTab, 'releases');
  assert.match(V.dev(), /Release planner/);
  assert.match(V.dev(), /Command center/);
  selectDevelopmentTab('roster');
  assert.equal(state.ui.devTab, 'roster');
  selectLiveTab('health');
  assert.equal(state.ui.devTab, 'live');
  assert.equal(state.ui.liveTab, 'health');
  assert.match(V.dev(), /Player health/);
  const previous = JSON.stringify(state);
  assert.equal(load(previous), true);
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(runtime.S.ui.devTab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'health');
});

test('live operations remains inaccessible until release, without losing prelaunch planning', t => {
  const { state } = gameFixture(t, 2);
  state.ui.liveTab = 'overview';
  const html = liveScreen();
  assert.match(html, /Live operations begins after launch/);
  assert.match(html, /Go to launch readiness/);
  assert.doesNotMatch(html, /Publish release/);
});

test('Live only flags the current blocked design instead of future stages', t => {
  const { state } = gameFixture(t, 3);
  state.jobs['u:1'] = { need: 20, prog: 0,
    stages: [{ name: 'Stage 1', need: 10, role: 'des', approved: true },
      { name: 'Stage 2', need: 10, role: 'eng', approved: false }] };
  assert.equal(liveAlerts(state).some(alert => /Development needs a design choice/.test(alert.label)), false);
  state.jobs['u:1'].prog = 10;
  assert.equal(liveAlerts(state).some(alert => /Development needs a design choice/.test(alert.label)), true);
});
