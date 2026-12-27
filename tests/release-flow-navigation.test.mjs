import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { launchAction } from '../src/release-flow.js';
import { launchQuote } from '../src/launch-features.js';
import { stagedJob, setLaunch } from '../src/development.js';
import { pendingDecision } from '../src/pending-decision.js';
import { bannerScreen, bannerScheduleContent, selectBannerDraft, placeBannerDraft, startBannerDraftDrag, dropBannerDraft } from '../src/banner-ui.js';
import { createBannerDraft } from '../src/banner-drafts.js';
import { launchBriefSections } from '../src/launch-brief-ui.js';
import { liveScreen } from '../src/live-ui.js';
import { newLiveVersionOptions } from '../src/live-update-creation.js';
import { approveExecutivePlan, migrateExecutivePlanning } from '../src/executive-planning.js';
import { createUpdatePlan, saveReleasePlan, startReleaseQA, completeReleaseContent,
  completeReleaseQA, releaseReadiness } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { chooseReleaseBanners, releasePlannerScreen } from '../src/release-planning-ui.js';
import { bannerPlanningStatus } from '../src/banners.js';

test('launch routes to the exact next editor and an empty roster cannot idle forever', t=>{
  const {state:s}=gameFixture(t,0);
  s.inv={};s.launchFeatures=[];
  assert.match(launchBriefSections(s),/selectDevelopmentTab\('features'\)/);
  s.ph=1;s.gacha=null;
  const next=()=>launchAction(s,launchQuote(s),false);
  assert.equal(next().run,'gachaConfig()');
  s.gacha={};
  s.jobs['a:story']=stagedJob('story',20,'Story');
  assert.equal(next().run,"configureDesignPlan('a:story')");
  delete s.jobs['a:story'];
  assert.equal(pendingDecision(s).area,'roster');
  assert.equal(next().area,'roster');
  s.ph=2;
  s.jobs.qa={need:30,prog:0,qualityManaged:true,lb:'QA and polish',
    stages:[{name:'QA and polish',role:'eng',need:30,baseNeed:30}]};
  assert.equal(next().run,"configureDesignPlan('qa')");
  s.jobs.qa.stages[0].approved=true;
  assert.equal(next().run,'openReadinessQA()');
});

test('bad launch weeks show an error without shifting the date or banners', t=>{
  const {state:s,fields}=gameFixture(t,2);
  s.lw=14;
  let message='';
  fields.set('#launch-week',{value:'11',setCustomValidity(value){message=value;}});
  const original=JSON.stringify(s);
  assert.equal(setLaunch(),false);
  assert.match(message,/week 12/);
  assert.equal(JSON.stringify(s),original);
});

function lineup(t) {
  const {state:s}=gameFixture(t,2);
  s.qa=1;s.mk=0;s.lw=14;
  s.items=Array.from({length:6},(_,i)=>({id:i+1,t:i<2?'5c':i===5?'5w':'4c',
    r:i<2||i===5?5:4,done:1,n:['Ari <Sun>','Nova','Ana','Bo','Cy','Dawn'][i],type:'Sword',
    ...(i===5?{weaponTier:'limited',signatureCharacterId:1}:{bannerTier:i<2?'limited':'standard'})}));
  const add=(kind,pool,name)=>{
    const result=createBannerDraft(s,{kind,pool,name,w:kind==='standard'?null:1});
    assert.equal(result.ok,true,result.error);
    return result.draft.id;
  };
  return {s,add};
}

test('same-kind drafts require a selection and preserve the exact headliner in the calendar',t=>{
  const {s,add}=lineup(t);
  const first=add('limited',[1,3,4,5],'Solstice');
  const second=add('limited',[2,3,4,5],'Solstice');
  add('weapon',[6],'Winter');
  const cash=s.cash;
  const markup=bannerScheduleContent();
  assert.match(markup,/banner-draft-featured">Ari &lt;Sun&gt;</);
  assert.match(markup,/banner-draft-featured">Nova</);
  assert.match(markup,/banner-draft-featured">Dawn .*signature/);
  assert.doesNotMatch(markup,/banner-draft-featured">Ana/);
  assert.equal(placeBannerDraft('limited',14),false);
  assert.equal(s.cash,cash);
  assert.equal(selectBannerDraft(second),true);
  assert.match(bannerScheduleContent(),/Placing<\/b> Solstice · Nova/);
  assert.equal(placeBannerDraft('limited',14,null,1),true);
  assert.equal(s.bans[0].item,2);
  assert.equal(selectBannerDraft(first),true);
  assert.equal(placeBannerDraft('limited',14),true);
  assert.match(bannerScreen(),/banner-timeline-featured" title="Ari &lt;Sun&gt;">Ari &lt;Sun&gt;</);
  assert.match(bannerScreen(),/banner-timeline-featured" title="Nova">Nova</);
});

test('drag cancellation preserves the selected headliner and a drop uses the dragged draft',t=>{
  const {s,add}=lineup(t);
  const a=add('limited',[1,3,4,5],'A');
  const b=add('limited',[2,3,4,5],'B');
  assert.ok(selectBannerDraft(a));
  let cancel;
  const drag={currentTarget:{addEventListener(type,fn){if (type==='dragend') cancel=fn;}}};
  assert.ok(startBannerDraftDrag(drag,b));
  cancel();
  assert.equal(dropBannerDraft({},'limited',14),false);
  assert.equal(placeBannerDraft('limited',14),true);
  assert.equal(s.bans[0].item,1);
  assert.ok(startBannerDraftDrag(drag,b));
  assert.ok(dropBannerDraft({},'limited',14,1));
  assert.equal(s.bans[1].item,2);
});

test('a launch Standard draft offers placement in launch week instead of another purchase',t=>{
  const {s,add}=lineup(t);
  const id=add('standard',[3,4,5],'Always here');
  assert.match(bannerScheduleContent(),/placeBannerDraft\('standard',14,1\)/);
  assert.equal(placeBannerDraft('standard',14,id),true);
  assert.match(bannerScheduleContent(),/Launch requirement met/);
  assert.equal(s.bans.length,1);
});

function live(t,bump='minor'){
  const {state:s}=gameFixture(t);
  migrateExecutivePlanning(s);
  s.ui.liveTab='releases';
  const {plan}=createUpdatePlan(s,'Lunar','major',bump,21);
  const approval=approveExecutivePlan(s,plan.id);
  assert.ok(approval.ok,approval.error);
  return {s,plan};
}

test('feature planner distinguishes research, production and already commissioned work',t=>{
  const {s,plan}=live(t);
  const before=JSON.stringify(s);
  assert.match(liveScreen(),/data-requirement="signaturePairs" onclick="openReleaseResearch\('roster-expansion'\)"/);
  assert.equal(JSON.stringify(s),before);
  s.research.unlocked.events=true;
  assert.match(liveScreen(),/data-requirement="flagshipEvents" onclick="selectLiveTab\('events'\)"/);
  (s.updates??=[]).push({id:1,type:'event',name:'Moon',eventCategory:'flagship',done:false});
  s.jobs['u:1']={need:10,prog:0,roles:['eng'],lb:'Moon',releaseManaged:true};
  assert.match(liveScreen(),/data-requirement="flagshipEvents" onclick="openReleasePlanEditor\(1\)"/);
  assert.deepEqual(plan.contentKeys,[]);
  assert.equal(plan.bannerRequired,true);
  assert.doesNotMatch(liveScreen(),/Skip banners/);
});

test('major version scope shows all seven outstanding targets and the creation preview explains them',t=>{
  const {s}=live(t,'major');
  const [feature,major]=newLiveVersionOptions(s);
  assert.match(feature.description,/signature weapon/);
  assert.match(major.description,/6 smaller events/);
  const html=liveScreen();
  assert.equal(html.match(/data-requirement=/g)?.length,7);
  assert.match(html,/New features <strong>0\/5/);
});

test('legacy optional banners have a working post-QA decision and cannot strand the release',t=>{
  const {state:s}=gameFixture(t);
  const key='u:1';
  (s.updates??=[]).push({id:1,type:'patch',name:'Repairs',bonus:2,done:false});
  s.jobs[key]={need:10,prog:10,roles:['eng'],lb:'Repairs',releaseManaged:true};
  assert.ok(completeReleaseContent(s,key,s.jobs[key]));
  const saved=saveReleasePlan(s,{name:'Legacy',notes:'',contentKeys:[key],bannerIds:[],targetWeek:null});
  assert.ok(saved.ok,saved.error);
  const {plan}=saved;
  const qa=startReleaseQA(s,plan.id);
  assert.ok(qa.ok,qa.error);
  const job=s.jobs['releaseqa:'+plan.id];
  job.prog=job.need;
  assert.equal(finishReleaseQATest(s,plan.id,{roll:1}).status,'passed');
  assert.ok(completeReleaseQA(s,plan.id).ok);
  assert.equal(releaseReadiness(s,plan).bannerChoice,null);
  assert.match(releasePlannerScreen(),/chooseReleaseBanners\(1,false\)/);
  assert.equal(chooseReleaseBanners(plan.id,true),true);
  assert.equal(bannerPlanningStatus(s).editable,true);
  assert.equal(chooseReleaseBanners(plan.id,false),true);
  assert.equal(releaseReadiness(s,plan).bannersReady,true);
  assert.match(releasePlannerScreen(),/data-release-next="date"/);
});

test('a release research shortcut reveals the right study without buying it',async t=>{
  const {openReleaseResearch}=await import('../src/training-ui.js');
  const {state,fields}=gameFixture(t);
  state.ui.researchFocus='graphics';
  state.research.points=100;
  const before=JSON.stringify(state.research);
  for(const id of ['roster-expansion','signature-weapons','cosmetic-design','endgame-operations','events']) {
    assert.ok(openReleaseResearch(id));
    assert.equal(state.ui.departmentId,'development');
    assert.equal(state.ui.departmentTab,'research');
    assert.ok(fields.get('#main').innerHTML.includes('data-research-topic="'+id+'"'));
  }
  assert.equal(JSON.stringify(state.research),before);
  assert.equal(openReleaseResearch('missing'),false);
  state.ph=1;
  assert.equal(openReleaseResearch('events'),false);
});
