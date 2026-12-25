// A character's link is local to one game. Pair names and effects are
// derived from the current roster so renaming a partner never leaves stale copy.
const striker=/damage|dps|carry|hunt|destruction|attack/i;
const enabler=/buff|support|healer|shield|tank|guard|control|harmony|debuff/i;
function combo(a,b) {
  if(striker.test(a.role) && enabler.test(b.role) || striker.test(b.role) && enabler.test(a.role))
    return {name:'Coordinated strike',bonus:8};
  if(a.element && a.element===b.element)
    return {name:a.element+' resonance',bonus:6};
  return {name:'Relay attack',bonus:4};
}

export function canLinkCharacters(a,b) {
  return !!a && !!b && a.id!==b.id &&
    (a.t==='5c' && (b.t==='5c' || b.t==='4c') || a.t==='4c' && b.t==='5c');
}

export function characterSynergy(a,b) {
  if(!canLinkCharacters(a,b))return null;
  if(a.synergyPartnerId!==b.id && b.synergyPartnerId!==a.id)return null;
  return combo(a,b);
}

// Link a new support to a compatible headliner in this update first.
// On alternate updates a returning four-star can partner a new headliner.
// Write only to the new item, never to an existing or player-edited hero.
export function proposeCharacterSynergy(state,plan,entries) {
  const heroes=entries.filter(row=>row.item.t==='5c');
  const support=entries.find(row=>row.item.t==='4c');
  const best=(item,options)=>options.slice().sort((a,b)=>
    combo(item,b).bonus-combo(item,a).bonus)[0];
  if(!heroes.length)return;
  if(support && !support.existing){
    support.item.synergyPartnerId=best(support.item,heroes.map(row=>row.item)).id;
    return;
  }
  // Commission the second lead with a link back to the first. A partial
  // budget can stop production after the first hero and their signature.
  const leads=heroes.filter(row=>['limited','special'].includes(row.item.bannerTier));
  if(!support && leads.length===2 && !leads[1].existing){
    leads[1].item.synergyPartnerId=leads[0].item.id;
    return;
  }
  const fresh=heroes.find(row=>!row.existing);
  if(!fresh || (!support && plan.id%2!==0))return;
  const candidates=support?[support.item]:(state.items||[]).filter(item=>
    item.t==='4c' && item.done && !item.releasePending);
  const partner=best(fresh.item,candidates);
  if(partner)fresh.item.synergyPartnerId=partner.id;
}

export function synergyLabel(items,item) {
  if(!['5c','4c'].includes(item?.t))return '';
  const other=items.find(row=>row.id===item.synergyPartnerId) ??
    items.findLast(row=>row.synergyPartnerId===item.id);
  const link=characterSynergy(item,other);
  if(!link)return '';
  const condition=item.t==='5c' && other.t==='5c'?' while their limited banners overlap':' together';
  return link.name+' with '+other.n+' · +'+link.bonus+'% banner interest'+condition;
}

// Use only the strongest active link. No compounding, extra currency or
// changes to the featured drop rate, rarity or pity rules.
export function bannerSynergy(pool,otherLeads=[]) {
  const head=pool.find(item=>item.t==='5c');
  let best=null;
  // Only supports in this banner and leads of concurrent limited banners
  // qualify. A partner from another banner never enters the pull pool.
  for(const item of [...pool.filter(item=>item.t==='4c'),...otherLeads]){
    const link=characterSynergy(head,item);
    if(link && (!best || link.bonus>best.bonus))best={...link,partner:item};
  }
  return best;
}
