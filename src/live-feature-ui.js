import { featureOrders, orderRows, shippedRow } from './feature-orders-ui.js';
import { aspectPanels } from './aspect-feature-ui.js';
import { projectCash } from './company-resources.js';
import { areaButton, catalogArea, chooseFeatureArea } from './feature-area-ui.js';
import { featureTopic } from './technology-research.js';
import { technologyPanels } from './game-technology-ui.js';
import { LIVE_FEATURES, LIVE_FEATURE_GROUPS } from './config.js';
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud } from './ui.js';
import { RELEASE_REWARDS } from './releases.js';
import { canCommissionForRelease, pendingReleasePlan } from './release-planning.js';
import { canDevelopFeature, requiredResearch } from './research.js';
import { featureResearchDrawer, researchStep } from './feature-research-ui.js';
import { recurringCommissionsInPlan } from './live-recurring-features.js';
import { canPickFeatures, featureBlocker, featureHistory, featurePriority, featureSelectionQuote,
  liveFeatureById, liveFeatureQuote, packagedFeatures, toggleFeaturePick } from './live-feature-plan.js';

const points=value=>Number(value.toFixed(2));
const successors=new Map();
for(const item of LIVE_FEATURES){
  if(!item.buildsOn)continue;
  if(!successors.has(item.buildsOn))successors.set(item.buildsOn,[]);
  successors.get(item.buildsOn).push(item);
}

function toggleLiveFeature(planId,id) {
  const state=runtime.S, plan=pendingReleasePlan(state);
  if(plan?.id!==planId)return false;
  const result=toggleFeaturePick(state,plan,id);
  if(!result.ok)state.ui.updateError=result.error;
  else {
    delete state.ui.updateError;
    delete state.ui.executiveMessage;
    delete state.ui.executiveError;
  }
  R();hud();
  if(liveFeatureById(id))$('[data-pick-feature="'+id+'"]')?.focus?.({preventScroll:true});
  return result.ok;
}

const filters={all:'All',orders:'Commissioned',shipped:'In game',standard:'Standard',recurring:'Recurring',upgrades:'Upgrades',advanced:'Advanced'};
function featureKind(item) {
  return item.recurring?'recurring':item.research || featureTopic(item.id)?'advanced':
    item.buildsOn?'upgrades':'standard';
}

export function chooseFeatureFilter(area,kind) {
  const state=runtime.S;
  if(state?.ph!==3 || !LIVE_FEATURE_GROUPS.some(group=>group.id===area) || !Object.hasOwn(filters,kind))return false;
  state.ui.featureFilters={...state.ui.featureFilters,[area]:kind};
  R();
  $('[data-feature-group="'+area+'"] [data-feature-filter="'+kind+'"]')?.focus?.({preventScroll:true});
  return true;
}

function featureFilters(area,items,{state,orders,history}) {
  const matches=(item,key)=>{
    if(key==='all')return true;
    if(key==='orders')return orders.has(item.id);
    if(key==='shipped')return !item.recurring && history.shipped.has(item.id) && !orders.has(item.id);
    return featureKind(item)===key;
  };
  const sections=Object.keys(filters).map(key=>{
    const rows=items.filter(item=>matches(item,key));
    const count=rows.reduce((sum,item)=>sum+(orders.get(item.id)?.length||1),0);
    return {key,rows,count};
  }).filter(section=>section.count);
  const active=sections.find(section=>section.key===state.ui?.featureFilters?.[area])||sections[0];
  const controls=sections.length<3?'':'<div class="feature-filters" role="group" aria-label="Feature status or type">'+
    sections.map(section=>'<button type="button" class="bt" data-feature-filter="'+section.key+
      '" aria-pressed="'+(active===section)+'" onclick="chooseFeatureFilter(\''+area+'\',\''+section.key+'\')">'+
      filters[section.key]+' <span>'+section.count+'</span></button>').join('')+'</div>';
  return {controls,rows:active?.rows||[]};
}

function featureRow(context,feature) {
  const {state,plan,history,picks,editing,configured}=context;
  feature=configured.get(feature.id)||feature;
  const {id,recurring,buildsOn}=feature, type=feature.updateType||'feature';
  const isFeature=type==='feature', chosen=picks.has(id);
  const commissioned=context.orders.has(id);
  if(!recurring){
    if(commissioned)return orderRows(context,feature);
    if(history.shipped.has(id))return shippedRow(history,feature);
  }
  const quote=liveFeatureQuote(state,feature);
  const repeated=recurring ? recurringCommissionsInPlan(state,type,plan,isFeature?id:null).length : 0;
  const parent=liveFeatureById(buildsOn), upgrade=parent && history.shipped.has(buildsOn);
  const locked=plan && plan.status!=='draft';
  const pick=editing && isFeature;
  const researchLocked=!canDevelopFeature(state,id) && (!parent || upgrade);
  const researchId=feature.research || (isFeature && state.research?.unlocked?.['feature-lab']
    ? featureTopic(id)?.id : requiredResearch(type));
  if(researchLocked && researchId && !context.steps.has(researchId))
    context.steps.set(researchId,researchStep(state,researchId));
  const step=researchLocked && context.steps.get(researchId);
  const blocker=step ? step.label :
    isFeature ? featureBlocker(state,plan,feature,history) : '';
  const status=chosen?'Selected':repeated?repeated+' commissioned':locked?'Production closed':
    plan?.updateKind==='hotfix' && type!=='patch'?'Feature update only':
    step?step.label:!plan?'Create an update first':blocker||
    (!pick && !canCommissionForRelease(state,type)?'Approve CEO Brief':
      !pick && projectCash(state)<quote.cost?'Insufficient funds':
      upgrade?'Upgrade':feature.launchId?'Basic feature':'Available');
  const enabled=!!plan && !locked && (!isFeature || !repeated) && !blocker &&
    (pick || canCommissionForRelease(state,type) && projectCash(state)>=quote.cost);
  const next=(successors.get(id)||[]).filter(item=>!history.shipped.has(item.id));
  const action=locked ? '<span class="mu">—</span>' :
    pick && step && !chosen ? step.button :
    pick ? '<button type="button" class="bt feature-pick" data-pick-feature="'+id+
      '" aria-pressed="'+chosen+'" aria-label="'+esc(feature.name)+'" onclick="toggleLiveFeature('+plan.id+',\''+id+'\')"'+
      (!enabled&&!chosen?' disabled':'')+'>'+(chosen?'✓ Selected':'+ Select')+'</button>' :
    '<button type="button" class="bt on" onclick="commissionUpdate(\''+type+'\''+
      (isFeature?',\''+id+'\'':'')+')"'+(enabled?'':' disabled')+'>'+
      (repeated?(isFeature?'Commissioned':'Develop another'):'Develop')+'</button>'+
      (plan?.updateKind!=='hotfix' && step?step.button:'');
  if(commissioned)return orderRows(context,feature,
    !locked && (!repeated || !isFeature)?action:'',$f(quote.cost)+' · '+points(quote.need)+' WP');
  return '<tr data-live-feature="'+id+'"'+(recurring?' data-recurring-feature="'+type+'"':'')+
    (chosen?' class="is-picked"':'')+'><td><strong>'+esc(feature.name)+'</strong><small>'+
    esc(feature.description)+'</small>'+
    (upgrade?'<small class="feature-source">Builds on '+esc(parent.name)+'</small>':'')+
    (next.length && !blocker?'<small>Leads to '+next.map(item=>esc(item.name)).join(' · ')+'</small>':'')+
    (recurring?'<small class="feature-recurring-note">↻ Recurring every version · +'+
      RELEASE_REWARDS[type]+' RP per release</small>':'')+'</td>'+
    '<td class="feature-table-cost">'+$f(quote.cost)+
      '<small>'+points(quote.need)+' WP</small></td><td><span class="research-status">'+esc(status)+
    '</span>'+(step && status===step.label && step.steps>1?'<small>'+step.steps+' research steps left</small>':'')+
    (step && status===step.label && step.shortfall?'<small>Need '+step.shortfall+' more RP</small>':'')+
    '</td><td>'+action+'</td></tr>';
}

function groupView(context,group,active) {
  const {state,history,picks,orders,legacy}=context;
  const all=LIVE_FEATURES.filter(item=>item.group===group.id);
  const shipped=item=>!item.recurring && history.shipped.has(item.id);
  // Unbuilt aspect options have their own grouped chooser above the table.
  const items=all.filter(item=>!item.aspectTrack || orders.has(item.id) || shipped(item))
    .concat(legacy.filter(item=>item.group===group.id));
  const upgrades=items.filter(item=>history.shipped.has(item.buildsOn) && !orders.has(item.id) && !shipped(item));
  const selected=all.filter(item=>picks.has(item.id)).length;
  const owned=all.filter(shipped).length;
  const activeCount=items.reduce((total,item)=>total+(orders.get(item.id)?.length||0),0);
  const priority=item=>orders.has(item.id)?300:shipped(item)?-100:
    item.updateType && item.updateType!=='feature'?200:
    item.buildsOn && !history.shipped.has(item.buildsOn)?-10:featurePriority(state,item,history);
  items.sort((a,b)=>priority(b)-priority(a));
  const label=selected?selected+' selected':activeCount?activeCount+' commissioned':
    upgrades.length?upgrades.length+' upgrade'+(upgrades.length===1?'':'s'):(all.length-owned)+' options';
  const button=areaButton(group.id,group.name,group.icon,active,owned+' in game · '+label);
  const {controls,rows}=featureFilters(group.id,items,context);
  const panel='<section class="feature-group" data-feature-group="'+group.id+'" id="catalog-'+group.id+
    '" aria-label="'+esc(group.name)+'"'+(active?'':' hidden')+'>'+
    aspectPanels(state,group.id,context)+
    controls+'<div class="feature-table-scroll"><table class="feature-table" aria-label="'+esc(group.name)+' features">'+
    '<thead><tr><th scope="col">Feature</th><th scope="col">Production</th><th scope="col">Status</th>'+
    '<th scope="col">Action</th></tr></thead><tbody>'+rows.map(item=>featureRow(context,item)).join('')+
    '</tbody></table></div></section>';
  return {button,panel};
}

function featureCards() {
  const state=runtime.S, plan=pendingReleasePlan(state), history=featureHistory(state);
  const editing=canPickFeatures(plan), quote=featureSelectionQuote(state,plan);
  const picks=new Set(plan?.featurePicks||[]);
  const area=plan?.updateKind==='hotfix'?'tech':
    catalogArea(state);
  const context={state,plan,history,picks,editing,...featureOrders(state),steps:new Map(),panels:technologyPanels(state,plan,{history}),configured:new Map(quote.selected.map(item=>[item.id,item]))};
  const groups=LIVE_FEATURE_GROUPS.map(group=>groupView(context,group,group.id===area));
  const selected=quote.selected.map(item=>'<button class="bt" type="button" aria-label="Remove '+esc(item.name)+
    '" onclick="toggleLiveFeature('+plan.id+',\''+item.id+'\')">'+esc(item.name)+' ×</button>').join('');
  return '<section class="live-feature-catalog" data-live-project-type="feature">'+
    '<div class="workspace-header"><h3>Feature catalog</h3><div class="workspace-actions">'+
    '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">Release Planner</button>'+
    (editing?'<button type="button" class="bt on" onclick="selectLiveTab(\'brief\')">Review CEO Brief</button>':'')+
    '</div></div>'+
    (editing?'<div class="launch-quote" role="status" aria-live="polite">'+
      '<span>New selections<b>'+picks.size+'</b></span><span>Cost on approval<b'+(quote.cost>quote.limit?' class="bad"':'')+'>'+
      $f(quote.cost)+'</b></span><span>Workload<b>'+points(quote.work)+' WP</b></span>'+
      '<span>Already packaged<b>'+packagedFeatures(state,plan).length+'</b></span></div>':'')+
    (editing && selected?'<div class="live-feature-picks">'+selected+'</div>':'')+
    (!plan?'<p class="workspace-notice">Choose features in an update. '+
      '<button type="button" class="bt" onclick="openNewLiveUpdate()">Create new update</button></p>':'')+
    (quote.error || state.ui?.updateError?'<p class="bad" role="alert">'+esc(state.ui?.updateError||quote.error)+'</p>':'')+
    (plan?.updateKind==='hotfix'?'':featureResearchDrawer(state))+
    '<div class="live-feature-areas" role="group" aria-label="Feature category">'+groups.map(row=>row.button).join('')+
    '</div>'+groups.map(row=>row.panel).join('')+'</section>';
}
export { featureCards, chooseFeatureArea, toggleLiveFeature };
