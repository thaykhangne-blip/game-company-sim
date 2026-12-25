import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { initializeNewExecutivePlanning, manualPlanningReport, approveExecutivePlan,
  saveExecutiveDirectives, validExecutivePlanningState } from '../src/executive-planning.js';
import { executiveWorkspace, approveCEOReport } from '../src/executive-directives-ui.js';
import { pitchAgenda, preparePitch } from '../src/pitch-meeting.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { remainingLaunchBudget } from '../src/manager-launch-stages.js';
import { launchPlannerSnapshot } from '../src/readiness-dashboard.js';
import { beginProd, toPost, setLaunch, launchGame } from '../src/development.js';
import { saveBanner } from '../src/banners.js';
import { marketingScreen } from '../src/marketing-ui.js';
import { commitMarketingCampaign } from '../src/marketing.js';
import { LIVESTREAM_COST, LIVESTREAM_HYPE } from '../src/release-livestream.js';
import { validWatchState, advanceWatch, nextWatchPremiere } from '../src/watch-model.js';
import { load } from '../src/storage.js';
import { splitSave, assembleSave } from '../src/cloud-sections.js';

function setup(t) {
  const fixture=gameFixture(t,0);
  initializeNewExecutivePlanning(fixture.state);
  assert.ok(setLaunchSelection(fixture.state,['journal']));
  return fixture;
}
function finishProduction(state) {
  state.jobs={};
  state.items=Array.from({length:8},(_,i)=>({id:i+1,t:i<3?'5c':'4c',r:i<3?5:4,
    n:'Hero '+i,done:1,pw:70,bannerTier:'standard'}));
  assert.ok(toPost());
  state.qa=1;
  state.jobs={};
}
function choose(state,campaign,livestream) {
  return saveExecutiveDirectives(state,{...state.executivePlanning.launch.directives,
    launchMarketing:{campaign,livestream}});
}
function reload(state) {
  assert.ok(load(JSON.stringify(assembleSave(splitSave(state)))),runtime.lastLoadError?.message);
  return runtime.S;
}

test('a launch marketing pitch becomes editable campaign and livestream choices with no early charge',t=>{
  const {state}=gameFixture(t,0);
  state.g=null;
  state.studio={name:'Studio',ceo:'CEO'};
  const agenda=pitchAgenda(state,'first');
  Object.assign(agenda.values,{marketing:'creators',livestream:'yes'});
  const {next,auth,error}=preparePitch(state,agenda,{game:{n:'New game',logo:'⭐',col:'#7c5cff'}});
  assert.equal(error,undefined);
  assert.deepEqual(auth.directives.launchMarketing,{campaign:'creators',livestream:true});
  assert.equal(state.cash,next.cash);
  assert.ok(validExecutivePlanningState(next));
  const html=executiveWorkspace(next);
  assert.match(html,/id="ceo-launch-campaign"[^]*value="creators" selected>Creator showcase/);
  assert.match(html,/id="ceo-launch-livestream"[^]*value="yes" selected>On launch day/);
  assert.match(html,/Release QA · Standard banner/);
  assert.ok(choose(next,'none',false).ok);
  assert.equal(manualPlanningReport(next).financial.marketingCost,0);
});

test('CEO approval books a single campaign in post-production and the Watch premiere follows launch',t=>{
  const {state:s,fields}=setup(t);
  const d=s.executivePlanning.launch.directives;
  fields.set('[data-proposal-editor]',{dataset:{editing:'true'}});
  for (const [key,value] of Object.entries({strategy:d.strategy,quality:d.quality,workforce:d.workforce,
    budget:d.budget,'launch-campaign':'community','launch-livestream':'yes'}))
    fields.set('#ceo-'+key,{value:String(value)});
  const cash=s.cash, production=launchQuote(s).cost;
  assert.ok(approveCEOReport(),s.ui.executiveError);
  const report=s.executivePlanning.launch.approvedReport;
  assert.equal(report.financial.marketingCost,15000+LIVESTREAM_COST);
  assert.equal(s.cash,cash);
  assert.equal(s.mk,null);
  const state=reload(s);
  assert.ok(beginProd());
  assert.equal(state.cash,cash-production);
  assert.equal(state.mk,null);
  finishProduction(state);
  assert.equal(state.marketingCampaign.id,'community');
  assert.equal(state.cash,cash-production-15000);
  assert.ok(!commitMarketingCampaign(state,'creators').ok);
  assert.match(marketingScreen(),/Watch livestream/);
  assert.match(launchPlannerSnapshot(state).tiles.find(t=>t.id==='marketing').status,/Community preview.*Livestream/);
  fields.set('#launch-week',{value:'12'});
  assert.ok(setLaunch());
  const video=state.watchChannel.videos[0];
  assert.equal(video.day,77);
  fields.get('#launch-week').value='14';
  assert.ok(setLaunch());
  assert.equal(state.watchChannel.videos.length,1);
  assert.equal(video.day,91);
  assert.equal(video.premiered,false);
  assert.equal(video.contentNames['r:1'],'Hero 0');
  assert.ok(validWatchState(state));
  assert.ok(saveBanner(state,{name:'Standard',kind:'standard',pool:[1,2],s:14,w:null}).ok);
  const beforeLaunch=state.cash;
  state.d=91;
  assert.ok(launchGame());
  assert.equal(video.premiered,true);
  assert.equal(nextWatchPremiere(state).id,video.id);
  assert.equal(state.cash,beforeLaunch-LIVESTREAM_COST);
  assert.equal(state.socialPublicity.hype,LIVESTREAM_HYPE);
  assert.match(fields.get('#md').innerHTML,/Premiered on Watch/);
  assert.equal(launchGame(),false);
  assert.deepEqual(advanceWatch(state),[]);
  const after=reload(state);
  assert.deepEqual(advanceWatch(after),[]);
  assert.equal(after.cash,state.cash);
  assert.equal(state.watchChannel.videos.length,1);
});

test('marketing is reserved for the brief and managers cannot spend it on other work',t=>{
  const {state}=setup(t);
  const auth=state.executivePlanning.launch;
  const before=remainingLaunchBudget(state,auth);
  assert.ok(!choose(state,'unrecognized',true).ok);
  assert.ok(!choose(state,'none','no').ok);
  assert.ok(choose(state,'showcase',true).ok);
  assert.equal(remainingLaunchBudget(state,auth),before-90000-LIVESTREAM_COST);
  const budget=launchQuote(state).cost+90000;
  assert.ok(saveExecutiveDirectives(state,{...auth.directives,budget}).ok);
  assert.equal(approveExecutivePlan(state).ok,false);
  assert.match(executiveWorkspace(state),/Features and launch marketing need/);
  assert.ok(choose(state,'showcase',false).ok);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(beginProd());
  state.cash=1000;
  finishProduction(state);
  assert.equal(state.cash,1000);
  assert.equal(state.mk,null);
  assert.match(marketingScreen(),/cannot afford this campaign/);
  assert.ok(commitMarketingCampaign(state,'none').ok);
  assert.equal(state.mk,0);
});

test('organic launch is an explicit booking and revising a brief requires reapproval',t=>{
  const {state,fields}=setup(t);
  assert.ok(choose(state,'later',false).ok);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(choose(state,'none',false).ok);
  assert.equal(state.executivePlanning.launch.status,'revision');
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(beginProd());
  const before=state.cash;
  finishProduction(state);
  assert.equal(state.mk,0);
  assert.equal(state.cash,before);
  fields.set('#launch-week',{value:'12'});
  assert.ok(setLaunch());
  assert.ok(!state.watchChannel?.videos.length);
});

test('Choose later leaves the campaign manual and an underfunded launch still premieres organically',t=>{
  const {state,fields}=setup(t);
  assert.ok(choose(state,'later',true).ok);
  assert.ok(approveExecutivePlan(state).ok);
  assert.ok(beginProd());
  finishProduction(state);
  assert.equal(state.mk,null);
  assert.ok(commitMarketingCampaign(state,'none').ok);
  fields.set('#launch-week',{value:'13'});
  assert.ok(setLaunch());
  assert.ok(saveBanner(state,{name:'Standard',kind:'standard',pool:[1,2],s:13,w:null}).ok);
  state.cash=100;
  state.d=85;
  assert.ok(launchGame());
  assert.equal(state.cash,100);
  assert.equal(state.socialPublicity.hype,LIVESTREAM_HYPE);
  assert.equal(nextWatchPremiere(state).day,85);
  assert.equal(state.watchChannel.videos.length,1);
});
