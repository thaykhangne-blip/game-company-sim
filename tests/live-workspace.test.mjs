import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { TOP_TABS, normalizeNavigation, selectLiveTab, selectDevelopmentTab } from '../src/navigation.js';
import { V, TABS } from '../src/ui.js';
import { liveScreen, liveOverview, liveOverviewCalendar, liveAlerts, LIVE_TABS } from '../src/live-ui.js';
import { financeScreen } from '../src/finance-ui.js';
import { marketScreen } from '../src/market-ui.js';
import { load } from '../src/storage.js';

test('Live update remains a project workspace while Overview moves to CEO Office', t => {
  const { state } = gameFixture(t, 3);
  state.ui.tab = 'live'; state.ui.liveTab = 'overview';
  assert.deepEqual(TOP_TABS, ['ceo','department','dev','live','research','finance','market','social','training','settings']);
  assert.deepEqual(Object.keys(TABS), ['rnd','finance','market','social','training','settings']);
  assert.equal(normalizeNavigation().tab, 'ceo', 'old Live Overview links migrate to CEO Office');
  assert.match(V.live(), /Update [0-9]+[.][0-9]+[.][0-9]+/);
  assert.match(V.live(), /Release Planner/);
  const archive = V.dev();
  assert.match(archive, /Launch-a-Game archive/);
  assert.match(archive, /read-only after launch/);
  assert.match(archive, /selectCEOTab\('overview'\)">Open CEO Office/);
  assert.doesNotMatch(archive, /onclick="addItem|onclick="configureStage|onclick="improve\(/);
  assert.match(financeScreen(), /Studio finances/);
  assert.match(marketScreen(), /Yearly studio ranking/);
});

test('Live tabs follow the release-first workflow', t => {
  const { state } = gameFixture(t, 3);
  assert.deepEqual(LIVE_TABS, [
    ['brief', 'CEO Brief'], ['releases', 'Release Planner'], ['bugfix','Bug Fixing'], ['features', 'Features'],
    ['roster', 'Roster'], ['cosmetics', 'Cosmetics'], ['events', 'Events'], ['endgame', 'End-game'], ['promotions', 'Promotion'],
    ['marketing', 'Marketing'], ['banners', 'Banners']
  ]);
  for (const [key, title] of LIVE_TABS) {
    state.ui.liveTab = key;
    const before = JSON.stringify(state);
    const html = liveScreen();
    assert.match(html, new RegExp('id="live-' + key + '"'));
    assert.match(html, new RegExp(title));
    assert.match(html, /aria-label="Live operations sections"/);
    assert.match(html, /onclick="selectLiveTab/);
    assert.equal(JSON.stringify(state), before, 'renders do not alter saved state');
  }
});

test('old Development and Live tab destinations migrate to current Live Operations tabs', t => {
  const { state } = gameFixture(t, 3);
  for (const [old, expected] of [
    ['live','brief'], ['updates','features'], ['banners','banners'], ['roster','roster']
  ]) {
    state.ui = { tab: 'dev', devTab: old, liveTab: 'overview' };
    const nav = normalizeNavigation();
    assert.equal(nav.tab, 'live');
    assert.equal(nav.liveTab, expected);
  }
  for (const [old, expected] of [
    ['projects','releases'], ['history','releases'], ['banners','banners'], ['health','brief'], ['bugfix','bugfix']
  ]) {
    state.ui = { tab: 'live', devTab: 'overview', liveTab: old };
    const normalized=normalizeNavigation();
    assert.equal(normalized.liveTab, expected);
    if (old==='health') assert.equal(normalized.tab,'ceo');
  }
  selectDevelopmentTab('banners');
  assert.equal(state.ui.liveTab, 'banners');
  selectDevelopmentTab('story');
  assert.equal(state.ui.liveTab, 'features');
  assert.equal(state.ui.featureArea,'story');
  selectDevelopmentTab('updates');
  assert.equal(state.ui.liveTab, 'features');
  selectLiveTab('history');
  assert.equal(state.ui.liveTab, 'releases');
  const snapshot = JSON.stringify(state);
  assert.equal(load(snapshot), true);
  assert.equal(runtime.S.ui.tab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'releases');
});

test('saved Release QA destination migrates into Release Planner', t => {
  const { state } = gameFixture(t, 3);
  state.ui = { tab: 'live', devTab: 'overview', liveTab: 'qa' };
  assert.equal(normalizeNavigation().liveTab, 'releases');
  assert.match(V.live(), /Release QA/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.ui.liveTab, 'releases');
});

test('CEO-owned live Overview includes update creation and performance charts', t => {
  const { state } = gameFixture(t, 3);
  state.hist = [{ mau: 1100, rev: 14000, sat: 74 }, { mau: 1250, rev: 16000, sat: 76 }];
  const html = liveOverview(state) + ceoOfficeScreen();
  assert.match(html, /Live performance/);
  assert.match(html, /Active players/);
  assert.match(html, /Weekly revenue/);
  assert.match(html, /Create new update/);
  assert.equal((html.match(/class="live-dashboard-chart live-viz-chart"/g) || []).length, 3);
  assert.match(html, /data-live-trend="sat"/);
  assert.match(html, /data-live-gauge="reach"/);
  assert.match(html, /data-live-pulse="finance"/);
  assert.match(html, /data-live-pulse="players"/);
  assert.match(html, /openNewLiveUpdate\(\)/);
  assert.doesNotMatch(html, /data-live-readiness=|Launch campaign history/);
  assert.match(html, /aria-label="Combined live events and banners calendar"/);
  assert.match(html, /data-live-calendar-week=/);
  assert.doesNotMatch(html, /class="banner-calendar"|class="event-calendar-grid"/);
});

test('Live Operations is locked until launch and prelaunch Development is still interactive', t => {
  const { state } = gameFixture(t, 2);
  state.ui.liveTab = 'overview';
  assert.match(liveScreen(), /Live Operations opens at launch/);
  assert.match(liveScreen(), /Open Release Planner/);
  assert.doesNotMatch(liveScreen(), /Publish release/);
  state.ui.devTab = 'overview';
  assert.match(V.dev(), /Production readiness/);
});

test('urgent production alerts flag only the current blocked stage', t => {
  const { state } = gameFixture(t, 3);
  state.jobs['u:1'] = { need: 20, prog: 0,
    stages: [{ name: 'Stage 1', need: 10, role: 'des', approved: true },
      { name: 'Stage 2', need: 10, role: 'eng', approved: false }] };
  assert.equal(liveAlerts(state).some(alert => /A project needs your decision/.test(alert.label)), false);
  state.jobs['u:1'].prog = 10;
  assert.equal(liveAlerts(state).some(alert => /A project needs your decision/.test(alert.label)), true);
});

test('Overview combines published live Events and Banners without showing unshipped plans',t=>{
  const {state}=gameFixture(t,3), now=Math.floor(state.d/7)+1;
  state.releasePlans=[
    {id:91,name:'Published version',status:'published',contentKeys:['u:71'],
      targetWeek:now,publishedWeek:now},
    {id:92,name:'Unreleased version',status:'draft',contentKeys:['u:72'],
      targetWeek:now+3}
  ];
  state.updates ||= [];
  state.updates.push(
    {id:71,type:'event',name:'Live Festival',done:true,commissionPlanId:91,
      eventStartWeek:now},
    {id:72,type:'event',name:'Secret Unreleased Event',done:false,
      commissionPlanId:92,eventStartWeek:now+3}
  );
  state.bans.push(
    {id:81,kind:'limited',name:'Live Hero Banner',pool:[1],item:1,
      s:now,w:3,rate:.8,releasePlanId:91},
    {id:82,kind:'weapon',name:'Secret Unreleased Banner',pool:[2],item:2,
      s:now+3,w:3,rate:.8,releasePlanId:92}
  );
  const before=JSON.stringify(state), html=liveOverviewCalendar(state);
  assert.match(html,/aria-label="Combined live events and banners calendar"/);
  assert.match(html,/Live Festival/);
  assert.match(html,/Live Hero Banner/);
  assert.doesNotMatch(html,/Secret Unreleased Event|Secret Unreleased Banner/);
  assert.equal((html.match(/data-live-calendar-week="/g)||[]).length,8);
  assert.match(html,/data-live-lane="events"/);
  assert.match(html,/data-live-lane="banners"/);
  assert.doesNotMatch(html,/class="banner-calendar"|class="event-calendar-grid"/);
  assert.equal(JSON.stringify(state),before,'Overview calendar is a pure read-only view');
});
