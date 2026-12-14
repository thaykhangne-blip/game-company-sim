// Manager-created scope is real commissioned work, never a cosmetic ring count.
// CEO policies authorize a department to commission only its own targets.
import { ASP, ASPECT_STAGES, RO, UPDATE_TYPES, LIVE_FEATURES, STYLES } from './config.js';
import { LIVE_EVENT_PRESETS, LIVE_COSMETIC_PRESETS } from './live-content-catalog.js';
import { managerHeadFor } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { policyFor } from './department-automation.js';
import { canDevelopLive, canDevelopFeature } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { developmentCost } from './development-costs.js';
import { recordFinance } from './finance-model.js';
import { createRosterJob } from './roster-production.js';
import { saveReleasePlan } from './release-planning.js';
import { reportedBugList } from './live-bugfixes.js';
import { beginEndgameRotation, endgameForPlan } from './live-endgame.js';
import { recommendPromotion, quotePromotion, addPromotion } from './live-promotions.js';
import { quoteMarketingActivity, startMarketingActivity } from './marketing-activities.js';
import { planWatchLivestream, videoForPlan, premiereWindow } from './watch-model.js';

const OWNERS = Object.freeze({
  features:'development',patches:'qa',characters:'development',
  weapons:'development',events:'operations',improvements:'development'
});
const RING_OWNERS = Object.freeze({
  features:['development'],roster:['development'],improvements:['development'],
  cosmetics:['development','marketing'],endgame:['development','operations'],
  events:['operations','development'],promotions:['marketing','operations','development'],
  bugfix:['qa','development'],qa:['qa','development'],
  banners:['marketing','operations','development'],
  marketing:['marketing','operations','development'],
  livestream:['marketing','operations','development']
});
const clone = value => JSON.parse(JSON.stringify(value));
function managerForRing(state,category) {
  for(const department of RING_OWNERS[category]||[]) {
    const coverage=managementCoverage(state,department);
    const head=managerHeadFor(state,department);
    if(head?.employee && coverage.available)
      return {department,managerId:head.employee.id,name:head.employee.name,
        skill:head.employee.skill};
  }
  return null;
}
function delegated(state,department,plan=null) {
  const coverage=managementCoverage(state,department);
  if (!managerHeadFor(state,department) || !coverage.available) return false;
  // CEO approval is a *one-update authorization* for the manager's proposed
  // scope and its capped budget. The recurring automation mode governs routine
  // actions, not fulfillment of an explicitly CEO-approved production brief.
  // Requiring a newly introduced global permission here left existing saves
  // with approved briefs but zero commissioned items.
  if (plan?.status==='draft' && plan.executive?.status==='approved')
    return true;
  const policy=policyFor(state,department);
  return !!policy && ['supervised','autonomous'].includes(policy.mode) &&
    policy.permissions.includes('commission-content');
}
function updateJob(state,plan,type,entry,remainingBudget) {
  if (!canDevelopLive(state,type) || (type==='feature' && !entry) ||
      (type==='feature' && !canDevelopFeature(state,entry.id))) return null;
  const spec=UPDATE_TYPES[type], base=entry||spec;
  const quote=researchProductionQuote(state,type,
    developmentCost(state,base.cost),base.need);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  if (type==='feature' && state.updates.some(row=>row.featureId===entry.id &&
      (!entry.recurring || row.commissionPlanId===plan.id))) return null;
  if (type==='event' && entry.category==='flagship' &&
      state.updates.some(row=>row.type==='event' && row.eventCategory==='flagship' &&
      row.commissionPlanId===plan.id)) return null;
  const id=state.updateId=Math.max(state.updateId||0,...state.updates.map(row=>row.id||0),0)+1;
  const label=entry?.name||spec.name;
  const row={id,type,name:label,bonus:base.bonus,done:false,
    commissionPlanId:plan.id,researchSnapshot:clone(quote)};
  if (type==='feature') {row.featureId=entry.id;row.description=entry.description;}
  if (type==='event' || type==='cosmetic') {
    row.presetId=entry.id;
    row.description=entry.description;
    if(type==='event')row.eventCategory=entry.category;
  }
  state.updates.push(row);
  state.jobs['u:'+id]={need:quote.need,prog:0,lb:label,
    designGroup:'update:'+type,roles:[],releaseManaged:true,qualityManaged:true,
    researchSnapshot:clone(quote),...(entry&&type==='event'?{autoConfigured:true}:{}),
    stages:(entry?.stages||spec.stages).map(([name,role,weight])=>({
      name,role,need:quote.need*weight/100,baseNeed:quote.need*weight/100,
      approved:true,choice:'Delegated manager production'
    }))};
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Content development','CEO-authorized manager commission for '+plan.name);
  return {key:'u:'+id,cost:quote.cost};
}
function rosterJob(state,plan,kind,remainingBudget) {
  if (!canDevelopLive(state,kind)) return null;
  const framework=state.framework;
  const weapon=kind==='weapon';
  const choices={
    role:weapon?framework?.functions?.[0]:framework?.roles?.[0],
    type:framework?.types?.[0],element:framework?.elements?.[0]
  };
  if (!choices.role || !choices.type || (!weapon&&!choices.element)) return null;
  const number=(state.items||[]).filter(item=>item.commissionPlanId===plan.id &&
    item.t?.endsWith(weapon?'w':'c')).length+1;
  const label=('Update '+plan.id+' · '+(weapon?'Weapon ':'Character ')+number).slice(0,40);
  const t=weapon?'5w':'5c',raw=RO[t];
  const quote=researchProductionQuote(state,kind,developmentCost(state,raw[2]),raw[3]);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  const id=state.iid=Math.max(state.iid||0,...state.items.map(item=>item.id||0),0)+1;
  const item={id,t,r:raw[1],e:weapon?'⚔️':'✨',n:label,pw:0,done:0,
    element:weapon?undefined:choices.element,role:choices.role,type:choices.type,
    style:STYLES[0],lore:'Manager-commissioned for '+plan.name,
    cost:quote.cost,need:quote.need,appeal:0,features:[],complexity:0,
    researchSnapshot:clone(quote),productionCost:quote.cost,commissionPlanId:plan.id,
    ...(weapon?{weaponTier:'limited'}:{characterOrigin:'original',bannerTier:'limited'})};
  const job=createRosterJob(item);
  job.qualityManaged=true;job.releaseManaged=true;job.researchSnapshot=clone(quote);
  // The manager owns production choices. QA tests are still mandatory at each
  // milestone; this does not mark work as completed or pre-pass quality tests.
  for(const stage of job.stages){stage.approved=true;stage.choice='Delegated manager production';}
  state.items.push(item);state.jobs['r:'+id]=job;
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Roster production','CEO-authorized manager commission for '+plan.name);
  return {key:'r:'+id,cost:quote.cost};
}
function improvementJob(state,plan,remainingBudget) {
  const selected=ASP.find(([aspect])=>
    Number.isFinite(state.q?.[aspect]) && state.q[aspect]<5 &&
    !state.jobs?.['i:'+aspect]);
  if (!selected || !canDevelopLive(state,'improvement'))return null;
  const [aspect,label]=selected;
  const quote=researchProductionQuote(state,'improvement',
    developmentCost(state,12000*(1+Math.floor(state.q[aspect]))),
    20+Math.round(state.q[aspect])*10);
  if(!quote || quote.cost>remainingBudget || quote.cost>state.cash)return null;
  state.improvementId=(state.improvementId||0)+1;
  const key='improvement:'+aspect+':'+state.improvementId;
  state.jobs['i:'+aspect]={need:quote.need,prog:0,lb:label,
    stages:ASPECT_STAGES[aspect].map(([name,role,weight])=>({
      name,role,need:quote.need*weight/100,baseNeed:quote.need*weight/100,
      approved:true,choice:'Delegated manager production'})),
    roles:[],researchSnapshot:clone(quote),releaseKey:key,
    releaseManaged:true,qualityManaged:true};
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Game development','CEO-authorized manager improvement');
  return {key,cost:quote.cost};
}
function commissionOnCopy(state,plan) {
  state.updates ||= [];
  state.items ||= [];
  state.jobs ||= {};
  const targets=plan.executive.directives.targets;
  const maxSpend=Math.max(0,Math.min(plan.executive.directives.budget-(plan.delegatedScope?.spent||0),state.cash));
  let spent=0;
  const keys=[...plan.contentKeys], counts={},gaps=[];
  for(const [key,department] of Object.entries(OWNERS)){
    const target=targets[key]||0;
    if (!target)continue;
    const assigned=(plan.contentKeys||[]).filter(contentKey=>{
      const update=state.updates.find(row=>'u:'+row.id===contentKey);
      const item=state.items.find(row=>'r:'+row.id===contentKey);
      if(key==='features')return update?.type==='feature';
      if(key==='patches')return update?.type==='patch';
      if(key==='events')return update?.type==='event';
      if(key==='characters')return item?.t?.endsWith('c')===true;
      if(key==='weapons')return item?.t?.endsWith('w')===true;
      return key==='improvements' && contentKey.startsWith('improvement:');
    }).length;
    if (!delegated(state,department,plan)) {
      if(assigned<target) gaps.push(key+': '+assigned+'/'+target+
        ' commissioned — no available department manager; CEO can commission this scope manually');
      continue;
    }
    counts[key]=assigned;
    for(let i=assigned;i<target;i++){
      let created=null;
      const budget=maxSpend-spent;
      if (key==='features') {
        const available=LIVE_FEATURES.filter(feature=>
          (!feature.updateType||feature.updateType==='feature') &&
          canDevelopFeature(state,feature.id) &&
          !state.updates.some(row=>row.featureId===feature.id &&
            (!feature.recurring||row.commissionPlanId===plan.id)));
        if(available.length)created=updateJob(state,plan,'feature',available[0],budget);
      }else if(key==='patches'){
        created=updateJob(state,plan,'patch',null,budget);
      }else if(key==='events'){
        const flagship=plan.versionBump==='major' && !state.updates.some(row=>
          row.type==='event' && row.eventCategory==='flagship' &&
          row.commissionPlanId===plan.id);
        const options=LIVE_EVENT_PRESETS.filter(row=>row.category===(flagship?'flagship':'general'));
        if(options.length) created=updateJob(state,plan,'event',options[i%options.length],budget);
      }else if(key==='characters'||key==='weapons'){
        created=rosterJob(state,plan,key==='characters'?'character':'weapon',budget);
      }else if(key==='improvements'){
        created=improvementJob(state,plan,budget);
      }
      if(!created)break;
      spent+=created.cost;counts[key]++;
      keys.push(created.key);
    }
    if(counts[key]<target) gaps.push(key+': '+counts[key]+'/'+target+
      ' commissioned (research, available projects, staffing or budget limits)');
  }
  if(keys.length!==plan.contentKeys.length){
    const result=saveReleasePlan(state,{name:plan.name,notes:plan.notes,
      contentKeys:keys,bugFixIds:[...(plan.bugFixIds||[])]},plan.id);
    if(!result.ok)return {ok:false,error:result.error};
  }
  return {ok:true,spent,counts,gaps,keys};
}
// Cached only for the latest approved scope and available execution inputs.
// This lets previously approved saves self-heal on navigation without charging
// twice or endlessly reprocessing an unchanged, research-blocked package.
function scopeSignature(state,plan) {
  const managers=['development','qa','operations'].map(id=>{
    const coverage=managementCoverage(state,id);
    return [id,coverage.head?.employee?.id||null,coverage.available];
  });
  const budgetLeft=Math.max(0,(plan.executive?.directives?.budget||0)-
    (plan.delegatedScope?.spent||0));
  return JSON.stringify({
    revision:plan.executive?.revision,
    targets:plan.executive?.directives?.targets,
    managers,
    research:Object.keys(state.research?.unlocked||{}).filter(key=>
      state.research.unlocked[key]===true).sort(),
    package:[...(plan.contentKeys||[])].sort(),
    budgetAvailable:Math.floor(Math.max(0,Math.min(state.cash||0,budgetLeft))/1000),
    q:ASP.map(([id])=>state.q?.[id])
  });
}
function reconcileApprovedManagerScope(state) {
  const plan=state?.ph===3 ? (state.releasePlans||[]).find(item=>
    item.status==='draft' && item.executive?.status==='approved') : null;
  if(!plan)return {ok:true,unchanged:true};
  if(plan.delegatedScope?.lastAttempt===scopeSignature(state,plan))
    return {ok:true,unchanged:true,plan};
  return commissionApprovedScope(state,plan);
}
function commissionApprovedScope(state,plan){
  if(!plan || state.ph!==3 || plan.status!=='draft' ||
    plan.executive?.status!=='approved') return {ok:false,error:'A current CEO-approved release draft is required.'};

  // Stage the entire operation against a copy so a failed release-package
  // validation never charges the player or leaves half-created jobs.
  const preview=clone(state),draft=preview.releasePlans.find(row=>row.id===plan.id);
  let result;
  try { result=commissionOnCopy(preview,draft); }
  catch(error){return {ok:false,error:error?.message||'Delegated production validation failed.'};}
  if(!result.ok)return result;
  if(result.spent===0 && result.keys.length===plan.contentKeys.length){
    plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
      spent:plan.delegatedScope?.spent||0,approvalRevision:plan.executive.revision};
    plan.delegatedScope.lastAttempt=scopeSignature(state,plan);
    return result;
  }
  state.cash=preview.cash;
  state.updateId=preview.updateId;
  state.iid=preview.iid;
  state.improvementId=preview.improvementId;
  state.updates=preview.updates;
  state.items=preview.items;
  state.jobs=preview.jobs;
  state.finance=preview.finance;
  state.managementLegacy=preview.managementLegacy;
  // Preserve the original plan and approval object identities for other
  // runtime modules, and keep the CEO's approval of the commissioned scope.
  const applied=preview.releasePlans.find(row=>row.id===plan.id);
  for(const [key,value] of Object.entries(applied)){
    if(key!=='executive')plan[key]=value;
  }
  plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
    spent:(plan.delegatedScope?.spent||0)+result.spent,approvalRevision:plan.executive.revision};
  plan.delegatedScope.lastAttempt=scopeSignature(state,plan);
  return result;
}
export { OWNERS, RING_OWNERS, managerForRing, delegated, commissionApprovedScope, reconcileApprovedManagerScope };
