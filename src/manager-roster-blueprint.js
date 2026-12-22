import { proposeCharacterSynergy } from './character-synergy.js';
import { managementCoverage } from './manager-coverage.js';
// Pure, repeatable CEO-brief roster preview. Approval commissions these same
// identities through the normal roster production engine; draft previews do
// not charge cash or change RNG, IDs, assignments or save state.
import { STYLES } from './config.js';
import { rosterProfilePlan, characterFit, weaponFit } from './roster-profile-balance.js';
import { generateRosterField } from './roster-random.js';
import { pairedRelease,validPairTargets,limitedRosterStatus } from './release-roster-policy.js';

const extrasOf=directives=>({
  characters4:directives?.rosterExtras?.characters4===true,
  weapons4:directives?.rosterExtras?.weapons4===true
});
function rosterRandom(state,plan,type,id) {
  let seed=2166136261;
  for(const letter of String(state?.rs||0)+':'+plan.id+':'+type+':'+id)
    seed=Math.imul(seed^letter.charCodeAt(0),16777619)>>>0;
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function rosterIdentity(state,plan,type,id,profile) {
  const random=rosterRandom(state,plan,type,id);
  const name=generateRosterField(state,type,'name',{},random);
  if(!name)return null;
  const style=generateRosterField(state,type,'style',{},random)||STYLES[0];
  const lore=generateRosterField(state,type,'lore',
    {name,style,role:profile.role,weaponType:profile.type,element:profile.element},
    random);
  return {name,style,lore:lore||'Commissioned for '+plan.name};
}
function managerRosterBlueprint(state,plan,directives=plan?.executive?.directives) {
  if(!plan || !directives?.targets ||
     !validPairTargets(plan,directives.targets))return {entries:[],valid:false};
  const sim={...state,items:(state.items||[]).map(item=>({...item}))};
  const selected=new Set(plan.contentKeys||[]);
  const entries=[];
  let nextId=Math.max(state.iid||0,...sim.items.map(item=>item.id||0),0);
  const existing=sim.items.filter(item=>selected.has('r:'+item.id));
  const add=(item,existingItem=false,linkExisting=false)=>{
    if(!existingItem) {
      sim.items.push(item);
      sim.iid=item.id;
    }
    const entry={item,existing:existingItem,linkExisting};
    entries.push(entry);
    return entry;
  };
  for(const item of existing)add(item,true);
  const create=(type,signatureHero=null)=>{
    const id=++nextId;
    const weapon=type.endsWith('w');
    const suggestion=rosterProfilePlan(sim,type,{planId:plan.id,signatureHero});
    if(!suggestion)return null;
    const profile=suggestion.profile;
    if(!profile.role)return null;
    const identity=rosterIdentity(sim,plan,type,id,profile);
    if(!identity)return null;
    const item={id,t:type,r:Number(type[0]),n:identity.name,
      role:profile.role,type:profile.type,
      ...(!weapon?{element:profile.element}:{}),
      style:identity.style,lore:identity.lore.slice(0,300),
      ...(signatureHero?{signatureCharacterId:signatureHero.id}:{}),
      ...(weapon?{weaponTier:type==='5w'?'limited':'standard'}:
        {bannerTier:type==='5c'?'limited':'standard',characterOrigin:'original'}),
      commissionPlanId:plan.id,managerProfileVersion:3};
    const row=add(item,false);
    row.fit=weapon?weaponFit(suggestion,profile):characterFit(suggestion,profile);
    return row;
  };
  const fiveStars=()=>entries.filter(row=>row.item.t==='5c' &&
    ['limited','special'].includes(row.item.bannerTier));
  const signatures=()=>entries.filter(row=>row.item.t==='5w' &&
    Number.isSafeInteger(row.item.signatureCharacterId));
  const fiveWeapons=()=>entries.filter(row=>row.item.t==='5w' &&
    row.item.weaponTier==='limited');
  const targetCharacters=Math.max(0,directives.targets.characters||0);
  const targetWeapons=Math.max(0,directives.targets.weapons||0);
  while(fiveStars().length<targetCharacters){
    if(!create('5c'))return {entries,valid:false};
  }
  // Every limited five-star character has exactly one named, compatible
  // signature weapon. Reuse only unmodified manager-made unpaired 5★ weapons.
  for(const hero of fiveStars().map(row=>row.item)){
    if(signatures().some(row=>row.item.signatureCharacterId===hero.id))continue;
    const available=entries.find(row=>row.existing && row.item.t==='5w' &&
      row.item.weaponTier==='limited' && !row.item.signatureCharacterId &&
      row.item.commissionPlanId===plan.id && row.item.type===hero.type &&
      !(state.bans||[]).some(b=>b.item===row.item.id||b.pool?.includes(row.item.id)));
    if(available){
      available.item.signatureCharacterId=hero.id;
      available.linkExisting=true;
    }else if(!create('5w',hero))return {entries,valid:false};
  }
  // New releases use exactly one signature for each limited hero. No
  // independent limited five-star weapon target can create an orphan weapon.
  if(!pairedRelease(plan))while(fiveWeapons().length<targetWeapons) {
    if(!create('5w'))return {entries,valid:false};
  }
  const extras=extrasOf(directives);
  if(extras.characters4&&!entries.some(row=>row.item.t==='4c')&&!create('4c'))
    return {entries,valid:false};
  if(extras.weapons4&&!entries.some(row=>row.item.t==='4w')&&!create('4w'))
    return {entries,valid:false};
  if(managementCoverage(state,'development').available)
    proposeCharacterSynergy(state,plan,entries);
  const pairing=limitedRosterStatus(sim,plan,entries.map(row=>'r:'+row.item.id));
  return {entries,valid:pairing.ready};
}
export {extrasOf,rosterRandom,rosterIdentity,managerRosterBlueprint};
