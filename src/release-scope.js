// Content commitments for a new x.0 major series. A 1.x feature-series
// update remains distinct from a 2.0/3.0 expansion.
const REQUIREMENTS = Object.freeze([
  {key:'features',label:'New features',minimum:5,tab:'features'},
  {key:'limitedCharacters',label:'Limited characters',minimum:2,tab:'roster'},
  {key:'limitedWeapons',label:'Limited weapons',minimum:2,tab:'roster'},
  {key:'cosmetics',label:'Cosmetic items',minimum:1,tab:'cosmetics'},
  {key:'flagshipEvents',label:'Flagship events',minimum:1,tab:'events'},
  {key:'smallEvents',label:'Smaller events',minimum:6,tab:'events'},
  {key:'promotions',label:'Promotion item or discount',minimum:1,tab:'promotions'}
]);
const validId=id=>Number.isSafeInteger(id)&&id>0;
const isMajorSeries=plan=>plan?.updateKind==='major'&&plan?.versionBump==='major';
function majorScopeStatus(state,plan,keys=plan?.contentKeys||[]) {
  const counts=Object.fromEntries(REQUIREMENTS.map(row=>[row.key,0]));
  const selected=new Set(keys);
  for(const key of selected) {
    if(/^u:[1-9]\d*$/.test(key)) {
      const update=(state?.updates||[]).find(row=>row.id===Number(key.slice(2)));
      if(!update)continue;
      if(update.type==='feature')counts.features++;
      if(update.type==='cosmetic')counts.cosmetics++;
      if(update.type==='event') {
        if(update.eventCategory==='flagship')counts.flagshipEvents++;
        else counts.smallEvents++;
      }
    } else if(/^r:[1-9]\d*$/.test(key)) {
      const item=(state?.items||[]).find(row=>row.id===Number(key.slice(2)));
      if(!item)continue;
      const limited=['limited','special'].includes(item.bannerTier) ||
        item.t?.endsWith('w')&&validId(item.signatureCharacterId)&&
        (state.items||[]).some(char=>char.id===item.signatureCharacterId&&
          ['limited','special'].includes(char.bannerTier));
      if(!limited)continue;
      if(item.t?.endsWith('c'))counts.limitedCharacters++;
      if(item.t?.endsWith('w'))counts.limitedWeapons++;
    }
  }
  // The promotional component is owned by the update plan, not historical
  // campaigns or globally discounted packs. New custom packs are also valid.
  const campaigns=(state?.livePromotions||[]).filter(row=>row.planId===plan?.id&&
    ['discount','bonus','combo'].includes(row.presetId));
  const packs=(state?.economyPacks?.packs||[]).filter(pack=>pack.source==='live'&&
    pack.createdPlanId===plan?.id&&pack.enabled!==false);
  counts.promotions=campaigns.length+packs.length;
  const requirements=REQUIREMENTS.map(rule=>({...rule,count:counts[rule.key],
    remaining:Math.max(0,rule.minimum-counts[rule.key]),
    ready:counts[rule.key]>=rule.minimum}));
  const missing=requirements.filter(r=>!r.ready);
  // Five features is the hard floor; content breadth above that floor further
  // improves reception. Shipping the minimum is intentionally less rewarding.
  const featureDeficit=Math.max(0,8-counts.features);
  return {required:isMajorSeries(plan),ready:missing.length===0,counts,
    requirements,missing,featureDeficit,
    reviewPenalty:Math.min(16,featureDeficit*4)};
}
export {REQUIREMENTS,isMajorSeries,majorScopeStatus};
