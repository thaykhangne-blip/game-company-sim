import { gameSalesHistory } from './finance-model.js';

// Persistent per-version Live Operations analytics. These are modeled-player
// observations, not web telemetry. Start at the day tracking becomes available:
// older games must never get invented historical revenue, retention or funnels.
const MAX_ERAS = 64;
const MAX_TOTAL = 1e15;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const amount = value => finite(value) ? Math.max(0, Math.min(MAX_TOTAL, value)) : 0;
const rounded = value => Math.round(amount(value) * 100) / 100;
const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
const FIELDS = [
  'grossRevenue','baseRevenue','gachaRevenue','atRiskPlayerDays','retainedPlayerDays',
  'acquiredPlayers','lostPlayers','satisfactionTotal','activePlayerDays','pullerPlayerDays',
  'payerPlayerDays','pulls','earnedPullEquivalent','paidPullEquivalent'
];
const versionRelease = release => record(release) &&
  (release.type === 'launch' || integer(release.planId) && release.planId > 0 ||
    ['patch','feature','chapter','event','improvement','cosmetic'].includes(release.type));
const dayOf = state => integer(state?.d) ? state.d : 0;
const initialLiveAnalytics = () => ({version:1,lastDay:null,eras:[]});
function ensureLiveAnalytics(state) {
  if (!record(state.liveAnalytics)) state.liveAnalytics = initialLiveAnalytics();
  return state.liveAnalytics;
}
function migrateLiveAnalytics(state) {
  const analytics=ensureLiveAnalytics(state);
  // Older saves kept totals only. Recover daily records once, before the
  // rolling ledger expires. A studio-wide daily total can include other games.
  let history;
  for (const era of analytics.eras) {
    if (era.peakDailyRevenue !== undefined) continue;
    era.peakDailyRevenue=null;
    if (!era.days) continue;
    if (era.days===1 || era.grossRevenue===0) {
      era.peakDailyRevenue=era.grossRevenue;
      continue;
    }
    history ??= gameSalesHistory(state.finance);
    // A manual release can share a date with the previous period's last tick.
    const first=era.lastDay-era.days+1;
    let total=0;
    for (const [day,row] of Object.entries(history)) {
      if (Number(day)<first || Number(day)>era.lastDay) continue;
      const value=row[state.gameId ?? 1];
      if (!(value>0)) continue;
      total+=value;
      era.peakDailyRevenue=Math.max(era.peakDailyRevenue ?? 0,value);
    }
    // Each daily ledger component rounds to cents. Discard conflicting
    // history, and flag a truncated period instead of presenting it as complete.
    const tolerance=era.days*.01+1e-6;
    if (total>era.grossRevenue+tolerance || era.peakDailyRevenue>era.grossRevenue+.01)
      era.peakDailyRevenue=null;
    if (era.peakDailyRevenue===null || total<era.grossRevenue-tolerance) era.peakPartial=true;
  }
  return analytics;
}
function makeEra(state, release, partial) {
  const day = dayOf(state);
  const key = String(release?.key || 'unversioned:' + day).slice(0,180);
  return {
    key, version:String(release?.version || '1.0.0').slice(0,40),
    name:String(release?.name || 'Live game').slice(0,100),
    releaseDay:integer(release?.day) ? Math.min(day,release.day) : day,
    trackingSinceDay:day, partial:!!partial, days:0,lastDay:null,peakDailyRevenue:null,
    startPlayers:amount(state.mau),endPlayers:amount(state.mau),
    startSatisfaction:clamp(amount(state.sat),0,100),
    endSatisfaction:clamp(amount(state.sat),0,100),
    ...Object.fromEntries(FIELDS.map(key=>[key,0]))
  };
}
function beginVersionAnalytics(state, release) {
  if (state?.ph !== 3 || !versionRelease(release) || release.legacy === true) return false;
  const analytics=ensureLiveAnalytics(state);
  if (analytics.eras.some(row=>row.key===release.key)) return false;
  analytics.eras.push(makeEra(state,release,false));
  if (analytics.eras.length>MAX_ERAS) analytics.eras.shift();
  return true;
}
function trackedEra(state) {
  const analytics=ensureLiveAnalytics(state);
  if (analytics.eras.length) return analytics.eras.at(-1);
  const release=(Array.isArray(state.releases)?state.releases:[])
    .filter(versionRelease).sort((a,b)=>a.day-b.day || a.id-b.id).at(-1);
  const era=makeEra(state,release,true);
  analytics.eras.push(era);
  return era;
}
function dayPlayerFunnel(report) {
  if (report?.processed !== true) return {active:0,pullers:0,payers:0,pulls:0,earned:0,paid:0};
  const profiles = new Map((report.profiles || []).map(row=>[row.id,row]));
  const weight=profileId=>{
    const p=profiles.get(profileId);
    return p && p.sampleWallets>0 ? amount(p.representedPlayers)/p.sampleWallets : 0;
  };
  const active=[...profiles.values()].reduce((sum,row)=>
    sum+weight(row.id)*amount(row.activeWallets),0);
  const pulling=new Map(),paying=new Map();
  for(const order of report.orders || []){
    if(!order?.walletId)continue;
    pulling.set(order.walletId,weight(order.profileId));
    if(amount(order.purchaseRevenue)>0)paying.set(order.walletId,weight(order.profileId));
  }
  const cost=new Map((report.banners || []).map(row=>[row.id,row.rules?.cost]));
  let earned=0,paid=0;
  for(const row of report.byBanner || []){
    const unit=cost.get(row.id);
    if(!(unit>0))continue;
    earned+=amount(row.earnedTicketsSpent)+amount(row.earnedSpent)/unit;
    paid+=amount(row.paidTicketsSpent)+amount(row.paidSpent)/unit;
  }
  const pulls=amount(report.pulls);
  // Shared premium/earned funding on one roll creates fractional equivalents,
  // not separately counted whole pulls; the sum matches funded weighted pulls.
  const scale=earned+paid>pulls+1e-6 && pulls>=0 ? pulls/(earned+paid) : 1;
  return {
    active:amount(active),
    pullers:amount([...pulling.values()].reduce((a,b)=>a+b,0)),
    payers:amount([...paying.values()].reduce((a,b)=>a+b,0)),
    pulls,earned:amount(earned*scale),paid:amount(paid*scale)
  };
}
function recordLiveAnalyticsDay(state, {beforePlayers,acquiredPlayers,lostPlayers,
  baseRevenue,gachaRevenue,economyReport} = {}) {
  if(state?.ph!==3 || !integer(state.d) || economyReport?.processed!==true ||
    economyReport.day!==state.d)return false;
  const analytics=ensureLiveAnalytics(state);
  if(analytics.lastDay!==null && state.d<=analytics.lastDay)return false;
  const era=trackedEra(state),previous=amount(beforePlayers);
  const funnel=dayPlayerFunnel(economyReport);
  const increments={
    grossRevenue:amount(baseRevenue)+amount(gachaRevenue),
    baseRevenue:amount(baseRevenue),gachaRevenue:amount(gachaRevenue),
    atRiskPlayerDays:previous,
    retainedPlayerDays:Math.max(0,previous-amount(lostPlayers)),
    acquiredPlayers:amount(acquiredPlayers),lostPlayers:amount(lostPlayers),
    satisfactionTotal:clamp(amount(state.sat),0,100),
    activePlayerDays:funnel.active,pullerPlayerDays:funnel.pullers,
    payerPlayerDays:funnel.payers,pulls:funnel.pulls,
    earnedPullEquivalent:funnel.earned,paidPullEquivalent:funnel.paid
  };
  for(const field of FIELDS) era[field]=Math.min(MAX_TOTAL,era[field]+increments[field]);
  era.peakDailyRevenue=Math.max(era.peakDailyRevenue ?? 0,amount(increments.grossRevenue));
  // A scheduled release may open before today's simulation. Manual launches
  // after the tick keep the opening totals and never borrow yesterday's churn.
  if (era.opening && era.releaseDay===state.d) {
    era.opening.newPlayers+=increments.acquiredPlayers;
    era.opening.lostPlayers=increments.lostPlayers;
  }
  era.days++;
  era.lastDay=state.d;
  era.endPlayers=amount(state.mau);
  era.endSatisfaction=clamp(amount(state.sat),0,100);
  analytics.lastDay=state.d;
  return true;
}
function validLiveAnalyticsState(state) {
  const a=state?.liveAnalytics;
  if(a==null)return true; // old saves had no analytics.
  if(!record(a)||a.version!==1||!(a.lastDay===null||integer(a.lastDay)&&a.lastDay<=dayOf(state))||
    !Array.isArray(a.eras)||a.eras.length>MAX_ERAS)return false;
  const keys=new Set();
  return a.eras.every(row=>{
    if(!record(row)||typeof row.key!=='string'||!row.key||row.key.length>180||keys.has(row.key)||
      typeof row.version!=='string'||!/^\d+\.\d+\.\d+$/.test(row.version)||
      typeof row.name!=='string'||row.name.length>100||
      !integer(row.releaseDay)||!integer(row.trackingSinceDay)||
      row.releaseDay>row.trackingSinceDay||row.trackingSinceDay>dayOf(state)||
      typeof row.partial!=='boolean'||!integer(row.days)||
      row.days>dayOf(state)-row.trackingSinceDay+1||
      !(row.lastDay===null&&row.days===0 ||
        integer(row.lastDay)&&row.lastDay>=row.trackingSinceDay&&row.lastDay<=dayOf(state)&&row.days>0)||
      !['startPlayers','endPlayers','startSatisfaction','endSatisfaction'].every(key=>
        finite(row[key])&&row[key]>=0&&row[key]<=
          (key.includes('Satisfaction')?100:MAX_TOTAL))||
      !FIELDS.every(key=>finite(row[key])&&row[key]>=0&&row[key]<=MAX_TOTAL)||
      (row.peakDailyRevenue!=null && (!row.days || !finite(row.peakDailyRevenue) ||
        row.peakDailyRevenue<0 || row.peakDailyRevenue>row.grossRevenue+.01)) ||
      (row.peakPartial!==undefined && typeof row.peakPartial!=='boolean') ||
      (row.opening!==undefined && (!record(row.opening) ||
        !['discovery','newPlayers','returningPlayers','lostPlayers'].every(key=>
          finite(row.opening[key]) && row.opening[key]>=0 && row.opening[key]<=MAX_TOTAL) ||
        row.opening.discovery>row.opening.newPlayers ||
        row.opening.newPlayers+row.opening.returningPlayers>row.acquiredPlayers+1e-5 ||
        row.opening.lostPlayers>row.lostPlayers)) ||
      row.satisfactionTotal>row.days*100+1e-5||
      row.retainedPlayerDays>row.atRiskPlayerDays+1e-5 ||
      row.payerPlayerDays>row.pullerPlayerDays+1e-5 ||
      row.pullerPlayerDays>row.activePlayerDays+1e-5) return false;
    keys.add(row.key);return true;
  });
}
function liveVersionAnalytics(state) {
  const eras=Array.isArray(state?.liveAnalytics?.eras)?state.liveAnalytics.eras:[];
  return eras.map((era,index)=>{
    const days=era.days,previous=index?eras[index-1]:null;
    const retention=era.atRiskPlayerDays>0?
      clamp(100*era.retainedPlayerDays/era.atRiskPlayerDays,0,100):null;
    const avgSatisfaction=days?era.satisfactionTotal/days:null;
    const perDay=days?era.grossRevenue/days:null;
    const former=previous&&previous.days>0?previous:null;
    return {...era,retention,avgSatisfaction,perDay,
      change:{revenuePerDay:former?perDay-former.grossRevenue/former.days:null,
        retention:former&&former.atRiskPlayerDays>0&&retention!==null?
          retention-100*former.retainedPlayerDays/former.atRiskPlayerDays:null,
        satisfaction:former&&avgSatisfaction!==null?
          avgSatisfaction-former.satisfactionTotal/former.days:null}};
  });
}
// Keep fractional players in the simulation. Round the net once and balance
// the displayed counts so new + returning - lost always adds up on screen.
export function playerMovementCounts(acquired, returning, lost) {
  const net = Math.round(acquired - lost) || 0;
  const returningPlayers = Math.round(returning);
  const lostPlayers = Math.round(lost);
  return { newPlayers:net + lostPlayers - returningPlayers, returningPlayers, lostPlayers, net };
}
export {MAX_ERAS,initialLiveAnalytics,migrateLiveAnalytics,validLiveAnalyticsState,
  beginVersionAnalytics,dayPlayerFunnel,recordLiveAnalyticsDay,liveVersionAnalytics};
