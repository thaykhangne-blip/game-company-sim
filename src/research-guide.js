import { RESEARCH, researchByKey, researchStatus } from './research.js';
import { RESEARCH_COST_STEP } from './research-pricing.js';
import { researchUnlockBudget } from './research-progression.js';
import { pendingReleasePlan } from './release-planning.js';
import { tierName } from './technology-research.js';
import { uiIcon } from './ui-icons.js';
import { esc, $f } from './utils.js';
import { optionById, baseTier, tier, shippedTechnology, technologyChange } from './game-technology.js';
import { canPickFeatures, featureHistory, featureSelectionQuote, packagedFeatures, liveFeatureLimit } from './live-feature-plan.js';

const rp=amount=>amount.toLocaleString('en-US')+' RP';
export function productionKey(topic){
  if(topic.options?.length)return 'option:'+topic.options[0];
  return topic.features?.[0]||topic.featureId;
}

export function productionLink(state,topic,label='View in Features'){
  const key=productionKey(topic);
  if(key && pendingReleasePlan(state)?.updateKind==='hotfix')
    return label===topic.name?esc(label):'<small>Next feature update</small>';
  return key?'<button type="button" class="catalog-link" onclick="showFeature(\''+key+'\')">'+
    esc(label)+' <span aria-hidden="true">→</span></button>':'';
}

// Preview the same draft that Production will validate. Never let a second
// click on a learned item toggle it back out of the update.
export function studyChoice(state,topic){
  const plan=pendingReleasePlan(state);
  const option=optionById(topic.options?.[0]);
  const id=option?.group||productionKey(topic);
  if(!id)return {};
  const history=featureHistory(state);
  const previous=option?shippedTechnology(state):[];
  const shipped=option?previous.includes(option.id) || baseTier[option.section] &&
    tier(previous,option.section).cost>=option.cost:history.shipped.has(id);
  if(shipped)return {status:'In game'};
  const job=history.active.get(id);
  if(job && (!option || job.technology?.includes(option.id)))
    return {status:job.ready || job.releasePending?'Ready for release':'In production'};
  const picks=plan?.featurePicks||[];
  if(option?plan?.technologyPicks?.includes(option.id):picks.includes(id))return {status:'Added to update'};
  if(!canPickFeatures(plan) || job || !state.research?.unlocked?.['feature-lab'])return {};
  const featurePicks=picks.includes(id)?picks:[...picks,id];
  if(featurePicks.length+packagedFeatures(state,plan).length>liveFeatureLimit)return {};
  const technologyPicks=option?technologyChange(plan.technologyPicks||[],previous,option.id):plan.technologyPicks;
  if(option && !technologyPicks)return {};
  const next=featureSelectionQuote(state,{...plan,featurePicks,technologyPicks});
  if(next.error)return {};
  const before=featureSelectionQuote(state,plan);
  return {plan,id,option,cost:next.cost-before.cost,work:Number((next.work-before.work).toFixed(2))};
}

export function learnedAction(state,topic){
  const {status,plan,cost,work}=studyChoice(state,topic);
  if(status)return '<button type="button" class="catalog-link study-added" disabled>'+status+'</button>';
  if(!plan)return productionLink(state,topic);
  const delta=(cost<0?'Save ':'')+$f(Math.abs(cost))+' · '+Math.abs(work)+' WP';
  return '<button type="button" class="catalog-link" data-add-study="'+topic.id+
    '" onclick="addLearnedFeature('+plan.id+',\''+topic.id+'\')">+ Add to update<small>'+
    delta+'</small></button>';
}

// Quote a path again at every render. Another purchase or a manager may have
// changed the next step, the balance and every later price since it was pinned.
export function goalQuote(state,id){
  const topic=researchByKey(id);
  if(!topic || state.ph!==3)return null;
  const budget=researchUnlockBudget(state,id,RESEARCH);
  if(!budget.ok)return null;
  const next=budget.path.length?researchStatus(state,budget.path[0]):null;
  if(next && topic.maxLevel){
    // The normal card quotes one polish level. A pinned goal covers all
    // remaining levels, with one explicit purchase for each.
    const premium=next.cost-topic.levelCosts[next.level];
    const pathCosts=topic.levelCosts.slice(next.level).map((base,i)=>({
      id,level:next.nextLevel+i,cost:base+premium+i*RESEARCH_COST_STEP
    }));
    const totalCost=pathCosts.reduce((sum,step)=>sum+step.cost,0);
    return {topic,budget:{pathCosts,totalCost},next};
  }
  return {topic,budget,next};
}

export function researchGoal(state){
  const goal=goalQuote(state,state.ui?.researchGoal);
  if(!goal)return '';
  const {topic,budget,next}=goal;
  const path=budget.pathCosts;
  const context=topic.track?topic.groupName+' · '+tierName(topic):'Studio research';
  const action=next?'<button type="button" class="bt on" data-goal-next="'+next.id+
    '" onclick="learnGoalStep(\''+topic.id+'\',\''+next.id+'\','+next.cost+')"'+
    (next.available?'':' disabled')+'>Learn '+(topic.maxLevel?'level '+next.nextLevel:esc(next.topic.name))+
    ' · '+rp(next.cost)+'</button>':
    productionLink(state,topic);
  const list=path.length>1?'<details class="goal-steps" data-detail-key="goal:'+topic.id+'">'+
    '<summary>'+path.length+' steps left · '+rp(budget.totalCost)+' total</summary><ol>'+
    path.map(({id,cost,level})=>'<li>'+(level?'Level '+level:esc(researchByKey(id).name))+' · '+rp(cost)+'</li>').join('')+
    '</ol></details>':'';
  const help=!next?(productionKey(topic) && !state.research?.unlocked?.['feature-lab']?
    'Learned · Production requires Feature laboratory':'Learned'):!next.available?'Need '+rp(next.cost-next.points)+' for the next step':
    path.length===1?'Last step':'';
  return '<div class="catalog-guide is-tracked" data-research-goal="'+topic.id+'"><div>'+
    '<small>Tracking · '+esc(context)+'</small><strong>'+esc(topic.name)+'</strong>'+list+
    (help?'<small>'+help+'</small>':'')+'</div><div class="guide-actions">'+action+
    '<button type="button" class="catalog-link" onclick="trackResearch(\'\')">'+
    (next?'Stop tracking':'Done')+'</button></div></div>';
}

// Offer one option within the area being browsed. Favor a finishable set,
// then partial progress, then cheaper studies. Never buy on navigation.
export function nextStudy(state,groups,area){
  const candidates=[];
  for(const group of groups){
    if(group.area!==area)continue;
    const tier=group.tiers.find(t=>!t.complete);
    if(!tier)continue;
    const study=tier.studies.find(t=>!state.research?.unlocked?.[t.id]);
    if(!study)continue;
    const status=researchStatus(state,study.id);
    if(status.missing.length)continue;
    const left=tier.total-tier.count;
    const reason=group.title+' · '+tierName(tier)+' · '+
      (left===1?'Finishes this tier':tier.count+'/'+tier.total+' learned');
    candidates.push({status,reason,left,count:tier.count-tier.starters.length});
  }
  return candidates.sort((a,b)=>Number(b.status.available)-Number(a.status.available) ||
    Number(!!b.count)-Number(!!a.count)||a.left-b.left||a.status.cost-b.status.cost)[0];
}

export function researchSuggestion(state,groups,area,studio){
  const goal=researchGoal(state);
  if(goal)return goal;
  let suggestion;
  if(studio){
    const choices=RESEARCH.filter(t=>!t.track).map(t=>researchStatus(state,t.id))
      .filter(s=>!s.unlocked && !s.missing.length).sort((a,b)=>a.cost-b.cost);
    if(choices.length)suggestion={status:choices[0],reason:'Lowest cost · Studio research'};
  }else if(!state.research?.unlocked?.['feature-lab']){
    const {next,budget}=goalQuote(state,'feature-lab');
    return '<div class="catalog-guide"><div><small>Unlock production · '+rp(budget.totalCost)+' remaining</small>'+
      '<strong>'+uiIcon('lock')+'Feature laboratory</strong></div><div class="guide-actions">'+
      (next.available?'':'<small>Need '+rp(next.cost-next.points)+' more for this step</small>')+
      '<button type="button" class="bt" onclick="researchTopic(\''+next.id+'\')"'+(next.available?'':' disabled')+'>'+
      'Learn '+esc(next.topic.name)+' · '+rp(next.cost)+'</button>'+
      '<button type="button" class="catalog-link" onclick="trackResearch(\'feature-lab\')">Track</button></div></div>';
  }else suggestion=nextStudy(state,groups,area);
  if(!suggestion)return '';
  const {status,reason}=suggestion;
  const {id,topic,cost,available,points}=status;
  return '<div class="catalog-guide" data-suggested-study="'+id+'"><div>'+
    '<small>'+esc(reason)+'</small><strong>'+uiIcon('research')+esc(topic.name)+
    ' · '+rp(cost)+'</strong></div><div class="guide-actions">'+
    (available?'':'<small>Need '+rp(cost-points)+' more</small>')+
    '<button type="button" class="bt" onclick="openReleaseResearch(\''+id+'\')">Review</button>'+
    '<button type="button" class="catalog-link" onclick="trackResearch(\''+id+'\')">Track</button></div></div>';
}
