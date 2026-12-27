import { catalogFinder } from './catalog-finder.js';
import { selectionReview } from './feature-review-ui.js';
import { researchGoal } from './research-guide.js';
import { postProduction } from './production-phase.js';
import { featureOrders, orderCards, shippedCard } from './feature-orders-ui.js';
import { technologyGroups } from './game-technology.js';
import { aspectPanels } from './aspect-feature-ui.js';
import { projectCash } from './company-resources.js';
import { featurePanelSummary, areaButton, catalogArea, chooseFeatureArea } from './feature-area-ui.js';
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

function featureState(item,{state,plan,orders,history,picks}) {
  if(orders.has(item.id))return 'orders';
  if(picks.has(item.id))return 'selected';
  if(!item.recurring && history.shipped.has(item.id))return 'shipped';
  if(plan?.updateKind==='hotfix' && item.updateType!=='patch')return 'locked';
  if(item.buildsOn && !history.shipped.has(item.buildsOn))return 'locked';
  return canDevelopFeature(state,item.id)?'available':'locked';
}

function featureCard(context,feature) {
  const category=featureState(feature,context);
  const {state,plan,history,picks,editing,configured}=context;
  feature=configured.get(feature.id)||feature;
  const {id,recurring,buildsOn}=feature, type=feature.updateType||'feature';
  const isFeature=type==='feature', chosen=picks.has(id);
  const commissioned=category==='orders';
  if(commissioned && !recurring)return orderCards(context,feature);
  if(category==='shipped')return shippedCard(history,feature);
  const quote=liveFeatureQuote(state,feature);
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
    closed || excluded?'':
    step && !chosen?step.button+(step.steps>1?
      '<button type="button" class="catalog-link" onclick="trackResearch(\''+researchId+'\')">Track path</button>':''):
    pick?'<button type="button" class="bt feature-pick" data-pick-feature="'+id+
      '" aria-pressed="'+chosen+'" aria-label="'+esc(feature.name)+(chosen?' · Added to update':' · Add to update')+'"'+
      (chosen?' disabled':' onclick="toggleLiveFeature('+plan.id+',\''+id+'\')"'+(canStart?'':' disabled'))+'>'+
      (chosen?'✓ Added to update':'+ Add to update')+'</button>':
    '<button type="button" class="bt on" onclick="commissionUpdate(\''+type+'\''+
      (isFeature?',\''+id+'\'':'')+')"'+(canStart?'':' disabled')+'>'+
      (repeated?'Develop another':'Develop')+'</button>';
  if(commissioned)return orderCards(context,feature,
    !closed && (!repeated || !isFeature)?action:'',$f(quote.cost)+' · '+points(quote.need)+' WP');
  const reason=note||(!['Selected','Available'].includes(status)?status:'');
  return '<article data-live-feature="'+id+'"'+(recurring?' data-recurring-feature="'+type+'"':'')+
    ' data-feature-state="'+category+'" class="feature-choice"><strong>'+esc(feature.name)+'</strong>'+
    '<small>'+esc(feature.description)+'</small>'+
    (parent && !needsParent?'<small class="feature-source">Builds on '+esc(parent.name)+'</small>':'')+
    (recurring?'<small class="feature-recurring-note">↻ Recurring every version · +'+
      RELEASE_REWARDS[type]+' RP per release</small>':'')+
    '<span class="choice-price">'+$f(quote.cost)+' · '+points(quote.need)+' WP</span>'+
    (reason?'<small>'+esc(reason)+'</small>':'')+(hint?'<small>'+esc(hint)+'</small>':'')+
    (action?'<div class="choice-actions">'+action+'</div>':'')+'</article>';
}

const families=[
  ['core','Core features','catalog'],
  ['upgrades','Feature upgrades','update'],
  ['recurring','Recurring content','planner']
];
function family(feature){
  return feature.recurring?'recurring':feature.buildsOn || feature.research || featureTopic(feature.id)?'upgrades':'core';
}

function collection(context,area,items,[key,title,icon]){
  const list=items.filter(item=>family(item)===key);
  if(!list.length)return '';
  const {plan,orders,picks,history}=context;
  const selected=list.filter(item=>picks.has(item.id));
  const jobs=list.reduce((sum,item)=>sum+(orders.get(item.id)?.length||0),0);
  const shipped=list.filter(item=>!item.recurring && history.shipped.has(item.id)).length;
  const badge=[selected.length && selected.length+' selected',jobs && jobs+' commissioned',
    shipped && shipped+' in game'].filter(Boolean).join(' · ') || list.length+' options';
  const preview=(selected.length?selected:list).slice(0,3).map(item=>item.name).join(' · ');
  return '<details class="c tech-panel" data-feature-collection="'+key+'" data-detail-key="collection:'+
    (plan?.id||0)+':'+area+':'+key+'"'+(jobs || plan?.updateKind==='hotfix' && key==='recurring'?' open':'')+'>'+
    featurePanelSummary(icon,title,badge,preview,!plan || plan.status==='draft')+
    '<div class="feature-choices">'+list.map(item=>featureCard(context,item)).join('')+'</div></details>';
}

function groupView(context,group,active) {
  const {state,history,picks,orders,legacy}=context;
  const all=LIVE_FEATURES.filter(item=>item.group===group.id);
  const shipped=item=>!item.recurring && history.shipped.has(item.id);
  // Each choice lives in exactly one panel. Technology and aspect groups
  // already handle their own picks, commissions and shipped features.
  const older=legacy.filter(item=>item.group===group.id);
  const items=all.filter(item=>context.plan?.updateKind==='hotfix'?
    item.updateType==='patch'||orders.has(item.id):
    !item.aspectTrack && !technologyGroups.some(g=>g.id===item.id)).concat(older);
  const upgrades=items.filter(item=>history.shipped.has(item.buildsOn) && !orders.has(item.id) && !shipped(item));
  const selected=all.filter(item=>picks.has(item.id)).length;
  const owned=all.filter(shipped).length;
  const activeCount=all.concat(older).reduce((total,item)=>total+(orders.get(item.id)?.length||0),0);
  const priority=item=>orders.has(item.id)?300:shipped(item)?-100:
    item.updateType && item.updateType!=='feature'?200:
    item.buildsOn && !history.shipped.has(item.buildsOn)?-10:featurePriority(state,item,history);
  items.sort((a,b)=>priority(b)-priority(a));
  const label=selected?selected+' selected':activeCount?activeCount+' commissioned':
    upgrades.length?upgrades.length+' upgrade'+(upgrades.length===1?'':'s'):(all.length-owned)+' options';
  const button=areaButton(group.id,group.name,group.icon,active,owned+' in game · '+label);
  const panel='<section class="feature-group" data-feature-group="'+group.id+'" id="catalog-'+group.id+
    '" aria-label="'+esc(group.name)+'"'+(active?'':' hidden')+'>'+
    aspectPanels(state,group.id,context)+
    families.map(item=>collection(context,group.id,items,item)).join('')+'</section>';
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
    ...featureOrders(state),steps:new Map(),
    configured:new Map(quote.selected.map(item=>[item.id,item]))};
  context.panels=technologyPanels(state,plan,{history,full,renderBase:item=>featureCard(context,item)});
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
