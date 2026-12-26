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

const filters={all:'All',standard:'Standard',recurring:'Recurring',upgrades:'Upgrades',advanced:'Advanced'};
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

function featureFilters(area,items,state) {
  const sections=Object.keys(filters).map(key=>({key,
    rows:key==='all'?items:items.filter(item=>featureKind(item)===key)
  })).filter(section=>section.rows.length);
  const active=sections.find(section=>section.key===state.ui?.featureFilters?.[area])||sections[0];
  const controls=sections.length<3?'':'<div class="feature-filters" role="group" aria-label="Feature type">'+
    sections.map(section=>'<button type="button" class="bt" data-feature-filter="'+section.key+
      '" aria-pressed="'+(active===section)+'" onclick="chooseFeatureFilter(\''+area+'\',\''+section.key+'\')">'+
      filters[section.key]+' <span>'+section.rows.length+'</span></button>').join('')+'</div>';
  return {controls,rows:active?.rows||[]};
}

function featureRow(context,feature) {
  const {state,plan,history,picks,editing,configured}=context;
  feature=configured.get(feature.id)||feature;
  const {id,recurring,buildsOn}=feature, type=feature.updateType||'feature';
  const isFeature=type==='feature', chosen=picks.has(id);
  const quote=liveFeatureQuote(state,feature);
  const existing=!recurring && history.active.get(id);
  const included=existing && plan?.contentKeys.includes('u:'+existing.id);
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
  const status=chosen?'Selected':included?'In package':existing?
    (existing.ready?'Ready for release':'In development'):
    repeated?repeated+' commissioned':locked?'Production closed':
    plan?.updateKind==='hotfix' && type!=='patch'?'Feature update only':
    step?step.label:!plan?'Create an update first':blocker||
    (!pick && !canCommissionForRelease(state,type)?'Approve CEO Brief':
      !pick && projectCash(state)<quote.cost?'Insufficient funds':
      upgrade?'Upgrade':feature.launchId?'Basic feature':'Available');
  const enabled=!!plan && !locked && !existing && (!isFeature || !repeated) && !blocker &&
    (pick || canCommissionForRelease(state,type) && projectCash(state)>=quote.cost);
  const next=(successors.get(id)||[]).filter(item=>!history.shipped.has(item.id));
  const action=existing ?
    '<button type="button" class="bt" onclick="openLiveProject(\'update\','+existing.id+')">View</button>' :
    locked ? '<span class="mu">—</span>' :
    pick && step && !chosen ? step.button :
    pick ? '<button type="button" class="bt feature-pick" data-pick-feature="'+id+
      '" aria-pressed="'+chosen+'" aria-label="'+esc(feature.name)+'" onclick="toggleLiveFeature('+plan.id+',\''+id+'\')"'+
      (!enabled&&!chosen?' disabled':'')+'>'+(chosen?'✓ Selected':'+ Select')+'</button>' :
    '<button type="button" class="bt on" onclick="commissionUpdate(\''+type+'\''+
      (isFeature?',\''+id+'\'':'')+')"'+(enabled?'':' disabled')+'>'+
      (repeated?(isFeature?'Commissioned':'Develop another'):'Develop')+'</button>'+
      (plan?.updateKind!=='hotfix' && step?step.button:'');
  return '<tr data-live-feature="'+id+'"'+(recurring?' data-recurring-feature="'+type+'"':'')+
    (chosen?' class="is-picked"':'')+'><td><strong>'+esc(feature.name)+'</strong><small>'+
    esc(feature.description)+'</small>'+
    (upgrade?'<small class="feature-source">Builds on '+esc(parent.name)+'</small>':'')+
    (next.length && !blocker?'<small>Leads to '+next.map(item=>esc(item.name)).join(' · ')+'</small>':'')+
    (recurring?'<small class="feature-recurring-note">↻ Recurring every version · +'+
      RELEASE_REWARDS[type]+' RP per release</small>':'')+'</td>'+
    '<td class="feature-table-cost">'+(existing?'Commissioned':$f(quote.cost)+
      '<small>'+points(quote.need)+' WP</small>')+'</td><td><span class="research-status">'+esc(status)+
    '</span>'+(step && status===step.label && step.steps>1?'<small>'+step.steps+' research steps left</small>':'')+
    (step && status===step.label && step.shortfall?'<small>Need '+step.shortfall+' more RP</small>':'')+
    '</td><td>'+action+'</td></tr>';
}

function groupView(context,group,active) {
  const {state,history,picks}=context;
  const all=LIVE_FEATURES.filter(item=>item.group===group.id);
  const items=all.filter(item=>!item.aspectTrack);
  const shipped=items.filter(item=>!item.recurring && history.shipped.has(item.id));
  const available=items.filter(item=>item.recurring || !history.shipped.has(item.id));
  const upgrades=available.filter(item=>history.shipped.has(item.buildsOn) && !history.active.has(item.id));
  const selected=all.filter(item=>picks.has(item.id)).length;
  const owned=all.filter(item=>!item.recurring && history.shipped.has(item.id)).length;
  const priority=item=>item.updateType && item.updateType!=='feature'?200:
    item.buildsOn && !history.shipped.has(item.buildsOn)?-10:featurePriority(state,item,history);
  available.sort((a,b)=>priority(b)-priority(a));
  const label=selected?selected+' selected':upgrades.length?upgrades.length+' upgrade'+(upgrades.length===1?'':'s'):
    (all.length-owned)+' options';
  const button=areaButton(group.id,group.name,group.icon,active,owned+' in game · '+label);
  const existing=shipped.map(item=>'<span>✓ '+esc(item.name)+
    (history.launch.has(item.id)?' <small>Launch</small>':'')+'</span>').join('');
  const {controls,rows}=featureFilters(group.id,available,state);
  const panel='<section class="feature-group" data-feature-group="'+group.id+'" id="catalog-'+group.id+
    '" aria-label="'+esc(group.name)+'"'+(active?'':' hidden')+'>'+
    (context.panels[group.id]||'')+aspectPanels(state,group.id,context)+
    (existing?'<div class="live-shipped"><b>In game</b>'+existing+'</div>':'')+
    (available.length?controls+'<div class="feature-table-scroll"><table class="feature-table">'+
    '<thead><tr><th scope="col">Feature</th><th scope="col">Production</th><th scope="col">Status</th>'+
    '<th scope="col">Action</th></tr></thead><tbody>'+rows.map(item=>featureRow(context,item)).join('')+
    '</tbody></table></div>':'<p class="ok">All standard features in this category have shipped.</p>')+'</section>';
  return {button,panel};
}

function featureCards(active=[]) {
  const state=runtime.S, plan=pendingReleasePlan(state), history=featureHistory(state);
  const editing=canPickFeatures(plan), quote=featureSelectionQuote(state,plan);
  const picks=new Set(plan?.featurePicks||[]);
  const area=plan?.updateKind==='hotfix'?'tech':
    catalogArea(state);
  const context={state,plan,history,picks,editing,steps:new Map(),panels:technologyPanels(state,plan,{history}),configured:new Map(quote.selected.map(item=>[item.id,item]))};
  const groups=LIVE_FEATURE_GROUPS.map(group=>groupView(context,group,group.id===area));
  const firstJob=active.find(item=>item.pending)||active[0];
  const selected=quote.selected.map(item=>'<button class="bt" type="button" aria-label="Remove '+esc(item.name)+
    '" onclick="toggleLiveFeature('+plan.id+',\''+item.id+'\')">'+esc(item.name)+' ×</button>').join('');
  return '<section class="live-feature-catalog" data-live-project-type="feature">'+
    '<div class="workspace-header"><h3>Feature catalog</h3><div class="workspace-actions">'+
    (firstJob?'<button type="button" class="bt" onclick="openLiveProject(\'update\','+firstJob.id+
      ')">Production · '+active.length+'</button>':'')+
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
