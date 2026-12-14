import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { initializeNewExecutivePlanning, migrateExecutivePlanning,
  manualPlanningReport } from '../src/executive-planning.js';
import { executiveWorkspace, executiveReportView } from '../src/executive-directives-ui.js';
import { createUpdatePlan, previewReleaseVersion } from '../src/release-planning.js';
import { selectLiveTab, selectTab, normalizeNavigation } from '../src/navigation.js';
import { projectTab } from '../src/department-navigation.js';
import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import { liveScreen, LIVE_TABS } from '../src/live-ui.js';
import { load } from '../src/storage.js';

test('CEO Brief exposes direction, scope and approval without duplicate manager cards', t => {
  const {state}=gameFixture(t,0);
  state.g.theme=null;state.g.mechanics=null;
  assert.equal(initializeNewExecutivePlanning(state),true);
  const before=JSON.stringify(state);
  const html=executiveWorkspace(state);
  assert.equal(JSON.stringify(state),before,'the executive UI must be a pure preview');
  assert.match(html,/<h2>CEO Brief<\/h2>/);
  assert.match(html,/data-ceo-directives="launch"/);
  assert.match(html,/Direction &amp; budget/);
  assert.match(html,/Content targets/);
  assert.match(html,/Optional department instructions/);
  assert.match(html,/data-detail-key="executive:notes"/);
  assert.match(html,/id="ceo-strategy"/);
  assert.match(html,/id="ceo-quality"/);
  assert.match(html,/id="ceo-workforce"/);
  assert.match(html,/id="ceo-budget"/);
  assert.equal((html.match(/id="ceo-target-/g)||[]).length,6);
  assert.match(html,/Save direction/);
  assert.match(html,/Review &amp; approve/);
  assert.match(html,/Plan summary/);
  assert.match(html,/data-executive-report="launch"/);
  assert.match(html,/data-detail-key="executive:forecast"/);
  assert.doesNotMatch(html,/executive-manager-grid|1\. CEO Directives|2\. Executive Review/);
  assert.match(html,/Choose your game theme and mechanics/);
  assert.match(html,/onclick="approveCEOReport\(null\)" disabled>Approve &amp; save launch plan/);
  state.g.theme='fantasy';state.g.mechanics='action-rpg';
  const ready=executiveWorkspace(state);
  assert.match(ready,/Approve &amp; save launch plan/);
  assert.doesNotMatch(ready,/onclick="approveCEOReport\(null\)" disabled>Approve &amp; save launch plan/);
  assert.match(executiveReportView(manualPlanningReport(state),{compact:true}),/Plan summary/);
  assert.doesNotMatch(executiveReportView(manualPlanningReport(state),{compact:true}),
    /Staffing &amp; production details/);
});

test('live project labels show calculated version, not Live Operations or a custom name', t => {
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const week=Math.floor(state.d/7)+1;
  const created=createUpdatePlan(state,'Frostbound Chapter','major','major',week+8);
  assert.equal(created.ok,true,created.error);
  state.ui.tab='live';state.ui.liveTab='brief';
  const version=previewReleaseVersion(state,created.plan.contentKeys,
    created.plan.updateKind,created.plan.versionBump);
  assert.match(version,/^[0-9]+[.][0-9]+[.][0-9]+$/);
  const nav=projectTab(state);
  assert.match(nav,new RegExp('Update '+version.replaceAll('.','[.]')));
  assert.doesNotMatch(nav,/📦 Frostbound Chapter|📁 Live Operations/);
  const html=liveScreen();
  assert.match(html,new RegExp('<h2>Update '+version.replaceAll('.','[.]')+'<\/h2>'));
  assert.doesNotMatch(html,/<h2>.*Live Operations<\/h2>/);
  assert.match(html,/data-ceo-directives="live"/);
  assert.match(html,/Plan summary/);
  assert.doesNotMatch(html,/id="live-overview"|selectLiveTab\('overview'\)/);
  assert.equal(LIVE_TABS.some(([id])=>id==='overview'),false);
});

test('live performance and events calendar live under CEO Office, not the Update tab', t => {
  const {state}=gameFixture(t,3);
  state.hist=[{mau:1200,rev:10000,sat:73},{mau:1300,rev:11000,sat:75}];
  const before=JSON.stringify(state);
  const html=ceoOfficeScreen();
  assert.equal(JSON.stringify(state),before,'company dashboard must not change the simulation');
  assert.match(html,/data-ceo-live-overview/);
  assert.match(html,/Live performance/);
  assert.match(html,/data-live-trend="mau"/);
  assert.match(html,/data-live-trend="rev"/);
  assert.match(html,/data-live-trend="sat"/);
  assert.match(html,/aria-label="Combined live events and banners calendar"/);
  assert.match(html,/ceo-project-launcher/);
  assert.match(html,/Recent CEO decisions/);
  assert.doesNotMatch(liveScreen(),/data-live-trend="mau"|Combined live events and banners calendar/);
  const noOverview=ceoOfficeScreen();
  assert.equal((noOverview.match(/data-ceo-live-overview/g)||[]).length,1,
    'the old dashboard is mounted only once');
  selectLiveTab('overview');
  assert.equal(state.ui.tab,'ceo','legacy Overview button opens CEO Office');
});

test('older saved Live Overview route migrates into CEO Office and keeps update preferences', t => {
  const {state}=gameFixture(t,3);
  state.ui={...state.ui,tab:'live',liveTab:'overview',financeTab:'analytics'};
  const snapshot=JSON.stringify(state);
  assert.equal(load(snapshot),true);
  assert.equal(runtime.S.ui.tab,'ceo');
  assert.equal(runtime.S.ui.liveTab,'brief');
  assert.equal(runtime.S.ui.financeTab,'analytics');
  assert.equal(normalizeNavigation(runtime.S).tab,'ceo');
  selectLiveTab('releases');
  assert.equal(runtime.S.ui.tab,'live');
  assert.equal(runtime.S.ui.liveTab,'releases');
  selectTab('ceo');
  assert.equal(runtime.S.ui.tab,'ceo');
});
