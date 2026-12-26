import { aspectFeature } from './aspect-features.js';
import { launchQuote, selectedLaunchFeatures, setLaunchSelection } from './launch-features.js';
import { launchRosterOrder } from './manager-launch-roster.js';
import { featurePlanner, strategyFit } from './manager-feature-fit.js';

const priorities={
  'action-rpg':['bosses','aspect-gameplay-action-combat','battle-effects','battle-music','tutorial','ultimates'],
  'turn-based-rpg':['loadouts','aspect-gameplay-turn-based','tutorial','portraits','bond-stories','ultimates'],
  'adventure-rpg':['journal','aspect-story-main-quest','prologue','offline','friends','bond-stories']
};

// Fill gaps around the CEO's choices. Reserve the real launch roster and
// gacha setup costs, and quote every tier at the current development price.
export function launchFeatureProposal(state) {
  const auth=state.executivePlanning?.launch;
  if(state.ph!==0 || !state.g || !auth || !['draft','revision'].includes(auth.status))return null;
  const planner=featurePlanner(state);
  if(!planner)return null;
  const {skill}=planner, {strategy,quality}=auth.directives;
  const current=launchQuote(state), picks=[...selectedLaunchFeatures(state)];
  const order=launchRosterOrder(state,auth);
  const limit=order.remaining-order.cost;
  const goal=({speed:6,balanced:8,polish:10}[quality]??8)+Math.round(2*skill);
  const fit=priorities[state.g.mechanics]||[];
  const additions=[];
  let quote=current;
  while(picks.length<goal){
    const options=quote.areas.flatMap(area=>{
      const candidates=area.options.filter(item=>!item.selected);
      // Build on an existing area with a feature that fits the RPG style.
      for(const id of fit){
        const extra=aspectFeature(id);
        if(extra?.group===area.key && !extra.researchTier && area.selected.length && !picks.includes(id))
          candidates.push({id,label:extra.name});
      }
      return candidates.map(item=>{
        const rank=fit.indexOf(item.id);
        const score=(area.selected.length===0?100:0)-area.selected.length*12+
          (item.id==='tutorial'?6:0)+skill*((rank<0?0:40-rank*4)+(strategyFit(strategy,area.key)?24:0));
        return {...item,score};
      });
    }).sort((a,b)=>b.score-a.score);
    const next=options.find(item=>{
      const trial=launchQuote({...state,launchFeatures:[...picks,item.id]});
      if(trial.cost-current.cost>limit)return false;
      quote=trial;
      return true;
    });
    if(!next)break;
    additions.push(next.label);
    picks.push(next.id);
  }
  return additions.length?{picks,additions,cost:quote.cost,work:quote.work,manager:planner.name}:null;
}

export function applyLaunchFeatureProposal(state) {
  const suggestion=launchFeatureProposal(state);
  return !!suggestion && setLaunchSelection(state,suggestion.picks);
}
