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
    (excludeId==null||item.id!==excludeId));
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
// A preview must stay stable while the player edits names or the clock runs.
// Break equal scores with the studio, plan and roster position, never the game RNG.
function profileTie(state,type,planId) {
  let seed=2166136261;
  for(const ch of [state?.g?.n,planId,type,state?.iid,state?.items?.length].join('|'))
    seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
  return ((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}

const characterFields=[['role','roles'],['element','elements'],['type','types']];
const keyOf=(item,fields)=>JSON.stringify(fields.map(({field})=>item[field]));
const pairOf=item=>JSON.stringify([item.role,item.element]);
function frequencies(items,key) {
  const result=new Map();
  for(const item of items) {
    const value=key(item);
    result.set(value,(result.get(value)||0)+1);
  }
  return result;
}

// Count commissioned work too. Pending work can fill a planning gap, but
// remains distinct from published coverage and never changes live bonuses.
function rosterProfilePlan(state,type,{planId,excludeId,excludeBanners,random,signatureHero}={}) {
  if(!['4c','5c','4w','5w'].includes(type))return null;
  const weapon=type.endsWith('w');
  const members=(state?.items||[]).filter(item=>isKind(item,weapon)&&(excludeId==null||item.id!==excludeId));
  const recent=excludeBanners?[]:recentBannerProfiles(state,weapon,planId);
  const fields=[];
  for(const [field,group] of weapon?[['role','functions'],['type','types']]:characterFields) {
    const values=options(state,group);
    if(!values)return null;
    const rows=values.map(value=>{
      const matches=members.filter(item=>item[field]===value);
      const count=matches.length;
      const ready=matches.filter(item=>item.done&&!item.releasePending).length;
      let score=count;
      for(const [index,item] of recent.entries())
        if(item[field]===value)score+=[1.5,.5,.2][index];
      score+=.45*matches.filter(item=>item.t===type).length;
      if(weapon) {
        if(planId&&matches.some(item=>item.commissionPlanId===planId))score+=.75;
      } else {
        // Preserve accessible alternatives at each rarity and avoid doubling
        // up on a role in one release. Start an empty team with a damage dealer.
        if(field==='role') {
          if(planId&&matches.some(item=>item.commissionPlanId===planId))score+=2;
          if(!members.length&&/^(main dps|damage|carry|destruction|hunt)$/i.test(value))score-=1;
        }
      }
      return {value,count,ready,planned:count-ready,score};
    });
    fields.push({field,group,rows});
  }
  const key=item=>keyOf(item,fields);
  const copies=frequencies(members,key);
  const pairs=weapon?null:frequencies(members,pairOf);
  const last=recent.length?key(recent[0]):null;
  // Only suggest types that someone can use, including heroes in production.
  // With no heroes yet, leave the full framework available for launch planning.
  const users=new Map();
  const types=fields.find(field=>field.group==='types').rows;
  if(weapon) {
    for(const {value} of types) {
      const heroes=(state.items||[]).filter(item=>isKind(item,false)&&item.type===value);
      if(heroes.length)users.set(value,heroes);
    }
  }
  const context={fields,recent,members,users,signatureHero};
  if(weapon && signatureHero?.type && types.some(row=>row.value===signatureHero.type)) {
    const role=signatureFunction(state,signatureHero);
    if(role)return {...context,profile:{role,type:signatureHero.type}};
  }
  const canRotate=fields.some(({group,rows})=>
    (weapon && group==='types' && users.size ? users.size : rows.length)>1);
  // Index the roster once, even for a custom framework with 30³ options.
  let best=Infinity;
  const tied=[];
  function visit(index,profile,score) {
    if(index<fields.length) {
      const {field,rows}=fields[index];
      for(const row of rows)visit(index+1,{...profile,[field]:row.value},score+row.score);
      return;
    }
    if(weapon && users.size && !users.has(profile.type))return;
    const identity=key(profile);
    if(canRotate&&identity===last)return;
    score+=2*(copies.get(identity)||0);
    if(weapon) {
      // Prefer a function with a real user, especially if no comparable
      // weapon exists at this rarity. Cap demand so one role cannot dominate.
      const {heroes,matches}=weaponAudience(context,profile);
      if(matches.length)score-=1.5+Math.min(3,matches.length)*.25;
      else if(heroes.some(hero=>roleAffinity(hero.role)) && /heal|restor|recovery|shield|defen|protect/i.test(profile.role))
        score+=1.5;
    } else score+=1.25*(pairs.get(pairOf(profile))||0);
    if(score<best-1e-9){best=score;tied.length=0;}
    if(Math.abs(score-best)<1e-9)tied.push(profile);
  }
  visit(0,{},0);
  const roll=random?pickUnit(random):profileTie(state,type,planId);
  const profile=tied[Math.floor(roll*tied.length)];
  if(!profile)return null;
  return {profile,...context};
}

function balancedRosterProfile(state,type,random,optionsArg={}) {
  return rosterProfilePlan(state,type,{...optionsArg,random})?.profile||null;
}

function characterFit(plan,profile) {
  const {fields,members,recent}=plan;
  const selected=fields.map(({field,rows})=>rows.find(row=>row.value===profile[field]));
  if(selected.some(row=>!row))return {message:'Choose a combat role to complete this character.'};
  const same=item=>fields.every(({field})=>item[field]===profile[field]);
  const duplicate=members.find(same);
  const previous=recent[0];
  const labels=['role','element','weapon type'];
  const uncovered=labels.filter((_,index)=>!selected[index].count);
  const pair=members.some(item=>item.role===profile.role&&item.element===profile.element);
  if(previous&&same(previous))return {overlap:true,message:
    'Repeats the last banner'+(previous.n?' · '+previous.n:'')};
  if(duplicate)return {overlap:true,message:
    'Same combat profile as '+(duplicate.n||'another character')+
    (!duplicate.done||duplicate.releasePending?' (planned)':'')};
  if(!members.length)return {message:'First character in your lineup.'};
  if(uncovered.length===3)return {message:'Adds a new role, element and weapon type.'};
  if(uncovered.length)return {message:'Adds a new '+uncovered.join(' and ') + '.'};
  if(!pair)return {message:'First '+profile.element+' '+profile.role+' in the roster.'};
  return {message:'New weapon for this '+profile.element+' '+profile.role+' pairing.'};
}

// Match a signature's purpose, not just its equipment slot. Unknown custom
// roles fall back to an underused function for this particular weapon type.
const signatureAffinity=[
  [/heal|medic|abundance|restor/i, /heal|restor|recovery/i],
  [/tank|shield|preservation|guard|defen/i, /defen|protect|shield|guard/i],
  [/nihility|debuff|control/i, /debuff|control|weaken/i],
  [/support|harmony|buff/i, /^(?:support|buff|energy)/i],
  [/damage|dps|carry|destruction|hunt|erudition/i, /damage|attack|crit/i]
];
function roleAffinity(role) {
  return signatureAffinity.find(([pattern])=>pattern.test(role))?.[1];
}
function weaponAudience(plan,profile) {
  const heroes=plan.users.get(profile.type)||[];
  const matches=heroes.filter(hero=>roleAffinity(hero.role)?.test(profile.role));
  return {heroes,matches};
}

function weaponFit(plan,profile) {
  const {members,recent,signatureHero}=plan;
  const same=item=>item.type===profile.type && item.role===profile.role;
  const repeat=recent[0] && same(recent[0]);
  const duplicate=members.find(same);
  if(signatureHero && profile.type!==signatureHero.type && signatureHero.type)
    return {overlap:true,message:'This hero needs '+signatureHero.type+'.'};
  if(repeat)return {overlap:true,message:'Repeats the last weapon banner'+(recent[0].n?' · '+recent[0].n:'')};
  if(plan.users.size && !plan.users.has(profile.type))
    return {overlap:true,message:'No current or planned hero uses this type.'};
  if(duplicate)return {overlap:true,message:'Same type and function as '+(duplicate.n||'another weapon')+
    (!duplicate.done||duplicate.releasePending?' (planned)':'')};
  if(signatureHero && roleAffinity(signatureHero.role)?.test(profile.role))
    return {message:'Matches '+[signatureHero.n,signatureHero.role].filter(Boolean).join(' · ')+'.'};
  if(signatureHero && roleAffinity(signatureHero.role)?.test(plan.profile.role))
    return {message:plan.profile.role+' fits the '+signatureHero.role+' role.'};
  const {matches}=weaponAudience(plan,profile);
  if(matches.length)return {message:'First '+profile.role+' option for '+(matches[0].n || matches[0].role)+
    (matches.length>1?' and '+(matches.length-1)+' more':'')+'.'};
  const newType=!members.some(item=>item.type===profile.type);
  const newRole=!members.some(item=>item.role===profile.role);
  if(newType && newRole)return {message:'Adds a new weapon type and function.'};
  if(newType)return {message:'First '+profile.type+' in your arsenal.'};
  return {message:'Adds '+profile.role+' to your '+profile.type+' options.'};
}

function signatureFunction(state,hero) {
  const functions=options(state,'functions');
  if(!functions||!hero?.role)return null;
  const affinity=roleAffinity(hero.role);
  const matches=functions.filter(value=>affinity?.test(value));
  const pool=matches.length?matches:functions;
  const previous=recentBannerProfiles(state,true)[0];
  const choices=pool.length>1&&previous?.type===hero.type?
    pool.filter(value=>value!==previous.role):pool;
  const weapons=(state.items||[]).filter(item=>isKind(item,true)&&item.type===hero.type);
  const counts=frequencies(weapons,item=>item.role);
  return choices.reduce((best,value)=>(counts.get(value)||0)<(counts.get(best)||0)?value:best);
}
export {leastRepresented,balancedRosterProfile,recentBannerProfiles,rosterProfilePlan,
  characterFit,weaponFit,weaponAudience,signatureFunction};
