import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { hud, mc } from '../src/ui.js';
import { tick, setSpeed, showMandatoryReleaseDelay } from '../src/simulation.js';
import { pendingDecision } from '../src/pending-decision.js';
import { majorScopeDecision, majorScopeStatus, REQUIREMENTS } from '../src/release-scope.js';
import { liveProjectReadiness, liveAttentionTabs } from '../src/live-project-readiness.js';
import { liveProjectDashboard, liveScreen } from '../src/live-ui.js';
import { createUpdatePlan, saveReleasePlan, releaseReadiness, completeReleaseContent,
  startReleaseQA, processScheduledReleases, acknowledgeReleaseDelay, completeReleaseQA,
  setReleaseBannerChoice, validReleasePlanningState } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { releasePolish } from '../src/update-timing.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';

const week = state => Math.floor(state.d / 7) + 1;
function approveCheckpoint(state,plan) {
  // Simulate a previously confirmed pre-migration blueprint. New releases
  // no longer create or require a quantity-selection step.
  plan.planningRequired = true;
  plan.majorCheckpointPlan = { confirmed:true, confirmedDay:state.d,
    targets:Object.fromEntries(REQUIREMENTS.map(rule=>[rule.key,rule.minimum])) };
}
function heldRoster(state,id,type,tier) {
  const n = (type === '5c' ? 'Limited character ' : 'Limited weapon ') + id;
  const item = { id, n, t:type, r:5, done:1, releasePending:true,
    type:'Sword', ...(type === '5c' ? {bannerTier:tier} : {weaponTier:tier,signatureCharacterId:id-100}) };
  state.items.push(item);
  const key='r:'+id, job={need:10,prog:10,itemId:id,releaseManaged:true,roles:['des'],lb:n};
  state.releaseContent[key]={key,jobKey:key,type:type === '5c' ? 'character' : 'weapon',
    name:n,itemId:id,job,readyDay:state.d,readyWeek:week(state)};
  return key;
}
function majorPackage(state,{lastWorking=false,characters=1,promotion=true,largeWork=false,targetWeek=null}={}) {
  const planResult=createUpdatePlan(state,'Version 2.0','major','major',targetWeek);
  assert.equal(planResult.ok,true,planResult.error);
  const plan=planResult.plan;
  approveCheckpoint(state,plan);
  state.updates ??= [];
  const keys=[];
  // Five features, one cosmetic, one flagship event and six small events.
  for(let id=1;id<=13;id++){
    const type=id<=5?'feature':id===6?'cosmetic':'event';
    const update={id,type,name:type+' '+id,done:false,
      ...(type==='event'?{eventCategory:id===7?'flagship':'general'}:{})};
    state.updates.push(update);
    const key='u:'+id, need=largeWork?450:10;
    const job={need,prog:largeWork?0:lastWorking && id===13?9:need,
      roles:['eng'],lb:update.name,releaseManaged:true};
    state.jobs[key]=job;
    if(job.prog===job.need)
      assert.equal(completeReleaseContent(state,key,job),true,'hold '+key);
    keys.push(key);
  }
  for(let id=1;id<=characters;id++)keys.push(heldRoster(state,id,'5c','limited'));
  keys.push(heldRoster(state,101,'5w','limited'),heldRoster(state,102,'5w','limited'));
  if(promotion)state.livePromotions=[{id:1,planId:plan.id,presetId:'discount'}];
  const saved=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:keys},plan.id);
  assert.equal(saved.ok,true,saved.error);
  return plan;
}

test('2.x major update stays paused until every planned requirement is packaged',t=>{
  const {state,fields}=gameFixture(t,3);
  state.d=76;
  state.ui.tab='live';state.ui.liveTab='releases';runtime.tab='live';
  const plan=majorPackage(state,{lastWorking:true});
  const before=releaseReadiness(state,plan);
  assert.equal(before.majorScope.required,true);
  assert.deepEqual(before.majorScope.missing.map(rule=>[rule.key,rule.count,rule.minimum,rule.tab]),
    [['limitedCharacters',1,2,'roster']]);
  assert.equal(pendingDecision(state)?.kind,'major-package',
    'all planned items must be packaged before time can run, even with work in progress');
  assert.ok(liveAttentionTabs(state).roster.some(note=>/signature weapon/.test(note)));
  const oldSetInterval=globalThis.setInterval,oldClearInterval=globalThis.clearInterval;
  const timers=[];
  globalThis.setInterval=(callback,delay)=>{const timer={callback,delay};timers.push(timer);return timer;};
  globalThis.clearInterval=()=>{};
  try {
    assert.equal(setSpeed(1),false,'incomplete package cannot start 1x');
    assert.equal(setSpeed(2),false,'incomplete package cannot start 3x');
    assert.equal(runtime.speed,0);
    assert.equal(runtime.timer,null);
    assert.equal(state.d,76,'time has not advanced');
    assert.equal(timers.length,0,'no timer is created while content is missing');
    assert.equal(releaseReadiness(state,plan).contentReady,false);
    const decision=pendingDecision(state);
    assert.equal(decision.kind,'major-package');
    assert.equal(decision.area,'releases');
    assert.match(decision.message,/Limited characters 1\/2/);
    assert.match(decision.message,/Edit package to resume time/);
    // Planner shows missing package content immediately. Other category
    // readiness alerts still wait until production is otherwise complete.
    assert.ok(liveAttentionTabs(state).roster.some(note=>/signature weapon/.test(note)));
    const screen=liveScreen();
    assert.doesNotMatch(screen,/data-major-requirements=|data-major-package-gate=/,
      'major scope requirements must not duplicate Release Planner sections');
    assert.match(screen,/Limited characters[\s\S]*?1\/2/);
    assert.match(fields.get('#hint').innerHTML,/Time paused[\s\S]*Add all planned content/);
    state.jobs['u:13'].prog=state.jobs['u:13'].need;
    assert.equal(completeReleaseContent(state,'u:13',state.jobs['u:13']),true);
    assert.ok(liveAttentionTabs(state).roster.some(note=>/Limited characters 1\/2/.test(note)));
    assert.equal(liveProjectReadiness(state).tiles.find(tile=>tile.id==='roster').scopeMissing.length,1);
    const rings=liveProjectDashboard(state);
    assert.match(rings,/data-live-readiness="roster"[\s\S]*?readiness-circle-alert/);
    assert.match(liveScreen(),/Roster<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
    const missingKey=heldRoster(state,2,'5c','limited');
    const updated=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:[...plan.contentKeys,missingKey]},plan.id);
    assert.equal(updated.ok,true,updated.error);
    assert.equal(majorScopeStatus(state,plan).ready,true);
    assert.equal(majorScopeDecision(state,plan,releaseReadiness(state,plan)),null);
    assert.equal(liveAttentionTabs(state).roster,undefined);
    assert.equal(liveProjectReadiness(state).tiles.find(tile=>tile.id==='roster').scopeMissing.length,0);
    assert.equal(pendingDecision(state)?.kind,'release-qa','the next handoff is Release QA');
    assert.equal(startReleaseQA(state,plan.id).ok,true);
    assert.equal(pendingDecision(state),null);
    assert.equal(setSpeed(1),true,'clock resumes during Release QA');
    setSpeed(0);
  } finally {
    clearInterval(runtime.timer);
    runtime.timer=null;runtime.speed=0;
    globalThis.setInterval=oldSetInterval;
    globalThis.clearInterval=oldClearInterval;
  }
});

test('missing major-series categories flag their matching subtabs while minor plans retain package gate',t=>{
  const {state}=gameFixture(t,3);
  const empty=createUpdatePlan(state,'Empty 3.0','major','major').plan;
  assert.equal(pendingDecision(state)?.kind,'release-package','a new x.0 starts with Edit package rather than preselecting targets');
  assert.ok(liveAttentionTabs(state).roster.some(note=>/signature weapon/.test(note)));
  empty.status='cancelled';
  const ordinary=createUpdatePlan(state,'Standard 1.x','major','minor').plan;
  state.updates=[{id:1,type:'feature',name:'One feature',done:false}];
  state.jobs['u:1']={need:10,prog:10,releaseManaged:true,roles:['eng'],lb:'One feature'};
  assert.equal(completeReleaseContent(state,'u:1',state.jobs['u:1']),true);
  assert.equal(saveReleasePlan(state,{name:ordinary.name,notes:'',contentKeys:['u:1']},ordinary.id).ok,true);
  assert.equal(releaseReadiness(state,ordinary).majorScope.required,false);
  assert.equal(pendingDecision(state)?.kind,'major-scope','the ordinary flagship and signature pair still apply');
  ordinary.status='cancelled';
  const major=createUpdatePlan(state,'Version 3.0','major','major').plan;
  approveCheckpoint(state,major);
  assert.equal(saveReleasePlan(state,{name:major.name,notes:'',contentKeys:['u:1']},major.id).ok,true);
  const decision=pendingDecision(state);
  assert.equal(decision.kind,'major-package');
  assert.equal(decision.area,'releases');
  for(const category of ['features','roster','cosmetics','events','promotions']){
    assert.ok((liveAttentionTabs(state)[category]||[]).length,category+' requires attention');
    const tile=liveProjectReadiness(state).tiles.find(tile=>tile.id===category);
    if (tile) assert.ok(tile.scopeMissing.length,'readiness ring alerts for '+category);
  }
  major.status='cancelled';
  assert.equal(pendingDecision(state),null);
  assert.equal(liveAttentionTabs(state).roster,undefined);
});

test('a fully scoped but overloaded 2.0 release extends by two weeks instead of creating fake work',t=>{
  const {state}=gameFixture(t,3);
  const originalWeek=week(state),targetWeek=originalWeek+6;
  const plan=majorPackage(state,{characters:2,largeWork:true,targetWeek});
  const initial=plan.initialPolishScore;
  const projected=releasePolish(state,plan);
  assert.ok(projected.productionWeeks>projected.leadWeeks);
  assert.ok(projected.score<initial);
  const html=releasePlannerScreen();
  assert.match(html,/data-polish-deadline-shortfall="\d+"/);
  assert.match(html,/Delays reduce satisfaction/);
  assert.equal(pendingDecision(state),null);
  state.d=(targetWeek-2)*7;
  assert.equal(pendingDecision(state)?.kind,'release-extension');
  const before=state.sat;
  const extended=acknowledgeReleaseDelay(state,plan.id);
  assert.equal(extended.ok,true);
  assert.equal(extended.penalty,3);
  assert.equal(state.sat,before-3);
  assert.equal(plan.targetWeek,targetWeek+2);
  assert.equal(processScheduledReleases(state).length,0);
  assert.equal(state.updates.filter(update=>update.done).length,0,'no content completes itself');
  assert.equal(state.jobs['u:13'].prog,0);
  assert.equal(plan.qa.status,'idle');
  assert.equal(validReleasePlanningState(state),true);

  // Ordinary production and the final QA check can subsequently finish before
  // the revised release week. Publication should happen on that same week.
  for(const key of plan.contentKeys.filter(key=>key.startsWith('u:'))){
    const job=state.jobs[key];job.prog=job.need;
    assert.equal(completeReleaseContent(state,key,job),true,key);
  }
  assert.deepEqual(processScheduledReleases(state),[],'auto-start QA once the full package is finished');
  assert.equal(plan.qa.status,'running');
  const qa=state.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:.99}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  assert.ok(week(state)<plan.targetWeek);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,false);
  for(const [id,kind,item] of [[1,'limited',1],[2,'weapon',101]]){
    state.bans.push({id,kind,item,pool:[item],s:plan.targetWeek,w:3,rate:.8,releasePlanId:plan.id});
    plan.bannerIds.push(id);plan.bannerOffsets[id]=0;
  }
  for (const update of state.updates.filter(row =>
    row.type === 'event' && plan.contentKeys.includes('u:' + row.id)))
    assert.equal(setEventWeek(state,update.id,plan.targetWeek).ok,true);
  assert.deepEqual(processScheduledReleases(state),[]);
  state.d=(plan.targetWeek-1)*7;
  const finishedPolish=releasePolish(state,plan);
  const published=processScheduledReleases(state);
  assert.equal(published.length,1,'release publishes without another date click');
  assert.equal(plan.status,'published');
  assert.equal(plan.publishedWeek,week(state));
  assert.equal(plan.polishScore,finishedPolish.score);
  assert.equal(state.releases.at(-1).version,'2.0.0');
  assert.equal(state.updates.filter(update=>update.done).length,13);
  assert.equal(state.jobs['u:13'],undefined);
  assert.deepEqual(processScheduledReleases(state),[]);
});

test('a due major series with an unfinished scope cannot publish automatically',t=>{
  const {state,fields}=gameFixture(t,3);
  const target=week(state)+6;
  const plan=majorPackage(state,{characters:1,targetWeek:target});
  state.d=(target-1)*7;
  assert.deepEqual(processScheduledReleases(state),[],'unmet release requirements cannot be bypassed');
  assert.equal(plan.status,'draft');
  assert.equal(pendingDecision(state)?.kind,'release-extension',
    'a missed deadline forces an extension before the major-scope gate');
  assert.equal(pendingDecision(state)?.area,'releases');
  const before=[state.d,plan.targetWeek,state.sat];
  hud();
  assert.match(fields.get('#hint').innerHTML,/showMandatoryReleaseDelay/);
  assert.ok(showMandatoryReleaseDelay());
  assert.match(fields.get('#md').innerHTML,/Acknowledge extension/);
  assert.deepEqual([state.d,plan.targetWeek,state.sat],before);
  mc(0);
  assert.equal(plan.targetWeek,target+2);
  assert.equal(pendingDecision(state)?.kind,'major-package',
    'accepting the delay does not waive missing major-version content');
  assert.equal(pendingDecision(state)?.area,'releases');
});
