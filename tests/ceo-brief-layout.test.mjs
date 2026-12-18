import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { initializeNewExecutivePlanning, migrateExecutivePlanning,
  manualPlanningReport, approveExecutivePlan, markExecutiveScopeAmendment,
  saveExecutiveDirectives, validExecutivePlanningState } from '../src/executive-planning.js';
import { liveAttentionTabs } from '../src/live-project-readiness.js';
import { R } from '../src/ui.js';
import { executiveWorkspace, executiveReportView } from '../src/executive-directives-ui.js';
import { createUpdatePlan, previewReleaseVersion } from '../src/release-planning.js';
import { selectLiveTab, selectTab, selectCEOTab, normalizeNavigation } from '../src/navigation.js';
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
  assert.match(html,/Proposed launch scope/);
  assert.doesNotMatch(html,/Content targets|selectDevelopmentTab\('features'\)|Open catalog/);
  assert.match(html,/selectDevelopmentTab\('releases'\)/);
  assert.doesNotMatch(html,/Optional department instructions|ceo-notes|Department notes/);
  assert.match(html,/data-proposal-scope="launch"/);
  assert.match(html,/id="ceo-strategy"/);
  assert.match(html,/id="ceo-quality"/);
  assert.match(html,/id="ceo-workforce"/);
  assert.match(html,/id="ceo-budget"/);
  assert.equal((html.match(/id="ceo-target-/g)||[]).length,3);
  assert.match(html,/toggleCEOProposal\(this,null\)">Edit/);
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
  assert.match(executiveReportView(manualPlanningReport(state),{compact:true}),/Content targets/);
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
  assert.doesNotMatch(html,/Optional department instructions|ceo-notes|Department notes/);
  assert.match(html,/Plan summary/);
  assert.doesNotMatch(html,/id="live-overview"|selectLiveTab\('overview'\)/);
  assert.equal(LIVE_TABS.some(([id])=>id==='overview'),false);
});

test('approved update links to CEO Brief for editing without duplicating planning fields',t=>{
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'Approved scope handoff','major','minor',Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  const planned={...plan.executive.directives,targets:{
    ...plan.executive.directives.targets,features:4,characters:2,weapons:2,events:3}};
  assert.equal(saveExecutiveDirectives(state,planned,plan.id).ok,true);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  state.ui.tab='live';state.ui.liveTab='releases';
  const before=JSON.stringify(state);
  const html=liveScreen();
  assert.equal(JSON.stringify(state),before,'planner rendering does not commission work');
  assert.doesNotMatch(html,/data-release-blueprint="|Approved production plan|data-delegated-scope-gaps/);
  assert.match(html,/Edit planning parameters/);
  assert.ok(html.includes('data-edit-ceo-brief="'+plan.id+'"'));
  assert.ok(html.includes('onclick="reopenReleaseCEOBrief('+plan.id+')"'));
  assert.doesNotMatch(html,/release:planning-parameters|data-release-blueprint-editor|bp-target-|saveReleaseBlueprint/);
  assert.equal((html.match(/data-edit-ceo-brief="/g)||[]).length,1,
    'a single button should handle returning to CEO Brief');
  assert.deepEqual(plan.contentKeys,[],'approved quantities are targets, not fictional jobs');
  const initialState=JSON.stringify(state);
  const brief=executiveWorkspace(state);
  assert.equal(JSON.stringify(state),initialState,'remaining assignments render without altering the save');
  assert.match(brief,/data-ceo-remaining-assignments="/);
  assert.match(brief,/Remaining assignments/);
  assert.match(brief,/data-assignment-key="features"/);
  assert.doesNotMatch(brief,/selectLiveTab\('features'\)|Open catalog/);
  assert.match(brief,/data-assignment-key="characters"/);
  assert.match(brief,/data-assignment-key="events"/);
  assert.match(brief,/0 \/ 4 commissioned/);
  assert.match(brief,/0 \/ 2 commissioned/);
  assert.match(brief,/0 \/ 3 commissioned/);
  assert.match(brief,/No available manager/);
  assert.doesNotMatch(brief,/Approved production plan/);
  assert.equal(plan.executive.approvedReport.directives.targets.features,4);
  assert.equal(validExecutivePlanningState(state),true);
});

test('Release Planner offers returning approved drafts to CEO Brief before QA',t=>{
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'Return to planning','major','minor',Math.floor(state.d/7)+8);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  state.ui.tab='live';state.ui.liveTab='releases';
  const html=liveScreen();
  assert.match(html,/data-edit-ceo-brief="/);
  assert.match(html,/Edit planning parameters/);
  assert.match(html,/reopenReleaseCEOBrief\(/);
  assert.doesNotMatch(html,/data-return-ceo-brief=|Cancel approval · Back to CEO Brief/);
  plan.status='qa';
  assert.doesNotMatch(liveScreen(),/data-edit-ceo-brief="/);
  assert.match(liveScreen(),/data-open-catalog="live"[^>]*>View features/);
});

test('pending CEO approval shows a red ! on the Brief tab and clears only on approval', t => {
  const {state,fields}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'CEO attention test','major','minor',Math.floor(state.d/7)+9);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  state.ui.tab='live';state.ui.liveTab='brief';
  const before=JSON.stringify(state);
  const attention=liveAttentionTabs(state);
  assert.deepEqual(attention.brief,['CEO approval required before production']);
  assert.equal(JSON.stringify(state),before,'attention signals are view-only');
  const extractBrief=() => liveScreen().match(
    /<button[^>]*onclick="selectLiveTab\('brief'\)"[^>]*>[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(extractBrief(),/aria-label="CEO Brief: CEO approval required before production"/);
  assert.match(extractBrief(),/<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  const pending=executiveWorkspace(state);
  assert.match(pending,/data-approval-state="ready"/);
  assert.match(pending,/ceo-review-status is-ready/);
  assert.match(pending,/CEO approval required/);
  assert.match(pending,/class="ceo-brief-fact is-target"/);
  assert.match(pending,/class="ceo-brief-fact is-budget"/);
  assert.match(pending,/class="ceo-brief-fact is-forecast"/);
  assert.match(pending,/class="bt on ceo-brief-primary-action"/);
  assert.match(pending,/Approve &amp; save update plan/);
  R();
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="update"/);
  assert.match(fields.get('#nav').innerHTML,/pending-design-mark/);

  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(liveAttentionTabs(state).brief,undefined);
  assert.doesNotMatch(extractBrief(),/pending-design-mark/);
  assert.match(executiveWorkspace(state),/data-approval-state="approved"/);
  assert.match(executiveWorkspace(state),/ceo-review-status is-approved/);

  assert.equal(markExecutiveScopeAmendment(state,plan),true);
  assert.deepEqual(liveAttentionTabs(state).brief,
    ['CEO reapproval required for amended production plan']);
  assert.match(extractBrief(),/CEO reapproval required/);
  assert.match(extractBrief(),/pending-design-mark/);
  assert.match(executiveWorkspace(state),/CEO reapproval required/);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(liveAttentionTabs(state).brief,undefined);
  assert.doesNotMatch(extractBrief(),/pending-design-mark/);
  plan.status='published';
  assert.equal(liveAttentionTabs(state).brief,undefined);
});

test('Review & approve visually distinguishes blockers and non-blocking manager proposals', t => {
  const {state}=gameFixture(t,0);
  state.g.theme=null;state.g.mechanics=null;
  assert.equal(initializeNewExecutivePlanning(state),true);
  const blocked=executiveWorkspace(state);
  assert.match(blocked,/data-approval-state="blocked"/);
  assert.match(blocked,/ceo-review-status is-blocked/);
  assert.match(blocked,/Before approval · [0-9]+ item/);
  assert.match(blocked,/ceo-brief-primary-action" onclick="approveCEOReport\(null\)" disabled/);
  state.g.theme='fantasy';state.g.mechanics='action-rpg';
  const report=manualPlanningReport(state);
  report.management={sections:[{id:'development',name:'R&D',owner:'manager',
    managerName:'Morgan',targets:{characters:{key:'characters',current:3,alternative:4,
      confidence:'high',explanation:'Recent updates favored larger rosters.'}}}]};
  report.approvals={status:'draft',revision:0};
  const html=executiveReportView(report);
  assert.match(html,/Plan summary/);
  assert.doesNotMatch(html,/data-detail-key="executive:managers"/);
  assert.doesNotMatch(html,/Use proposal|Keep current/,
    'old unsnapshotted advice is read-only until the manager submits a frozen proposal');
  const approved=executiveReportView({...report,approvals:{status:'approved',revision:0}});
  assert.doesNotMatch(approved,/Use proposal|Keep current/);
});

test('prelaunch CEO Brief signals pending authorization without marking a finished plan', t => {
  const {state,fields}=gameFixture(t,0);
  assert.equal(initializeNewExecutivePlanning(state),true);
  state.ui.tab='dev';state.ui.devTab='brief';
  R();
  let nav=fields.get('#main').innerHTML;
  const briefButton=html => html.match(
    /<button[^>]*onclick="selectDevelopmentTab\('brief'\)"[^>]*>[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(briefButton(nav),/pending-design-mark/);
  assert.match(briefButton(nav),/CEO approval required before launch production/);
  assert.match(fields.get('#nav').innerHTML,/pending-design-mark/);
  state.g.theme='fantasy';state.g.mechanics='action-rpg';
  assert.equal(approveExecutivePlan(state).ok,true);
  R();
  nav=fields.get('#main').innerHTML;
  assert.doesNotMatch(briefButton(nav),/pending-design-mark/);
  assert.match(executiveWorkspace(state),/data-approval-state="approved"/);
});

test('CEO Office separates live performance, reviews and decisions into subtabs', t => {
  const {state}=gameFixture(t,3);
  state.hist=[{mau:1200,rev:10000,sat:73},{mau:1300,rev:11000,sat:75}];
  const before=JSON.stringify(state);
  const overview=ceoOfficeScreen();
  assert.equal(JSON.stringify(state),before,'game dashboard must not change the simulation');
  assert.match(overview,/data-ceo-office-section="overview"/);
  assert.match(overview,/Roadmap studio at a glance/);
  assert.match(overview,/aria-label="Combined live events and banners calendar"/);
  assert.match(overview,/ceo-project-launcher/);
  assert.match(overview,/Post-release reviews/);
  assert.doesNotMatch(overview,/data-ceo-live-overview|Recent CEO decisions|data-executive-release-reviews/,
    'other panels should only be mounted in their respective subtabs');
  assert.equal(selectCEOTab('performance'),true);
  const html=ceoOfficeScreen();
  assert.match(html,/data-ceo-office-section="performance"/);
  assert.match(html,/data-ceo-live-overview/);
  assert.match(html,/Live performance/);
  assert.match(html,/data-live-trend="mau"/);
  assert.match(html,/data-live-trend="rev"/);
  assert.match(html,/data-live-trend="sat"/);
  assert.doesNotMatch(html,/ceo-project-launcher|Recent CEO decisions/);
  assert.doesNotMatch(liveScreen(),/data-live-trend="mau"|Combined live events and banners calendar/);
  assert.equal((html.match(/data-ceo-live-overview/g)||[]).length,1,
    'the old dashboard is mounted only once');
  assert.equal(selectCEOTab('reviews'),true);
  assert.match(ceoOfficeScreen(),/data-ceo-office-section="reviews"/);
  assert.match(ceoOfficeScreen(),/Published updates will appear here after release/);
  assert.equal(selectCEOTab('decisions'),true);
  assert.match(ceoOfficeScreen(),/Recent CEO decisions/);
  assert.doesNotMatch(ceoOfficeScreen(),/data-ceo-live-overview|ceo-project-launcher/);
  selectLiveTab('overview');
  assert.equal(state.ui.tab,'ceo','legacy Overview button opens CEO Office');
  assert.equal(state.ui.ceoTab,'performance','legacy Overview route opens the live performance subtab');
});

test('older saved Live Overview route migrates into CEO Office and keeps update preferences', t => {
  const {state}=gameFixture(t,3);
  state.ui={...state.ui,tab:'live',liveTab:'overview',financeTab:'analytics'};
  const snapshot=JSON.stringify(state);
  assert.equal(load(snapshot),true);
  assert.equal(runtime.S.ui.tab,'ceo');
  assert.equal(runtime.S.ui.liveTab,'brief');
  assert.equal(runtime.S.ui.ceoTab,'performance');
  assert.equal(runtime.S.ui.financeTab,'analytics');
  assert.equal(normalizeNavigation(runtime.S).tab,'ceo');
  selectLiveTab('releases');
  assert.equal(runtime.S.ui.tab,'live');
  assert.equal(runtime.S.ui.liveTab,'releases');
  selectTab('ceo');
  assert.equal(runtime.S.ui.tab,'ceo');
});
