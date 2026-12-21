import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { tick } from '../src/simulation.js';
import { recordRelease } from '../src/releases.js';
import { saveBanner } from '../src/banners.js';
import { C } from '../src/config.js';
import { financeScreen } from '../src/finance-ui.js';
import { financeAnalytics, versionComparison, playerFunnel,
  performanceSignals } from '../src/finance-analytics-ui.js';
import { financeBannerSalesSection, financeBannerSales } from '../src/finance-live-report.js';
import { beginVersionAnalytics, dayPlayerFunnel, liveVersionAnalytics,
  recordLiveAnalyticsDay, validLiveAnalyticsState, migrateLiveAnalytics, MAX_ERAS } from '../src/live-analytics.js';

function economyDay(day,base=1) {
  return {processed:true,day,pulls:base*20,
    profiles:[
      {id:'free',representedPlayers:800,sampleWallets:16,activeWallets:8},
      {id:'light',representedPlayers:150,sampleWallets:16,activeWallets:12},
      {id:'regular',representedPlayers:40,sampleWallets:16,activeWallets:10},
      {id:'collector',representedPlayers:10,sampleWallets:16,activeWallets:12}
    ],
    orders:[
      {walletId:'free-1',profileId:'free',purchaseRevenue:0},
      {walletId:'light-2',profileId:'light',purchaseRevenue:2},
      {walletId:'regular-3',profileId:'regular',purchaseRevenue:5}
    ],
    banners:[{id:1,rules:{cost:160}}],
    byBanner:[{id:1,earnedSpent:160*base*12,paidSpent:160*base*8,
      earnedTicketsSpent:0,paidTicketsSpent:0}]
  };
}
function day(state,d,report=economyDay(d),opts={}) {
  state.d=d;state.mau=opts.endPlayers??1100;
  state.sat=opts.satisfaction??70;
  return recordLiveAnalyticsDay(state,{beforePlayers:opts.startPlayers??1000,
    acquiredPlayers:opts.newPlayers??110,lostPlayers:opts.churn??10,
    baseRevenue:opts.baseRevenue??200,gachaRevenue:opts.gachaRevenue??90,
    economyReport:report});
}
test('live analytics records actual version-day metrics once and measures funded pull equivalents',t=>{
  const {state}=gameFixture(t,3);
  state.mau=1000;
  const release=recordRelease(state,{key:'launch',type:'launch',name:'Welcome'});
  assert.ok(release);
  assert.equal(state.liveAnalytics.eras.length,1);
  const random=state.rs;
  const s=dayPlayerFunnel(economyDay(71));
  assert.equal(s.active,400+112.5+25+7.5);
  assert.equal(s.pullers,50+9.375+2.5);
  assert.equal(s.payers,9.375+2.5);
  assert.equal(s.earned,12);
  assert.equal(s.paid,8);
  assert.equal(s.pulls,20);
  assert.equal(day(state,71),true);
  assert.equal(day(state,71),false,'a repeated tick cannot inflate analytics or revenue');
  const era=liveVersionAnalytics(state)[0];
  assert.equal(era.grossRevenue,290);
  assert.equal(era.baseRevenue,200);
  assert.equal(era.gachaRevenue,90);
  assert.equal(era.days,1);
  assert.equal(era.endPlayers,1100);
  assert.equal(era.retention,99);
  assert.equal(era.avgSatisfaction,70);
  assert.equal(era.earnedPullEquivalent,12);
  assert.equal(era.paidPullEquivalent,8);
  assert.equal(era.activePlayerDays,s.active);
  assert.equal(era.payerPlayerDays,s.payers);
  assert.equal(state.rs,random,'analytics never consumes RNG or changes gameplay rolls');
  assert.equal(validLiveAnalyticsState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'all tracked metrics survive validated import');
  assert.equal(runtime.S.liveAnalytics.eras[0].grossRevenue,290);
});

test('new published version starts an independent analytics period with real per-day comparisons',t=>{
  const {state}=gameFixture(t,3);
  state.mau=1000;
  recordRelease(state,{key:'launch',type:'launch',name:'Launch'});
  assert.equal(day(state,71),true);
  assert.equal(day(state,72,economyDay(72),{baseRevenue:100,gachaRevenue:50,satisfaction:60,churn:20}),true);
  const second=recordRelease(state,{key:'plan:7',type:'feature',name:'The Great Expansion'});
  assert.ok(second);
  assert.equal(state.liveAnalytics.eras.length,2);
  assert.equal(state.liveAnalytics.eras[1].days,0);
  assert.equal(day(state,73,economyDay(73),{baseRevenue:400,gachaRevenue:100,satisfaction:85,churn:5}),true);
  const [prior,current]=liveVersionAnalytics(state);
  assert.equal(prior.grossRevenue,440);
  assert.equal(prior.perDay,220);
  assert.equal(prior.retention,98.5);
  assert.equal(current.grossRevenue,500);
  assert.equal(current.perDay,500);
  assert.equal(current.change.revenuePerDay,280);
  assert.equal(current.change.satisfaction,20);
  assert.equal(current.change.retention,1);
  assert.equal(beginVersionAnalytics(state,second),false,'release replay cannot duplicate the period');
  const before=JSON.stringify(state);
  const html=financeAnalytics(state);
  assert.match(html,/<h3>Analytics<\/h3>/);
  assert.match(html,/The Great Expansion/);
  assert.match(html,/Release-to-release performance/);
  assert.match(html,/Player participation &amp; pull funnel/);
  assert.match(html,/Sales by banner/);
  assert.match(html,/What is driving the trend/);
  assert.match(html,/v1\.1\.0/);
  assert.match(html,/\+\$280(?:\.00)?/);
  assert.equal(JSON.stringify(state),before,'analytics rendering is strictly read-only');
});

test('legacy saves do not backfill invented release revenue or audience history',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[{id:1,key:'launch',version:'1.0.0',type:'launch',name:'Past release',
    day:10,week:2,researchPoints:0,satisfaction:64,players:700}];
  state.d=90;
  delete state.liveAnalytics;
  assert.equal(load(JSON.stringify(state)),true,'the old save remains importable');
  assert.deepEqual(runtime.S.liveAnalytics,{version:1,lastDay:null,eras:[]});
  const previousCash=runtime.S.cash;
  assert.equal(day(runtime.S,91),true);
  const era=liveVersionAnalytics(runtime.S)[0];
  assert.equal(era.partial,true);
  assert.equal(era.trackingSinceDay,91);
  assert.equal(era.releaseDay,10);
  assert.equal(era.days,1);
  assert.equal(era.grossRevenue,290,'only the real day supplied is included');
  assert.match(versionComparison(runtime.S),/Partial history/);
  assert.equal(runtime.S.cash,previousCash,'recording observations cannot grant income');
  assert.equal(validLiveAnalyticsState(runtime.S),true);
});

test('invalid analytics snapshots are rejected by save validation atomically',t=>{
  const {state}=gameFixture(t,3);
  const one=recordRelease(state,{key:'launch',type:'launch',name:'Launch'});
  assert.ok(one);
  day(state,71);
  const valid=JSON.stringify(state);
  const edits=[
    a=>{a.eras[0].grossRevenue=-1;},
    a=>{a.eras[0].retainedPlayerDays=a.eras[0].atRiskPlayerDays+100;},
    a=>{a.eras[0].payerPlayerDays=a.eras[0].activePlayerDays+1;},
    a=>{a.eras[0].trackingSinceDay=state.d+8;},
    a=>{a.eras[0].days=9000;},
    a=>{a.eras.push({...a.eras[0]});},
    a=>{a.version=44;}
  ];
  for(const mutator of edits){
    const bad=structuredClone(state);
    mutator(bad.liveAnalytics);
    assert.equal(load(JSON.stringify(bad)),false,'tampered analytics must not load');
  }
  assert.equal(load(valid),true,'the original analytics remains recoverable');
});

test('Analytics banner sales shows lifetime revenue without changing historical setup costs',t=>{
  const {state}=gameFixture(t,3);
  state.items=[{id:1,n:'Skyblade',t:'5c',r:5,done:true}];
  state.bans=[
    {id:1,kind:'limited',name:'Skyblade Spotlight',item:1,pool:[1],s:7,w:3,rate:.8,setupCost:200},
    {id:2,kind:'limited',name:'Legacy Banner',item:1,pool:[1],s:1,w:3,rate:.8}
  ];
  state.gachaPulls={byBanner:{
    1:{id:1,name:'Skyblade Spotlight',kind:'limited',revenue:1000},
    2:{id:2,name:'Legacy Banner',kind:'limited',revenue:500}
  }};
  const before=JSON.stringify(state);
  const html=financeBannerSalesSection(state);
  assert.match(html,/Sales by banner/);
  assert.match(html,/Skyblade Spotlight/);
  assert.match(html,/Legacy Banner/);
  assert.match(html, /\$1\.0K/);
  assert.match(html, /\$500/);
  assert.doesNotMatch(html,/Return on setup/);
  assert.equal(financeBannerSales(state).total,1500);
  assert.equal(state.bans[0].setupCost,200);
  assert.equal(Object.hasOwn(state.bans[1],'setupCost'),false);
  assert.equal(validLiveAnalyticsState(state),true);
  assert.equal(financeBannerSalesSection(state),html);
  assert.equal(JSON.stringify(state),before);
});

test('new banner commissions store their actual setup fee while old banners stay compatible',t=>{
  const {state}=gameFixture(t,2);
  state.lw=11;
  state.items=[{id:1,n:'Sunblade',t:'5c',r:5,done:1,bannerTier:'limited'},
    ...[2,3,4].map(id=>({id,n:'Hero '+id,t:'4c',r:4,done:1}))];
  const result=saveBanner(state,{kind:'limited',name:'Sunblade',item:1,pool:[1,2,3,4],s:11,w:2});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.banner.setupCost,C.bannerCost);
  assert.equal(result.cost,C.bannerCost);
  assert.equal(load(JSON.stringify(state)),true,'the setup fee survives save/load');
  assert.equal(runtime.S.bans[0].setupCost,C.bannerCost);
  const legacy=structuredClone(runtime.S);
  delete legacy.bans[0].setupCost;
  assert.equal(load(JSON.stringify(legacy)),true,'older banners have no inferred setup cost');
  assert.equal(Object.hasOwn(runtime.S.bans[0],'setupCost'),false);
});

test('real live daily simulation populates analytics and refreshes Finance Analytics',t=>{
  const {state,fields}=gameFixture(t,3);
  state.ui.tab='finance';state.ui.financeTab='analytics';runtime.tab='finance';
  const dayBefore=state.d, cashBefore=state.cash;
  tick();
  assert.equal(state.d,dayBefore+1);
  assert.ok(state.liveAnalytics.eras.length>=1);
  assert.equal(state.liveAnalytics.lastDay,state.d);
  assert.ok(state.liveAnalytics.eras.at(-1).grossRevenue>0);
  assert.ok(state.cash>cashBefore);
  assert.match(fields.get('#main').innerHTML,/id="finance-analytics"/);
  assert.match(fields.get('#main').innerHTML,/id="analytics-versions"/);
  assert.equal(load(JSON.stringify(state)),true);
  const before=runtime.S.liveAnalytics.eras.at(-1).grossRevenue;
  assert.ok(financeAnalytics(runtime.S).includes('<h3>Analytics</h3>'));
  assert.equal(runtime.S.liveAnalytics.eras.at(-1).grossRevenue,before,'views do not resimulate day');
});

test('dashboard empty states, trend explanations, and 64-version retention stay bounded',t=>{
  const {state}=gameFixture(t,2);
  assert.match(financeAnalytics(state),/Release an update to start tracking its performance/);
  assert.match(playerFunnel(state),/No player spending recorded for this update yet/);
  assert.match(financeBannerSalesSection(state),/No banners yet/);
  state.ph=3;
  for(let i=0;i<MAX_ERAS+4;i++){
    state.d=70+i;
    const release={key:'plan:'+i,version:'1.'+i+'.0',type:'feature',name:'Update '+i,day:state.d,planId:i+1};
    assert.equal(beginVersionAnalytics(state,release),true);
  }
  assert.equal(state.liveAnalytics.eras.length,MAX_ERAS);
  assert.equal(state.liveAnalytics.eras[0].key,'plan:4');
  assert.equal(validLiveAnalyticsState(state),true);
  const drivers=performanceSignals(state);
  assert.match(drivers,/What is driving the trend/);
  assert.match(versionComparison(state),/latest 12 tracked periods/);
});
