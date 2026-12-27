import { runtime } from './state.js';
import { R } from './ui.js';
import { selectTab } from './navigation.js';
import { pendingReleasePlan } from './release-planning.js';
import { postProduction } from './production-phase.js';
import { catalogItem } from './catalog-finder.js';
import { researchDestination } from './research-groups-ui.js';
import { researchStatus } from './research.js';
import { planTechnology, toggleFeaturePick } from './live-feature-plan.js';
import { goalQuote, studyChoice } from './research-guide.js';
import { researchTopic } from './training-ui.js';

function reveal(target){
  if(!target)return false;
  const panels=[];
  for(let panel=target.closest?.('details');panel;panel=panel.parentElement?.closest('details')){
    panels.push(panel);
    panel.setAttribute('data-reveal','');
    panel.open=true;
  }
  // Rows and disabled (research-gated) options also need a visible target.
  if(target.matches?.(':disabled')){
    // Keep the actual option highlighted even where only its prerequisite
    // can be acted on. A disabled native control cannot receive focus.
    target.classList.add('catalog-highlight');
    target.scrollIntoView({block:'center',behavior:'instant'});
    for(const panel of panels)panel.removeAttribute('data-reveal');
    return true;
  }
  if(target.tabIndex<0)target.tabIndex=-1;
  target.classList?.add('catalog-focus');
  target.focus?.({preventScroll:true});
  for(const panel of panels)panel.removeAttribute('data-reveal');
  target.scrollIntoView?.({block:'center',behavior:'instant'});
  return true;
}

// A search result is a navigation action only. In particular, never toggle
// an existing choice or commission a job while revealing a learned study.
export function showFeature(key){
  const state=runtime.S;
  if(!state?.ui || ![0,3].includes(state.ph) || runtime.modalOpen)return false;
  const live=state.ph===3;
  const row=catalogItem(live?'live':'launch',key);
  if(!row || live && pendingReleasePlan(state)?.updateKind==='hotfix')return false;
  const {area,option,track,study}=row;
  const ui=state.ui;
  ui.featureArea=area;
  if(live && (ui.tab!=='live'||ui.liveTab!=='features')){
    ui.liveTab='features';
    selectTab('live',{previewFeature:true});
  }else R();
  const selector=option?'[data-tech-option="'+option+'"]':
    track?'[data-aspect-option="'+key+'"]':live?'[data-live-feature="'+key+'"]':'[data-feature="'+key+'"]';
  const root=document.querySelector('#catalog-'+area);
  const target=root?.querySelector(selector);
  const learning=study && root?.querySelector('[data-study="'+study+'"]');
  const needsLab=option && target?.disabled && root?.querySelector('[data-tech-group] [data-research-step]');
  reveal(learning || needsLab || target || root);
  return true;
}

export function openFeatureLab(){
  const state=runtime.S;
  if(!canGuide(state))return false;
  state.ui.researchFocus='area-'+(state.ui.featureArea||'gameplay');
  state.ui.researchArea=state.ui.featureArea||'gameplay';
  selectTab('research');
  return true;
}

function canGuide(state){
  return state?.ph===3 && !runtime.modalOpen && state.ui &&
    (state.ui.tab==='department' && state.ui.departmentTab==='research' ||
      state.ui.tab==='live' && state.ui.liveTab==='features' && !postProduction(state) &&
      pendingReleasePlan(state)?.updateKind!=='hotfix');
}

export function trackResearch(id){
  const state=runtime.S;
  if(!canGuide(state))return false;
  const goal=goalQuote(state,id);
  if(id!=='' && !goal)return false;
  if(id){
    state.ui.researchGoal=id;
    if(state.ui.tab==='department'){
      const destination=researchDestination(goal.topic);
      state.ui.researchFocus=destination;
      if(destination.startsWith('area-'))state.ui.researchArea=destination.slice(5);
    }
  }else delete state.ui.researchGoal;
  state.ui.researchError=state.ui.researchMessage='';
  R();
  reveal(document.querySelector(id?'[data-research-goal]':'.catalog-finder input'));
  return true;
}

export function learnGoalStep(goal,id,cost){
  const state=runtime.S;
  if(!canGuide(state) || state.ui.researchGoal!==goal)return false;
  const next=goalQuote(state,goal)?.next;
  if(!next?.available || next.id!==id || next.cost!==cost){
    state.ui.researchError='Research changed. Check the next step and RP cost.';
    R();
    return false;
  }
  return researchTopic(id,{goal,after:()=>reveal(document.querySelector('[data-research-goal]'))});
}

export function addLearnedFeature(planId,study){
  const state=runtime.S;
  if(!canGuide(state))return false;
  const {topic,unlocked}=researchStatus(state,study);
  if(!unlocked)return false;
  const {plan,id,option}=studyChoice(state,topic);
  if(!plan || plan.id!==planId)return false;
  const result=option?planTechnology(state,plan,option.id):toggleFeaturePick(state,plan,id);
  state.ui.researchMessage=result.ok?topic.name+' added to the update.':'';
  state.ui.researchError=result.error||'';
  if(result.ok){
    delete state.ui.updateError;
    delete state.ui.executiveMessage;
    delete state.ui.executiveError;
    delete state.ui.technologyError;
  }
  R();
  return result.ok;
}
