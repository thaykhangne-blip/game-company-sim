import { planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, wk } from '../src/state.js';
import { commissionUpdate as rawCommissionUpdate, work } from '../src/simulation.js';
import { currentStage } from '../src/development.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { unlockResearch } from '../src/research.js';
import { saveReleasePlan as rawSaveReleasePlan, startReleaseQA, publishReleasePlan, releaseReadiness } from '../src/release-planning.js';
import { migrateStaffState, upgradeFacility, staffEffects, dismissEmployee, trainEmployee } from '../src/studio-staff.js';
import { qualityPriorityPreview, qualityOverview, stageQualityFeedback } from '../src/quality-ui.js';
import { facilitiesScreen } from '../src/staff-ui.js';
import { launchForecast } from '../src/release-forecast.js';
import { productionWindow } from '../src/update-timing.js';
import { load } from '../src/storage.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const commissionUpdate = (...args) => { planBeforeCommission(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const saveReleasePlan = (...args) => savePlannedRelease(...args);
function approve(state, key, priority = 'balanced') {
  const job = state.jobs[key], active = currentStage(job);
  if (!active || active.stage.approved) return;
  const option = stageCatalog(key, job, active.index).options.find(option => option.cost === 0);
  assert.equal(approveDesign(state, key, active.index, option.id, priority).ok, true);
}

test('actual production tests apply each QA lab level in percentage points, including the thorough-test floor', t => {
  const { state } = gameFixture(t); migrateStaffState(state);
  const baseline = structuredClone(state);
  for (const priority of ['balanced', 'player-care']) {
    for (let level = 0; level <= 3; level++) {
      runtime.S = structuredClone(baseline);
      const current = runtime.S;
      for (let next = 0; next < level; next++) assert.equal(upgradeFacility(current, 'qa').ok, true);
      assert.equal(staffEffects(current).qualityBonus, level * 3);
      current.research.unlocked.events=true;
      assert.equal(commissionUpdate('event'), true);
      const job = current.jobs['u:1']; approve(current, 'u:1', priority);
      work();
      const test = job.stages[0].qualityTest;
      assert.ok(test, 'the real work boundary records its quality test');
      const expected = Math.max(.01, (priority === 'balanced' ? .15 : .05) - level * .03);
      assert.ok(Math.abs(test.risk - expected) < 1e-8, 'facility points are divided by100 exactly once');
      const savedRisk = test.risk;
      if (level < 3) {
        assert.equal(upgradeFacility(current, 'qa').ok, true);
        assert.equal(test.risk, savedRisk, 'a later lab upgrade cannot reroll or rewrite an existing test');
      }
      assert.ok(stageQualityFeedback(job, 0).includes('defect risk at test time'));
    }
  }
});

test('QA lab risk reduction and researched decimal release-QA work compose through real completion and reload', t => {
  const { state } = gameFixture(t); migrateStaffState(state);
  state.research.points = state.research.earned = 100;
  for (const topic of ['production-tooling', 'qa-automation']) assert.equal(unlockResearch(state, topic).ok, true);
  for (let level = 0; level < 3; level++) assert.equal(upgradeFacility(state, 'qa').ok, true);
  commissionUpdate('patch'); commissionUpdate('patch');
  const keys = ['u:1', 'u:2'];
  for (let cycle = 0; keys.some(key => !state.jobs[key].releaseReady) && cycle < 60; cycle++) {
    keys.forEach(key => approve(state, key)); state.d += 7; work();
  }
  assert.ok(keys.every(key => state.jobs[key].releaseReady));
  const draft = saveReleasePlan(state, { name: 'Researched QA lab release', contentKeys: keys, targetWeek: null });
  assert.equal(draft.ok, true, draft.error);
  const plan = draft.plan;
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const qa = state.jobs['releaseqa:' + plan.id];
  assert.equal(plan.qa.need, 10.8);
  // One engineer in training keeps both runs below the QA work cap.
  let ordinary;
  for (const level of [3,10]) {
    const copy = runtime.S = structuredClone(state);
    copy.staff.facilities.qa = level;
    const job = copy.jobs['releaseqa:' + plan.id];
    const [trainee, ...others] = copy.staff.employees.filter(e => e.role === 'eng');
    for (const engineer of others) assert.equal(dismissEmployee(copy, engineer.id).ok, true);
    assert.equal(trainEmployee(copy, trainee.id).ok, true);
    work();
    assert.ok(job.prog > 0 && job.prog < job.need);
    if (level === 3) ordinary = job.prog;
    else assert.ok(Math.abs(job.prog - 1.35 * ordinary) < 1e-8);
  }
  runtime.S = state;
  state.d += 7; work();
  assert.equal(qa.qualityTest.risk, .06, 'release QA receives the same9percentage-point reduction');
  for (let cycle = 0; state.jobs['releaseqa:' + plan.id] && cycle < 4; cycle++) { state.d += 7; work(); }
  assert.equal(releaseReadiness(state, plan).qaPassed, true);
  assert.equal(plan.qa.need, 10.8, 'lab level never multiplies the researched workload');
  assert.equal(plan.qa.quality.risk, .06);
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S;
  assert.equal(restored.releasePlans[0].qa.quality.risk, .06);
  const final = restored.releasePlans.find(entry => entry.id === plan.id);
  const setup = saveReleasePlan(restored, { name: final.name, notes: final.notes,
    contentKeys: [...final.contentKeys], bannerChoice: false, targetWeek: wk() }, plan.id);
  assert.equal(setup.ok, true, setup.error);
  const pointsBeforeRelease = restored.research.points;
  assert.equal(publishReleasePlan(restored, plan.id).ok, true);
  assert.equal(restored.research.points - pointsBeforeRelease, 20, 'two patches award 10 RP each');
  assert.equal(restored.releases.length, 1);
});

test('testing previews and facility benefits explain the active lab risk without changing saved state', t => {
  const { state } = gameFixture(t); migrateStaffState(state);
  for (let level = 0; level < 3; level++) upgradeFacility(state, 'qa');
  const before = JSON.stringify(state);
  const preview = qualityPriorityPreview({ qualityManaged: true }, 'balanced');
  assert.match(preview, /6%/);
  assert.match(preview, /15%/);
  assert.match(preview, /QA lab/);
  const overview = qualityOverview(), facilities = facilitiesScreen();
  assert.match(overview, /6%/);
  assert.match(facilities, /percentage point/);
  assert.match(facilities, /1%/);
  assert.equal(JSON.stringify(state), before);
});

test('advanced labs speed up launch testing and forecasts without bypassing the test or inflating production', t => {
  const {state} = gameFixture(t,2);
  state.st.eng=1;
  migrateStaffState(state);
  state.jobs.qa={roles:[],need:30,prog:0,qualityManaged:true,lb:'QA and polish',
    stages:[{name:'QA and polish',role:'eng',need:30,baseNeed:30}]};
  const forecast=()=>launchForecast(state,{areas:[],cost:0}).finish;
  const slow=forecast(), original=productionWindow(state);
  const baseline=structuredClone(state);
  for (let level=3;level<=10;level++) {
    const current=runtime.S=structuredClone(baseline);
    current.staff.facilities.qa=level;
    work();
    assert.equal(current.jobs.qa.prog,0,'lab upgrades never bypass approval');
    current.jobs.qa.stages[0].approved=true;
    work();
    assert.equal(current.jobs.qa.prog,4*(1+.05*(level-3)));
    assert.equal(current.jobs.qa.need,30);
    assert.ok(!current.qa);
    assert.equal(staffEffects(current).qualityBonus,9);
  }
  runtime.S=state;
  state.staff.facilities.qa=10;
  assert.ok(forecast()<slow);
  assert.ok(productionWindow(state).testingWeeks<original.testingWeeks);
  assert.deepEqual(productionWindow(state).byRole,original.byRole);
});
