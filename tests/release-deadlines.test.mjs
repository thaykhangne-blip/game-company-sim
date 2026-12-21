import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { live, setSpeed } from '../src/simulation.js';
import { mc } from '../src/ui.js';
import { finishStageTest, finishReleaseQATest } from '../src/quality.js';
import { pendingDecision } from '../src/pending-decision.js';
import { createUpdatePlan, saveReleasePlan, processScheduledReleases,
  validReleasePlanningState, releaseDeadlineDecision, acknowledgeReleaseDelay,
  toggleReleaseBugFix, completeReleaseContent, startReleaseQA, completeReleaseQA,
  setReleaseBannerChoice, publishReleasePlan, releaseReadiness } from '../src/release-planning.js';
import { gameWeek, recommendedUpdateWeeks, assessUpdateDeadline, releasePolish, polishSalesEffect } from '../src/update-timing.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { load } from '../src/storage.js';

const jumpTo = (state, week) => { state.d = (week - 1) * 7; };
function commissionedEvent(state, plan, id = 1) {
  state.updates ??= [];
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
  delete state.staff;
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  const understaffed = recommendedUpdateWeeks(state,'major');
  assert.ok(understaffed > 12, 'missing specialists should require a long polish window');
  // Legacy counts seed valid profiles without bypassing the staff validator.
  state.st = { des: 3, art: 3, eng: 3, cm: 3 };
  const bigger = recommendedUpdateWeeks(state,'major');
  assert.ok(bigger < understaffed, 'headcount shortens the recommendation');
  migrateStaffState(state);
  for (const employee of state.staff.employees) { employee.skill = 5; employee.salary = 1600; }
  const skilled = recommendedUpdateWeeks(state,'major');
  assert.ok(skilled <= bigger, 'higher skill should never slow the recommended deadline');
  assert.ok(skilled >= 6);
});

test('balanced deadline suggestion evaluates queue, capacity, cash runway and market timing without mutating state', t => {
  const { state }=gameFixture(t,3);
  delete state.staff;
  state.st={des:1,art:1,eng:1,cm:1};
  state.cash=1000000;
  const before=JSON.stringify(state);
  const baseline=assessUpdateDeadline(state,'major');
  assert.equal(JSON.stringify(state),before,'suggestion is a read-only forecast');
  assert.ok(baseline.weeks>=6 && baseline.weeks<=52);
  assert.ok(baseline.weeks>=baseline.productionWeeks,
    'balanced recommendation should not sacrifice the required production capacity');
  assert.ok(baseline.weeks<52,'balanced recommendation should not simply select the longest possible date');
  const early=releasePolish(state,{updateKind:'major',createdWeek:gameWeek(state),targetWeek:gameWeek(state)+6});
  const recommended=releasePolish(state,{updateKind:'major',createdWeek:gameWeek(state),targetWeek:baseline.releaseWeek});
  assert.ok(recommended.score>early.score);
  assert.ok(recommended.satisfaction>early.satisfaction);
  assert.ok(recommended.salesMultiplier>early.salesMultiplier);

  state.jobs['a:tech']={need:240,prog:0,roles:['eng'],lb:'Unrelated backend project'};
  const busy=assessUpdateDeadline(state,'major');
  assert.ok(busy.productionWeeks>baseline.productionWeeks,'an unrelated active job consumes engineering capacity');
  assert.ok(busy.weeks>baseline.weeks,'queueing work should extend a safe recommendation');
  state.jobs={};
  state.cash=0;
  state.drev=0;
  state.mau=0;
  state.sat=20;
  const urgent=assessUpdateDeadline(state,'major');
  assert.ok(urgent.economy.urgency>baseline.economy.urgency);
  assert.ok(urgent.weeks<=baseline.weeks,
    'a cash-constrained, dissatisfied audience values earlier updates more strongly');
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

test('a missed one-week warning requires a two-week extension without fabricating production', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  const plan = createUpdatePlan(state, 'Guaranteed festival', 'major', 'minor', now + 6).plan;
  commissionedEvent(state, plan);
  const original = plan.targetWeek, firstJob = state.jobs['u:1'];
  jumpTo(state, original - 1);
  assert.equal(releaseDeadlineDecision(state).kind, 'release-extension');
  assert.equal(pendingDecision(state).kind, 'release-extension');
  assert.deepEqual(processScheduledReleases(state), [], 'clock cannot auto-finish missing stages');
  assert.equal(firstJob.prog, 3);
  const sat = state.sat;
  const first = acknowledgeReleaseDelay(state, plan.id);
  assert.equal(first.ok, true);
  assert.equal(first.penalty, 3);
  assert.equal(plan.targetWeek, original + 2);
  assert.equal(plan.originalTargetWeek, original);
  assert.equal(plan.delayCount, 1);
  assert.equal(state.sat, sat - 3);
  assert.match(state.posts.find(post => post.autoKey === 'release-delay:' + plan.id + ':1')?.t || '',
    /delayed from Week/);
  assert.equal(acknowledgeReleaseDelay(state, plan.id).ok, false, 'no duplicated penalty');
  assert.equal(releaseDeadlineDecision(state), null);
  jumpTo(state, plan.targetWeek - 1);
  const second = acknowledgeReleaseDelay(state, plan.id);
  assert.equal(second.ok, true);
  assert.equal(second.penalty, 6, 'every later extension causes a harsher satisfaction loss');
  assert.equal(plan.targetWeek, original + 4);
  assert.equal(plan.delayPenaltyTotal, 9);
  assert.equal(state.posts.filter(post => post.autoKey?.startsWith('release-delay:')).length, 2);
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(load(JSON.stringify(state)), true, 'two-week delay metadata must survive a reload');
  assert.equal(runtime.S.releasePlans[0].delayCount, 2);
});

test('the planner publishes a finished build only after real production and final QA', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  const plan = legacyFeatureDraft(state,'Quality-first version',now+10);
  const html = releasePlannerScreen();
  assert.match(html,/Projected Polish <strong>\d+\/100<\/strong>/);
  assert.match(html,/Recommended: \d+ weeks/);
  commissionedEvent(state,plan);
  // Simulate genuinely completed staged work and QA, not the old forced
  // end-of-deadline jump in finishScheduledProduction.
  const job=state.jobs['u:1'];
  let done=0;
  for(const [index,stage] of job.stages.entries()){
    stage.approved=true;
    stage.choice='Reviewed production';
    done+=stage.need; job.prog=done;
    assert.equal(finishStageTest(state,'u:1',index,{roll:.99}).status,'passed');
  }
  assert.equal(completeReleaseContent(state,'u:1',job),true);
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  const qa=state.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:.99}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  jumpTo(state,now+10);
  assert.equal(processScheduledReleases(state).length,1);
  const history=releasePlannerScreen();
  assert.match(history,/App Store version history/);
  assert.equal(state.releases.at(-1).polishScore,plan.polishScore,
    'finished release quality remains in the published App Store record');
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

test('an acknowledged delay publishes automatically only on the extended release week', t => {
  const {state}=gameFixture(t,3), now=gameWeek(state);
  const plan=createUpdatePlan(state,'Crash maintenance','hotfix','minor',now+6).plan;
  state.liveHealth={version:1,lastDay:state.d,nextId:1,issues:[
    {id:1,type:'crashes',severity:2,introducedDay:state.d,observedDay:state.d}]};
  assert.equal(toggleReleaseBugFix(state,1,true).ok,true);
  jumpTo(state,plan.targetWeek-1);
  assert.equal(acknowledgeReleaseDelay(state,plan.id).ok,true);
  const revised=plan.targetWeek;
  assert.equal(pendingDecision(state),null,'mandatory extension clears the pause');
  const job=state.jobs['bugfix:1'];
  job.prog=job.need;
  assert.deepEqual(processScheduledReleases(state),[],'final QA starts automatically');
  assert.equal(plan.qa.status,'running');
  state.jobs['releaseqa:'+plan.id].prog=state.jobs['releaseqa:'+plan.id].need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:.99}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  assert.ok(gameWeek(state)<revised,'release date has not yet arrived');
  assert.equal(releaseReadiness(state,plan).due,false,'early QA does not change due date');
  assert.equal(processScheduledReleases(state).length,0,'passing QA early cannot pull the release forward');
  assert.equal(plan.status,'ready');
  assert.equal(publishReleasePlan(state,plan.id).ok,false,'manual release is always blocked after a delay');
  const before=JSON.stringify(state.releases);
  assert.equal(JSON.stringify(state.releases),before);
  assert.equal(saveReleasePlan(state,{name:plan.name,notes:plan.notes,
    contentKeys:[...plan.contentKeys],targetWeek:revised-1},plan.id).ok,false,
    'revised release date cannot be shortened through package edits');
  const html=releasePlannerScreen();
  assert.match(html,new RegExp('Auto-release · Week '+revised));
  assert.doesNotMatch(html,/onclick="publishReleasePlanNow\(/);
  jumpTo(state,revised);
  assert.equal(releaseReadiness(state,plan).due,true,'due date is revised week');
  assert.equal(processScheduledReleases(state).length,1,'automatically publish on revised week');
  assert.equal(plan.status,'published');
  assert.equal(plan.publishedWeek,revised);
  assert.deepEqual(processScheduledReleases(state),[],'no duplicate publication');
});

test('mandatory release delay opens a one-action modal and resumes after acknowledgement', t => {
  const {state,fields}=gameFixture(t,3), now=gameWeek(state);
  const plan=createUpdatePlan(state,'Late bugfixes','hotfix','minor',now+6).plan;
  state.liveHealth={version:1,lastDay:state.d,nextId:1,issues:[
    {id:1,type:'crashes',severity:2,introducedDay:state.d,observedDay:state.d}]};
  assert.equal(toggleReleaseBugFix(state,1,true).ok,true);
  jumpTo(state,plan.targetWeek-1);
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  globalThis.setInterval=()=>({test:true});
  globalThis.clearInterval=()=>{};
  try{
    assert.equal(setSpeed(1),false,'cannot skip a mandatory extension');
    assert.equal(runtime.speed,0);
    assert.equal(runtime.modalOpen,true);
    assert.equal(runtime.MB.length,1,'no reject or cancel action');
    assert.match(fields.get('#md').innerHTML,/Acknowledge extension/);
    assert.match(fields.get('#md').innerHTML,/-3 player satisfaction/);
    assert.equal(plan.delayCount,undefined,'the penalty applies only on acknowledgement');
    mc(0);
    assert.equal(plan.delayCount,1);
    assert.equal(runtime.modalOpen,false);
    assert.equal(runtime.speed,1,'normal progression resumes after acknowledgement');
  }finally{
    runtime.speed=0; runtime.timer=null;
    globalThis.setInterval=originalSetInterval;
    globalThis.clearInterval=originalClearInterval;
  }
});
