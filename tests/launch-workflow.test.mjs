import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { beginProd, setLaunch, toPost, launchGame } from '../src/development.js';
import { approveExecutivePlan, initializeNewExecutivePlanning, manualPlanningReport, saveExecutiveDirectives } from '../src/executive-planning.js';
import { setLaunchSelection, launchQuote } from '../src/launch-features.js';
import { launchEstimate } from '../src/launch-brief-ui.js';
import { launchPlannerSnapshot } from '../src/readiness-dashboard.js';
import { launchForecast } from '../src/release-forecast.js';
import { pendingDecision } from '../src/pending-decision.js';
import { launchAction } from '../src/release-flow.js';
import { quoteLaunchDesigns, approveLaunchDesigns } from '../src/design-plan.js';
import { reviewLaunchDesigns } from '../src/design-plan-ui.js';
import { developmentScreen, mc } from '../src/ui.js';
import { setEventWeek, eventSchedule } from '../src/live-event-calendar.js';
import { saveBanner } from '../src/banners.js';
import { C, GACHA_STAGES } from '../src/config.js';
import { GACHA_SETUP_COST } from '../src/development-costs.js';
import { launchRosterNeedsAttention, launchRosterStatus } from '../src/launch-roster.js';
import { chooseAutoRosterType, autoCommissionRosterModel } from '../src/roster-auto.js';
import { load } from '../src/storage.js';

function launch(t,events=0) {
  const ctx=gameFixture(t,0),s=ctx.state;
  s.ui.devTab='overview';
  initializeNewExecutivePlanning(s);
  setLaunchSelection(s,['tutorial','journal','portraits']);
  const d=s.executivePlanning.launch.directives;
  assert.ok(saveExecutiveDirectives(s,{...d,targets:{...d.targets,events}}).ok);
  return ctx;
}
function heroes(s) {
  s.items=Array.from({length:8},(_,i)=>({id:i+1,t:i<3?'5c':'4c',r:i<3?5:4,
    done:1,n:'Hero '+i,pw:72,bannerTier:'standard'}));
}
function event(id) {
  return {id,type:'event',name:'Festival '+id,launchEvent:true,eventCategory:'general',done:true};
}

test('brief forecasts launch components once and distinguishes unpriced manual work',t=>{
  const {state:s}=launch(t,3);
  s.gacha=null;
  const d=s.executivePlanning.launch.directives;
  assert.ok(saveExecutiveDirectives(s,{...d,launchBanners:{limited:2,weapon:1},
    launchMarketing:{campaign:'community',livestream:true}}).ok);
  const before=structuredClone(s);
  const report=manualPlanningReport(s);
  const cost=launchEstimate(s,report);
  assert.equal(cost.placements,4*C.bannerCost);
  assert.equal(cost.setup,GACHA_SETUP_COST);
  assert.equal(cost.marketing,23000);
  assert.equal(cost.order.missing,3);
  assert.equal(cost.order.manager,null);
  assert.equal(cost.total,launchQuote(s).cost+cost.roster+cost.placements+cost.setup+23000);
  assert.deepEqual(s,before);
  const finish=launchForecast(s,launchQuote(s));
  assert.equal(finish.work,launchQuote(s).work+30);
});

test('gacha approval excludes paid feature work and cannot charge twice',t=>{
  const {state:s}=launch(t);
  assert.ok(approveExecutivePlan(s).ok && beginProd());
  const key='a:story';
  assert.equal(quoteLaunchDesigns(s,'quality'),null);
  const approved=structuredClone(s.jobs[key]);
  s.jobs.gacha={need:30,prog:0,lb:'Gacha system',roles:[],qualityManaged:true,
    stages:GACHA_STAGES.map(([name,role,pct])=>({name,role,need:30*pct/100,baseNeed:30*pct/100}))};
  const preview=quoteLaunchDesigns(s,'quality');
  assert.equal(preview.count,5);
  assert.deepEqual(preview.plans.map(row=>row.key),['gacha']);
  assert.ok(preview.cost>0);
  assert.doesNotMatch(developmentScreen(),/reviewLaunchDesigns\(\)/);
  const cash=s.cash;
  assert.ok(reviewLaunchDesigns());
  mc(1);
  assert.equal(s.cash,cash);
  assert.ok(approveLaunchDesigns(s,preview).ok);
  assert.deepEqual(s.jobs[key],approved);
  assert.ok(Object.values(s.jobs).every(job=>job.stages.every(stage=>stage.approved)));
  assert.equal(approveLaunchDesigns(s,preview).ok,false);
  assert.equal(s.cash,cash-preview.cost);
  assert.equal(quoteLaunchDesigns(s,'balanced'),null);
  assert.equal(load(JSON.stringify(s)),true,runtime.lastLoadError?.message);
  assert.equal(quoteLaunchDesigns(runtime.S,'quality'),null);
});

test('unaffordable or outdated bulk quotes leave every pipeline untouched',t=>{
  const {state:s}=launch(t);
  assert.ok(approveExecutivePlan(s).ok && beginProd());
  s.jobs.gacha={need:30,prog:0,lb:'Gacha system',roles:[],qualityManaged:true,
    stages:GACHA_STAGES.map(([name,role,pct])=>({name,role,need:30*pct/100,baseNeed:30*pct/100}))};
  const preview=quoteLaunchDesigns(s,'quality');
  assert.ok(preview.cost>0);
  s.cash=preview.cost-1;
  const before=structuredClone(s);
  assert.equal(approveLaunchDesigns(s,preview).ok,false);
  assert.deepEqual(s,before);
  s.cash=1000000;
  delete s.jobs.gacha;
  const current=structuredClone(s);
  assert.equal(approveLaunchDesigns(s,preview).ok,false);
  assert.deepEqual(s,current);
  s.ph=2;
  assert.equal(quoteLaunchDesigns(s,'balanced'),null);
});

test('queued headliners turn off duplicate roster prompts without unlocking QA early',t=>{
  const {state:s}=launch(t);
  const d=s.executivePlanning.launch.directives;
  assert.ok(saveExecutiveDirectives(s,{...d,launchBanners:{limited:1,weapon:1}}).ok);
  assert.ok(approveExecutivePlan(s).ok && beginProd());
  heroes(s);
  s.iid=8;
  s.jobs={};
  for(const type of ['5c','5w']){
    assert.equal(chooseAutoRosterType(s),type);
    const result=autoCommissionRosterModel(s,type);
    assert.ok(result.ok,result.error);
  }
  assert.equal(launchRosterNeedsAttention(s),false);
  assert.equal(launchRosterStatus(s).ready,false);
  assert.equal(toPost(),false);
  assert.equal(launchAction(s,launchQuote(s),0).area,'production');
});

test('a missed CEO event order has a recoverable decision before production locks',t=>{
  const {state:s,fields}=launch(t,3);
  assert.ok(approveExecutivePlan(s).ok && beginProd());
  heroes(s);
  s.jobs={};
  s.updates=[event(1)];
  assert.match(pendingDecision(s).message,/1 of 3 events/);
  assert.match(developmentScreen(),/Review event shortfall/);
  const cash=s.cash;
  assert.equal(toPost(),false);
  assert.match(fields.get('#md').innerHTML,/Start QA with 1 event/);
  mc(0);
  assert.equal(s.ui.devTab,'events');
  assert.equal(s.ph,1);
  assert.equal(toPost(),false);
  mc(1);
  assert.equal(s.ph,2);
  assert.ok(s.jobs.qa);
  assert.equal(s.cash,cash);
  assert.equal(s.updates.length,1);
});

test('moving release week preserves calendar spacing, partial dates, livestream and automatic late release',t=>{
  const {state:s,fields}=launch(t,3);
  const d=s.executivePlanning.launch.directives;
  assert.ok(saveExecutiveDirectives(s,{...d,launchMarketing:{campaign:'none',livestream:true}}).ok);
  assert.ok(approveExecutivePlan(s).ok && beginProd());
  heroes(s);
  s.jobs={};
  s.updates=[event(1),event(2),event(3)];
  assert.ok(toPost());
  s.qa=1;
  s.jobs={};
  const date=week=>{
    fields.set('#launch-week',{value:String(week)});
    assert.ok(setLaunch());
  };
  date(12);
  assert.ok(saveBanner(s,{name:'Standard',kind:'standard',pool:[1,2],s:12,w:null}).ok);
  assert.ok(setEventWeek(s,1,12).ok && setEventWeek(s,2,15).ok);
  const cash=s.cash;
  date(70);
  assert.deepEqual(s.updates.map(row=>row.eventStartWeek),[70,73,undefined]);
  assert.equal(s.bans[0].s,70);
  assert.equal(s.watchChannel.videos[0].day,69*7);
  const snapshot=launchPlannerSnapshot(s);
  assert.equal(snapshot.tiles.find(tile=>tile.id==='events').percent,66);
  assert.ok(snapshot.percent<100);
  assert.ok(setEventWeek(s,3,74).ok);
  date(14);
  assert.equal(s.cash,cash);
  assert.equal(s.watchChannel.videos.length,1);
  assert.deepEqual(s.updates.map(row=>row.eventStartWeek),[14,17,18]);
  assert.equal(s.bans[0].s,14);
  s.d=15*7;
  assert.ok(launchGame());
  assert.deepEqual(s.updates.map(row=>eventSchedule(s,row.id).start),[16,19,20]);
  assert.equal(s.bans[0].s,16);
  assert.equal(s.watchChannel.videos[0].day,s.d);
});

test('the week picker uses the current QA estimate and ignores optional jobs that may finish live',t=>{
  const {state:s}=gameFixture(t,2);
  s.ui.devTab='overview';
  s.jobs.qa={need:140,prog:0,lb:'Testing',stages:[{name:'QA',role:'eng',need:140,approved:true}]};
  const forecast=()=>launchForecast(s,launchQuote(s));
  const expected=forecast().finish;
  s.jobs['u:4']={need:5000,prog:0,launchEvent:true,roles:['des']};
  assert.equal(forecast().finish,expected);
  assert.match(developmentScreen(),new RegExp('id="launch-week"[^>]*value="'+expected+'"'));
});
