// Live shop price/value and campaign repetition pressure. Read-only,
// bounded, deterministic signals derived from configured player-visible packs.
// Marketing costs are charged by live-promotions.js; this does not mint revenue.
import { availablePacks, PACK_TIERS } from './economy-packs.js';
import { activePromotions, PROMOTION_PRESETS } from './live-promotions.js';

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const number=(n,fallback=0)=>finite(n)?n:fallback;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const PROMOTION_WINDOW_WEEKS=24; // rolling six in-game months
const BASELINE_VALUE=PACK_TIERS[1].units/PACK_TIERS[1].priceCents; // accessible $4.99 value pack
const preset=id=>PROMOTION_PRESETS.find(row=>row.id===id);

function shopCommercialPressure(state) {
  if(state?.ph!==3||!state.g||state.gacha?.access==='Earned only')return {
    shopValueIndex:1,shopValueAdjustment:0,promotionLift:0,promotionFatigue:0,
    shopDemandMultiplier:1,activeOffers:0,recentOffers:0,affordableOffers:0
  };
  const offers=availablePacks(state,state.gacha?.cost||160,state.gacha?.access)
    .filter(pack=>pack.purchasable&&pack.enabled&&finite(pack.units)&&pack.units>0&&
      finite(pack.priceCents)&&pack.priceCents>0);
  const affordable=offers.filter(pack=>pack.priceCents<=499); // free/light players cannot buy premium tiers
  const relative=affordable.length?Math.max(...affordable.map(pack=>
    pack.units/pack.priceCents))/BASELINE_VALUE:0;
  const shopValueIndex=clamp(relative,.1,2);
  const shopValueAdjustment=affordable.length?clamp((shopValueIndex-1)*.16,-.15,.10):-.17;
  const active=activePromotions(state).filter(promo=>promo.presetId!=='community');
  // An attractive time-limited deal boosts sampling and pull interest. The
  // actual pack discount still reduces paid revenue per purchase.
  const promotionLift=clamp(active.reduce((sum,promo)=>{
    const option=preset(promo.presetId),level=option?.levels?.[promo.level]||0;
    if(!option||!offers.some(pack=>pack.id===promo.packId))return sum;
    return sum+(.02+level*.002);
  },0),0,.14);
  const week=Math.floor(Math.max(0,number(state.d))/7)+1;
  const plans=new Map((state.releasePlans||[]).map(plan=>[plan.id,plan]));
  const recent=(state.livePromotions||[]).filter(promo=>{
    if(promo?.presetId==='community')return false;
    const plan=plans.get(promo.planId);
    if(plan?.status!=='published')return false;
    const start=Math.max(number(promo.startWeek),number(plan.publishedWeek));
    return start<=week&&start>=week-PROMOTION_WINDOW_WEEKS;
  });
  // Frequent sales eventually teach players to wait for offers. Ordinary
  // spending and loyalty then weaken even if each campaign was profitable
  // over its brief active window. Community appreciation has no such effect.
  const deep=recent.filter(promo=>{
    const option=preset(promo.presetId);
    return number(option?.levels?.[promo.level])>=20;
  }).length;
  const promotionFatigue=clamp(Math.max(0,recent.length-4)*.035+
    Math.max(0,deep-2)*.014,0,.30);
  return {shopValueIndex,shopValueAdjustment,promotionLift,promotionFatigue,
    shopDemandMultiplier:clamp(1+shopValueAdjustment+promotionLift-.70*promotionFatigue,.65,1.23),
    activeOffers:active.length,recentOffers:recent.length,affordableOffers:affordable.length};
}
export {PROMOTION_WINDOW_WEEKS,shopCommercialPressure};
