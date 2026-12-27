import { launchBannerOrder } from './launch-roster.js';
import { bannerDrafts, createBannerDraft } from './banner-drafts.js';
import { bannerPlanningStatus, BANNER_TYPES, featuredReservedInVersion } from './banners.js';
import { characterBannerTier } from './character-banner-tier.js';
import { characterSynergy } from './character-synergy.js';
import { managerForRing } from './manager-release-commission.js';
import { pendingReleasePlan } from './release-planning.js';
import { featuredBefore } from './banner-reruns.js';

// Build suggestions only. The calendar remains the sole place that charges,
// books a week and links the published package to a banner.
export function managerBannerOptions(state) {
  const plan=state.ph===3?pendingReleasePlan(state):null;
  const order=state.ph===2 && launchBannerOrder(state);
  if(state.ph===2 ? !state.lw && !(state.qa && order) :
    !plan || plan.updateKind==='hotfix' || plan.executive?.status!=='approved' ||
    plan.status!=='ready' || plan.qa?.status!=='passed')return [];
  const manager=managerForRing(state,'banners');
  if(!manager || (!order && !bannerPlanningStatus(state).editable))return [];
  const packaged=item=>!plan || plan.contentKeys.includes('r:'+item.id);
  const finished=state.items.filter(item=>item.done && (!item.releasePending || packaged(item)));
  const booked=state.bans.filter(b=>(b.releasePlanId||b.planningPlanId||0)===(plan?.id||0));
  const existing=[...booked,...bannerDrafts(state)];
  const limit=plan?.executive.directives.goals?.banners??Infinity;
  const choices=[];
  if(order && !existing.some(row=>row.kind==='standard')) {
    const pool=finished.filter(item=>item.t.endsWith('c') ?
      characterBannerTier(item)==='standard' : item.weaponTier!=='limited').slice(0,100).map(item=>item.id);
    if(pool.length)choices.push({kind:'standard',name:'Standard banner',pool,w:null,managerId:manager.managerId});
  }
  // A booked Standard banner is required to run launch QA.
  if(state.ph===2 && !state.qa)return choices;
  const previous=state.bans.filter(b=>b.kind==='limited').slice(-2);
  const used=new Set(previous.flatMap(b=>b.pool||[]));
  const eligible=finished.filter(item=>packaged(item) && (item.t==='5c' ?
    characterBannerTier(item)!=='standard' : item.t==='5w' && item.weaponTier==='limited'));
  // Headliners first, then their weapons. Rotate supports when there is a
  // choice, with first priority for linked partners and new patch characters.
  for(const kind of ['limited','weapon']){
    let count=existing.filter(b=>b.kind===kind).length;
    for(const item of eligible){
      if(choices.length+existing.length>=limit || count>=(order?.[kind]??2))break;
      if(item.t!==(kind==='limited'?'5c':'5w') ||
        featuredReservedInVersion(state,kind,item.id) || featuredBefore(state,kind,item.id))continue;
      let pool=[item.id];
      if(kind==='limited'){
        const supports=finished.filter(row=>row.t==='4c');
        if(supports.length<3)continue;
        const score=row=>(characterSynergy(item,row)?.bonus||0)*100+
          (plan && packaged(row)?40:0)-(used.has(row.id)?20:0)+(row.pw||0)/10;
        const selected=supports.sort((a,b)=>score(b)-score(a)||a.id-b.id).slice(0,3);
        for(const member of selected){pool.push(member.id);used.add(member.id);}
      }
      choices.push({kind,pool,name:item.n.slice(0,60),
        w:BANNER_TYPES.find(type=>type.id===kind).defaultWeeks,managerId:manager.managerId});
      count++;
    }
  }
  return choices;
}

export function prepareManagerBanners(state) {
  const created=[];
  for(const input of managerBannerOptions(state)){
    const result=createBannerDraft(state,input);
    if(!result.ok)return {created,error:result.error};
    result.draft.managerId=input.managerId;
    created.push(result.draft);
  }
  return {created};
}

export function clearManagerBanners(state,planId) {
  if(Array.isArray(state.ui?.bannerDrafts))
    state.ui.bannerDrafts=state.ui.bannerDrafts.filter(row=>!row?.managerId || row.planId!==planId);
}
