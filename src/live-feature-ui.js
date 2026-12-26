import { catalogFinder } from './catalog-finder.js';
import { selectionReview } from './feature-review-ui.js';
import { researchGoal } from './research-guide.js';
import { postProduction } from './production-phase.js';
import { featureOrders, orderRows, shippedRow } from './feature-orders-ui.js';
import { aspectSelections } from './aspect-features.js';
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
  liveFeatureById, liveFeatureLimit, liveFeatureQuote, packagedFeatures, toggleFeaturePick } from './live-feature-plan.js';

const points=value=>Number(value.toFixed(2));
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

const types={any:'All types',standard:'Standard',recurring:'Recurring',upgrades:'Upgrades',advanced:'Advanced'};
const statuses={all:'All',available:'Available',selected:'Selected',orders:'Commissioned',locked:'Locked',shipped:'In game'};
function featureKind(item) {
  return item.recurring?'recurring':item.research || featureTopic(item.id)?'advanced':
    item.buildsOn?'upgrades':'standard';
}

// Status and type can be combined. Older saves kept either in featureFilters.
export function chooseFeatureFilter(area,key) {
  const state=runtime.S, isType=Object.hasOwn(types,key);
  if(state?.ph!==3 || !LIVE_FEATURE_GROUPS.some(group=>group.id===area) ||
      (!isType && !Object.hasOwn(statuses,key)))return false;
  const ui=state.ui;
  ui.featureFilters??={};
  ui.featureStatuses??={};
  if(isType){
    ui.featureFilters[area]=key;
  } else {
    if(!Object.hasOwn(types,ui.featureFilters[area]))delete ui.featureFilters[area];
    ui.featureStatuses[area]=key;
  }
  R();
  const target=isType?'[data-feature-kind]':'[data-feature-filter="'+key+'"]';
  $('[data-feature-group="'+area+'"] '+target)?.focus?.({preventScroll:true});
  return true;
}

function featureState(item,{state,plan,orders,history,picks}) {
  if(orders.has(item.id))return 'orders';
  if(picks.has(item.id))return 'selected';
  if(!item.recurring && history.shipped.has(item.id))return 'shipped';
  if(plan?.updateKind==='hotfix' && item.updateType!=='patch')return 'locked';
  if(item.buildsOn && !history.shipped.has(item.buildsOn))return 'locked';
  return canDevelopFeature(state,item.id)?'available':'locked';
}

function featureFilters(area,items,context) {
  const {state,orders}=context;
  const previous=state.ui?.featureFilters?.[area];
  const kind=Object.hasOwn(types,previous)?previous:'any';
  const selected=state.ui?.featureStatuses?.[area]||previous;
  const counts={all:0};
  const visible=items.filter(item=>kind==='any'||featureKind(item)===kind);
  const states=new Map();
  for(const item of visible){
    const key=featureState(item,context), count=orders.get(item.id)?.length||1;
    states.set(item.id,key);
    counts[key]=(counts[key]||0)+count;
    counts.all+=count;
  }
  const status=Object.hasOwn(counts,selected) && counts[selected]?selected:'all';
  const tabs=Object.entries(statuses).filter(([key])=>counts[key]).map(([key,label])=>
    '<button type="button" class="bt" data-feature-filter="'+key+'" aria-pressed="'+(status===key)+
    '" onclick="chooseFeatureFilter(\''+area+'\',\''+key+'\')">'+label+' <span>'+counts[key]+'</span></button>').join('');
  const options=Object.entries(types).filter(([key])=>key==='any'||key===kind||items.some(item=>featureKind(item)===key))
    .map(([key,label])=>'<option value="'+key+'"'+(kind===key?' selected':'')+'>'+label+'</option>').join('');
  const controls='<div class="feature-toolbar"><div class="feature-filters" role="group" aria-label="Feature status">'+tabs+
    '</div><select data-feature-kind aria-label="Feature type" onchange="chooseFeatureFilter(\''+area+'\',this.value)">'+
    options+'</select></div>';
  const rank={selected:0,orders:1,available:2,locked:3,shipped:4};
  const rows=visible.filter(item=>status==='all'||states.get(item.id)===status)
    .sort((a,b)=>rank[states.get(a.id)]-rank[states.get(b.id)]);
  return {controls,rows,states};
}

function featureRow(context,feature,category) {
  const {state,plan,history,picks,editing,configured}=context;
  feature=configured.get(feature.id)||feature;
  const {id,recurring,buildsOn}=feature, type=feature.updateType||'feature';
  const isFeature=type==='feature', chosen=picks.has(id);
  const commissioned=category==='orders';
  if(commissioned && !recurring)return orderRows(context,feature);
  if(category==='shipped')return shippedRow(history,feature);
  const prior=feature.aspectTrack && chosen?
    aspectSelections(plan.featurePicks.slice(0,plan.featurePicks.indexOf(id)),feature.group).length:0;
  const quote=liveFeatureQuote(state,feature,prior);
  const repeated=recurring && recurringCommissionsInPlan(state,type,plan,isFeature?id:null).length;
  const parent=liveFeatureById(buildsOn), needsParent=parent && !history.shipped.has(buildsOn);
  const closed=plan && plan.status!=='draft';
  const excluded=plan?.updateKind==='hotfix' && type!=='patch';
  const pick=editing && isFeature;
  const full=pick && context.full && !chosen;
  const researchId=feature.research || (isFeature && state.research?.unlocked?.['feature-lab']
    ? featureTopic(id)?.id : requiredResearch(type));
  const needsStudy=category==='locked' && !excluded && !needsParent && !closed && researchId;
  if(needsStudy && !context.steps.has(researchId))
    context.steps.set(researchId,researchStep(state,researchId));
  const step=needsStudy && context.steps.get(researchId);
  const blocker=step || !isFeature?'':featureBlocker(state,plan,feature,history);
  const canStart=plan && !closed && !excluded && !full && !blocker && (!isFeature || !repeated) &&
    (pick || canCommissionForRelease(state,type) && projectCash(state)>=quote.cost);
  const status=chosen?'Selected':excluded?'Feature updates only':needsParent?'Prerequisite':
    step?'Research required':closed?'Production closed':full?'All slots filled':blocker?'Locked':
    !pick && plan && !canCommissionForRelease(state,type)?'Approve CEO Brief':
    !pick && projectCash(state)<quote.cost?'Insufficient funds':'Available';
  const note=needsParent?'Release '+parent.name+' first':step?step.label:!closed && !excluded?blocker:'';
  const hint=step?.shortfall?'Need '+step.shortfall+' more RP':
    step?.steps>1?step.steps+' research steps left · '+step.total+' RP total':'';
  const action=needsParent && !closed && !excluded?
    '<button type="button" class="catalog-link" onclick="showFeature(\''+parent.id+'\')">View prerequisite</button>':
    closed || excluded?'<span class="mu">—</span>':
    step && !chosen?step.button+(step.steps>1?
      '<button type="button" class="catalog-link" onclick="trackResearch(\''+researchId+'\')">Track path</button>':''):
    pick?'<button type="button" class="bt feature-pick" '+(feature.aspectTrack?'data-remove-aspect':'data-pick-feature')+'="'+id+
      '" aria-pressed="'+chosen+'" aria-label="'+(chosen?'Remove ':'Select ')+esc(feature.name)+
      '" onclick="toggleLiveFeature('+plan.id+',\''+id+'\')"'+(!canStart&&!chosen?' disabled':'')+'>'+
      (chosen?'Remove':'+ Select')+'</button>':
    '<button type="button" class="bt on" onclick="commissionUpdate(\''+type+'\''+
      (isFeature?',\''+id+'\'':'')+')"'+(canStart?'':' disabled')+'>'+
      (repeated?'Develop another':'Develop')+'</button>';
  if(commissioned)return orderRows(context,feature,
    !closed && (!repeated || !isFeature)?action:'',$f(quote.cost)+' · '+points(quote.need)+' WP');
  return '<tr data-live-feature="'+id+'"'+(recurring?' data-recurring-feature="'+type+'"':'')+
    ' data-feature-state="'+category+'"'+(chosen?' class="is-picked"':'')+'><td><strong>'+esc(feature.name)+'</strong>'+
    '<small>'+esc(feature.description)+'</small>'+
    (parent && !needsParent?'<small class="feature-source">Builds on '+esc(parent.name)+'</small>':'')+
    (recurring?'<small class="feature-recurring-note">↻ Recurring every version · +'+
      RELEASE_REWARDS[type]+' RP per release</small>':'')+'</td>'+
    '<td><span class="research-status">'+esc(status)+'</span>'+
    (note?'<small>'+esc(note)+'</small>':'')+(hint?'<small>'+esc(hint)+'</small>':'')+'</td>'+
    '<td class="feature-table-cost"><strong>'+$f(quote.cost)+'</strong><small>'+points(quote.need)+
    ' WP</small></td><td>'+action+'</td></tr>';
}

function groupView(context,group,active) {
  const {state,history,picks,orders,legacy}=context;
  const all=LIVE_FEATURES.filter(item=>item.group===group.id);
  const shipped=item=>!item.recurring && history.shipped.has(item.id);
  // Unbuilt aspect options have their own grouped chooser above the table.
  const items=all.filter(item=>!item.aspectTrack || picks.has(item.id) || orders.has(item.id) || shipped(item))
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
  const {controls,rows,states}=featureFilters(group.id,items,context);
  const panel='<section class="feature-group" data-feature-group="'+group.id+'" id="catalog-'+group.id+
    '" aria-label="'+esc(group.name)+'"'+(active?'':' hidden')+'>'+
    aspectPanels(state,group.id,context)+
    controls+'<div class="feature-table-scroll"><table class="feature-table" aria-label="'+esc(group.name)+' features">'+
    '<thead><tr><th scope="col">Feature</th><th scope="col">Status</th><th scope="col">Production</th>'+
    '<th scope="col">Action</th></tr></thead><tbody>'+(rows.length?rows.map(item=>featureRow(context,item,states.get(item.id))).join(''):
      '<tr><td colspan="4">No features match. Choose All types to see this area.</td></tr>')+
    '</tbody></table></div></section>';
  return {button,panel};
}

function featureCards() {
  const state=runtime.S, plan=pendingReleasePlan(state), history=featureHistory(state);
  const editing=canPickFeatures(plan), quote=featureSelectionQuote(state,plan);
  const picks=new Set(plan?.featurePicks||[]);
  const area=plan?.updateKind==='hotfix'?'tech':
    catalogArea(state);
  const packaged=packagedFeatures(state,plan).length;
  const full=editing && picks.size+packaged>=liveFeatureLimit;
  const context={state,plan,history,picks,editing,full,remaining:quote.limit-quote.cost,
    ...featureOrders(state),steps:new Map(),panels:technologyPanels(state,plan,{history,full}),
    configured:new Map(quote.selected.map(item=>[item.id,item]))};
  const groups=LIVE_FEATURE_GROUPS.map(group=>groupView(context,group,group.id===area));
  return '<section class="live-feature-catalog" data-live-project-type="feature">'+
    '<div class="workspace-header"><h3>Feature catalog</h3><div class="workspace-actions">'+
    '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">Release Planner</button>'+
    (editing?'<button type="button" class="bt on" onclick="selectLiveTab(\'brief\')">Review CEO Brief</button>':'')+
    '</div></div>'+
    (editing?'<div class="launch-quote" role="status" aria-live="polite">'+
      '<span>New selections<b>'+picks.size+'</b></span><span>Cost on approval<b'+(quote.cost>quote.limit?' class="bad"':'')+'>'+
      $f(quote.cost)+'</b></span><span>Workload<b>'+points(quote.work)+' WP</b></span>'+
      '<span>Already packaged<b>'+packaged+'</b></span></div>':'')+
    (editing?selectionReview(state,plan,quote,quote.limit):'')+
    (!plan?'<p class="workspace-notice">Choose features in an update. '+
      '<button type="button" class="bt" onclick="openNewLiveUpdate()">Create new update</button></p>':'')+
    (quote.error || state.ui?.updateError?'<p class="bad" role="alert">'+esc(state.ui?.updateError||quote.error)+'</p>':'')+
    (plan?.updateKind==='hotfix'?'':catalogFinder('live')+
      (postProduction(state)?'':researchGoal(state))+featureResearchDrawer(state))+
    '<div class="live-feature-areas" role="group" aria-label="Feature category">'+groups.map(row=>row.button).join('')+
    '</div>'+groups.map(row=>row.panel).join('')+'</section>';
}
export { featureCards, chooseFeatureArea, toggleLiveFeature };
