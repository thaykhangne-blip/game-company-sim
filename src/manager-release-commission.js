import { featureProduction, isFeatureUpdate } from './feature-production.js';
import { projectCash } from './company-resources.js';
// Manager-created scope is real commissioned work, never a cosmetic ring count.
// CEO policies authorize a department to commission only its own targets.
import { ASP, ASPECT_STAGES, RO, UPDATE_TYPES } from './config.js';
import { LIVE_EVENT_PRESETS, LIVE_COSMETIC_PRESETS } from './live-content-catalog.js';
import { managerHeadFor } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { policyFor } from './department-automation.js';
import { availableManagerFeatures, featureBlocker, featureSelectionQuote, liveFeatureQuote, managerFeatureChoices } from './live-feature-plan.js';
import { canDevelopLive } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { developmentCost } from './development-costs.js';
import { recordFinance } from './finance-model.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { createRosterJob } from './roster-production.js';
import { generateRosterField } from './roster-random.js';
import { managerRosterBlueprint, rosterRandom as managerRosterRandom,
  rosterIdentity as managerRosterIdentity } from './manager-roster-blueprint.js';
import { requiresFlagshipEvent, flagshipPackageStatus, isMajorSeries, majorScopeStatus } from './release-scope.js';
import { balancedRosterProfile } from './roster-profile-balance.js';
import { frameworkIcon } from './roster-framework-icons.js';
import { saveReleasePlan } from './release-planning.js';
import { reportedBugList } from './live-bugfixes.js';
import { beginEndgameRotation, endgameForPlan, ENDGAME_COST } from './live-endgame.js';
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
function updateJob(state,plan,type,entry,remainingBudget,managed=true) {
  if (!canDevelopLive(state,type) || (type==='feature' && featureBlocker(state,plan,entry))) return null;
  const spec=UPDATE_TYPES[type], base=entry||spec;
  const quote=type==='feature'?liveFeatureQuote(state,entry):researchProductionQuote(state,type,
    developmentCost(state,base.cost ?? spec.cost),base.need ?? spec.need);
  if (!quote || quote.cost>remainingBudget || quote.cost>projectCash(state)) return null;
  if (type==='event' && entry.category==='flagship' &&
      state.updates.some(row=>row.type==='event' && row.eventCategory==='flagship' &&
      row.commissionPlanId===plan.id)) return null;
  const id=state.updateId=Math.max(state.updateId||0,...state.updates.map(row=>row.id||0),0)+1;
  const label=entry?.name||spec.name;
  const row={id,type,name:label,bonus:base.bonus ?? spec.bonus,done:false,
    commissionPlanId:plan.id,researchSnapshot:clone(quote)};
  if (type==='feature') {
    row.featureId=entry.id;
    row.description=entry.description;
    if(entry.technology)row.technology=[...entry.technology];
  }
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
      ...(managed ? {approved:true,choice:'Delegated manager production'} : {})
    }))};
  if(isFeatureUpdate(type))featureProduction(state.jobs['u:'+id]);
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Content development',(managed?'Manager commission for ':'Selected feature for ')+plan.name);
  return {key:'u:'+id,cost:quote.cost};
}
// Give a specific reason instead of suggesting that a larger staff will
// unlock a research-gated feature or resolve an exhausted CEO budget.
function featureCommissionBlocker(state,plan,budgetAvailable=null) {
  if(!canDevelopLive(state,'feature'))
    return 'Unlock Feature Laboratory in R&D Lab Research (after Live event development).';
  const available=availableManagerFeatures(state,plan);
  if(!available.length)
    return 'All eligible features are used. Research another feature type or review existing releases.';
  const costs=available.map(feature=>liveFeatureQuote(state,feature)?.cost)
    .filter(cost=>Number.isFinite(cost) && cost>=0);
  if(!costs.length)return 'Feature production prices are unavailable.';
  const availableBudget=budgetAvailable===null ?
    Math.max(0,Math.min(projectCash(state)||0,(plan.executive?.directives?.budget||0)-
      (plan.delegatedScope?.spent||0))) : Math.max(0,budgetAvailable);
  const cheapest=Math.min(...costs);
  if(cheapest>availableBudget)
    return 'Approved budget is short by '+
      Math.ceil(cheapest-availableBudget).toLocaleString('en-US')+
      ' for the cheapest eligible feature.';
  return 'A feature could not be commissioned. Check the Release Planner for conflicts.';
}
function renameLegacyManagerRoster(state,plan) {
  let renamed=0;
  for(const item of state.items||[]) {
    if(item.commissionPlanId!==plan.id || !['5c','5w'].includes(item.t) ||
      !/^Update [1-9]\d* [·-] (Character|Weapon) [1-9]\d*$/.test(item.n||'')) continue;
    const identity=managerRosterIdentity(state,plan,item.t,item.id,item);
    if(!identity)continue;
    const oldName=item.n;
    item.n=identity.name;
    if(typeof item.lore==='string' &&
       item.lore.startsWith('Manager-commissioned for '))
      item.lore=identity.lore.slice(0,300);
    const job=state.jobs?.['r:'+item.id];
    if(job && job.lb===oldName)job.lb=item.n;
    renamed++;
  }
  return renamed;
}

// Safe, presentation-only migration of older manager-created roster names.
// Load-time naming has no funding, job-creation, or approval side effects.
function migrateManagerRosterNames(state) {
  if(!Array.isArray(state?.releasePlans))return 0;
  return state.releasePlans.reduce((total,plan)=>total+renameLegacyManagerRoster(state,plan),0);
}
// Upgrade old manager commissions whose profiles were the framework's first
// role/element/type, without altering a player-edited stage or released item.
function migrateManagerRosterProfiles(state) {
  const plans=new Map((state?.releasePlans||[]).map(plan=>[plan.id,plan]));
  let changed=0;
  for(const item of state?.items||[]){
    if(!['5c','5w'].includes(item?.t)||!Number.isSafeInteger(item.commissionPlanId)||
      item.managerProfileVersion>=2||item.done||item.releasePending)continue;
    const plan=plans.get(item.commissionPlanId);
    const job=state.jobs?.['r:'+item.id];
    if(plan?.status!=='draft'||!job?.releaseManaged||job.itemId!==item.id||
      !Array.isArray(job.stages)||!job.stages.length||
      !job.stages.every(stage=>stage.approved===true &&
        stage.choice==='Delegated manager production' &&
        !stage.design && !stage.revisions?.length)||
      (state.bans||[]).some(banner=>banner.item===item.id||
        banner.pool?.includes(item.id))||
      (state.ui?.bannerDrafts||[]).some(draft=>draft.item===item.id||
        draft.pool?.includes(item.id)))continue;
    const weapon=item.t.endsWith('w'),framework=state.framework;
    // Any departure from the hard-coded legacy defaults might be intentional.
    if(item.role!==framework?.[weapon?'functions':'roles']?.[0]||
       item.type!==framework?.types?.[0]||
       (!weapon && item.element!==framework?.elements?.[0]))continue;
    const profile=balancedRosterProfile(state,item.t,
      managerRosterRandom(state,plan,item.t,item.id),
      {planId:plan.id,excludeId:item.id,signatureHero:item.signatureCharacterId?
        state.items.find(hero=>hero.id===item.signatureCharacterId):null});
    if(!profile)continue;
    const modified=item.role!==profile.role||item.type!==profile.type||
      (!weapon && item.element!==profile.element);
    if(modified){
      const generatedLore=typeof item.lore==='string' &&
        (weapon ?
          (item.lore.startsWith(item.n+' is a ')||
           item.lore.startsWith(item.n+' was crafted for ')) :
          (item.lore.startsWith(item.n+' channels ')||
           item.lore.startsWith(item.n+' fights with ')||
           item.lore.startsWith(item.n+' serves as ')));
      item.role=profile.role;
      item.type=profile.type;
      if(!weapon)item.element=profile.element;
      if(generatedLore){
        const lore=generateRosterField(state,item.t,'lore',{
          name:item.n,style:item.style,role:profile.role,element:profile.element,
          weaponType:profile.type
        },managerRosterRandom(state,plan,item.t,item.id));
        if(lore)item.lore=lore.slice(0,300);
      }
      changed++;
    }
    // Even when the balanced choice matches the old category values, the
    // placeholder icon must be replaced with its proper framework icon.
    const icon=frameworkIcon(framework,weapon?'types':'elements',
      weapon?profile.type:profile.element);
    if(item.e!==icon){
      item.e=icon;
      if(!modified)changed++;
    }
    item.managerProfileVersion=2;
  }
  return changed;
}

function rosterQuote(state,type) {
  const kind=type.endsWith('w')?'weapon':'character';
  return canDevelopLive(state,kind) ? quoteRosterScope(state,type)?.researchSnapshot : null;
}
function rosterJob(state,plan,kind,remainingBudget,proposed=null) {
  const type=proposed?.t||(kind==='weapon'?'5w':'5c');
  const weapon=type.endsWith('w'),raw=RO[type],quote=rosterQuote(state,type);
  if(!quote || quote.cost>remainingBudget || quote.cost>projectCash(state))return null;
  const id=proposed?.id ??
    Math.max(state.iid||0,...state.items.map(item=>item.id||0),0)+1;
  if(state.items.some(item=>item.id===id))return null;
  const choices=proposed || balancedRosterProfile(state,type,undefined,{planId:plan.id});
  if(!choices)return null;
  const identity=proposed ? {name:proposed.n,style:proposed.style,lore:proposed.lore} :
    managerRosterIdentity(state,plan,type,id,choices);
  if(!identity)return null;
  const item={id,t:type,r:raw[1],
    e:frameworkIcon(state.framework,weapon?'types':'elements',
      weapon?choices.type:choices.element),
    n:identity.name,pw:0,done:0,
    element:weapon?undefined:choices.element,role:choices.role,type:choices.type,
    style:identity.style,lore:identity.lore.slice(0,300),
    cost:quote.cost,need:quote.need,appeal:0,features:[],complexity:0,
    researchSnapshot:clone(quote),productionCost:quote.cost,commissionPlanId:plan.id,
    managerProfileVersion:3,
    ...(proposed?.synergyPartnerId?{synergyPartnerId:proposed.synergyPartnerId}:{}),
    ...(proposed?.signatureCharacterId?{signatureCharacterId:proposed.signatureCharacterId}:{}),
    ...(weapon?{weaponTier:type==='5w'?'limited':'standard'}:
      {characterOrigin:'original',bannerTier:type==='5c'?'limited':'standard'})};
  // The source blueprint is a pure preview. Never commit an orphan signature.
  if(item.signatureCharacterId && !(state.items||[]).some(char=>
    char.id===item.signatureCharacterId && char.t==='5c' && char.type===item.type))
    return null;
  const job=createRosterJob(item);
  job.qualityManaged=true;job.releaseManaged=true;job.researchSnapshot=clone(quote);
  for(const stage of job.stages){stage.approved=true;stage.choice='Delegated manager production';}
  if(!weapon)job.stages[0].characterRole=item.role;
  state.items.push(item);state.jobs['r:'+id]=job;
  state.iid=Math.max(state.iid||0,id);
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Roster production',
    'CEO-authorized manager commission for '+plan.name);
  return {key:'r:'+id,cost:quote.cost,item};
}
function improvementJob(state,plan,remainingBudget) {
  // After each release every area can be improved again. Address the
  // weakest first so the first catalog entry cannot monopolize the budget.
  const selected=ASP.filter(([aspect])=>
    Number.isFinite(state.q?.[aspect]) && state.q[aspect]<5 &&
    !state.jobs?.['i:'+aspect]).sort(([a],[b])=>state.q[a]-state.q[b])[0];
  if (!selected || !canDevelopLive(state,'improvement'))return null;
  const [aspect,label]=selected;
  const quote=researchProductionQuote(state,'improvement',
    developmentCost(state,12000*(1+Math.floor(state.q[aspect]))),
    20+Math.round(state.q[aspect])*10);
  if(!quote || quote.cost>remainingBudget || quote.cost>projectCash(state))return null;
  state.improvementId=(state.improvementId||0)+1;
  const key='improvement:'+aspect+':'+state.improvementId;
  state.jobs['i:'+aspect]=featureProduction({need:quote.need,prog:0,lb:label,
    stages:ASPECT_STAGES[aspect].map(([name,role,weight])=>({
      name,role,need:quote.need*weight/100,baseNeed:quote.need*weight/100,
      approved:true,choice:'Delegated manager production'})),
    roles:[],researchSnapshot:clone(quote),releaseKey:key,
    releaseManaged:true,qualityManaged:true});
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Game development','CEO-authorized manager improvement');
  return {key,cost:quote.cost};
}
function commissionOnCopy(state,plan) {
  state.updates ||= [];
  state.items ||= [];
  state.jobs ||= {};
  const {targets,goals={}}=plan.executive.directives;
  const maxSpend=Math.max(0,Math.min(plan.executive.directives.budget-(plan.delegatedScope?.spent||0),projectCash(state)));
  let spent=0;
  const keys=[...plan.contentKeys], counts={},gaps=[];
  const bugIds=[...(plan.bugFixIds||[])];
  const optional={...(plan.delegatedScope?.optional||{})};
  let changed=false;
  const locked=key=>['planned','existing'].includes(optional[key]);
  const remaining=()=>maxSpend-spent;
  // The CEO's named picks are the first claim on the approved budget, even
  // without a manager. Approval runs on a copy so a failed pick charges nothing.
  if(plan.featurePicks?.length) {
    const selection=featureSelectionQuote(state,plan);
    if(selection.error)return {ok:false,error:selection.error};
    const managed=delegated(state,'development',plan);
    for(const feature of selection.selected){
      const job=updateJob(state,plan,'feature',feature,remaining(),managed);
      if(!job)return {ok:false,error:'Could not start '+feature.name+'.'};
      keys.push(job.key);
      spent+=job.cost;
    }
    plan.featurePicks=[];
    delete plan.retainedAspectPicks;
    if(plan.technologyPicks)plan.technologyPicks=[];
    counts.features=selection.selected.length;
  }
  for(const [key,department] of Object.entries(OWNERS)){
    const flagshipRequired=key==='events'&&requiresFlagshipEvent(plan);
    const target=flagshipRequired?Math.max(1,targets[key]||0):(targets[key]||0);
    if (!target)continue;
    // Link an already commissioned headline event before selecting more work.
    // A reapproved old draft can have real, unassigned event production jobs.
    if(flagshipRequired&&!flagshipPackageStatus(state,plan,keys).ready) {
      const prior=state.updates.find(row=>row.type==='event'&&
        row.eventCategory==='flagship'&&row.commissionPlanId===plan.id&&
        !keys.includes('u:'+row.id));
      if(prior){keys.push('u:'+prior.id);changed=true;}
    }
    const assigned=keys.filter(contentKey=>{
      const update=state.updates.find(row=>'u:'+row.id===contentKey);
      const item=state.items.find(row=>'r:'+row.id===contentKey);
      if(key==='features')return update?.type==='feature';
      if(key==='patches')return update?.type==='patch';
      if(key==='events')return update?.type==='event';
      if(key==='characters')return item?.t?.endsWith('c')===true;
      if(key==='weapons')return item?.t?.endsWith('w')===true;
      return key==='improvements' && contentKey.startsWith('improvement:');
    }).length;
    // Rarity-specific roster jobs are commissioned together below. Each
    // new five-star character must have an actual signature weapon, rather
    // than leaving an ordinary five-star weapon with no relationship.
    if(key==='characters'||key==='weapons')continue;
    // Use the lead named in the proposal, including Development covering
    // an empty Live Operations seat on this explicitly approved update.
    const lead=key==='events'?managerForRing(state,'events')?.department:department;
    if (!lead || !delegated(state,lead,plan)) {
      if(assigned<target) gaps.push(key+': '+assigned+'/'+target+
        ' commissioned — no available department manager; CEO can commission this scope manually');
      if(flagshipRequired&&!flagshipPackageStatus(state,plan,keys).ready)
        gaps.push('Flagship event: commission and package one in Events before Release QA.');
      continue;
    }
    counts[key]=assigned;
    const suggested=key==='features' ? managerFeatureChoices(state,{...plan,contentKeys:keys},target-assigned,remaining()) : [];
    for(let i=assigned;i<target;i++){
      let created=null;
      const budget=maxSpend-spent;
      if (key==='features') {
        const feature=suggested[i-assigned];
        if(feature)created=updateJob(state,plan,'feature',feature,budget);
      }else if(key==='patches'){
        created=updateJob(state,plan,'patch',null,budget);
      }else if(key==='events'){
        const flagship=flagshipRequired&&!flagshipPackageStatus(state,plan,keys).ready;
        const options=LIVE_EVENT_PRESETS.filter(row=>row.category===(flagship?'flagship':'general'));
        if(options.length)created=updateJob(state,plan,'event',
          options[flagship?plan.id%options.length:i%options.length],budget);
      }else if(key==='improvements'){
        created=improvementJob(state,plan,budget);
      }
      if(!created)break;
      spent+=created.cost;counts[key]++;
      keys.push(created.key);
    }
    if(key==='events'&&flagshipRequired&&!flagshipPackageStatus(state,plan,keys).ready){
      // A studio that already filled its numerical event target with smaller
      // events still needs one headline, added as a real extra commission.
      const headline=LIVE_EVENT_PRESETS.filter(row=>row.category==='flagship');
      const created=headline.length ? updateJob(state,plan,'event',
        headline[plan.id%headline.length],remaining()) : null;
      if(created){keys.push(created.key);spent+=created.cost;counts[key]++;changed=true;}
      else gaps.push('Flagship event: select one headline event and fund its production before QA.');
    }
    if(counts[key]<target) gaps.push(key+': '+counts[key]+'/'+target+
      ' commissioned — '+(key==='features' ?
        featureCommissionBlocker(state,plan,remaining()) :
        'Review the project catalog and approved budget.'));
  }
  if(plan.updateKind!=='hotfix') {
    const blueprint=managerRosterBlueprint(state,plan);
    if(!blueprint.valid){
      gaps.push('Roster: choose valid character and weapon framework categories.');
    } else {
      const assigned=new Set(keys);
      const development=delegated(state,'development',plan);
      const newRows=blueprint.entries.filter(row=>!row.existing);
      const signatures=new Map(newRows.filter(row=>row.item.t==='5w' &&
        Number.isSafeInteger(row.item.signatureCharacterId)).map(row=>
          [row.item.signatureCharacterId,row]));
      const consumed=new Set();
      for(const row of blueprint.entries.filter(row=>row.existing && row.linkExisting)){
        // Preserve manually created names, work and budgets; only link older
        // unassigned manager weapons when their types already match.
        if(!development)continue;
        const existingWeapon=state.items.find(item=>item.id===row.item.id);
        if(existingWeapon && !existingWeapon.signatureCharacterId &&
           existingWeapon.type===row.item.type){
          existingWeapon.signatureCharacterId=row.item.signatureCharacterId;
          changed=true;
        }
      }
      const commit=(spec,budget)=>{
        const created=rosterJob(state,plan,
          spec.t.endsWith('w')?'weapon':'character',budget,spec);
        if(created){keys.push(created.key);assigned.add(created.key);
          spent+=created.cost;changed=true;}
        return created;
      };
      for(const row of newRows.filter(row=>row.item.t==='5c')){
        const sig=signatures.get(row.item.id);
        if(!development)break;
        const heroQuote=rosterQuote(state,'5c');
        const weaponQuote=sig&&rosterQuote(state,'5w');
        // Never charge the studio for a five-star hero alone when its
        // required signature cannot be commissioned with the remaining funds.
        if(!sig||!heroQuote||!weaponQuote ||
           heroQuote.cost+weaponQuote.cost>remaining() ||
           heroQuote.cost+weaponQuote.cost>projectCash(state)){
          gaps.push('Characters: a 5★ hero and signature weapon must fit the approved budget.');
          break;
        }
        if(!commit(row.item,remaining())||!commit(sig.item,remaining()))
          throw Error('Character and signature must be commissioned together.');
        consumed.add(sig.item.id);
      }
      for(const row of newRows){
        if(consumed.has(row.item.id)||row.item.t==='5c')continue;
        if(!development)break;
        if(row.item.signatureCharacterId &&
           !state.items.some(hero=>hero.id===row.item.signatureCharacterId))
          continue;
        const q=rosterQuote(state,row.item.t);
        if(!q||q.cost>remaining()||q.cost>projectCash(state)){
          gaps.push('Roster: not enough approved funds for '+row.item.t[0]+'★ '+row.item.n+'.');
          continue;
        }
        if(!commit(row.item,remaining()))
          throw Error('Could not commission the approved roster slot '+row.item.n+'.');
      }
      for(const kind of ['characters','weapons']){
        const type=kind==='characters'?'5c':'5w',target=targets[kind]||0;
        const assignedCount=keys.filter(key=>state.items.some(item=>
          'r:'+item.id===key&&item.t===type)).length;
        counts[kind]=assignedCount;
        if(assignedCount<target)gaps.push(kind+': '+assignedCount+'/'+target+
          ' 5★ commissioned — '+(development ?
            'Check the approved budget or research.' :
            'Assign a Development manager or commission manually.'));
      }
      for(const [kind,type] of [['characters4','4c'],['weapons4','4w']]){
        if(plan.executive.directives.rosterExtras?.[kind]===true){
          const count=keys.filter(key=>state.items.some(item=>
            'r:'+item.id===key&&item.t===type)).length;
          counts[kind]=count;
          if(count<1)gaps.push(kind+': optional 4★ roster item still unassigned.');
        }
      }
    }
  }
  // Cosmetics are full production pipelines, not decorative ring counts.
  // Choose a safe, untargeted design so an unproduced hero is never required.
  if(plan.updateKind!=='hotfix' && goals.cosmetics!==0 && !locked('cosmetics')){
    const existing=keys.some(key=>state.updates.some(update=>
      'u:'+update.id===key && update.type==='cosmetic'));
    if(existing){optional.cosmetics='existing';}
    else if(managerForRing(state,'cosmetics')){
      const preset=LIVE_COSMETIC_PRESETS.find(row=>row.id==='profile-card'&&!row.target);
      const created=preset ? updateJob(state,plan,'cosmetic',preset,remaining()) : null;
      if(created){keys.push(created.key);spent+=created.cost;
        optional.cosmetics='planned';changed=true;}
      else gaps.push('Cosmetics: manager assigned; funding or production requirements unavailable');
    }
  }
  // Assign only genuinely observed player issues. The canonical package
  // editor creates real Engineering repair jobs for selected bug IDs.
  if(goals.bugfix!==0 && !locked('bugfix')){
    const reported=reportedBugList(state).filter(issue=>issue.observed &&
      (!issue.planId || issue.planId===plan.id));
    if(bugIds.length){optional.bugfix='existing';}
    else if(reported.length && managerForRing(state,'bugfix')){
      for(const issue of reported.slice(0,goals.bugfix??3))
        if(!bugIds.includes(issue.id))bugIds.push(issue.id);
      if(bugIds.length){optional.bugfix='planned';changed=true;}
    }
  }
  if(keys.length!==plan.contentKeys.length || bugIds.length!==(plan.bugFixIds||[]).length){
    const result=saveReleasePlan(state,{name:plan.name,notes:plan.notes,
      contentKeys:keys,bugFixIds:bugIds},plan.id);
    if(!result.ok)return {ok:false,error:result.error};
    changed=true;
  }
  // End-game has its own genuine progression job. Never bypass Research.
  if(plan.updateKind!=='hotfix' && goals.endgame!==0 && !locked('endgame')){
    if(endgameForPlan(state,plan))optional.endgame='existing';
    else if(managerForRing(state,'endgame')){
      if(state.research?.unlocked?.['endgame-operations']!==true)
        gaps.push('End-game: manager assigned; research End-game operations first');
      else if(remaining()<ENDGAME_COST)
        gaps.push('End-game: manager assigned; the approved production budget has no $40,000 room');
      else {
        const created=beginEndgameRotation(state);
        if(created.ok){spent+=created.cost;optional.endgame='planned';changed=true;}
        else gaps.push('End-game: '+String(created.error||'Production unavailable'));
      }
    }
  }
  // Commercial promotions are real scheduled offers (not made-up discounts).
  if(plan.updateKind!=='hotfix' && goals.promotions!==0 && !locked('promotions')){
    if(isMajorSeries(plan) ? majorScopeStatus(state,plan).counts.promotions>0 :
      (state.livePromotions||[]).some(row=>row.planId===plan.id))
      optional.promotions='existing';
    else {
      const manager=managerForRing(state,'promotions');
      if(manager){
        const proposal=recommendPromotion(state,plan.id,manager.skill||1);
        const quote=proposal&&quotePromotion(state,proposal);
        if(quote?.ok && quote.cost<=remaining()){
          const created=addPromotion(state,proposal);
          if(created.ok){spent+=quote.cost;optional.promotions='planned';changed=true;}
        } else gaps.push('Promotion: manager assigned; no eligible offer or budget available');
      }
    }
  }
  // Campaigns generate hype over actual in-game days rather than instantly.
  if(plan.updateKind!=='hotfix' && goals.marketing!==0 && !locked('marketing')){
    if((state.marketingActivities?.history||[]).some(row=>row.planId===plan.id))
      optional.marketing='existing';
    else if(managerForRing(state,'marketing')){
      const candidates=targets.features ? ['gameplay-teaser','dev-diary'] :
        ['dev-diary','gameplay-teaser'];
      const eligible=candidates.map(id=>({id,quote:quoteMarketingActivity(state,id)}))
        .find(row=>row.quote.ok && row.quote.cost<=remaining());
      if(eligible){
        const started=startMarketingActivity(state,eligible.id);
        if(started.ok){spent+=eligible.quote.cost;optional.marketing='planned';changed=true;}
      } else gaps.push('Marketing: manager assigned; no campaign slot or budget is available');
    }
  }
  // The Watch premiere is a future calendar booking, not an immediate stream.
  // QA must still pass before release and the $8k broadcast fee is paid later.
  if(plan.updateKind!=='hotfix' && goals.livestream!==0 && !locked('livestream')){
    if(videoForPlan(state,plan.id))optional.livestream='existing';
    else if(managerForRing(state,'livestream')){
      if(!keys.length && !bugIds.length && !plan.endgameRotationId)
        gaps.push('Livestream: the manager needs actual release content to present');
      else {
        let included={ok:true};
        if(plan.livestream!==true) included=saveReleasePlan(state,{
          name:plan.name,notes:plan.notes,contentKeys:[...plan.contentKeys],
          bugFixIds:[...(plan.bugFixIds||[])],livestream:true},plan.id);
        if(!included.ok)gaps.push('Livestream: '+String(included.error));
        else{
          const window=premiereWindow(state,plan);
          const day=Math.max(window.min,Math.min(window.max,(window.release??window.min)-2));
          const highlights=(plan.contentKeys||[]).slice(0,4);
          const booked=planWatchLivestream(state,plan.id,{
            title:(plan.name+' · Developer update livestream').slice(0,90),
            day,highlights});
          if(booked.ok){optional.livestream='planned';changed=true;}
          else gaps.push('Livestream: '+String(booked.error));
        }
      }
    }
  }
  plan.delegatedScope={...(plan.delegatedScope||{}),optional};
  return {ok:true,spent,counts,gaps,keys:[...plan.contentKeys],changed};
}
// Cached only for the latest approved scope and available execution inputs.
// This lets previously approved saves self-heal on navigation without charging
// twice or endlessly reprocessing an unchanged, research-blocked package.
function scopeSignature(state,plan) {
  const managers=['development','qa','operations','marketing'].map(id=>{
    const coverage=managementCoverage(state,id);
    return [id,coverage.head?.employee?.id||null,coverage.available];
  });
  const budgetLeft=Math.max(0,(plan.executive?.directives?.budget||0)-
    (plan.delegatedScope?.spent||0));
  return JSON.stringify({
    commissionRules:4,
    rosterExtras:plan.executive?.directives?.rosterExtras,
    revision:plan.executive?.revision,
    targets:plan.executive?.directives?.targets,
    goals:plan.executive?.directives?.goals,
    managers,
    research:Object.keys(state.research?.unlocked||{}).filter(key=>
      state.research.unlocked[key]===true).sort(),
    package:[...(plan.contentKeys||[])].sort(),
    bugFixIds:[...(plan.bugFixIds||[])].sort(),
    reportedBugs:reportedBugList(state).filter(issue=>issue.observed&&!issue.planId)
      .map(issue=>issue.id).slice(0,10),
    budgetAvailable:Math.floor(Math.max(0,Math.min(projectCash(state)||0,budgetLeft))/1000),
    q:ASP.map(([id])=>state.q?.[id])
  });
}
function reconcileApprovedManagerScope(state) {
  const plan=state?.ph===3 ? (state.releasePlans||[]).find(item=>
    ['draft','qa','ready'].includes(item.status) && item.executive?.status==='approved') : null;
  if(!plan)return {ok:true,unchanged:true};
  // Older approved saves have unnamed "Update X · Character 1" placeholders.
  // Rename only these manager-created items, never player-named roster members.
  const renamed=renameLegacyManagerRoster(state,plan);
  if(plan.status!=='draft')return {ok:true,unchanged:renamed===0,renamed,plan};
  if(plan.delegatedScope?.lastAttempt===scopeSignature(state,plan))
    return {ok:true,unchanged:renamed===0,renamed,plan};
  const result=commissionApprovedScope(state,plan);
  return {...result,renamed};
}
// Preview and commit run the same selection, pairing and budget rules. Only
// commissionApprovedScope may copy jobs and charges back to the studio.
function previewCommission(state,plan){
  if(state.ph!==3 || plan?.status!=='draft' || !plan.executive)
    return {ok:false,error:'Choose a current update draft.'};
  try {
    const preview=clone(state),draft=preview.releasePlans.find(row=>row.id===plan.id);
    draft.executive.status='approved';
    const result=commissionOnCopy(preview,draft);
    return {preview,draft,result,ok:result.ok,error:result.error};
  } catch(error){
    return {ok:false,error:error?.message||'Delegated production validation failed.'};
  }
}
function commissionApprovedScope(state,plan){
  if(!plan || state.ph!==3 || plan.status!=='draft' ||
    plan.executive?.status!=='approved') return {ok:false,error:'A current CEO-approved release draft is required.'};

  // Stage the entire operation against a copy so a failed release-package
  // validation never charges the player or leaves half-created jobs.
  const prepared=previewCommission(state,plan);
  if(!prepared.ok)return {ok:false,error:prepared.error};
  const {preview,draft,result}=prepared;
  if(!result.changed && result.spent===0 && result.keys.length===plan.contentKeys.length){
    plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
      spent:plan.delegatedScope?.spent||0,approvalRevision:plan.executive.revision,
      optional:{...(draft.delegatedScope?.optional||{})}};
    plan.delegatedScope.lastAttempt=scopeSignature(state,plan);
    return result;
  }
  state.cash=preview.cash;
  if (preview.studioResources) state.studioResources=preview.studioResources;
  state.updateId=preview.updateId;
  state.iid=preview.iid;
  state.improvementId=preview.improvementId;
  state.updates=preview.updates;
  state.items=preview.items;
  state.jobs=preview.jobs;
  state.finance=preview.finance;
  state.managementLegacy=preview.managementLegacy;
  // These existing domain models own their own save validation and do not
  // require new synthetic job schemas.
  for(const key of ['endgame','livePromotions','livePromotionId','marketingActivities',
    'socialPublicity','watchChannel']){
    if(Object.hasOwn(preview,key))state[key]=preview[key];
  }
  // Preserve the original plan and approval object identities for other
  // runtime modules, and keep the CEO's approval of the commissioned scope.
  const applied=preview.releasePlans.find(row=>row.id===plan.id);
  for(const [key,value] of Object.entries(applied)){
    if(key!=='executive')plan[key]=value;
  }
  plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
    spent:(plan.delegatedScope?.spent||0)+result.spent,approvalRevision:plan.executive.revision,
    optional:{...(applied.delegatedScope?.optional||{})}};
  plan.delegatedScope.lastAttempt=scopeSignature(state,plan);
  return result;
}
// Set a default only when a new brief is created. The CEO checkbox remains
// authoritative on every subsequent edit, reload or manager retry.
export function proposeFourStar(state,plan,approval) {
  if(plan.updateKind!=='major' || !approval.managerPlan || !approval.directives.targets.characters ||
    !managementCoverage(state,'development').available || !canDevelopLive(state,'character'))return;
  const previous=(state.releasePlans||[]).filter(p=>p.status==='published' && p.updateKind==='major').slice(-2);
  if(previous.length<2 || previous.some(p=>state.items.some(item=>
    item.t==='4c' && p.contentKeys.includes('r:'+item.id))))return;
  const lead=managementCoverage(state,'development').head.employee;
  if((state.employeeWellbeing?.employees?.[lead.id]?.fatigue??0)>55)return;
  // Use the actual production quote on a copy. Never default to an extra
  // character that displaces other work or exceeds this project's funds.
  const directives={...approval.directives,rosterExtras:{...approval.directives.rosterExtras,characters4:true}};
  const proposed={...plan,executive:{...approval,directives}};
  const trial=previewCommission({...state,releasePlans:state.releasePlans.map(p=>
    p.id===plan.id?proposed:p)},proposed);
  if(trial.ok && trial.result.counts.characters4===1 &&
     !trial.result.gaps.some(gap=>/budget|funds|funding|afford/i.test(gap)))
    approval.directives.rosterExtras.characters4=true;
}
export { OWNERS, RING_OWNERS, managerForRing, delegated, commissionApprovedScope, previewCommission,
  featureCommissionBlocker, reconcileApprovedManagerScope, migrateManagerRosterNames,
  migrateManagerRosterProfiles };
