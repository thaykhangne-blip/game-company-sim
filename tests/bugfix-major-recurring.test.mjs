import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { LIVE_FEATURES } from '../src/config.js';
import { reportedBugList,bugKey,shortlistBugFix,shortlistedBugIds } from '../src/live-bugfixes.js';
import { liveScreen, LIVE_TABS } from '../src/live-ui.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { normalizeNavigation } from '../src/navigation.js';
import { majorScopeStatus,REQUIREMENTS } from '../src/release-scope.js';
import { criticReview, CRITIC_OUTLETS } from '../src/critic-model.js';
import { commissionUpdate } from '../src/simulation.js';
import { featureCards } from '../src/updates-ui.js';
import { defaultEconomyPacks } from '../src/economy-packs.js';
import { addPromotion } from '../src/live-promotions.js';
import { finishReleaseQATest } from '../src/quality.js';
import { createUpdatePlan,releaseReadiness,saveReleasePlan,
  startReleaseQA,completeReleaseQA,publishReleasePlan,cancelReleasePlan,
  setReleaseBannerChoice,toggleReleaseBugFix,setMajorCheckpointTarget,
  confirmMajorCheckpointPlan } from '../src/release-planning.js';
import { load } from '../src/storage.js';

function reports(state) {
  state.liveHealth={version:1,lastDay:state.d,nextId:3,issues:[
    {id:1,type:'crashes',severity:3,introducedDay:62,observedDay:63},
    {id:2,type:'interface',severity:1,introducedDay:67,observedDay:69},
    {id:3,type:'disconnects',severity:2,introducedDay:70,observedDay:null}
  ]};
}
test('bug reports are automatically ranked and remain hidden until discovered', t => {
  const {state}=gameFixture(t,3);
  reports(state);
  const listed=reportedBugList(state);
  assert.equal(listed.length,3);
  assert.equal(listed[0].id,1);
  assert.ok(listed[0].score>listed[1].score);
  assert.ok(LIVE_TABS.some(([id])=>id==='bugfix'),'Bug Fixing is the triage catalog');
  state.ui.liveTab='bugfix';
  assert.match(liveScreen(),/data-live-bug-fixing="true"/);
  assert.match(liveScreen(),/Shortlist/);
  assert.doesNotMatch(liveScreen(),/Plan the next update before shortlisting/,
    'disabled Shortlist control communicates the prerequisite without duplicate copy');
  assert.match(liveScreen(),/disabled title="Plan the next update first"/);
  assert.doesNotMatch(liveScreen(),/Connection failures/,'unconfirmed reports are hidden');
  assert.ok(listed.find(issue=>issue.id===3).observed===false,
    'undiscovered issues remain excluded from package selection');
  assert.equal(listed.filter(issue=>issue.observed).length,2);
  assert.deepEqual(state.liveHealth.issues,[
    {id:1,type:'crashes',severity:3,introducedDay:62,observedDay:63},
    {id:2,type:'interface',severity:1,introducedDay:67,observedDay:69},
    {id:3,type:'disconnects',severity:2,introducedDay:70,observedDay:null}
  ],'rendering never changes issue reports');
});
test('bugfix-only minor update engineers selected repairs, QA verifies, and unrelated bugs persist', t => {
  const {state}=gameFixture(t,3);
  reports(state);
  const result=createUpdatePlan(state,'Crash fixes','hotfix','minor',Math.floor(state.d/7)+7);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan;
  assert.equal(shortlistBugFix(state,1,true).ok,true);
  assert.equal(toggleReleaseBugFix(state,1,true).ok,true);
  const job=state.jobs[bugKey(1)];
  assert.ok(job&&job.roles.includes('eng'));
  const queued=releasePlannerScreen();
  assert.match(queued,/data-release-bug-progress="1"/);
  assert.match(queued,/<h4>Bug Fixing<\/h4>/);
  assert.match(queued,/<b>Game crashes<\/b>/);
  assert.match(queued,/role="progressbar"/);
  assert.doesNotMatch(queued,/data-release-bug-count=|Repairing ·/);
  assert.match(queued,/Open production/);
  assert.equal(releaseReadiness(state,plan).contentReady,false);
  job.prog=job.need;
  assert.equal(releaseReadiness(state,plan).contentReady,true);
  assert.equal(startReleaseQA(state,plan.id).ok,true);
  const qa=state.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,plan.id,{roll:1}).status,'passed');
  assert.equal(completeReleaseQA(state,plan.id).ok,true);
  assert.equal(setReleaseBannerChoice(state,plan.id,true).ok,false);
  assert.equal(setReleaseBannerChoice(state,plan.id,false).ok,true);
  assert.equal(load(JSON.stringify(state)),true,'selected repairs survive save/load');
  const saved=runtime.S.releasePlans[0];
  assert.deepEqual(saved.bugFixIds,[1]);
  runtime.S.d=(saved.targetWeek-1)*7;
  const shipped=publishReleasePlan(runtime.S,saved.id);
  assert.equal(shipped.ok,true,shipped.error);
  assert.equal(shipped.release.version,'1.0.1');
  assert.deepEqual(shipped.release.fixedIssueIds,[1]);
  assert.ok(!runtime.S.liveHealth.issues.some(issue=>issue.id===1));
  assert.ok(runtime.S.liveHealth.issues.some(issue=>issue.id===2));
  assert.equal(runtime.S.jobs[bugKey(1)],undefined);
  assert.deepEqual(shortlistedBugIds(runtime.S),[],
    'published fixes leave no stale triage candidates or packaging warnings');
  assert.equal(toggleReleaseBugFix(runtime.S,1,true).ok,false);
});
test('minor bugfix plans refuse event and feature production as well as arbitrary package content',t=>{
  const {state}=gameFixture(t,3);
  const plan=createUpdatePlan(state,'Maintenance','hotfix').plan;
  state.research.unlocked.events=true;
  state.research.unlocked['feature-lab']=true;
  assert.equal(commissionUpdate('event','combat'),false);
  assert.equal(commissionUpdate('feature','map-expansion'),false);
  state.updates ||= [];
  state.updates.push({id:1,type:'feature',name:'Other content',done:false});
  state.jobs['u:1']={need:12,prog:2,roles:['eng'],releaseManaged:true};
  const denied=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:['u:1']},plan.id);
  assert.equal(denied.ok,false);
  assert.match(denied.error,/Minor updates only/);
  assert.deepEqual(plan.contentKeys,[]);
});
test('major-version checklist requires complete cross-discipline content and promotion', t => {
  const {state}=gameFixture(t,3);
  state.cash=2000000;
  const plan=createUpdatePlan(state,'Second era','major','major',Math.floor(state.d/7)+9).plan;
  for(const rule of REQUIREMENTS)
    assert.equal(setMajorCheckpointTarget(state,plan.id,rule.key,rule.minimum).ok,true);
  assert.equal(confirmMajorCheckpointPlan(state,plan.id).ok,true);
  state.updates ||= [];
  assert.equal(plan.versionBump,'major');
  const add=(id,type,extra={})=>{
    state.updates.push({id,type,name:'Work '+id,done:false,...extra});
    state.jobs['u:'+id]={need:10,prog:0,roles:['eng'],releaseManaged:true};
    return 'u:'+id;
  };
  const keys=[
    ...Array.from({length:5},(_,i)=>add(1+i,'feature',{featureId:'repeat-'+i})),
    add(6,'cosmetic',{presetId:'profile-card'}),
    add(7,'event',{eventCategory:'flagship',presetId:'headline-story'}),
    ...Array.from({length:6},(_,i)=>add(8+i,'event',{eventCategory:'general',presetId:'combat'}))
  ];
  for(let i=0;i<4;i++){
    const id=i+50,character=i<2;
    state.items.push({id,n:'Roster '+id,t:character?'5c':'5w',r:5,done:0,
      ...(character?{bannerTier:'limited'}:{weaponTier:'limited'})});
    state.jobs['r:'+id]={itemId:id,need:10,prog:0,roles:['eng'],releaseManaged:true};
    keys.push('r:'+id);
  }
  assert.equal(saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:keys},plan.id).ok,true);
  let scope=majorScopeStatus(state,plan);
  assert.equal(scope.required,true);
  assert.equal(scope.counts.features,5);
  assert.equal(scope.counts.limitedCharacters,2);
  assert.equal(scope.counts.limitedWeapons,2);
  assert.equal(scope.counts.flagshipEvents,1);
  assert.equal(scope.counts.smallEvents,6);
  assert.equal(scope.counts.cosmetics,1);
  assert.deepEqual(scope.missing.map(row=>row.key),['promotions']);
  assert.equal(scope.reviewPenalty,12,'five features is minimum but below the balanced eight');
  assert.equal(startReleaseQA(state,plan.id).ok,false);
  state.economyPacks=defaultEconomyPacks();
  const promo=addPromotion(state,{planId:plan.id,presetId:'discount',
    packId:'starter',level:0,startWeek:plan.targetWeek});
  assert.equal(promo.ok,true,promo.error);
  scope=majorScopeStatus(state,plan);
  assert.equal(scope.ready,true);
  assert.equal(releaseReadiness(state,plan).scopeReady,true);
  assert.equal(load(JSON.stringify(state)),true);
});
test('major series counts explicitly Limited weapons, not ordinary five-star ones', t => {
  const {state}=gameFixture(t,3);
  state.items=[{id:1,t:'5w',r:5,n:'Standard weapon',weaponTier:'standard'},
    {id:2,t:'5w',r:5,n:'Limited weapon',weaponTier:'limited'}];
  const plan={id:1,updateKind:'major',versionBump:'major',
    contentKeys:['r:1','r:2']};
  assert.equal(majorScopeStatus(state,plan).counts.limitedWeapons,1);
  assert.equal(load(JSON.stringify(state)),true);
  const migrated=runtime.S.items.find(item=>item.id===2);
  assert.equal(migrated.weaponTier,'limited');
});

test('major review and satisfaction outcomes penalize thinner feature lineups', t => {
  const {state}=gameFixture(t,3);
  const base={id:1,version:'2.0.0',type:'feature',satisfaction:75};
  const high=criticReview({...base,reviewPenalty:0},CRITIC_OUTLETS[0]);
  const low=criticReview({...base,reviewPenalty:12},CRITIC_OUTLETS[0]);
  assert.equal(high.score-low.score,12);
});
test('recurring gear and map content can be commissioned again in later updates, not twice per cycle',t=>{
  const {state}=gameFixture(t,3);
  state.research.unlocked['feature-lab']=true;
  const first=createUpdatePlan(state,'Atlas expansion','major').plan;
  assert.equal(commissionUpdate('feature','map-expansion'),true);
  const firstJob=state.jobs['u:'+state.updateId];
  assert.ok(firstJob.stages.some(stage=>stage.name==='Region layout and traversal'));
  assert.equal(firstJob.need,74);
  assert.equal(commissionUpdate('feature','map-expansion'),false);
  assert.equal(commissionUpdate('feature','gear-sets'),true);
  assert.match(featureCards(),/New gear sets/);
  assert.match(featureCards(),/Map expansion/);
  assert.equal(cancelReleasePlan(state,first.id).ok,true);
  const next=createUpdatePlan(state,'Atlas sequel','major').plan;
  assert.equal(commissionUpdate('feature','map-expansion'),true);
  assert.equal(state.updates.filter(u=>u.featureId==='map-expansion').length,2);
  assert.notEqual(state.updates.at(-1).commissionPlanId,first.id);
  assert.ok(LIVE_FEATURES.filter(f=>f.recurring).length>=10);
});

test('saved Bug Fixing tab remains accessible for player bug triage',t=>{
  const {state}=gameFixture(t,3);
  state.ui.tab='live';
  state.ui.liveTab='bugfix';
  normalizeNavigation(state);
  assert.equal(state.ui.liveTab,'bugfix');
  assert.match(liveScreen(),/data-live-bug-fixing/);
});

test('shortlist → Edit package → normal production progress is saved without premature work',t=>{
  const {state}=gameFixture(t,3);
  reports(state);
  assert.equal(shortlistBugFix(state,1,true).ok,false,'shortlisting requires a planned update');
  const plan=createUpdatePlan(state,'Crash recovery','hotfix','minor',Math.floor(state.d/7)+7).plan;
  assert.equal(shortlistBugFix(state,3,true).ok,false,'undiscovered issues cannot be selected');
  assert.equal(shortlistBugFix(state,1,true).ok,true);
  assert.deepEqual(shortlistedBugIds(state),[1]);
  assert.equal(state.jobs[bugKey(1)],undefined,'shortlisting never starts Engineering work');
  assert.equal(saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:[],bugFixIds:[1]},plan.id).ok,true);
  const job=state.jobs[bugKey(1)];
  assert.ok(job&&job.roles.includes('eng'));
  assert.equal(job.prog,0);
  job.prog=job.need/2;
  const html=releasePlannerScreen();
  assert.match(html,/data-release-bug-progress="1"/);
  assert.match(html,/<h4>Bug Fixing<\/h4>/);
  assert.match(html,/<b>Game crashes<\/b>/);
  assert.match(html,/24 \/ 48 work points/);
  assert.doesNotMatch(html,/data-release-bug-count=|Repairing ·/);
  state.ui.liveTab='bugfix';
  assert.match(liveScreen(),/Engineering · 50%/);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(shortlistedBugIds(runtime.S),[1]);
  assert.equal(runtime.S.jobs[bugKey(1)].prog,24);
  assert.equal(shortlistBugFix(runtime.S,1,false).ok,false,
    'unassign through Edit package before removing the shortlist');
});

test('removed or unconfirmed issues cannot leave stale shortlist warnings',t=>{
  const {state}=gameFixture(t,3);
  reports(state);
  createUpdatePlan(state, 'Bug cleanup', 'hotfix');
  assert.equal(shortlistBugFix(state,1,true).ok,true);
  assert.deepEqual(shortlistedBugIds(state),[1]);
  state.liveHealth.issues=state.liveHealth.issues.filter(issue=>issue.id!==1);
  assert.deepEqual(shortlistedBugIds(state),[],'fixed report no longer appears as a candidate');
  assert.equal(shortlistBugFix(state,3,true).ok,false,'undiscovered reports remain unselectable');
});

test('Bug Fixing routes major 2.0 plans through mandatory checkpoints before Edit package',t=>{
  const {state}=gameFixture(t,3);
  reports(state);
  const plan=createUpdatePlan(state,'Next era','major','major',Math.floor(state.d/7)+8);
  assert.equal(plan.ok,true,plan.error);
  state.ui.liveTab='bugfix';
  const html=liveScreen();
  assert.match(html,/Finish release checkpoints/);
  assert.match(html,/selectLiveTab\('releases'\)/);
  assert.doesNotMatch(html,/onclick="openReleasePlanEditor\(1\)"/);
});
