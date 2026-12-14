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
import { generateRosterField } from './roster-random.js';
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
  // Most standard feature catalog entries inherit the shared Feature update
  // production template. Missing entry-specific cost/need is not a failed quote.
  const quote=researchProductionQuote(state,type,
    developmentCost(state,base.cost ?? spec.cost),base.need ?? spec.need);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  if (type==='feature' && state.updates.some(row=>row.featureId===entry.id &&
      (!entry.recurring || row.commissionPlanId===plan.id))) return null;
  if (type==='event' && entry.category==='flagship' &&
      state.updates.some(row=>row.type==='event' && row.eventCategory==='flagship' &&
      row.commissionPlanId===plan.id)) return null;
  const id=state.updateId=Math.max(state.updateId||0,...state.updates.map(row=>row.id||0),0)+1;
  const label=entry?.name||spec.name;
  const row={id,type,name:label,bonus:base.bonus ?? spec.bonus,done:false,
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
// A manager can commission standard and recurring features only when their
// research gates permit it. A repeatable feature may be used again in a later
// release, but not twice in this version.
function availableManagerFeatures(state,plan) {
  return LIVE_FEATURES.filter(feature=>
    (!feature.updateType||feature.updateType==='feature') &&
    canDevelopFeature(state,feature.id) &&
    !(state.updates||[]).some(row=>row.featureId===feature.id &&
      (!feature.recurring||row.commissionPlanId===plan.id)));
}
function managerFeatureQuote(state,feature) {
  const spec=UPDATE_TYPES.feature;
  return researchProductionQuote(state,'feature',
    developmentCost(state,feature.cost ?? spec.cost),feature.need ?? spec.need);
}
// Share this diagnosis with CEO Brief rather than telling players with ample
// staff to check an unspecified list of research, staffing and budget issues.
function featureCommissionBlocker(state,plan,budgetAvailable=null) {
  if (!canDevelopLive(state,'feature'))
    return 'Unlock Feature Laboratory in R&D Lab → Research (requires Live event development).';
  const available=availableManagerFeatures(state,plan);
  if (!available.length)
    return 'No unused features are currently unlocked. Research more feature types or review existing commissions.';
  const costs=available.map(feature=>managerFeatureQuote(state,feature)?.cost)
    .filter(cost=>Number.isFinite(cost)&&cost>=0);
  if (!costs.length)return 'Feature production costs could not be calculated.';
  const budget=budgetAvailable==null ?
    Math.max(0,Math.min(state.cash||0,
      (plan?.executive?.directives?.budget||0)-(plan?.delegatedScope?.spent||0))) :
    Math.max(0,budgetAvailable);
  const lowest=Math.min(...costs);
  if (lowest>budget)
    return 'Insufficient approved funds. The cheapest eligible feature costs 
// generator keeps preview/rollback attempts from advancing the game RNG.
function managerRosterRandom(state,plan,type,id) {
  let seed=2166136261;
  for (const character of String(state?.rs||0)+':'+plan.id+':'+type+':'+id)
    seed=Math.imul(seed^character.charCodeAt(0),16777619)>>>0;
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function managerRosterIdentity(state,plan,type,id,profile) {
  const random=managerRosterRandom(state,plan,type,id);
  const name=generateRosterField(state,type,'name',{},random);
  if(!name)return null;
  const style=generateRosterField(state,type,'style',{},random)||STYLES[0];
  const lore=generateRosterField(state,type,'lore',{
    name,style,role:profile.role,weaponType:profile.type,element:profile.element
  },random);
  return {name,style,lore:lore||'Commissioned for '+plan.name};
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
function rosterJob(state,plan,kind,remainingBudget) {
  if (!canDevelopLive(state,kind)) return null;
  const framework=state.framework;
  const weapon=kind==='weapon';
  const choices={
    role:weapon?framework?.functions?.[0]:framework?.roles?.[0],
    type:framework?.types?.[0],element:framework?.elements?.[0]
  };
  if (!choices.role || !choices.type || (!weapon&&!choices.element)) return null;
  const t=weapon?'5w':'5c',raw=RO[t];
  const quote=researchProductionQuote(state,kind,developmentCost(state,raw[2]),raw[3]);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  const id=Math.max(state.iid||0,...state.items.map(item=>item.id||0),0)+1;
  const identity=managerRosterIdentity(state,plan,t,id,choices);
  if(!identity)return null;
  state.iid=id;
  const item={id,t,r:raw[1],e:weapon?'⚔️':'✨',n:identity.name,pw:0,done:0,
    element:weapon?undefined:choices.element,role:choices.role,type:choices.type,
    style:identity.style,lore:identity.lore.slice(0,300),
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
  const bugIds=[...(plan.bugFixIds||[])];
  const optional={...(plan.delegatedScope?.optional||{})};
  let changed=false;
  const locked=key=>['planned','existing'].includes(optional[key]);
  const remaining=()=>maxSpend-spent;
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
        const available=availableManagerFeatures(state,plan);
        // Skip expensive choices if a cheaper, valid feature still fits the
        // CEO-authorized budget; never abort the entire target on one quote.
        for(const feature of available) {
          const quote=managerFeatureQuote(state,feature);
          if(!quote || quote.cost>budget || quote.cost>state.cash)continue;
          created=updateJob(state,plan,'feature',feature,budget);
          if(created)break;
        }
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
      ' commissioned — '+(key==='features' ?
        featureCommissionBlocker(state,plan,remaining()) :
        'Review available projects and the remaining approved budget.'));
  }
  // Cosmetics are full production pipelines, not decorative ring counts.
  // Choose a safe, untargeted design so an unproduced hero is never required.
  if(plan.updateKind!=='hotfix' && !locked('cosmetics')){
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
  if(!locked('bugfix')){
    const reported=reportedBugList(state).filter(issue=>issue.observed &&
      (!issue.planId || issue.planId===plan.id));
    if(bugIds.length){optional.bugfix='existing';}
    else if(reported.length && managerForRing(state,'bugfix')){
      for(const issue of reported.slice(0,3))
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
  if(plan.updateKind!=='hotfix' && !locked('endgame')){
    if(endgameForPlan(state,plan))optional.endgame='existing';
    else if(managerForRing(state,'endgame')){
      if(state.research?.unlocked?.['endgame-operations']!==true)
        gaps.push('End-game: manager assigned; research End-game operations first');
      else if(remaining()<40000)
        gaps.push('End-game: manager assigned; the approved production budget has no $40,000 room');
      else {
        const created=beginEndgameRotation(state);
        if(created.ok){spent+=created.cost;optional.endgame='planned';changed=true;}
        else gaps.push('End-game: '+String(created.error||'Production unavailable'));
      }
    }
  }
  // Commercial promotions are real scheduled offers (not made-up discounts).
  if(plan.updateKind!=='hotfix' && !locked('promotions')){
    if((state.livePromotions||[]).some(row=>row.planId===plan.id))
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
  if(plan.updateKind!=='hotfix' && !locked('marketing')){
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
  if(plan.updateKind!=='hotfix' && !locked('livestream')){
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
    commissionRules:2, // revisit older approved saves after fixing inherited feature quotes
    revision:plan.executive?.revision,
    targets:plan.executive?.directives?.targets,
    managers,
    research:Object.keys(state.research?.unlocked||{}).filter(key=>
      state.research.unlocked[key]===true).sort(),
    package:[...(plan.contentKeys||[])].sort(),
    bugFixIds:[...(plan.bugFixIds||[])].sort(),
    reportedBugs:reportedBugList(state).filter(issue=>issue.observed&&!issue.planId)
      .map(issue=>issue.id).slice(0,10),
    budgetAvailable:Math.floor(Math.max(0,Math.min(state.cash||0,budgetLeft))/1000),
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
  if(!result.changed && result.spent===0 && result.keys.length===plan.contentKeys.length){
    plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
      spent:plan.delegatedScope?.spent||0,approvalRevision:plan.executive.revision,
      optional:{...(draft.delegatedScope?.optional||{})}};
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
export { OWNERS, RING_OWNERS, managerForRing, delegated, commissionApprovedScope,
  featureCommissionBlocker, reconcileApprovedManagerScope, migrateManagerRosterNames };
+
      Math.ceil(lowest).toLocaleString('en-US')+
      '; 
// generator keeps preview/rollback attempts from advancing the game RNG.
function managerRosterRandom(state,plan,type,id) {
  let seed=2166136261;
  for (const character of String(state?.rs||0)+':'+plan.id+':'+type+':'+id)
    seed=Math.imul(seed^character.charCodeAt(0),16777619)>>>0;
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function managerRosterIdentity(state,plan,type,id,profile) {
  const random=managerRosterRandom(state,plan,type,id);
  const name=generateRosterField(state,type,'name',{},random);
  if(!name)return null;
  const style=generateRosterField(state,type,'style',{},random)||STYLES[0];
  const lore=generateRosterField(state,type,'lore',{
    name,style,role:profile.role,weaponType:profile.type,element:profile.element
  },random);
  return {name,style,lore:lore||'Commissioned for '+plan.name};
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
function rosterJob(state,plan,kind,remainingBudget) {
  if (!canDevelopLive(state,kind)) return null;
  const framework=state.framework;
  const weapon=kind==='weapon';
  const choices={
    role:weapon?framework?.functions?.[0]:framework?.roles?.[0],
    type:framework?.types?.[0],element:framework?.elements?.[0]
  };
  if (!choices.role || !choices.type || (!weapon&&!choices.element)) return null;
  const t=weapon?'5w':'5c',raw=RO[t];
  const quote=researchProductionQuote(state,kind,developmentCost(state,raw[2]),raw[3]);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  const id=Math.max(state.iid||0,...state.items.map(item=>item.id||0),0)+1;
  const identity=managerRosterIdentity(state,plan,t,id,choices);
  if(!identity)return null;
  state.iid=id;
  const item={id,t,r:raw[1],e:weapon?'⚔️':'✨',n:identity.name,pw:0,done:0,
    element:weapon?undefined:choices.element,role:choices.role,type:choices.type,
    style:identity.style,lore:identity.lore.slice(0,300),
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
  const bugIds=[...(plan.bugFixIds||[])];
  const optional={...(plan.delegatedScope?.optional||{})};
  let changed=false;
  const locked=key=>['planned','existing'].includes(optional[key]);
  const remaining=()=>maxSpend-spent;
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
  // Cosmetics are full production pipelines, not decorative ring counts.
  // Choose a safe, untargeted design so an unproduced hero is never required.
  if(plan.updateKind!=='hotfix' && !locked('cosmetics')){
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
  if(!locked('bugfix')){
    const reported=reportedBugList(state).filter(issue=>issue.observed &&
      (!issue.planId || issue.planId===plan.id));
    if(bugIds.length){optional.bugfix='existing';}
    else if(reported.length && managerForRing(state,'bugfix')){
      for(const issue of reported.slice(0,3))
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
  if(plan.updateKind!=='hotfix' && !locked('endgame')){
    if(endgameForPlan(state,plan))optional.endgame='existing';
    else if(managerForRing(state,'endgame')){
      if(state.research?.unlocked?.['endgame-operations']!==true)
        gaps.push('End-game: manager assigned; research End-game operations first');
      else if(remaining()<40000)
        gaps.push('End-game: manager assigned; the approved production budget has no $40,000 room');
      else {
        const created=beginEndgameRotation(state);
        if(created.ok){spent+=created.cost;optional.endgame='planned';changed=true;}
        else gaps.push('End-game: '+String(created.error||'Production unavailable'));
      }
    }
  }
  // Commercial promotions are real scheduled offers (not made-up discounts).
  if(plan.updateKind!=='hotfix' && !locked('promotions')){
    if((state.livePromotions||[]).some(row=>row.planId===plan.id))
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
  if(plan.updateKind!=='hotfix' && !locked('marketing')){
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
  if(plan.updateKind!=='hotfix' && !locked('livestream')){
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
    revision:plan.executive?.revision,
    targets:plan.executive?.directives?.targets,
    managers,
    research:Object.keys(state.research?.unlocked||{}).filter(key=>
      state.research.unlocked[key]===true).sort(),
    package:[...(plan.contentKeys||[])].sort(),
    bugFixIds:[...(plan.bugFixIds||[])].sort(),
    reportedBugs:reportedBugList(state).filter(issue=>issue.observed&&!issue.planId)
      .map(issue=>issue.id).slice(0,10),
    budgetAvailable:Math.floor(Math.max(0,Math.min(state.cash||0,budgetLeft))/1000),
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
  if(!result.changed && result.spent===0 && result.keys.length===plan.contentKeys.length){
    plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
      spent:plan.delegatedScope?.spent||0,approvalRevision:plan.executive.revision,
      optional:{...(draft.delegatedScope?.optional||{})}};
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
export { OWNERS, RING_OWNERS, managerForRing, delegated, commissionApprovedScope,
  reconcileApprovedManagerScope, migrateManagerRosterNames };
+Math.floor(budget).toLocaleString('en-US')+' remains.';
  return 'An available feature could not be commissioned. Reopen the planner and review its status.';
}

// Reuse the player's roster language and name pools. A local deterministic
// generator keeps preview/rollback attempts from advancing the game RNG.
function managerRosterRandom(state,plan,type,id) {
  let seed=2166136261;
  for (const character of String(state?.rs||0)+':'+plan.id+':'+type+':'+id)
    seed=Math.imul(seed^character.charCodeAt(0),16777619)>>>0;
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function managerRosterIdentity(state,plan,type,id,profile) {
  const random=managerRosterRandom(state,plan,type,id);
  const name=generateRosterField(state,type,'name',{},random);
  if(!name)return null;
  const style=generateRosterField(state,type,'style',{},random)||STYLES[0];
  const lore=generateRosterField(state,type,'lore',{
    name,style,role:profile.role,weaponType:profile.type,element:profile.element
  },random);
  return {name,style,lore:lore||'Commissioned for '+plan.name};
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
function rosterJob(state,plan,kind,remainingBudget) {
  if (!canDevelopLive(state,kind)) return null;
  const framework=state.framework;
  const weapon=kind==='weapon';
  const choices={
    role:weapon?framework?.functions?.[0]:framework?.roles?.[0],
    type:framework?.types?.[0],element:framework?.elements?.[0]
  };
  if (!choices.role || !choices.type || (!weapon&&!choices.element)) return null;
  const t=weapon?'5w':'5c',raw=RO[t];
  const quote=researchProductionQuote(state,kind,developmentCost(state,raw[2]),raw[3]);
  if (!quote || quote.cost>remainingBudget || quote.cost>state.cash) return null;
  const id=Math.max(state.iid||0,...state.items.map(item=>item.id||0),0)+1;
  const identity=managerRosterIdentity(state,plan,t,id,choices);
  if(!identity)return null;
  state.iid=id;
  const item={id,t,r:raw[1],e:weapon?'⚔️':'✨',n:identity.name,pw:0,done:0,
    element:weapon?undefined:choices.element,role:choices.role,type:choices.type,
    style:identity.style,lore:identity.lore.slice(0,300),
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
  const bugIds=[...(plan.bugFixIds||[])];
  const optional={...(plan.delegatedScope?.optional||{})};
  let changed=false;
  const locked=key=>['planned','existing'].includes(optional[key]);
  const remaining=()=>maxSpend-spent;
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
  // Cosmetics are full production pipelines, not decorative ring counts.
  // Choose a safe, untargeted design so an unproduced hero is never required.
  if(plan.updateKind!=='hotfix' && !locked('cosmetics')){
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
  if(!locked('bugfix')){
    const reported=reportedBugList(state).filter(issue=>issue.observed &&
      (!issue.planId || issue.planId===plan.id));
    if(bugIds.length){optional.bugfix='existing';}
    else if(reported.length && managerForRing(state,'bugfix')){
      for(const issue of reported.slice(0,3))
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
  if(plan.updateKind!=='hotfix' && !locked('endgame')){
    if(endgameForPlan(state,plan))optional.endgame='existing';
    else if(managerForRing(state,'endgame')){
      if(state.research?.unlocked?.['endgame-operations']!==true)
        gaps.push('End-game: manager assigned; research End-game operations first');
      else if(remaining()<40000)
        gaps.push('End-game: manager assigned; the approved production budget has no $40,000 room');
      else {
        const created=beginEndgameRotation(state);
        if(created.ok){spent+=created.cost;optional.endgame='planned';changed=true;}
        else gaps.push('End-game: '+String(created.error||'Production unavailable'));
      }
    }
  }
  // Commercial promotions are real scheduled offers (not made-up discounts).
  if(plan.updateKind!=='hotfix' && !locked('promotions')){
    if((state.livePromotions||[]).some(row=>row.planId===plan.id))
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
  if(plan.updateKind!=='hotfix' && !locked('marketing')){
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
  if(plan.updateKind!=='hotfix' && !locked('livestream')){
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
    revision:plan.executive?.revision,
    targets:plan.executive?.directives?.targets,
    managers,
    research:Object.keys(state.research?.unlocked||{}).filter(key=>
      state.research.unlocked[key]===true).sort(),
    package:[...(plan.contentKeys||[])].sort(),
    bugFixIds:[...(plan.bugFixIds||[])].sort(),
    reportedBugs:reportedBugList(state).filter(issue=>issue.observed&&!issue.planId)
      .map(issue=>issue.id).slice(0,10),
    budgetAvailable:Math.floor(Math.max(0,Math.min(state.cash||0,budgetLeft))/1000),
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
  if(!result.changed && result.spent===0 && result.keys.length===plan.contentKeys.length){
    plan.delegatedScope={version:1,counts:result.counts,gaps:result.gaps,
      spent:plan.delegatedScope?.spent||0,approvalRevision:plan.executive.revision,
      optional:{...(draft.delegatedScope?.optional||{})}};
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
export { OWNERS, RING_OWNERS, managerForRing, delegated, commissionApprovedScope,
  reconcileApprovedManagerScope, migrateManagerRosterNames };
