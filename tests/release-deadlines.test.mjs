import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { mc } from '../src/ui.js';
import { live, maybeReleaseDeadlinePrompt } from '../src/simulation.js';
import { createUpdatePlan, saveReleasePlan, announceReleaseExtension,
  pendingReleaseDeadline, processScheduledReleases, publishRushedRelease,
  validReleasePlanningState } from '../src/release-planning.js';
import { rushedQualityPressure, repairRushedQuality } from '../src/release-quality-debt.js';
import { gameWeek, updateTiming } from '../src/update-timing.js';
import { load } from '../src/storage.js';

const jumpTo = (state, week) => { state.d = (week - 1) * 7; };
test('overdue incomplete updates require a choice; an announced extension preserves work and shifts its events', t => {
  const { state } = gameFixture(t,3), now = gameWeek(state);
  const plan = createUpdatePlan(state,'Festival patch','major','minor',now + 6).plan;
  state.updates = [{ id:1, type:'event', name:'Festival', done:false,
    commissionPlanId:plan.id, eventStartWeek:now+7 }];
  state.jobs['u:1'] = { need:10,prog:3,roles:['des'],lb:'Festival',
    releaseManaged:true };
  assert.equal(saveReleasePlan(state,{ name:plan.name,notes:'',contentKeys:['u:1'] },plan.id).ok,true);
  jumpTo(state,now+6);
  assert.equal(pendingReleaseDeadline(state)?.id,plan.id);
  assert.deepEqual(processScheduledReleases(state),[]);
  const beforeCash=state.cash,beforeWork=state.jobs['u:1'].prog,beforeSat=state.sat;
  const result=announceReleaseExtension(state,plan.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(result.weeks,2);
  assert.equal(plan.targetWeek,now+8);
  assert.equal(plan.announcedDelayWeeks,2);
  assert.equal(state.updates[0].eventStartWeek,now+9);
  assert.equal(state.sat,beforeSat-1.25);
  assert.equal(state.cash,beforeCash);
  assert.equal(state.jobs['u:1'].prog,beforeWork);
  assert.equal(pendingReleaseDeadline(state),null);
  assert.equal(updateTiming(state,plan,now+8).plannedWeeks,6,
    'announced extensions cannot boost planned polish');
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.releasePlans[0].targetWeek,now+8);
  assert.equal(runtime.S.releasePlans[0].announcedDelayWeeks,2);
});

test('rushed release publishes once, records unfinished content and creates progressively worse losses', t => {
  const { state } = gameFixture(t,3), now=gameWeek(state);
  const plan=createUpdatePlan(state,'Risky season','major','minor',now+6).plan;
  state.updates=[{id:1,type:'event',name:'Unfinished festival',bonus:4,done:false,
    eventCategory:'general',commissionPlanId:plan.id,eventStartWeek:now+6}];
  state.jobs['u:1']={need:20,prog:5,roles:['des'],lb:'Unfinished festival',
    releaseManaged:true,stages:[{need:20,name:'Event content',approved:true}]};
  assert.equal(saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:['u:1']},plan.id).ok,true);
  jumpTo(state,now+6);
  assert.deepEqual(processScheduledReleases(state),[]);
  const beforeResearch=state.research.points;
  const rushed=publishRushedRelease(state,plan.id);
  assert.equal(rushed.ok,true,rushed.error);
  assert.equal(rushed.release.version,'1.1.0');
  assert.equal(plan.status,'published');
  assert.equal(state.research.points,beforeResearch,'unfinished content cannot earn research');
  assert.equal(state.updates[0].incomplete,true);
  assert.equal(state.jobs['u:1'],undefined);
  assert.deepEqual(plan.unfinishedKeys,['u:1']);
  assert.equal(state.rushedReleases.length,1);
  assert.equal(pendingReleaseDeadline(state),null);
  assert.equal(publishRushedRelease(state,plan.id).ok,false,'cannot publish twice');
  assert.equal(validReleasePlanningState(state),true);
  const immediate=rushedQualityPressure(state);
  assert.ok(immediate.dailySatisfactionLoss>0);
  assert.ok(immediate.revenueMultiplier<1);
  jumpTo(state,now+9);
  const later=rushedQualityPressure(state);
  assert.ok(later.dailySatisfactionLoss>immediate.dailySatisfactionLoss);
  assert.ok(later.revenueMultiplier<immediate.revenueMultiplier);
  assert.equal(load(JSON.stringify(state)),true);
  const restored=rushedQualityPressure(runtime.S);
  assert.deepEqual(restored,later);
  assert.ok(repairRushedQuality(runtime.S,100)>0);
  assert.equal(rushedQualityPressure(runtime.S).dailySatisfactionLoss,0);
  assert.equal(rushedQualityPressure(runtime.S).revenueMultiplier,1);
});

test('deadline modal appears once per overdue week, and choices update real game state', t => {
  const { state, fields }=gameFixture(t,3),now=gameWeek(state);
  const plan=createUpdatePlan(state,'Late version','hotfix','minor',now+6).plan;
  jumpTo(state,now+6);
  assert.equal(maybeReleaseDeadlinePrompt(),true);
  assert.equal(runtime.modalOpen,true);
  assert.match(fields.get('#md').innerHTML,/Announce 2-week extension/);
  assert.match(fields.get('#md').innerHTML,/Release unfinished/);
  assert.equal(maybeReleaseDeadlinePrompt(),false,'cannot stack duplicate dialogs');
  mc(0);
  assert.equal(runtime.modalOpen,false);
  assert.equal(plan.targetWeek,now+8);
  assert.equal(maybeReleaseDeadlinePrompt(),false,'no extra prompt before new due date');
  jumpTo(state,now+8);
  assert.equal(maybeReleaseDeadlinePrompt(),true);
  mc(1);
  assert.equal(plan.status,'published');
  assert.equal(state.releases.at(-1).version,'1.0.1');
  assert.equal(state.research.points,0);
  assert.equal(validReleasePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'empty rushed drafts must survive save/reload');
  assert.equal(runtime.modalOpen,false);
  assert.equal(maybeReleaseDeadlinePrompt(),false);
});

test('rushed release reduces real daily sales and satisfaction, and repair stops new losses', t => {
  const {state}=gameFixture(t,3),now=gameWeek(state);
  const plan=createUpdatePlan(state,'Broken launch','major','minor',now+6).plan;
  jumpTo(state,now+6);
  assert.equal(publishRushedRelease(state,plan.id).ok,true);
  state.d += 7;
  const clean=structuredClone(state);clean.rushedReleases=[];
  runtime.S=clean;
  live();
  const salesNoDebt=clean.drev,satNoDebt=clean.sat;
  runtime.S=state;
  live();
  assert.ok(state.drev<salesNoDebt,'base and gacha revenue should lose demand');
  assert.ok(state.sat<satNoDebt,'player satisfaction declines even during the postrelease grace period');
});
