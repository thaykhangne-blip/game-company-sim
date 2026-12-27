import { bannerDrafts, removeBannerDraft } from '../src/banner-drafts.js';
import { developmentCost } from '../src/development-costs.js';
import { planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/state.js';
import { LIVE_FEATURES, UPDATE_TYPES } from '../src/config.js';
import { RESEARCH, researchStatus, unlockResearch, canDevelopFeature } from '../src/research.js';
import { ADVANCED_FEATURES, researchProductionQuote, validResearchProductionSnapshot, researchUnlockBudget } from '../src/research-progression.js';
import { commissionUpdate as rawCommissionUpdate, work } from '../src/simulation.js';
import { currentStage } from '../src/development.js';
import { improve as rawImprove, improvementQuote } from './legacy-improvement.mjs';
import { stageCatalog, approveDesign, quoteDesign } from '../src/design.js';
import { rosterCatalog, approveRosterStage } from '../src/roster-production.js';
import { commission as rawCommission, rosterSpec, rosterQuote } from '../src/roster.js';
import { saveReleasePlan as rawSaveReleasePlan, startReleaseQA, completeReleaseQA, releaseReadiness, publishReleasePlan, validReleasePlanningState } from '../src/release-planning.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { migrateExecutivePlanning,approveExecutivePlan,saveExecutiveDirectives } from '../src/executive-planning.js';
import { createUpdatePlan,setReleaseBannerLinked } from '../src/release-planning.js';
import { toggleFeaturePick } from '../src/live-feature-plan.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { saveBanner } from '../src/banners.js';
import { initialLaunchRelease } from '../src/releases.js';
import { updatesScreen } from '../src/updates-ui.js';
import { researchScreen } from '../src/training-ui.js';
import { load } from '../src/storage.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const commissionUpdate = (...args) => { planBeforeCommission(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const commission = (...args) => { planBeforeCommission(runtime.S, 'roster'); return rawCommission(...args); };
const improve = (...args) => { planBeforeCommission(runtime.S, 'improvement'); return rawImprove(...args); };
const saveReleasePlan = (...args) => savePlannedRelease(...args);
const week = state => Math.floor(state.d / 7) + 1;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' should equal ' + expected);
function research(state, ...ids) {
  for (const id of ids) { const result = unlockResearch(state, id); assert.equal(result.ok, true, result.error); }
}
function unlockPath(state, id) {
  const budget = researchUnlockBudget(state, id, RESEARCH);
  assert.equal(budget.ok, true); research(state, ...budget.path);
}
function develop(state, key) {
  for (let count = 0; state.jobs[key] && !state.jobs[key].releaseReady && count < 150; count++) {
    const job = state.jobs[key], active = currentStage(job);
    assert.ok(active, key + ' needs an unfinished stage');
    if (!active.stage.approved) {
      const roster = key.startsWith('r:'), catalog = roster ? rosterCatalog(job, active.index) : stageCatalog(key, job, active.index);
      const option = catalog.options.find(option => option.cost === 0);
      const result = roster ? approveRosterStage(state, job.itemId, active.index, option.id, 'balanced') :
        approveDesign(state, key, active.index, option.id, 'balanced');
      assert.equal(result.ok, true, result.error);
    }
    state.d += 7; work();
  }
  assert.ok(!state.jobs[key] || state.jobs[key].releaseReady, key + ' should finish production');
}
function planFor(state, contentKeys) {
  const result = saveReleasePlan(state, { name: 'Research-funded release', notes: 'New work with its saved research benefits.',
    contentKeys, targetWeek: null });
  assert.equal(result.ok, true, result.error);
  return result.plan;
}
function finishQA(state, plan) {
  if (!state.jobs['releaseqa:' + plan.id]) assert.equal(startReleaseQA(state, plan.id).ok, true);
  for (let count = 0; state.jobs['releaseqa:' + plan.id] && count < 100; count++) { state.d += 7; work(); }
  assert.equal(state.jobs['releaseqa:' + plan.id], undefined);
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  // A newly created CEO-approved update has a fixed minimum six-week lead time
  // and a date chosen during planning. Legacy releases can still publish in
  // their current week. Advance this test-only timeline instead of bypassing
  // the real date validation or undoing the production plan.
  const releaseWeek = Math.max(week(state), plan.minimumReleaseWeek || 0,
    plan.minimumReleaseWeek ? plan.targetWeek || 0 : 0);
  if (plan.minimumReleaseWeek && week(state) < releaseWeek)
    state.d = 7 * (releaseWeek - 1);
  const setup = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: false, targetWeek: releaseWeek }, plan.id);
  assert.equal(setup.ok, true, setup.error);
}
function rosterFields(fields, name) {
  for (const [key, value] of Object.entries({ '#rn': name, '#rc': '0', '#rr': 'Damage', '#rt': 'Sword',
    '#rs': 'Heroic', '#rl': 'A researched design.', '#re': 'Flame' })) fields.set(key, { value });
  fields.set('#rq', { innerHTML: '', textContent: '' }); fields.set('#roster-commission-error', { textContent: '' });
}

test('advanced feature prerequisites gate the real commission action, then unlock ten concrete pipelines', t => {
  const { state } = gameFixture(t); state.research.points = state.research.earned = 3000;
  research(state, 'events', 'feature-lab');
  assert.equal(RESEARCH.length, 341); assert.ok(LIVE_FEATURES.length >= 24, 'the expanded feature library includes the advanced research unlocks');
  for (const feature of ADVANCED_FEATURES) {
    const before = { cash: state.cash, jobs: structuredClone(state.jobs), updates: structuredClone(state.updates), updateId: state.updateId };
    assert.equal(canDevelopFeature(state, feature.id), false);
    assert.equal(commissionUpdate('feature', feature.id), false);
    assert.deepEqual({ cash: state.cash, jobs: state.jobs, updates: state.updates, updateId: state.updateId }, before);
    assert.match(state.ui.updateError, /Complete/);
    unlockPath(state, feature.research);
    assert.equal(canDevelopFeature(state, feature.id), true);
    assert.equal(commissionUpdate('feature', feature.id), true);
    const update = state.updates.at(-1), job = state.jobs['u:' + update.id];
    assert.equal(update.featureId, feature.id);
    assert.deepEqual(job.stages.map(stage => stage.name), feature.stages.map(([name]) => name));
    assert.equal(job.designGroup, 'update:feature');
    job.stages.forEach((stage, index) => {
      assert.ok(stage.approved);
      assert.equal(stageCatalog('u:' + update.id, job, index), null);
    });
    assert.equal(job.researchSnapshot.workMultiplier, .95);
    assert.equal(commissionUpdate('feature', feature.id), false);
  }
  const points = state.research.points;
  assert.equal(unlockResearch(state, 'character-bonds').ok, false); assert.equal(state.research.points, points);
  assert.equal(commissionUpdate('__proto__'), false); assert.equal(commissionUpdate(new String('event')), false);
  assert.equal(canDevelopFeature(state, 'unknown'), false);
});

test('real update and improvement commissions use current quotes once and preserve earlier work', t => {
  const { state } = gameFixture(t); state.research.points = state.research.earned = 500;
  research(state, 'events'); commissionUpdate('event');
  const original = structuredClone(state.jobs['u:1']);
  research(state, 'production-tooling', 'event-operations');
  assert.deepEqual(state.jobs['u:1'], original, 'purchasing research does not resize an existing update');
  const quote = researchProductionQuote(state, 'event', developmentCost(state, UPDATE_TYPES.event.cost), UPDATE_TYPES.event.need);
  assert.equal(quote.cost, 24300); assert.equal(quote.need, 22.8);
  state.cash = quote.cost;
  assert.match(updatesScreen(), /Event formats/); assert.match(updatesScreen(), /Combat challenge/);
  assert.equal(commissionUpdate('event'), true); assert.equal(state.cash, 0);
  const job = state.jobs['u:2'];
  assert.deepEqual(job.researchSnapshot, quote); assert.deepEqual(state.updates[1].researchSnapshot, quote);
  near(job.stages.reduce((sum, stage) => sum + stage.need, 0), quote.need);
  const saved = structuredClone(job.researchSnapshot), catalog = stageCatalog('u:2', job, 0);
  const option = catalog.options.find(option => option.cost === 0), stageQuote = quoteDesign(state, 'u:2', 0, option.id, 'balanced');
  assert.equal(stageQuote.baseNeed, quote.need * .25);
  assert.equal(approveDesign(state, 'u:2', 0, option.id, 'balanced').ok, true);
  assert.deepEqual(job.researchSnapshot, saved, 'stage choices do not apply the commission discount again');
  state.cash = 100000;
  const improvement = improvementQuote(state, 'gameplay');
  assert.equal(improvement.cost, 72000); assert.equal(improvement.need, 47.5);
  assert.equal(improve('gameplay'), true);
  assert.deepEqual(state.jobs['i:gameplay'].researchSnapshot, improvement);
  near(state.jobs['i:gameplay'].stages.reduce((sum, stage) => sum + stage.baseNeed, 0), 47.5);
  const snapshot = JSON.stringify(state.jobs);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(JSON.stringify(runtime.S.jobs), snapshot);
});

test('roster quote and commissioning share the 12.6% workload benefit without changing existing characters', t => {
  const { state, fields } = gameFixture(t); state.research.points = state.research.earned = 500;
  research(state, 'roster-expansion'); rosterFields(fields, 'Before tooling'); commission('4c');
  const existing = structuredClone(state.jobs['r:1']);
  research(state, 'production-tooling', 'roster-tooling');
  assert.deepEqual(state.jobs['r:1'], existing); assert.equal(state.items[0].need, 8);
  rosterFields(fields, 'Researched hero');
  const quote = rosterSpec('4c');
  assert.equal(quote.need, 6.992); assert.equal(quote.cost, 9000);
  assert.equal(quote.researchSnapshot.workMultiplier, .874);
  rosterQuote('4c'); assert.match(fields.get('#rq').innerHTML, /6\.992 pts/);
  assert.match(fields.get('#rq').innerHTML, /from 8 to 6\.992 work points/);
  const cash = state.cash; commission('4c');
  assert.equal(state.cash, cash - quote.cost);
  assert.deepEqual(state.items[1].researchSnapshot, quote.researchSnapshot);
  assert.deepEqual(state.jobs['r:2'].researchSnapshot, quote.researchSnapshot);
  near(state.jobs['r:2'].stages.reduce((sum, stage) => sum + stage.need, 0), 6.992);
  rosterFields(fields, 'Researched weapon');
  rosterQuote('4w');
  assert.match(fields.get('#rq').innerHTML, /4\.37 pts/);
  assert.match(fields.get('#rq').innerHTML, /from 5 to 4\.37 work points/);
  commission('4w');
  assert.equal(state.items[2].need, 4.37); assert.equal(state.jobs['r:3'].researchSnapshot.kind, 'weapon');
  assert.equal(state.items[2].element, undefined);
});

test('QA automation only affects new QA starts; running and passed commitments survive unlocks and saves', t => {
  let { state } = gameFixture(t); state.research.points = state.research.earned = 500;
  commissionUpdate('patch'); develop(state, 'u:1');
  const oldPlan = planFor(state, ['u:1']); startReleaseQA(state, oldPlan.id);
  state.jobs['releaseqa:' + oldPlan.id].prog = 4;
  assert.equal(oldPlan.qa.workMultiplier, 1);
  // A v0.8.16–17 save retained QA need without the newer snapshot fields.
  delete oldPlan.qa.baseNeed; delete oldPlan.qa.workMultiplier; delete oldPlan.qa.sources;
  delete state.jobs['releaseqa:' + oldPlan.id].researchSnapshot;
  const oldQA = structuredClone(state.jobs['releaseqa:' + oldPlan.id]);
  research(state, 'production-tooling', 'qa-automation');
  assert.deepEqual(state.jobs['releaseqa:' + oldPlan.id], oldQA);
  assert.equal(releaseReadiness(state, oldPlan).qa.need, 10);
  assert.equal(oldPlan.qa.workMultiplier, undefined);
  assert.equal(load(JSON.stringify(state)), true); state = runtime.S;
  const restored = state.releasePlans.find(plan => plan.id === oldPlan.id);
  assert.equal(releaseReadiness(state, restored).qa.need, 10);
  finishQA(state, restored); assert.equal(restored.qa.need, 10);
  assert.equal(publishReleasePlan(state, restored.id).ok, true);
  commissionUpdate('patch'); develop(state, 'u:2');
  const plan = planFor(state, ['u:2']);
  assert.equal(releaseReadiness(state, plan).qa.need, 9, 'preview uses the research that will be committed at start');
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  assert.deepEqual({ need: plan.qa.need, baseNeed: plan.qa.baseNeed, workMultiplier: plan.qa.workMultiplier, sources: plan.qa.sources },
    { need: 9, baseNeed: 10, workMultiplier: .9, sources: ['qa-automation'] });
  assert.equal(state.jobs['releaseqa:' + plan.id].researchSnapshot.need, 9);
  assert.equal(completeReleaseQA(state, plan.id).ok, false);
  finishQA(state, plan); const passed = structuredClone(plan.qa);
  assert.equal(saveReleasePlan(state, { ...plan, name: 'New notes, same QA', notes: 'Updated notes.' }, plan.id).ok, true);
  assert.deepEqual(plan.qa, passed);
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.releasePlans.at(-1).qa.need, 9);
});

test('several real patch publications fund production research while every release reward remains once-only', t => {
  const { state, fields } = gameFixture(t); initialLaunchRelease(state);
  research(state, 'production-tooling'); assert.equal(state.research.points, 5);
  for (let release = 1; release <= 8; release++) {
    assert.equal(commissionUpdate('patch'), true); develop(state, 'u:' + release);
    const plan = planFor(state, ['u:' + release]); finishQA(state, plan);
    const result = publishReleasePlan(state, plan.id);
    assert.equal(result.ok, true); assert.equal(result.release.researchPoints, 10);
    const points = state.research.points;
    assert.equal(publishReleasePlan(state, plan.id).ok, false); assert.equal(state.research.points, points);
    if (release === 4) research(state, 'roster-expansion');
  }
  assert.equal(state.research.points, 75);
  research(state, 'roster-tooling'); assert.equal(state.research.points, 20);
  rosterFields(fields, 'Cycle-funded hero'); commission('4c');
  assert.equal(state.items[0].need, 6.992);
  assert.equal(state.releases.length, 9); assert.equal(state.research.earned, 120);
  assert.equal(commissionUpdate('patch'), true, 'low RP still permits affordable baseline production');
});

test('an advanced feature goes through real stages, QA and complete modern publication before its single reward', t => {
  const { state } = gameFixture(t); state.research.points = state.research.earned = 1000;
  unlockPath(state, 'branching-narratives'); research(state, 'production-tooling', 'qa-automation','roster-expansion','signature-weapons');
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);migrateExecutivePlanning(state);
  const development=state.staff.employees.find(e=>e.role==='des');
  const operations=state.staff.employees.find(e=>e.role==='cm');
  state.organization.assignments[operations.id]='operations';
  assert.equal(appointManager(state,'development',development.id).ok,true);
  assert.equal(appointManager(state,'operations',operations.id).ok,true);
  const created=createUpdatePlan(state,'Research-funded release','major','minor',week(state)+30);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  const scopes={...plan.executive.directives,targets:{features:1,patches:0,characters:1,weapons:1,events:1,improvements:0},
    goals:{cosmetics:0,endgame:0,promotions:0,marketing:0,livestream:0,bugfix:0}};
  assert.equal(saveExecutiveDirectives(state,scopes,plan.id).ok,true);
  assert.equal(toggleFeaturePick(state,plan,'branching-quests').ok,true);
  const before=state.research.points;
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const update=state.updates.find(u=>u.featureId==='branching-quests');
  assert.ok(update);
  // Run actual work for the named feature, flagship, hero and signature.
  // Managers approved every production stage through the CEO handoff.
  for(let count=0;count<100&&!releaseReadiness(state,plan).contentReady;count++){state.d+=7;work();}
  assert.equal(update.done,false);assert.equal(state.research.points,before);
  assert.equal(releaseReadiness(state,plan).contentReady,true,releaseReadiness(state,plan).reason);
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  for(let count=0;count<100&&!releaseReadiness(state,plan).qaPassed;count++){state.d+=7;work();}
  assert.equal(releaseReadiness(state,plan).qaPassed,true);
  assert.equal(state.research.points,before);
  const date=Math.max(week(state),plan.targetWeek);
  const weapon=state.items.find(i=>i.t==='5w');
  const draft=bannerDrafts(state).find(row=>row.kind==='weapon' && row.pool[0]===weapon.id);
  assert.ok(draft?.managerId);
  const manual={kind:'weapon',name:weapon.n,pool:[weapon.id],s:date,w:2};
  assert.match(saveBanner(state,manual).error,/already assigned/);
  assert.equal(removeBannerDraft(state,draft.id).ok,true);
  const banner=saveBanner(state,manual);
  assert.equal(banner.ok,true,banner.error);
  assert.equal(setReleaseBannerLinked(state,plan.id,banner.banner.id,true).ok,true);
  for(const event of state.updates.filter(u=>u.type==='event'))
    assert.equal(setEventWeek(state,event.id,date).ok,true);
  state.d=7*(date-1);
  const result=publishReleasePlan(state,plan.id);
  assert.equal(result.ok,true,result.error);
  const expected=30+18+12+8;
  assert.equal(result.release.researchPoints,expected);
  assert.equal(update.done,true); assert.equal(state.research.points,before+expected);
  assert.equal(update.production.stages.length,4);assert.equal(update.researchSnapshot.need,38);
  assert.equal(publishReleasePlan(state,plan.id).ok,false,'publication cannot award RP twice');
  // The next legitimate manager-approved package can spend its own budget.
  // Only the duplicate named feature request must remain charge-free.
  planBeforeCommission(state,'feature');
  const cash=state.cash;
  assert.equal(rawCommissionUpdate('feature','branching-quests'),false);assert.equal(state.cash,cash);
  assert.equal(load(JSON.stringify(state)),true);work();
  assert.equal(runtime.S.research.points,before+expected);assert.equal(runtime.S.releases.length,1);
});

test('Training displays branch budgets and concrete benefits without changing research or game state', t => {
  const { state } = gameFixture(t); state.research.points = state.research.earned = 40;
  state.ui.researchFocus='studio';
  const before = JSON.stringify(state), html = researchScreen();
  for (const label of ['Production methods', 'Roster development', 'Live operations', 'Game systems and stories',
    'Bond stories', 'Branching quests', 'Cooperative raids', 'Endless expeditions', 'View unlock path', 'Remaining path: 250 RP', 'Studio research']) {
    assert.ok(html.includes(label), label + ' appears in Training');
  }
  assert.match(html, /12\.6%/); assert.match(html, /10% less engineer work/);
  assert.match(html, /data-detail-key="research-path:character-bonds"/);
  assert.equal(JSON.stringify(state), before);
  assert.equal(researchStatus(state, 'character-bonds').available, false);
  assert.equal(researchStatus(state, 'production-tooling').available, true);
});

test('corrupt research snapshots reject imports and legacy jobs retain their original workload', t => {
  const { state } = gameFixture(t); state.research.points = state.research.earned = 500;
  research(state, 'events', 'production-tooling', 'event-operations'); commissionUpdate('event');
  assert.equal(validResearchProductionSnapshot(state.jobs['u:1'].researchSnapshot), true);
  const original = runtime.S;
  for (const change of [snapshot => { snapshot.workMultiplier = .1; }, snapshot => { snapshot.need = 0; },
    snapshot => { snapshot.sources = []; }, snapshot => { snapshot.cost = -1; }]) {
    const backup = structuredClone(state); change(backup.jobs['u:1'].researchSnapshot);
    const current = JSON.stringify(runtime.S);
    assert.equal(load(JSON.stringify(backup)), false); assert.equal(runtime.S, original); assert.equal(JSON.stringify(runtime.S), current);
  }
  const old = structuredClone(state); delete old.jobs['u:1'].researchSnapshot; delete old.updates[0].researchSnapshot;
  old.jobs['u:1'].need = 24;
  old.jobs['u:1'].stages = UPDATE_TYPES.event.stages.map(([name, role, weight]) => ({ name, role, need: 24 * weight / 100, baseNeed: 24 * weight / 100 }));
  assert.equal(load(JSON.stringify(old)), true);
  assert.equal(runtime.S.jobs['u:1'].need, 24); assert.equal(runtime.S.jobs['u:1'].researchSnapshot, undefined);
});
