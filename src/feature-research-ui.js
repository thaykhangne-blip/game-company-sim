import { projectResearch } from './company-resources.js';
import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { R } from './ui.js';
import { featureGroup, featureResearchProgress } from './research-groups-ui.js';
import { RESEARCH, researchByKey, researchStatus } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget } from './research-progression.js';
import { RESEARCH_COST_STEP } from './research-pricing.js';
import { researchCard } from './training-ui.js';
import { postProduction } from './production-phase.js';

// Quote one explicit purchase, even when a feature needs a chain of unlocks.
// researchTopic rechecks the shared balance, reservations and price on click.
export function researchStep(state,id) {
  if(!id || state.ph!==3 || postProduction(state))return null;
  const budget=researchUnlockBudget(state,id,RESEARCH);
  if(!budget.ok || !budget.path.length)return null;
  const step=researchStatus(state,budget.path[0]);
  const label=step.topic.name+' · '+step.cost+' RP';
  const shortfall=Math.max(0,step.cost-step.points);
  const title=shortfall?'Need '+shortfall+' more RP':'Research '+label;
  const button='<button type="button" class="bt feature-research-button" data-research-step="'+step.id+
    '" onclick="researchTopic(\''+step.id+'\')" aria-label="Research '+esc(label)+'" title="'+esc(title)+'"'+
    (step.available?'':' disabled')+'>Learn · '+step.cost+' RP</button>';
  return {label,button,shortfall,steps:budget.path.length,total:budget.totalCost};
}

export function selectFeatureResearch(branch) {
  const state=runtime.S;
  if(state?.ph!==3 || postProduction(state) || !RESEARCH_BRANCHES.some(item=>item.id===branch))return false;
  state.ui.featureResearchBranch=branch;
  R();
  const drawer=$('.feature-research-drawer');
  if(drawer){
    drawer.open=true;
    drawer.querySelector('select')?.focus({preventScroll:true});
    drawer.scrollIntoView({block:'start'});
  }
  return true;
}

export function featureResearchDrawer(state) {
  if(state.ph!==3 || postProduction(state))return '';
  const branch=RESEARCH_BRANCHES.find(item=>item.id===state.ui?.featureResearchBranch) ||
    RESEARCH_BRANCHES.find(item=>item.id==='feature-design');
  const options=RESEARCH_BRANCHES.map(item=>{
    const ready=item.topics.filter(id=>researchStatus(state,id).available).length;
    return '<option value="'+item.id+'"'+(item===branch?' selected':'')+'>'+esc(item.name)+' · '+ready+' ready</option>';
  }).join('');
  const groups=featureResearchProgress(state,branch.id);
  const cards=branch.topics.map(id=>{
    const topic=researchByKey(id);
    if(topic.track){
      const group=groups.find(item=>item.path===topic.track);
      return group.tiers[0].studies[0].id===id?featureGroup(state,group,groups.length===1):'';
    }
    const step=researchStep(state,id);
    const prerequisite=step?.steps>1?'<div class="feature-next-research"><small>Next · '+esc(step.label)+
      '</small>'+step.button+'<button type="button" class="catalog-link" onclick="trackResearch(\''+
      id+'\')">Track path · '+step.total+' RP</button></div>':'';
    return researchCard(state,topic,prerequisite);
  }).join('');
  return '<details class="feature-research-drawer" data-detail-key="features:research">'+
    '<summary><strong>Quick research</strong><span>'+projectResearch(state).toLocaleString('en-US')+
    ' RP available</span><i class="rnd-nav-chevron" aria-hidden="true"></i></summary>'+
    '<div class="feature-study-controls"><select aria-label="Research group" onchange="selectFeatureResearch(this.value)">'+
    options+'</select><small>Each purchase adds '+RESEARCH_COST_STEP+' RP to remaining costs.</small>'+
    '<button type="button" class="catalog-link" onclick="openFeatureLab()">Open R&amp;D Lab →</button></div>'+
    '<div class="research-compact-list">'+cards+'</div></details>'+
    (state.ui?.researchError?'<p class="bad" role="alert">'+esc(state.ui.researchError)+'</p>':
      state.ui?.researchMessage?'<p class="ok" role="status">'+esc(state.ui.researchMessage)+'</p>':'');
}
