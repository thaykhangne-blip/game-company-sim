import { LIVE_FEATURES, UPDATE_TYPES } from './config.js';
import { foundations } from './feature-areas.js';
import { developmentCost } from './development-costs.js';
import { canDevelopFeature, requiredResearch, RESEARCH } from './research.js';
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

function liveFeatureQuote(state,feature) {
  const type=feature.updateType||'feature', base=UPDATE_TYPES[type];
  return researchProductionQuote(state,type,
    developmentCost(state,feature.cost??base.cost),feature.need??base.need);
}

// Reuse this check for the catalog, direct commissions and manager choices.
function featureBlocker(state,plan,feature,history=featureHistory(state)) {
  if(!isFeature(feature))return 'Choose a feature from the catalog.';
  if(plan?.updateKind==='hotfix')return 'Feature update only';
  if(!feature.recurring && history.launch.has(feature.id))return 'Included at launch';
  if(feature.recurring ? recurringCommissionsInPlan(state,'feature',plan,feature.id).length :
      history.shipped.has(feature.id) || history.active.has(feature.id))
    return 'This feature is already in development or released.';
  if(feature.buildsOn && !history.shipped.has(feature.buildsOn))
    return 'Release '+features.get(feature.buildsOn).name+' first';
  if(!canDevelopFeature(state,feature.id)){
    const id=state.research?.unlocked?.['feature-lab'] ? feature.research : requiredResearch('feature');
    return 'Complete '+(RESEARCH.find(topic=>topic.id===id)?.name||'Feature laboratory')+' in Research first.';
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
  return LIVE_FEATURES.filter(item=>!featureBlocker(state,plan,item,history))
    .sort((a,b)=>featurePriority(state,b,history)-featurePriority(state,a,history));
}
function managerFeatureChoices(state,plan,count,budget) {
  const chosen=[];
  if(count<=0)return chosen;
  for(const feature of availableManagerFeatures(state,plan)){
    if(plan.featurePicks?.includes(feature.id))continue;
    const quote=liveFeatureQuote(state,feature);
    if(quote.cost>budget)continue;
    chosen.push(feature);
    budget-=quote.cost;
    if(chosen.length===count)break;
  }
  return chosen;
}
function packagedFeatures(state,plan) {
  const keys=new Set(plan?.contentKeys||[]);
  return (state.updates||[]).filter(row=>row.type==='feature' && keys.has('u:'+row.id));
}

function validFeaturePicks(plan) {
  const picks=plan.featurePicks;
  return picks===undefined || (Array.isArray(picks) && picks.length<=liveFeatureLimit &&
    !!plan.executive && plan.updateKind!=='hotfix' && new Set(picks).size===picks.length &&
    (!picks.length || (['draft','cancelled'].includes(plan.status) &&
      ['draft','revision'].includes(plan.executive.status) &&
      picks.length<=plan.executive.directives?.targets?.features)) &&
    picks.every(id=>isFeature(features.get(id))));
}
function featureSelectionQuote(state,plan) {
  const selected=(plan?.featurePicks||[]).map(liveFeatureById);
  const limit=Math.max(0,Math.min(state.cash,(plan?.executive?.directives.budget??state.cash)-
    (plan?.delegatedScope?.spent||0)));
  let cost=0,work=0,error='';
  const history=selected.length?featureHistory(state):null;
  for(const feature of selected){
    error ||= featureBlocker(state,plan,feature,history);
    if(!feature)continue;
    const quote=liveFeatureQuote(state,feature);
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
  plan.featurePicks=[...picks];
  const auth=plan.executive;
  auth.directives.targets.features=Math.max(plan.versionBump==='major'?5:0,assigned+picks.size);
  if(auth.status==='approved')auth.status='revision';
  auth.revision++;
  return {ok:true};
}
export { availableManagerFeatures, canPickFeatures, featureBlocker, featureHistory, featurePriority,
  featureSelectionQuote, liveFeatureById, liveFeatureLimit, liveFeatureQuote, managerFeatureChoices, packagedFeatures,
  toggleFeaturePick, validFeaturePicks };
