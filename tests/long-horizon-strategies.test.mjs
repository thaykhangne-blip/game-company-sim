import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { C } from '../src/config.js';
import { live,week } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { recordRelease } from '../src/releases.js';
import { openReleaseAudience } from '../src/release-audience.js';
import { initialFinance,recordFinance,financeLifetime,validFinanceState } from '../src/finance-model.js';
import { SPENDING_PROFILES } from '../src/player-economy.js';
import { migrateStaffState,validStaffState,staffPayroll } from '../src/studio-staff.js';
import { advanceMarket } from '../src/market-model.js';
import { advanceLiveHealth } from '../src/live-pressure.js';
import { shopCommercialPressure,PROMOTION_WINDOW_WEEKS } from '../src/shop-balance.js';
import { availablePacks } from '../src/economy-packs.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { addPromotion,PROMOTION_PRESETS,validatePromotionState } from '../src/live-promotions.js';
import { liveOperationsPressure,operationsDrivers,FATIGUE_WINDOW_DAYS } from '../src/live-operations-balance.js';
import { liveOverview } from '../src/live-ui.js';
import { startMarketingActivity, advanceMarketingActivities, marketingFatigue } from '../src/marketing-activities.js';
import { decaySocialPublicity } from '../src/social-publicity.js';
import { performanceSignals } from '../src/finance-analytics-ui.js';
import { validLiveAnalyticsState } from '../src/live-analytics.js';

const money=n=>Math.round(n*100)/100;
function promoted(state,level=1,pricePack='starter') {
  const plan=createUpdatePlan(state,'Seasonal shop campaign','major');
  assert.equal(plan.ok,true,plan.error);
  const now=Math.floor(state.d/7)+1;
  const result=addPromotion(state,{
    planId:plan.plan.id,presetId:'discount',packId:pricePack,level,startWeek:now});
  assert.equal(result.ok,true,result.error);
  plan.plan.status='published';plan.plan.publishedWeek=now;
  return result.promotion;
}
test('renewed deep releases do not reach the fatigue cap simply by existing for years',t=>{
  const {state}=gameFixture(t);
  state.d=70+4*336;
  const rows=Array.from({length:48},(_,i)=>({
    id:i+1,key:'long:'+i,type:'feature',day:70+28*i,
    version:'1.'+(i+1)+'.0',name:'Rich content '+i,
    contentKeys:Array.from({length:5},(_,k)=>'u:'+(i*5+k+1))
  }));
  state.releases=[{id:1,key:'launch',type:'launch',day:70,version:'1.0.0'},...rows];
  const m=operationsDrivers(state);
  assert.equal(FATIGUE_WINDOW_DAYS,168);
  assert.equal(m.releaseCycles,48,'lifetime versions still count toward service complexity');
  assert.ok(m.recentReleaseCycles<=7,'only the last six months drive content fatigue');
  assert.ok(m.releaseFatigue<.15,
    'forty-eight substantial distinct releases must not be penalized for longevity');
  const shallow=structuredClone(state);
  shallow.releases=shallow.releases.map(row=>row.type==='launch'?row:{
    ...row,type:'patch',contentKeys:[]});
  assert.ok(operationsDrivers(shallow).releaseFatigue>m.releaseFatigue,
    'repetitive shallow updates must still lose player interest');
  const old=structuredClone(state);
  state.d+=FATIGUE_WINDOW_DAYS+1;
  const recovered=operationsDrivers(state);
  assert.equal(recovered.recentReleaseCycles,0);
  assert.equal(recovered.releaseFatigue,0,
    'past launch-day mistakes naturally age out; separate staleness pressure still applies');
  assert.deepEqual(old.releases,state.releases,'the simulation never changes release history while assessing fatigue');
});

test('shop price-to-currency value and sale incentives have bounded, honest effects',t=>{
  const {state}=gameFixture(t);
  const baseline=shopCommercialPressure(state),baselinePressure=liveOperationsPressure(state);
  assert.ok(Math.abs(baseline.shopValueIndex-1)<1e-9);
  assert.equal(baseline.promotionFatigue,0);
  assert.equal(baseline.promotionLift,0);
  const original=JSON.stringify(state);
  assert.deepEqual(shopCommercialPressure(state),baseline,'pricing advice is read only');
  assert.equal(JSON.stringify(state),original);
  for(const pack of state.economyPacks.packs)pack.priceCents=9999;
  const overpriced=shopCommercialPressure(state);
  assert.equal(overpriced.affordableOffers,0);
  assert.ok(overpriced.shopDemandMultiplier<baseline.shopDemandMultiplier);
  assert.ok(liveOperationsPressure(state).churnMultiplier>baselinePressure.churnMultiplier);
  assert.match(liveOperationsPressure(state).advice,/shop|pack|value|affordable/i);
  state.economyPacks.packs[0].priceCents=99;
  state.economyPacks.packs[0].units=25000;
  const giveaway=shopCommercialPressure(state);
  assert.ok(giveaway.shopDemandMultiplier>baseline.shopDemandMultiplier);
  assert.ok(giveaway.shopDemandMultiplier<=1.23);
  state.gacha.access='Earned only';
  const earned=shopCommercialPressure(state);
  assert.equal(earned.shopDemandMultiplier,1,
    'paid-shop price changes never affect earned-only game currencies');
});

test('an active published discount has a real but capped participation benefit and retains lower price',t=>{
  const {state}=gameFixture(t);
  const price=availablePacks(state,state.gacha.cost).find(pack=>pack.id==='starter').priceCents;
  const cashBefore=state.cash;
  const discounted=promoted(state,2);
  const expectedCost=PROMOTION_PRESETS[0].baseCost*(1+.35*2);
  assert.equal(discounted.cost,expectedCost);
  assert.equal(state.cash,cashBefore-expectedCost,'campaigns are paid up front, even if no sales follow');
  const offer=availablePacks(state,state.gacha.cost).find(pack=>pack.id==='starter');
  assert.equal(offer.priceCents,Math.round(price*.7));
  const lift=shopCommercialPressure(state);
  assert.ok(lift.promotionLift>0);
  assert.ok(lift.promotionLift<=.14);
  const before=JSON.stringify(state);
  assert.equal(shopCommercialPressure(state).shopDemandMultiplier,lift.shopDemandMultiplier);
  assert.equal(JSON.stringify(state),before,'previewing prices can never charge or grant any funds');
  const openingCash=state.cash;
  state.items=[{id:1,n:'Aster',t:'5c',r:5,done:1,pw:70}];
  state.bans=[{id:1,kind:'standard',name:'Permanent',s:1,w:null,item:1,pool:[1],rate:.8}];
  live();
  const report=state.playerEconomy.lastReport;
  assert.ok(report && report.processed);
  assert.ok(report.revenue>=0);
  assert.equal(money(report.byBanner.reduce((sum,row)=>sum+row.revenue,0)),money(report.revenue),
    'discounted purchasing is still attributed once to a banner');
  assert.ok(state.cash>=openingCash,'any cash after campaign activation is generated by actual sales');
  assert.ok(validatePromotionState(state));
});

test('repeated discounts bring temporary promotion fatigue; waiting allows recovery',t=>{
  const {state}=gameFixture(t);
  state.d=70+28*4;
  const now=Math.floor(state.d/7)+1;
  const plans=[],promos=[];
  for(let i=0;i<11;i++){
    const start=now-20+i*2,planId=i+1;
    plans.push({id:planId,status:'published',publishedWeek:start});
    promos.push({id:planId,planId,presetId:'discount',packId:'starter',
      startWeek:start,durationWeeks:2,level:2,cost:2500,createdDay:70});
  }
  state.releasePlans=plans;state.livePromotions=promos;
  const high=shopCommercialPressure(state),lifecycle=liveOperationsPressure(state);
  assert.equal(PROMOTION_WINDOW_WEEKS,24);
  assert.equal(high.recentOffers,11);
  assert.ok(high.promotionFatigue>.2);
  assert.ok(lifecycle.gachaDemandMultiplier<1);
  assert.ok(lifecycle.satisfactionDelta<0);
  assert.match(lifecycle.advice,/discount|campaign|deal/i);
  assert.match(liveOverview(state),/Promotion fatigue/);
  assert.match(performanceSignals(state),/Discount saturation/);
  state.d+=PROMOTION_WINDOW_WEEKS*7+15;
  const calm=shopCommercialPressure(state);
  assert.equal(calm.promotionFatigue,0);
  assert.ok(calm.shopDemandMultiplier>high.shopDemandMultiplier);
});

function scenario(t,{
  label,days=336*3,releases='varied',roles=2,shop='balanced',startingCash=350000,
  marketing='none',quality=4.3
}={}) {
  const {state}=gameFixture(t,3);
  state.rs=1234;state.d=70;state.mau=22000;state.sat=84;state.cash=startingCash;
  state.q={gameplay:quality,story:quality,art:quality,audio:quality,tech:quality,comm:quality};
  state.sat=Math.min(state.sat,quality*20);
  delete state.staff;
  state.st={des:roles,art:roles,eng:roles,cm:roles};
  migrateStaffState(state);
  state.finance=initialFinance(state,state.cash);
  state.items=[{id:1,n:'Opening hero',t:'5c',r:5,done:1,pw:78}];
  state.bans=[{id:1,name:'Standard starter',kind:'standard',item:1,pool:[1],s:1,w:null,rate:.8}];
  if(shop==='overpriced'){
    for(const pack of state.economyPacks.packs)pack.priceCents=9999;
  }
  recordRelease(state,{key:'launch',type:'launch',name:'Initial launch'});
  const snapshots=[];
  const cohortPaid=Object.fromEntries(SPENDING_PROFILES.map(profile=>[profile.id,0]));
  let cost=0,published=0,bankruptDay=null,spentOnContent=0,spentOnMarketing=0;
  for(let i=1;i<=days;i++){
    state.d=70+i;
    if(marketing!=='none' && (i-1)%(marketing==='aggressive'?14:56)===0){
      const choices=['dev-diary','gameplay-teaser','fan-art-contest','creator-preview'];
      const index=Math.floor((i-1)/(marketing==='aggressive'?14:56))%choices.length;
      const launched=startMarketingActivity(state,choices[index]);
      if(launched.ok)spentOnMarketing+=launched.entry.cost;
    }
    decaySocialPublicity(state);advanceMarketingActivities(state);
    advanceMarket(state);advanceLiveHealth(state);
    const cadence=releases==='varied'?56:releases==='shallow'?21:
      releases==='spam'?7:Infinity;
    if(Number.isFinite(cadence)&&i%cadence===0){
      published++;
      const depth=releases==='varied'?5:1;
      const charge=depth===5?160000:8000;
      state.cash-=charge;spentOnContent+=charge;
      recordFinance(state,-charge,'expense','Content development',label+' scheduled QA/production budget');
      // Model the publication evidence that modern releases actually supply.
      // Previously this fixture added scope after recordRelease and omitted
      // measured polish, so competition treated even expensive releases as
      // unpolished and version discovery never ran.
      const contentKeys=Array.from({length:depth},(_,k)=>'u:'+(published*10+k+1));
      const plan={id:published,contentKeys};
      const beforePlayers=state.mau;
      const release=recordRelease(state,{key:'scenario:'+i,
        type:depth===5?'feature':'patch',name:'Studio version '+published,
        planId:plan.id,contentKeys,researchPoints:depth===5?30:10,
        updateKind:depth===5?'major':'hotfix',versionBump:'minor',
        polishScore:depth===5?88:70});
      // Still an economic fixture, not a substitute for real production/QA.
      openReleaseAudience(state,plan,release,beforePlayers);
    }
    const pre=state.cash;
    live();
    for(const segment of state.playerEconomy.lastReport?.profiles||[])
      cohortPaid[segment.id]+=segment.revenue||0;
    assert.ok(state.cash>=pre,'Live income cannot be negative or double-debit the studio');
    if(state.d%7===0)week();
    if(i%336===0||i===days){
      const p=liveOperationsPressure(state);
      snapshots.push({year:Math.floor(i/336)+1,day:state.d,cash:money(state.cash),
        sat:money(state.sat),audience:Math.round(state.mau),
        revenue:money(state.drev),fatigue:money(p.releaseFatigue),
        maturity:money(p.yearsLive),support:p.weeklyOperationsCost,
        marketingValue:money(p.shopDemandMultiplier)});
    }
    if(state.cash<C.lose){bankruptDay=i;break;}
  }
  assert.equal(validFinanceState(state),true,label+' live finance ledger');
  assert.equal(validStaffState(state),true,label+' employee and salary ledger');
  assert.equal(validLiveAnalyticsState(state),true,label+' version analytics snapshot');
  const lifetime=financeLifetime(state);
  const totals={
    label,days:bankruptDay===null?days:bankruptDay,
    bankruptDay,cash:money(state.cash),audience:Math.round(state.mau),
    sat:money(state.sat),published,spentOnContent,spentOnMarketing,
    marketingFatigue:money(marketingFatigue(state)),hype:money(state.socialPublicity?.hype||0),
    grossRevenue:money(lifetime.revenue),expenses:money(lifetime.expense),
    bannerRevenue:money(state.gachaPulls?.totals?.revenue||0),
    lastFatigue:money(liveOperationsPressure(state).releaseFatigue),
    cohortPaid:Object.fromEntries(Object.entries(cohortPaid).map(([key,value])=>[key,money(value)])),
    weeklyPayroll:staffPayroll(state),snapshots
  };
  assert.ok(Number.isFinite(totals.cash)&&Number.isFinite(totals.grossRevenue)&&
    Number.isFinite(totals.sat)&&totals.sat>=0&&totals.sat<=100);
  return {state,totals};
}

test('three-year scenarios reward varied releases over repetitive updates and overstaffing',t=>{
  const balanced=scenario(t,{label:'balanced',releases:'varied'});
  const shallow=scenario(t,{label:'shallow',releases:'shallow'});
  const staffed=scenario(t,{label:'overstaffed',releases:'varied',roles:5});
  const stale=scenario(t,{label:'stale',releases:'none'});
  const overpriced=scenario(t,{label:'overpriced',releases:'varied',shop:'overpriced'});
  const b=balanced.totals,s=shallow.totals,o=staffed.totals,n=stale.totals,p=overpriced.totals;
  t.diagnostic('three-year scenario comparison: '+JSON.stringify([b,s,o,n,p].map(({label,days,cash,audience,sat,published,spentOnContent,grossRevenue,expenses,bannerRevenue,lastFatigue,bankruptDay,weeklyPayroll})=>({label,days,cash,audience,sat,published,spentOnContent,grossRevenue,expenses,bannerRevenue,lastFatigue,bankruptDay,weeklyPayroll}))));
  assert.equal(b.days,336*3,'well-run studio survives three full in-game years');
  assert.ok(b.published>=15,'meaningful version cycles continue for years');
  assert.ok(b.cash>0,'healthy operating studio remains solvent');
  assert.ok(s.lastFatigue>b.lastFatigue,
    'fast shallow patch cycles face higher attention fatigue than varied releases');
  assert.ok(s.audience<b.audience,
    'lower variety and higher fatigue reduce the mature active audience');
  assert.ok(o.cash<b.cash,'additional payroll lowers net cash with identical content and market conditions');
  assert.equal(o.audience,b.audience,'headcount alone cannot magically attract players when no extra content was produced');
  assert.ok(o.weeklyPayroll>b.weeklyPayroll,'additional staff have ongoing wage obligations');
  assert.ok(p.bannerRevenue<b.bannerRevenue,
    'premium-priced inaccessible packs deter actual paid purchases');
  assert.equal(b.cohortPaid.free,0,'free players are not incorrectly converted into paying customers');
  assert.ok(b.cohortPaid.light>0 && b.cohortPaid.regular>0 && b.cohortPaid.collector>0,
    'real paid spending comes from each budget-constrained paying cohort');
  assert.ok(Math.abs(Object.values(b.cohortPaid).reduce((a,b)=>a+b,0)-b.bannerRevenue)<2,
    'cohort purchases reconcile with banner revenue over the multi-year horizon');
  assert.ok(s.sat<b.sat,'shallow hotfix spam no longer indefinitely freezes satisfaction');
  assert.ok(n.audience<b.audience,
    'a game that stops releasing anything eventually loses active audience');
  assert.ok(b.snapshots.length===3);
  t.diagnostic(JSON.stringify([b,s,o,n,p].map(({label,days,cash,audience,sat,
    published,spentOnContent,grossRevenue,expenses,bannerRevenue,lastFatigue,bankruptDay})=>
    ({label,days,cash,audience,sat,published,spentOnContent,
      grossRevenue,expenses,bannerRevenue,lastFatigue,bankruptDay}))));
  const stable=JSON.stringify(balanced.state);
  assert.equal(load(stable),true,'multi-year audience, finance, wallets and analytics survive a real save import');
  assert.equal(runtime.S.liveAnalytics.lastDay,balanced.state.d);
  assert.equal(runtime.S.finance.years['1'].revenue>=0,true);
});

test('three-year marketing stress keeps overpromotion and low-quality launches distinct from balanced operations',t=>{
  const steady=scenario(t,{label:'balanced outreach',releases:'varied',marketing:'steady'});
  const aggressive=scenario(t,{label:'constant ads',releases:'varied',marketing:'aggressive'});
  const neglected=scenario(t,{label:'ads without content',releases:'none',marketing:'aggressive',
    quality:2.4,startingCash:350000});
  const b=steady.totals,a=aggressive.totals,n=neglected.totals;
  t.diagnostic('v0.12 outreach strategy comparison: '+JSON.stringify([b,a,n].map(row=>({
    label:row.label,days:row.days,cash:row.cash,audience:row.audience,
    satisfaction:row.sat,marketing:row.spentOnMarketing,fatigue:row.marketingFatigue,
    hype:row.hype,bankruptDay:row.bankruptDay
  }))));
  assert.equal(b.days,1008,'sustainable updates and restrained marketing remain viable for three years');
  assert.ok(a.spentOnMarketing>b.spentOnMarketing*2,
    'always-on outreach spends substantially more real studio money');
  assert.ok(a.marketingFatigue>=.15 && b.marketingFatigue<.10,
    'always-on ads build meaningful fatigue while spaced campaigns remain effective');
  assert.ok(n.audience<b.audience,
    'promotion cannot replace good games and meaningful updates');
  assert.ok(n.sat<b.sat,
    'disappointing players despite a big marketing push worsens satisfaction');
  assert.ok(n.spentOnMarketing>0,'even unsuccessful campaigns were charged once');
  assert.ok(a.grossRevenue>=0&&n.grossRevenue>=0,
    'public hype never becomes imaginary negative or unrecorded income');
  for(const item of [steady,aggressive,neglected]){
    assert.ok(validFinanceState(item.state),item.totals.label+' finance remains valid');
    assert.ok(validLiveAnalyticsState(item.state),item.totals.label+' version tracking remains valid');
    assert.equal(load(JSON.stringify(item.state)),true,
      item.totals.label+' full saved game must reopen after multiple in-game years');
  }
});
