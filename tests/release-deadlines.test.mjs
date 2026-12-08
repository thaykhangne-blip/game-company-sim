import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { live } from '../src/simulation.js';
import { createUpdatePlan, saveReleasePlan, processScheduledReleases,
  validReleasePlanningState } from '../src/release-planning.js';
import { gameWeek, recommendedUpdateWeeks, releasePolish, polishSalesEffect } from '../src/update-timing.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { load } from '../src/storage.js';

const jumpTo = (state, week) => { state.d = (week - 1) * 7; };
function commissionedEvent(state, plan, id = 1) {
  state.updates.push({ id, type: 'event', name: 'Festival ' + id, bonus: 4,
    done: false, commissionPlanId: plan.id, eventCategory: 'general',
    eventStartWeek: plan.targetWeek });
  state.jobs['u:' + id] = { need: 80, prog: 3, lb: 'Festival ' + id,
    roles: [], releaseManaged: true, qualityManaged: true,
    stages: [
      { name: 'Event concept', role: 'des', need: 40 },
      { name: 'Event production', role: 'eng', need: 40 }
    ] };
  const result = saveReleasePlan(state, { name: plan.name, notes: '',
    contentKeys: ['u:' + id] }, plan.id);
  assert.equal(result.ok, true, result.error);
}

test('staff size and skill lower the recommended release duration, never below six weeks', t => {
  const { state } = gameFixture(t,3);
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  migrateStaffState(state);
  const understaffed = recommendedUpdateWeeks(state,'major');
  assert.ok(understaffed > 12, 'missing specialists should require a long polish window');
  for (const role of ['des','art','eng','cm']) {
    for (let n = 0; n < 3; n++) state.staff.employees.push({ id: ++state.staff.nextEmployeeId,
      name: role+n, role, skill: 1, salary: 800, training: null, trainingHistory: [] });
  }
  const bigger = recommendedUpdateWeeks(state,'major');
  assert.ok(bigger < understaffed, 'headcount shortens the recommendation');
  for (const employee of state.staff.employees) employee.skill = 5;
  const skilled = recommendedUpdateWeeks(state,'major');
  assert.ok(skilled <= bigger, 'higher skill should never slow the recommended deadline');
  assert.ok(skilled >= 6);
});

test('shorter deadlines give significantly lower polish, negative satisfaction and sales', t => {
  const { state } = gameFixture(t, 3);
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(state);
  const now = gameWeek(state), recommend = recommendedUpdateWeeks(state,'major');
  assert.ok(recommend > 6);
  const six = releasePolish(state, { updateKind:'major', createdWeek:now, targetWeek:now+6 });
  const measured = releasePolish(state, { updateKind:'major', createdWeek:now, targetWeek:now+recommend });
  const long = releasePolish(state, { updateKind:'major', createdWeek:now, targetWeek:now+recommend+3 });
  assert.ok(six.score < measured.score);
  assert.ok(long.score > measured.score);
  assert.ok(six.satisfaction < 0, 'rushed-looking polish should lower satisfaction without a rush release mode');
  assert.ok(six.salesMultiplier < measured.salesMultiplier);
  assert.ok(long.salesMultiplier > measured.salesMultiplier);
});

test('the release schedule always completes commissioned tasks and QA at the deadline', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  const plan = createUpdatePlan(state, 'Guaranteed festival', 'major','minor', now+6).plan;
  commissionedEvent(state,plan);
  const priorCash=state.cash;
  jumpTo(state,now+6);
  const results=processScheduledReleases(state);
  assert.equal(results.length,1, 'release must ship at its scheduled week');
  assert.equal(plan.status,'published');
  assert.equal(plan.qa.status,'passed');
  assert.equal(state.updates[0].done,true);
  assert.equal(state.jobs['u:1'],undefined);
  assert.equal(state.releases.at(-1).version,'1.1.0');
  assert.ok(state.releases.at(-1).polishScore >= 0);
  assert.equal(plan.polishScore, state.releases.at(-1).polishScore);
  assert.ok(state.cash <= priorCash);
  assert.equal(state.rushedReleases,undefined,'no rushed-release penalties');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.releasePlans[0].polishScore,plan.polishScore);
  assert.deepEqual(processScheduledReleases(runtime.S),[],'cannot publish twice');
});

test('the planner presents numeric projected polish and publishes the final score', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  const plan = createUpdatePlan(state,'Quality-first version','major','minor',now+10).plan;
  const html = releasePlannerScreen();
  assert.match(html,/Projected Polish <strong>\d+\/100<\/strong>/);
  assert.match(html,/Recommended: \d+ weeks/);
  commissionedEvent(state,plan);
  jumpTo(state,now+10);
  assert.equal(processScheduledReleases(state).length,1);
  const history = releasePlannerScreen();
  assert.match(history,new RegExp('Polish ' + plan.polishScore + '/100'));
  assert.doesNotMatch(history,/Rushed release|Announce extension/);
});

test('low-polish versions lower actual daily sales while high polish improves sales', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  state.releases = [{ id: 1, key:'plan:1', type:'event', day: state.d, week:now,
    version:'1.1.0', polishScore: 20 }];
  const low = polishSalesEffect(state);
  state.releases[0].polishScore = 92;
  const high = polishSalesEffect(state);
  assert.ok(low < 1 && high > 1);
  const clean = structuredClone(state), worse = structuredClone(state);
  clean.releases[0].polishScore = 92;
  worse.releases[0].polishScore = 20;
  runtime.S = clean; live(); const highRevenue=clean.drev;
  runtime.S = worse; live(); const lowRevenue=worse.drev;
  assert.ok(highRevenue > lowRevenue, 'polish affects real game sales');
});
