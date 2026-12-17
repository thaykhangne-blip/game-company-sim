import { featureTopic, tierName } from './technology-research.js';
import { technologyPanel } from './game-technology-ui.js';
import { LIVE_FEATURES, LIVE_FEATURE_GROUPS, UPDATE_TYPES } from './config.js';
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud } from './ui.js';
import { RELEASE_REWARDS } from './releases.js';
import { canCommissionForRelease, pendingReleasePlan } from './release-planning.js';
import { canDevelopFeature, requiredResearch, RESEARCH } from './research.js';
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

function chooseFeatureArea(area) {
  if(!LIVE_FEATURE_GROUPS.some(group=>group.id===area))return false;
  runtime.S.ui.featureArea=area;
  for(const button of document.querySelectorAll('[data-live-area]'))
    button.setAttribute('aria-pressed',String(button.dataset.liveArea===area));
  for(const panel of document.querySelectorAll('[data-feature-group]'))
    panel.hidden=panel.dataset.featureGroup!==area;
  return true;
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
  const topic=isFeature && state.research?.unlocked?.['feature-lab'] ? feature.research : requiredResearch(type);
  const tech=featureTopic(id);
  const blocker=researchLocked && !topic && tech ? tierName(tech)+' · '+tech.cost+' RP' :
    researchLocked ? 'Research: '+RESEARCH.find(item=>item.id===topic)?.name :
    isFeature ? featureBlocker(state,plan,feature,history) : '';
  const status=chosen?'Selected':included?'In package':existing?
    (existing.ready?'Ready for release':'In development'):
    repeated?repeated+' commissioned':!plan?'Create an update first':locked?'Production closed':
    plan.updateKind==='hotfix' && type!=='patch'?'Feature update only':blocker||
    (!pick && !canCommissionForRelease(state,type)?'Approve CEO Brief':
      !pick && state.cash<quote.cost?'Insufficient funds':
      upgrade?'Upgrade':feature.launchId?'Basic feature':'Available');
  const enabled=!!plan && !locked && !existing && (!isFeature || !repeated) && !blocker &&
    (pick || canCommissionForRelease(state,type) && state.cash>=quote.cost);
  const next=(successors.get(id)||[]).filter(item=>!history.shipped.has(item.id));
  const action=existing ?
    '<button type="button" class="bt" onclick="openLiveProject(\'update\','+existing.id+')">View</button>' :
    pick && researchLocked && !chosen && plan && !locked ?
      '<button type="button" class="bt" onclick="selectTab(\'research\')">Research</button>' :
    pick ? '<button type="button" class="bt feature-pick" data-pick-feature="'+id+
      '" aria-pressed="'+chosen+'" aria-label="'+esc(feature.name)+'" onclick="toggleLiveFeature('+plan.id+',\''+id+'\')"'+
      (!enabled&&!chosen?' disabled':'')+'>'+(chosen?'✓ Selected':'+ Select')+'</button>' :
    '<button type="button" class="bt on" onclick="commissionUpdate(\''+type+'\''+
      (isFeature?',\''+id+'\'':'')+')"'+(enabled?'':' disabled')+'>'+
      (repeated?(isFeature?'Commissioned':'Develop another'):'Develop')+'</button>'+
      (researchLocked?'<button type="button" class="bt feature-research-button" onclick="selectTab(\'research\')">Research</button>':'');
  return '<tr data-live-feature="'+id+'"'+(recurring?' data-recurring-feature="'+type+'"':'')+
    (chosen?' class="is-picked"':'')+'><td><strong>'+esc(feature.name)+'</strong><small>'+
    esc(feature.description)+'</small>'+
    (upgrade?'<small class="feature-source">Builds on '+esc(parent.name)+'</small>':'')+
    (next.length && !blocker?'<small>Leads to '+next.map(item=>esc(item.name)).join(' · ')+'</small>':'')+
    (recurring?'<small class="feature-recurring-note">↻ Recurring every version · +'+
      RELEASE_REWARDS[type]+' RP per release</small>':'')+'</td>'+
    '<td class="feature-table-cost">'+(existing?'Commissioned':$f(quote.cost)+
      '<small>'+points(quote.need)+' WP · '+(feature.stages||UPDATE_TYPES[type].stages).length+
      ' stages</small>')+'</td><td><span class="research-status">'+esc(status)+
    '</span></td><td>'+action+'</td></tr>';
}

function groupView(context,group,active) {
  const {state,history,picks}=context;
  const items=LIVE_FEATURES.filter(item=>item.group===group.id);
  const shipped=items.filter(item=>!item.recurring && history.shipped.has(item.id));
  const available=items.filter(item=>item.recurring || !history.shipped.has(item.id));
  const upgrades=available.filter(item=>history.shipped.has(item.buildsOn) && !history.active.has(item.id));
  const selected=available.filter(item=>picks.has(item.id)).length;
  const priority=item=>item.updateType && item.updateType!=='feature'?200:
    item.buildsOn && !history.shipped.has(item.buildsOn)?-10:featurePriority(state,item,history);
  available.sort((a,b)=>priority(b)-priority(a));
  const label=selected?selected+' selected':upgrades.length?upgrades.length+' upgrade'+(upgrades.length===1?'':'s'):
    available.length+' options';
  const button='<button type="button" class="bt live-area" data-live-area="'+group.id+
    '" aria-pressed="'+active+'" aria-controls="catalog-'+group.id+'" onclick="chooseFeatureArea(\''+group.id+'\')">'+
    '<strong><span aria-hidden="true">'+group.icon+'</span> '+esc(group.name)+'</strong>'+
    '<small>'+shipped.length+' in game · '+label+'</small></button>';
  const existing=shipped.map(item=>'<span>✓ '+esc(item.name)+
    (history.launch.has(item.id)?' <small>Launch</small>':'')+'</span>').join('');
  const panel='<section class="feature-group" data-feature-group="'+group.id+'" id="catalog-'+group.id+
    '" aria-label="'+esc(group.name)+'"'+(active?'':' hidden')+'>'+
    (existing?'<div class="live-shipped"><b>In game</b>'+existing+'</div>':'')+
    (available.length?'<div class="feature-table-scroll"><table class="feature-table">'+
    '<thead><tr><th scope="col">Feature</th><th scope="col">Production</th><th scope="col">Status</th>'+
    '<th scope="col">Action</th></tr></thead><tbody>'+available.map(item=>featureRow(context,item)).join('')+
    '</tbody></table></div>':'<p class="ok">All features in this category have shipped.</p>')+'</section>';
  return {button,panel};
}

function featureCards(active=[]) {
  const state=runtime.S, plan=pendingReleasePlan(state), history=featureHistory(state);
  const editing=canPickFeatures(plan), quote=featureSelectionQuote(state,plan);
  const picks=new Set(plan?.featurePicks||[]);
  const area=plan?.updateKind==='hotfix'?'tech':
    LIVE_FEATURE_GROUPS.find(group=>group.id===state.ui?.featureArea)?.id || 'gameplay';
  const context={state,plan,history,picks,editing,configured:new Map(quote.selected.map(item=>[item.id,item]))};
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
    (!plan?'<p class="workspace-notice">Create an update in the CEO Office to choose features. '+
      '<button type="button" class="bt" onclick="selectLiveTab(\'overview\')">CEO Office</button></p>':'')+
    (quote.error || state.ui?.updateError?'<p class="bad" role="alert">'+esc(state.ui?.updateError||quote.error)+'</p>':'')+
    technologyPanel(state,plan,{history})+
    '<div class="live-feature-areas" role="group" aria-label="Feature category">'+groups.map(row=>row.button).join('')+
    '</div>'+groups.map(row=>row.panel).join('')+'</section>';
}
export { featureCards, chooseFeatureArea, toggleLiveFeature };
