import { aspectFeature, aspectPrice, builtAspectCount } from './aspect-features.js';
import { featurePlanner, strategyFit } from './manager-feature-fit.js';
import { projectCash } from './company-resources.js';
import { featureTopic, lockedTechnology, optionTopic, hasTechnology } from './technology-research.js';
import { technologyGroups, options, forGroup, optionById, shippedTechnology, technologyChange, technologyCost,
  technologySummary, validTechnology } from './game-technology.js';
import { selectedLaunchFeatures, setLaunchSelection } from './launch-features.js';
import { LIVE_FEATURES, UPDATE_TYPES } from './config.js';
import { foundations } from './feature-areas.js';
import { developmentCost } from './development-costs.js';
import { canDevelopFeature, requiredResearch, researchByKey } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { recurringCommissionsInPlan } from './live-recurring-features.js';

const features=new Map(LIVE_FEATURES.map(item=>[item.id,item]));
const isFeature=item=>item && (!item.updateType || item.updateType==='feature');
const liveFeatureLimit=16;
const liveFeatureById=id=>features.get(id);
const canPickFeatures=plan=>!!plan?.executive && plan.status==='draft' && plan.updateKind!=='hotfix';

// No separate unlock ledger. Only named launch choices and published updates
// count as shipped. Historical investment levels alone do not prove a choice.
function featureHistory(state) {
  const choices=new Set(state.launchFeatures||[]);
  const launch=new Set(foundations.filter(item=>choices.has(item.launchId)).map(item=>item.id));
  for(const id of choices)if(aspectFeature(id))launch.add(id);
  const shipped=new Set(launch), active=new Map(), releases=new Map();
  for (const row of state.updates||[]) {
    if(row.type!=='feature'||!features.has(row.featureId))continue;
    if(row.done){
      shipped.add(row.featureId);
      releases.set(row.featureId,row);
    } else active.set(row.featureId,row);
  }
  return {launch,shipped,active,releases};
}

function liveFeatureQuote(state,feature,additional=0) {
  const type=feature.updateType||'feature', base=UPDATE_TYPES[type];
  const price=feature.aspectTrack?
    aspectPrice(feature,builtAspectCount(state,feature.group)+additional):feature;
  return researchProductionQuote(state,type,
    developmentCost(state,price.cost??base.cost),price.need??base.need);
}

// Reuse this check for the catalog, direct commissions and manager choices.
function featureBlocker(state,plan,feature,history=featureHistory(state)) {
  if(!isFeature(feature))return 'Choose a feature from the catalog.';
  if(plan?.updateKind==='hotfix')return 'Feature update only';
  if(!feature.recurring && history.launch.has(feature.id) && !feature.technologyUpgrade)return 'Included at launch';
  if(feature.recurring ? recurringCommissionsInPlan(state,'feature',plan,feature.id).length :
      history.shipped.has(feature.id) && !feature.technologyUpgrade || history.active.has(feature.id))
    return 'This feature is already in development or released.';
  if(feature.buildsOn && !history.shipped.has(feature.buildsOn))
    return 'Release '+features.get(feature.buildsOn).name+' first';
  const retained=feature.researchTier && plan?.retainedAspectPicks?.includes(feature.id) &&
    plan.featurePicks?.includes(feature.id) && state.research?.unlocked?.['feature-lab'];
  if(!retained && !canDevelopFeature(state,feature.id)){
    const id=state.research?.unlocked?.['feature-lab'] ? feature.research || featureTopic(feature.id)?.id : requiredResearch('feature');
    return 'Complete '+(researchByKey(id)?.name||'Feature laboratory')+' in Research first.';
  }
  return '';
}

const styleMatches={
  'action-rpg':['training-arena','boss-rematches','boss-rush','combat-modifiers','cinematic-finishers'],
  'turn-based-rpg':['team-loadouts','gear-presets','build-recommendations','elemental-effects','challenge-tower'],
  'adventure-rpg':['quest-tracking','exploration-journal','story-replay','character-episodes','world-puzzles']
};
function featurePriority(state,item,history) {
  const upgrade=item.buildsOn && history.shipped.has(item.buildsOn);
  const match=styleMatches[state.g?.mechanics]?.includes(item.id);
  // Prefer new branches over repeating a previous version's content.
  return (upgrade?100:0)+(match?20:0)+(history.releases.has(item.buildsOn)?10:0)-
    (item.recurring && history.releases.has(item.id)?5:0);
}
function availableManagerFeatures(state,plan) {
  const history=featureHistory(state);
  const candidates=LIVE_FEATURES.filter(item=>!featureBlocker(state,plan,item,history));
  const previous=shippedTechnology(state);
  // A learned setting can upgrade an existing package. Keep one candidate
  // per setting until ranking, then commit only one version of the package.
  for(const group of technologyGroups){
    const feature=features.get(group.id);
    for(const option of options){
      if(option.group!==group.id || !optionTopic(option.id) || !hasTechnology(state,optionTopic(option.id)) ||
         !validTechnology([option.id],[group.id],previous))continue;
      const item=configuredFeature(feature,[option.id],previous,history);
      if(!featureBlocker(state,plan,item,history))candidates.push(item);
    }
  }
  return candidates
    .sort((a,b)=>featurePriority(state,b,history)-featurePriority(state,a,history));
}
function managerFeatureChoices(state,plan,count,budget) {
  const chosen=[];
  if(count<=0)return chosen;
  const skill=featurePlanner(state)?.skill??0;
  const {strategy,quality}=plan.executive?.directives||{};
  const history=featureHistory(state);
  const groups=[...packagedFeatures(state,plan).map(row=>row.featureId),...(plan.featurePicks||[])]
    .map(id=>features.get(id)?.group);
  const prior=new Map();
  for(const id of plan.featurePicks||[]){
    const item=aspectFeature(id);
    if(item && !history.active.has(id))prior.set(item.group,(prior.get(item.group)||0)+1);
  }
  const options=availableManagerFeatures(state,plan)
    .filter(item=>!plan.featurePicks?.includes(item.id))
    .map(item=>({item,...liveFeatureQuote(state,item,prior.get(item.group)||0)}));
  // Re-rank after each pick. Experienced leads spread work across areas,
  // address weak categories and keep room for the rest of the feature brief.
  while(chosen.length<count && options.length){
    const ranked=options.filter(row=>row.cost<=budget).map(row=>{
      const {item,need,cost}=row;
      const weakness=5-(state.q?.[item.group]??5);
      const overlap=groups.filter(group=>group===item.group).length;
      const fit=(strategyFit(strategy,item.group)?52:0)+weakness*9-36*overlap+
        (styleMatches[state.g?.mechanics]?.includes(item.id)?30:0)+
        (item.bonus??3)*4-(quality==='speed'?need*.7:need*.12)-cost/10000;
      const learned=item.technology?.length || featureTopic(item.id);
      const newOption=learned?100+10*(item.researchTier||optionTopic(item.technology?.[0])?.tier||1):0;
      return {row,score:featurePriority(state,item,history)+skill*fit+newOption};
    }).sort((a,b)=>b.score-a.score);
    if(!ranked.length)break;
    const needed=count-chosen.length-1;
    const best=skill>=.45 && needed>0 ? ranked.find(({row})=>{
      const others=options.filter(other=>other.item.id!==row.item.id).sort((a,b)=>a.cost-b.cost);
      const ids=new Set();
      const rest=others.filter(other=>!ids.has(other.item.id) && ids.add(other.item.id)).slice(0,needed);
      return rest.reduce((sum,other)=>sum+other.cost,row.cost)<=budget;
    }) : null;
    const {row}=best||ranked[0];
    chosen.push(row.item);
    groups.push(row.item.group);
    budget-=row.cost;
    for(let i=options.length-1;i>=0;i--)if(options[i].item.id===row.item.id)options.splice(i,1);
    if(row.item.aspectTrack){
      const area=row.item.group;
      prior.set(area,(prior.get(area)||0)+1);
      for(const option of options)if(option.item.aspectTrack && option.item.group===area)
        Object.assign(option,liveFeatureQuote(state,option.item,prior.get(area)));
    }
  }
  return chosen;
}
function packagedFeatures(state,plan) {
  const keys=new Set(plan?.contentKeys||[]);
  return (state.updates||[]).filter(row=>row.type==='feature' && keys.has('u:'+row.id));
}

// Count a named feature once per version, even while an approved pick
// transitions into production. Catalog upgrades and technology bundles use
// the same base gain as a starter. Specialized features keep their own value.
export function qualityFeatures(state,plan,includePicks=false) {
  const ids=new Set(packagedFeatures(state,plan).filter(row=>!row.done).map(row=>row.featureId));
  if(includePicks)for(const id of plan?.featurePicks||[])ids.add(id);
  return [...ids].map(id=>features.get(id)).filter(isFeature)
    .map(item=>aspectFeature(item.id)||{id:item.id,group:item.group,points:.55});
}

function validFeaturePicks(plan,state) {
  const picks=plan.featurePicks;
  if(!validTechnology(plan.technologyPicks,picks))return false;
  if(state && plan.status==='draft' && plan.technologyPicks?.length &&
      (lockedTechnology(state,plan.technologyPicks) ||
       !validTechnology(plan.technologyPicks,picks,shippedTechnology(state))))return false;
  return picks===undefined || (Array.isArray(picks) && picks.length<=liveFeatureLimit &&
    !!plan.executive && plan.updateKind!=='hotfix' && new Set(picks).size===picks.length &&
    (!picks.length || (['draft','cancelled'].includes(plan.status) &&
      ['draft','revision'].includes(plan.executive.status) &&
      picks.length<=plan.executive.directives?.targets?.features)) &&
    picks.every(id=>isFeature(features.get(id))));
}
// A shipped graphics/audio package may be expanded, but never bought twice.
// Resolve the paid delta into one ordinary feature job with a frozen scope.
function configuredFeature(feature,ids,previous,history){
  if(!feature || !ids?.length)return feature;
  const technology=forGroup(ids,feature.id);
  if(!technology.length)return feature;
  const extra=technologyCost(technology,previous);
  const upgrade=history.shipped.has(feature.id);
  const summary=technologySummary(technology);
  const name=upgrade?({graphics:'Graphics upgrade','sound-effects':'Audio upgrade',
    voices:'Additional languages'})[feature.id]:feature.name;
  return {...feature,technology,technologyUpgrade:upgrade,name,description:summary,
    cost:extra.cost+(upgrade?0:feature.cost),need:extra.work+(upgrade?0:feature.need)};
}
function featureSelectionQuote(state,plan) {
  const picks=plan?.featurePicks||[];
  const history=picks.length?featureHistory(state):null;
  const previous=plan?.technologyPicks?.length?shippedTechnology(state):[];
  const selected=picks.map(id=>configuredFeature(liveFeatureById(id),plan.technologyPicks,previous,history));
  const limit=Math.max(0,Math.min(projectCash(state),(plan?.executive?.directives.budget??projectCash(state))-
    (plan?.delegatedScope?.spent||0)));
  let cost=0,work=0,error='';
  if(!validTechnology(plan?.technologyPicks,picks,previous))
    error='Review the technology upgrades in Features.';
  else {
    const required=lockedTechnology(state,plan?.technologyPicks);
    if(required)error='Research '+required.name+' first.';
  }
  const prior=new Map();
  for(const feature of selected){
    error ||= featureBlocker(state,plan,feature,history);
    if(!feature)continue;
    const count=prior.get(feature.group)||0;
    const quote=liveFeatureQuote(state,feature,count);
    if(feature.aspectTrack)prior.set(feature.group,count+1);
    cost+=quote.cost;
    work+=quote.need;
  }
  if(cost>limit)error ||= 'Reduce your selected features or increase the available budget.';
  return {selected,cost,work,limit,error};
}
function toggleFeaturePick(state,plan,id) {
  if(state.ph!==3 || !canPickFeatures(plan) || !state.releasePlans?.includes(plan))
    return {ok:false,error:'Select features in a draft update.'};
  const picks=new Set(plan.featurePicks||[]);
  const assigned=packagedFeatures(state,plan).length;
  if(!picks.delete(id)){
    const error=featureBlocker(state,plan,features.get(id));
    if(error)return {ok:false,error};
    if(assigned+picks.size>=liveFeatureLimit)
      return {ok:false,error:'Choose up to '+liveFeatureLimit+' features per update.'};
    picks.add(id);
  }
  if(plan.technologyPicks)
    plan.technologyPicks=plan.technologyPicks.filter(key=>picks.has(optionById(key).group));
  return applyPicks(plan,picks,assigned);
}
function applyPicks(plan,picks,assigned){
  plan.featurePicks=[...picks];
  if(plan.retainedAspectPicks)plan.retainedAspectPicks=plan.retainedAspectPicks.filter(id=>picks.has(id));
  const auth=plan.executive;
  auth.directives.targets.features=Math.max(plan.versionBump==='major'?5:0,assigned+picks.size);
  if(auth.status==='approved')auth.status='revision';
  auth.revision++;
  return {ok:true};
}
function planTechnology(state,plan,id) {
  const item=optionById(id);
  const failed=error=>({ok:false,error});
  if(!item || !state?.g)return failed('Choose a technology option.');
  const required=lockedTechnology(state,[id]);
  if(required)return failed(state.ph===3?'Research '+required.name+' first.':'Game technology research opens after launch.');
  if(state.ph===0 && !plan){
    const previous=state.launchTechnology||[];
    const next=technologyChange(previous,[],id);
    if(!next)return failed('Select NVIDIA DLSS Super Resolution first.');
    const base=new Set(selectedLaunchFeatures(state));
    if(forGroup(next,item.group).length)base.add(item.group);
    if(!setLaunchSelection(state,[...base]))return failed('Launch planning is closed.');
    state.launchTechnology=next;
    const auth=state.executivePlanning?.launch;
    if(auth?.status==='approved' && previous.join()!==next.join()){
      auth.status='revision';
      auth.revision++;
    }
    return {ok:true};
  }
  if(state.ph!==3 || !canPickFeatures(plan) || !state.releasePlans.includes(plan))
    return failed('Technology changes need a draft feature update.');
  const previous=shippedTechnology(state);
  const next=technologyChange(plan.technologyPicks||[],previous,id);
  if(!next)return failed('This option is unavailable.');
  const history=featureHistory(state);
  const picks=new Set(plan.featurePicks||[]);
  if(forGroup(next,item.group).length){
    const feature=configuredFeature(features.get(item.group),next,previous,history);
    const error=featureBlocker(state,plan,feature,history);
    if(error)return failed(error);
    picks.add(item.group);
  } else if(history.shipped.has(item.group))picks.delete(item.group);
  const assigned=packagedFeatures(state,plan).length;
  if(assigned+picks.size>liveFeatureLimit)return failed('Choose up to '+liveFeatureLimit+' features per update.');
  plan.technologyPicks=next;
  return applyPicks(plan,picks,assigned);
}
export { planTechnology, availableManagerFeatures, canPickFeatures, featureBlocker, featureHistory, featurePriority,
  featureSelectionQuote, liveFeatureById, liveFeatureLimit, liveFeatureQuote, managerFeatureChoices, packagedFeatures,
  toggleFeaturePick, validFeaturePicks };
