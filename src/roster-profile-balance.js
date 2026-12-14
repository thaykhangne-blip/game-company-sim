// Assign manager-made roster profiles from real roster distribution and the
// headliners on previous banners, rather than defaulting to the first option.
// The injected random source is seeded by the manager commission caller.
const isKind = (item,weapon) =>
  typeof item?.t==='string' && item.t[1]===(weapon?'w':'c');
const pickUnit=random=>{
  const value=typeof random==='function'?random():0;
  return Number.isFinite(value)?Math.max(0,Math.min(1-Number.EPSILON,value)):0;
};
function options(state,key) {
  const entries=state?.framework?.[key];
  return Array.isArray(entries)&&entries.length>0&&entries.length<=30 &&
    entries.every(value=>typeof value==='string'&&value.trim()&&value.length<=40)
    ? [...new Set(entries)] : null;
}
function leastRepresented(state,type,frameworkKey,field,random,excludeId=null) {
  const values=options(state,frameworkKey);
  if(!values || typeof type!=='string')return null;
  const members=(state.items||[]).filter(item=>isKind(item,type[1]==='w') &&
    item.id!==excludeId);
  const counts=values.map(value=>({value,
    count:members.filter(item=>item[field]===value).length}));
  const min=Math.min(...counts.map(row=>row.count));
  const tied=counts.filter(row=>row.count===min);
  return tied[Math.floor(pickUnit(random)*tied.length)].value;
}
function recentBannerProfiles(state,weapon,planId=null) {
  const kind=weapon?'weapon':'limited';
  const week=Math.floor(Math.max(0,state?.d||0)/7)+1;
  const items=new Map((state?.items||[]).map(item=>[item.id,item]));
  return (state?.bans||[]).filter(banner=>{
    const actualKind=banner?.kind || (items.get(banner?.item)?.t?.[1]==='w'?
      'weapon':'limited');
    const owner=banner?.releasePlanId || banner?.planningPlanId;
    return actualKind===kind && Number.isSafeInteger(banner.s) &&
      banner.s>0 && banner.s<=week && (!planId||owner!==planId);
  }).map(banner=>({
    banner,
    item:items.get(banner.item ?? banner.pool?.[0])
  })).filter(({item})=>isKind(item,weapon))
    .sort((a,b)=>b.banner.s-a.banner.s || (b.banner.id||0)-(a.banner.id||0))
    .slice(0,3).map(row=>row.item);
}
function balancedRosterProfile(state,type,random,optionsArg={}) {
  if(typeof type!=='string'||!['c','w'].includes(type[1]))return null;
  const weapon=type[1]==='w';
  const categories=weapon ?
    [['role','functions'],['type','types']] :
    [['role','roles'],['element','elements'],['type','types']];
  const fields=categories.map(([field,frameworkKey])=>({
    field,values:options(state,frameworkKey)
  }));
  if(fields.some(entry=>!entry.values))return null;
  const members=(state.items||[]).filter(item=>isKind(item,weapon) &&
    item.id!==optionsArg.excludeId);
  const recent=optionsArg.excludeBanners?[]:
    recentBannerProfiles(state,weapon,optionsArg.planId);
  const usage=Object.fromEntries(fields.map(({field,values})=>[
    field,new Map(values.map(value=>[value,
      members.filter(item=>item[field]===value).length]))
  ]));
  const combinations=[];
  const build=(index,draft)=>{
    if(index===fields.length) {
      const profile={...draft};
      const exactPrevious=recent.length>0 &&
        fields.every(({field})=>profile[field]===recent[0][field]);
      let score=0;
      for(const {field} of fields) {
        score+=usage[field].get(profile[field])||0;
        for(const [rank,item] of recent.entries()) {
          if(profile[field]===item[field])score+=rank===0?1.5:rank===1?.5:.2;
        }
      }
      // A new combination of role + element + weapon type is more valuable
      // than another copy even when the individual categories are balanced.
      score+=members.filter(item=>fields.every(({field})=>
        profile[field]===item[field])).length*2;
      combinations.push({profile,score,exactPrevious});
      return;
    }
    const {field,values}=fields[index];
    for(const value of values)build(index+1,{...draft,[field]:value});
  };
  build(0,{});
  const distinct=combinations.filter(candidate=>!candidate.exactPrevious);
  // Never repeat the previous banner's exact combat profile when another
  // valid combination exists. Single-choice frameworks remain supported.
  const viable=distinct.length?distinct:combinations;
  if(!viable.length)return null;
  const min=Math.min(...viable.map(candidate=>candidate.score));
  const tied=viable.filter(candidate=>Math.abs(candidate.score-min)<1e-9);
  return {...tied[Math.floor(pickUnit(random)*tied.length)].profile};
}
export {leastRepresented,balancedRosterProfile,recentBannerProfiles};
