// Long-horizon live-service operating pressure. Pure and deterministic: all
// signals are derived from shipped content, audience and the fictional market.
// No RNG, hidden extra sales, or new save fields. A healthy studio can sustain
// growth, but repeated shallow releases cannot compound forever.
import { marketPosition } from './market-competition.js';
import { shopCommercialPressure } from './shop-balance.js';

const YEAR_DAYS = 336;
const FATIGUE_WINDOW_DAYS = 168; // six in-game months of release history
const clamp = (value,low,high) => Math.min(high,Math.max(low,value));
const finite = n => typeof n === 'number' && Number.isFinite(n);
const number = (n,otherwise=0) => finite(n) ? n : otherwise;
const isDay = n => Number.isSafeInteger(n) && n >= 0;
const recentVersions = state => (Array.isArray(state?.releases) ? state.releases : [])
  .filter(row => row && !row.legacy && isDay(row.day) && row.day <= state.d &&
    row.type !== 'launch' &&
    (Number.isSafeInteger(row.planId) && row.planId > 0 ||
      ['patch','event','chapter','feature','improvement','cosmetic'].includes(row.type)))
  .sort((a,b)=>a.day-b.day||a.id-b.id);

// Depth and novelty distinguish substantial releases from minor maintenance.
// The shipped package is immutable, so a patch planned after release cannot
// retroactively affect its historical audience response.
function releaseDepth(release) {
  const scope = Array.isArray(release.contentKeys) ? new Set(release.contentKeys).size : 0;
  const major = release.versionBump === 'major' || release.version?.match(/^[2-9][0-9]*\.0\.0$/);
  const meaningful = major || scope >= 3 || ['feature','chapter'].includes(release.type) && scope >= 2;
  return {scope,major:!!major,meaningful};
}
function operationsDrivers(state) {
  const day=isDay(state?.d)?state.d:0;
  const start=(Array.isArray(state?.releases)?state.releases:[])
    .find(release=>release?.type==='launch'&&isDay(release.day))?.day;
  const fallback=isDay(state?.launchPublishedWeek)&&state.launchPublishedWeek>0?
    (state.launchPublishedWeek-1)*7 : isDay(state?.lw)&&state.lw>0?(state.lw-1)*7:day;
  const age=Math.max(0,day-(isDay(start)?start:fallback));
  const versions=recentVersions(state);
  // The number of lifetime updates affects upkeep/complexity, not loyalty
  // forever. A studio releasing polished work for 5 years should not hit the
  // fatigue cap merely for having published 40 updates in its history.
  const recent=versions.filter(release=>release.day>=day-FATIGUE_WINDOW_DAYS);
  let fatigue=0,previous=null;
  for(const release of recent.slice(-6)){
    const depth=releaseDepth(release);
    if(!depth.meaningful)fatigue+=.054;
    else fatigue-=depth.major ? .065 : Math.min(.036,depth.scope*.009);
    if(previous && previous.type===release.type && !depth.major)fatigue+=.034;
    if(previous && release.day-previous.day<21)fatigue+=.027;
    previous=release;
  }
  const releaseFatigue=clamp(Math.max(0,fatigue)+
    Math.max(0,recent.length-3)*.018,0,.46);
  // Every published game system has code, QA, moderation and support to carry.
  const distinctFeatures=new Set(versions.flatMap(release=>
    Array.isArray(release.contentKeys)?release.contentKeys.filter(key=>typeof key==='string'):[])).size;
  const complexity=1+clamp(distinctFeatures*.022+versions.length*.033,0,1.5);
  const q=state?.q||{};
  const qualities=['gameplay','story','art','audio','tech','comm']
    .map(key=>clamp(number(q[key],3),0,5));
  const averageQuality=qualities.reduce((sum,value)=>sum+value,0)/qualities.length;
  const competitorAudience=marketPosition(state).rivalTotal;
  // Rival audience is the addressable market anchor. A well-made game wins a
  // larger share, but marketing cannot recruit infinite new users every day.
  const addressable=Math.round(clamp(competitorAudience*
    (.115+.075*(averageQuality/5)),40000,380000));
  const population=clamp(number(state?.mau),0,1e9);
  const saturation=clamp(population/Math.max(1,addressable),0,1);
  return { ageDays:age,yearsLive:age/YEAR_DAYS,releaseCycles:versions.length,
    recentReleaseCycles:recent.length,releaseFatigue,shippedContent:distinctFeatures,complexity,
    saturation,addressable,averageQuality,population };
}
function liveOperationsPressure(state) {
  const m=operationsDrivers(state),shop=shopCommercialPressure(state);
  if(state?.ph!==3)return { ...m,...shop,acquisitionMultiplier:1,churnMultiplier:1,
    baseRevenueMultiplier:1,gachaDemandMultiplier:1,satisfactionDelta:0,
    weeklyOperationsCost:0,signal:'Pre-launch',advice:'Plan a stable first launch.' };
  const years=clamp(m.yearsLive,0,9);
  const acquisitionMultiplier=clamp(1-.70*Math.pow(m.saturation,.82)-
    .40*m.releaseFatigue-.028*years,.27,1);
  const churnMultiplier=clamp((1+.62*m.saturation+
    1.35*m.releaseFatigue+.062*years)*(1+.18*shop.promotionFatigue+
      Math.max(0,-shop.shopValueAdjustment)*.10),1,3);
  const baseRevenueMultiplier=clamp(1-.43*m.saturation-
    .72*m.releaseFatigue-.042*years,.37,1);
  const gachaDemandMultiplier=clamp((1-.23*m.saturation-
    .51*m.releaseFatigue-.025*years)*shop.shopDemandMultiplier,.45,1.16);
  const satisfactionDelta=-(m.releaseFatigue*10+
    shop.promotionFatigue*3+Math.max(0,-shop.shopValueAdjustment)*2+
    Math.max(0,m.yearsLive-1)*.3);
  const yearlyInflation=1+Math.min(.9,m.yearsLive*.14);
  const weeklyOperationsCost=state.ph===3 ? Math.round(
    (280+m.population*.045)*m.complexity*yearlyInflation) : 0;
  const signal=m.releaseFatigue>=.25?'Content fatigue':
    shop.promotionFatigue>=.14?'Promotion fatigue':
    m.saturation>=.8?'Mature audience':m.complexity>=1.55?'Rising service costs':
      m.saturation>=.5?'Audience saturation':'Growing studio';
  const advice=m.releaseFatigue>=.25?
    'Publish substantial, varied content rather than relying on small repetitive updates.' :
    shop.promotionFatigue>=.14?
      'Too many repeated discounts encourage players to wait for deals. Space out campaigns and improve the regular shop value.' :
    shop.shopValueAdjustment<-.10?
      'Affordable pull packs offer poor value. Improve your player-facing prices or bonuses rather than relying on expensive promotions.' :
    m.saturation>=.65?
      'The market is maturing: improve retention, offer compelling updates, and watch payroll and service costs.' :
      m.complexity>=1.55?
        'Every shipped system needs maintenance. Reserve funds for support, QA and ongoing service.' :
        'Build a loyal audience, but keep reserves for rising costs and changing demand.';
  return { ...m,...shop,acquisitionMultiplier,churnMultiplier,
    baseRevenueMultiplier,gachaDemandMultiplier,satisfactionDelta,
    weeklyOperationsCost,signal,advice };
}
function weeklyLiveOperationsCost(state){
  return liveOperationsPressure(state).weeklyOperationsCost;
}
export { FATIGUE_WINDOW_DAYS,operationsDrivers,releaseDepth,liveOperationsPressure,weeklyLiveOperationsCost };
