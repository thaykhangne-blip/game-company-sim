import { RESEARCH, researchStatus, unlockResearch } from './research.js';
import { postProduction } from './production-phase.js';
import { tierName } from './technology-research.js';

const studies=RESEARCH.filter(topic=>topic.track);
const areas={graphics:'tech',sound:'audio',languages:'comm','game-systems':'gameplay'};
export const studyName=topic=>topic.groupName+' · '+tierName(topic)+' · '+topic.name;

// Prefer finishing partial sets, then address weak areas. Quotes use the
// same project RP reservation and price escalation as manual purchases.
export function recommendStudy(state){
  if(state.ph!==3 || postProduction(state) || state.over)return null;
  const progress=new Map();
  for(const topic of studies)if(state.research?.unlocked?.[topic.id])
    progress.set(topic.tierId,(progress.get(topic.tierId)||0)+1);
  let best=null,high=-Infinity;
  for(const topic of studies){
    const status=researchStatus(state,topic.id);
    if(!status.available)continue;
    const area=areas[topic.track]||topic.branch.slice(5);
    const score=100*(progress.get(topic.tierId)||0)+10*(5-(state.q?.[area]??5))-status.cost;
    if(score>high){
      high=score;
      best={action:'learn-feature',payload:{topic:topic.id,rp:status.cost}};
    }
  }
  return best;
}

export function learnManagerFeature(state,{topic,rp}){
  const status=researchStatus(state,topic);
  if(postProduction(state) || !status.topic?.track || status.cost!==rp || state.over)
    return {ok:false,error:'Research availability or price changed. Review the next proposal.'};
  return unlockResearch(state,topic);
}
