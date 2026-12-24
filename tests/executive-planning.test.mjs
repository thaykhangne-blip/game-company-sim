import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { createUpdatePlan, canCommissionForRelease, pendingReleasePlan, saveReleasePlan, startReleaseQA, publishReleasePlan } from '../src/release-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
import { beginProd, planCost } from '../src/development.js';
import { selectTab, selectDevelopmentTab } from '../src/navigation.js';
import { load } from '../src/storage.js';
import { validManagementLegacy } from '../src/management-legacy.js';
import {
  defaultDirectives, initialLiveApproval, initializeNewExecutivePlanning,
  migrateExecutivePlanning, validExecutivePlanningState, investmentForLaunch,
  manualPlanningReport, authorizationFor, isExecutiveAuthorized,
  saveExecutiveDirectives, requestExecutiveRevision, returnReleaseToCEOBrief, markExecutiveScopeAmendment,
  approveExecutivePlan
} from '../src/executive-planning.js';

test('old saves without executive records keep existing active work and migrate as legacy', t => {
  const { state } = gameFixture(t, 3);
  assert.equal(state.executivePlanning, undefined);
  assert.equal(isExecutiveAuthorized(state), true);
  assert.equal(validExecutivePlanningState(state), true);
  migrateExecutivePlanning(state);
  assert.equal(state.executivePlanning.launch.status, 'legacy');
  assert.equal(isExecutiveAuthorized(state), true);
  assert.equal(validExecutivePlanningState(state), true);
  const before = JSON.stringify(state);
  migrateExecutivePlanning(state);
  assert.equal(JSON.stringify(state), before, 'migration is idempotent');
});

test('founder launch requires one executive authorization before the original investment is charged', t => {
  const { state } = gameFixture(t, 0);
  assert.equal(initializeNewExecutivePlanning(state), true);
  assert.equal(initializeNewExecutivePlanning(state), false);
  const before = state.cash;
  const cost = planCost();
  assert.equal(investmentForLaunch(state), cost);
  assert.equal(beginProd(), false, 'direct engine call must respect new approval gate');
  assert.equal(state.cash, before);
  const snapshot = JSON.stringify(state);
  const report = manualPlanningReport(state);
  assert.equal(JSON.stringify(state), snapshot, 'report has no financial side effects');
  assert.equal(report.readyToApprove, true);
  assert.equal(report.financial.plannedInvestment, cost);
  const authorized = approveExecutivePlan(state);
  assert.equal(authorized.ok, true, authorized.error);
  assert.equal(isExecutiveAuthorized(state), true);
  assert.equal(beginProd(), true);
  assert.equal(state.ph, 1);
  assert.equal(state.cash, before - cost);
  const after = state.cash, jobs = Object.keys(state.jobs).length;
  assert.equal(beginProd(), false);
  assert.equal(state.cash, after, 'second approval cannot pay the launch cost twice');
  assert.equal(Object.keys(state.jobs).length, jobs);
  assert.equal(validExecutivePlanningState(state), true);
  assert.equal(validManagementLegacy(state), true);
  assert.ok(state.managementLegacy.entries.some(entry => entry.kind === 'launch-approval'));
});

test('CEO budget and explicit directives can block and then authorize an initial investment', t => {
  const { state } = gameFixture(t, 0);
  initializeNewExecutivePlanning(state);
  const original = defaultDirectives(state);
  const tooSmall = saveExecutiveDirectives(state, { ...original, budget: 1 });
  assert.equal(tooSmall.ok, true);
  assert.equal(manualPlanningReport(state).readyToApprove, false);
  assert.equal(approveExecutivePlan(state).ok, false);
  const realistic = saveExecutiveDirectives(state, {
    ...original, budget: Math.ceil(planCost()),
    strategy: 'roster', quality: 'polish', workforce: 'sustainable',
    notes: 'Prioritize narrative and long-term character quality.'
  });
  assert.equal(realistic.ok, true);
  assert.equal(approveExecutivePlan(state).ok, true);
  assert.equal(state.executivePlanning.launch.approvedReport.directives.strategy, 'roster');
  assert.equal(validExecutivePlanningState(state), true);
});

test('new live updates pause before commissioning and create a valid approved report', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const week = Math.floor(state.d / 7) + 1;
  const created = createUpdatePlan(state, 'Version 2.0 planning', 'major', 'major', week + 8);
  assert.equal(created.ok, true, created.error);
  const plan = created.plan;
  assert.equal(plan.executive.status, 'draft');
  assert.equal(canCommissionForRelease(state, 'feature'), false);
  assert.equal(pendingDecision(state)?.kind, 'executive-approval');
  assert.equal(pendingDecision(state)?.area, 'brief');
  const snapshot = JSON.stringify(state);
  const report = manualPlanningReport(state, plan);
  assert.equal(JSON.stringify(state), snapshot, 'live report is a pure preview');
  assert.equal(report.kind, 'live');
  assert.equal(report.targetWeek, week + 8);
  assert.equal(report.readyToApprove, true);
  const bad = saveExecutiveDirectives(state, { ...plan.executive.directives,
    targets: { ...plan.executive.directives.targets, features: -1 } }, plan.id);
  assert.equal(bad.ok, false);
  const updated = saveExecutiveDirectives(state, { ...plan.executive.directives,
    strategy: 'gameplay', quality: 'polish',
    workforce: 'flexible', budget: 450000,
    targets: { ...plan.executive.directives.targets, features: 5,
      characters: 2, weapons: 2, events: 7 } }, plan.id);
  assert.equal(updated.ok, true, updated.error);
  const approved = approveExecutivePlan(state, plan.id);
  assert.equal(approved.ok, true, approved.error);
  assert.equal(approved.report.directives.strategy, 'gameplay');
  assert.equal(isExecutiveAuthorized(state, plan), true);
  assert.equal(canCommissionForRelease(state, 'feature'), true);
  assert.notEqual(pendingDecision(state)?.kind, 'executive-approval');
  assert.equal(validExecutivePlanningState(state), true);
  assert.equal(validManagementLegacy(state), true);
  assert.equal(approveExecutivePlan(state, plan.id).ok, false,
    'an unchanged production brief cannot be approved twice');
});

test('hotfix and major-series briefs use the actual production constraints', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const hotfix = createUpdatePlan(state,'Bugfix maintenance','hotfix','minor',Math.floor(state.d/7)+8);
  assert.equal(hotfix.ok,true,hotfix.error);
  assert.equal(hotfix.plan.executive.directives.targets.patches,1);
  assert.equal(hotfix.plan.executive.directives.targets.features,0);
  assert.equal(approveExecutivePlan(state,hotfix.plan.id).ok,true,
    'quality patch targets must allow a founder to authorize a hotfix');
  assert.equal(canCommissionForRelease(state,'patch'),true);
  assert.equal(canCommissionForRelease(state,'feature'),false);
  const forbidden = saveExecutiveDirectives(state,{
    ...hotfix.plan.executive.directives,
    targets: {...hotfix.plan.executive.directives.targets,features:1}
  },hotfix.plan.id);
  assert.equal(forbidden.ok,false,'hotfix cannot request new features');
  hotfix.plan.status = 'cancelled';
  const major = createUpdatePlan(state,'Major-series expansion','major','major',Math.floor(state.d/7)+8);
  assert.equal(major.ok,true,major.error);
  const targets = major.plan.executive.directives.targets;
  assert.equal(targets.features,5);
  assert.equal(targets.characters,2);
  assert.equal(targets.weapons,2);
  assert.equal(targets.events,7);
  assert.equal(validExecutivePlanningState(state),true);
});

test('content amendments revoke authorization, preserve existing jobs and require CEO reapproval', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const created = createUpdatePlan(state,'Patch proposal','major','minor',Math.floor(state.d / 7) + 8);
  assert.equal(created.ok, true, created.error);
  const plan = created.plan;
  assert.equal(approveExecutivePlan(state, plan.id).ok, true);
  const beforeCash = state.cash;
  state.jobs.sample = { need: 20, prog: 6, roles: ['eng'] };
  const oldSnapshot = structuredClone(plan.executive.approvedReport);
  assert.equal(markExecutiveScopeAmendment(state, plan), true);
  assert.equal(plan.executive.status, 'revision');
  assert.equal(canCommissionForRelease(state,'feature'), false);
  assert.equal(pendingDecision(state)?.kind,'executive-approval');
  assert.equal(startReleaseQA(state,plan.id).ok,false);
  assert.equal(state.jobs.sample.prog,6);
  assert.equal(state.cash,beforeCash);
  assert.equal(plan.executive.approvedReport.directives.strategy, oldSnapshot.directives.strategy);
  assert.equal(approveExecutivePlan(state, plan.id).ok,true);
  assert.equal(canCommissionForRelease(state, 'feature'), true);
  assert.equal(state.jobs.sample.prog,6);
  assert.equal(validExecutivePlanningState(state), true);
});

test('editing a real release package triggers a CEO amendment without losing production progress', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const started = createUpdatePlan(state,'Version 1.2 scope','major','minor',Math.floor(state.d/7)+9);
  assert.equal(started.ok,true,started.error);
  const plan = started.plan;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  state.updates = [{id:41,type:'patch',name:'Quality patch',done:false,
    commissionPlanId:plan.id,bonus:3}];
  state.jobs['u:41'] = {need:20,prog:7,lb:'Quality patch',roles:['eng'],releaseManaged:true};
  const originalCash = state.cash, progressed = state.jobs['u:41'].prog;
  const result = saveReleasePlan(state,{
    name:plan.name,notes:plan.notes,contentKeys:['u:41']
  },plan.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(plan.executive.status,'revision');
  assert.equal(state.jobs['u:41'].prog,progressed);
  assert.equal(state.cash,originalCash,'reviewing scope does not re-charge commissions');
  assert.equal(canCommissionForRelease(state),false);
  assert.equal(pendingDecision(state)?.kind,'executive-approval');
  assert.equal(startReleaseQA(state,plan.id).ok,false);
  assert.equal(publishReleasePlan(state,plan.id).ok,false);
  const approved = approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.equal(plan.executive.approvedReport.sections.development.length,1);
  assert.equal(plan.executive.approvedReport.sections.development[0].key,'u:41');
  assert.equal(canCommissionForRelease(state),true);
  assert.equal(validExecutivePlanningState(state),true);
});

test('new update release dates cannot be cleared during package amendments', t => {
  const { state } = gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created = createUpdatePlan(state, 'Version with protected date', 'major',
    'minor', Math.floor(state.d/7)+8);
  assert.equal(created.ok,true,created.error);
  const original = created.plan.targetWeek;
  assert.equal(approveExecutivePlan(state,created.plan.id).ok,true);
  const cash = state.cash, earlier = JSON.stringify(created.plan);
  const result = saveReleasePlan(state,{name:created.plan.name,notes:created.plan.notes,
    contentKeys:[],targetWeek:null},created.plan.id);
  assert.equal(result.ok,false);
  assert.equal(created.plan.targetWeek,original);
  assert.equal(JSON.stringify(created.plan),earlier);
  assert.equal(state.cash,cash);
  assert.equal(validExecutivePlanningState(state),true);
});

test('cancel approval returns release draft to CEO Brief without deleting update or production', t => {
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'Go back to CEO Brief','major','minor',Math.floor(state.d/7)+8);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  const approved=structuredClone(plan.executive.approvedReport);
  const originalTargetWeek=plan.targetWeek;
  const money=state.cash;
  state.jobs.sample={need:18,prog:7,roles:['eng']};
  const reopened=returnReleaseToCEOBrief(state,plan.id);
  assert.equal(reopened.ok,true,reopened.error);
  assert.equal(plan.status,'draft');
  assert.equal(plan.executive.status,'revision');
  assert.deepEqual(plan.executive.approvedReport,approved,'prior approval stays in history');
  assert.equal(plan.targetWeek,originalTargetWeek);
  assert.equal(state.jobs.sample.prog,7);
  assert.equal(state.cash,money);
  assert.ok(state.releasePlans.includes(plan));
  assert.equal(canCommissionForRelease(state,'feature'),false);
  assert.equal(pendingDecision(state)?.kind,'executive-approval');
  assert.equal(returnReleaseToCEOBrief(state,plan.id).ok,true,'repeating navigation is idempotent');
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(plan.executive.status,'approved');
  assert.equal(canCommissionForRelease(state,'feature'),true);
  assert.equal(validExecutivePlanningState(state),true);
  plan.status='qa';
  const unchanged=JSON.stringify(plan.executive);
  assert.equal(returnReleaseToCEOBrief(state,plan.id).ok,false,
    'once release QA starts the CEO cannot cancel approval');
  assert.equal(JSON.stringify(plan.executive),unchanged);
});

test('reviewing approved directives requests an explicit revision rather than silently changing production', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const created = createUpdatePlan(state,'Revision proposal','major','minor',Math.floor(state.d/7)+7);
  assert.equal(created.ok,true,created.error);
  const plan = created.plan;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(requestExecutiveRevision(state,plan.id).ok,true);
  assert.equal(plan.executive.status,'revision');
  const revision = plan.executive.revision;
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(plan.executive.approvedRevision,revision);
  assert.equal(plan.executive.status,'approved');
});

test('CEO Office shows the game overview; launch brief owns editable planning', t => {
  const { state, fields } = gameFixture(t, 0);
  initializeNewExecutivePlanning(state);
  selectTab('ceo');
  const office = fields.get('#main').innerHTML;
  assert.match(office,/Roadmap studio at a glance/);
  assert.match(office,/aria-label="Active project"/);
  assert.match(office,/Open Launch-a-Game/);
  assert.doesNotMatch(office,/ceo-target-features|Save directives/);
  selectDevelopmentTab('brief');
  const html = fields.get('#main').innerHTML;
  assert.match(html,/Direction &amp; budget/);
  assert.match(html,/Plan summary/);
  assert.match(html,/Approve &amp; save launch plan/);
  assert.match(html,/toggleCEOProposal\(this,null\)">Edit/);
  assert.match(html,/data-proposal-target="features"/);
  assert.equal(state.executivePlanning.launch.status,'draft');
});

test('approved CEO decisions survive save/reload, and invalid stored approval data is rejected', t => {
  const { state } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  const result = createUpdatePlan(state,'Saved approval','major','minor',Math.floor(state.d/7)+8);
  assert.equal(result.ok,true,result.error);
  assert.equal(approveExecutivePlan(state,result.plan.id).ok,true);
  const serialized = JSON.stringify(state);
  assert.equal(load(serialized),true);
  const restored = runtime.S;
  const plan = pendingReleasePlan(restored);
  assert.equal(plan.executive.status,'approved');
  assert.equal(plan.executive.approvedReport.kind,'live');
  assert.equal(validExecutivePlanningState(restored),true);
  plan.executive.approvedRevision = -1;
  assert.equal(validExecutivePlanningState(restored),false);
  plan.executive.approvedRevision = plan.executive.revision;
  plan.executive.directives.targets.features = -20;
  assert.equal(validExecutivePlanningState(restored),false);
});
