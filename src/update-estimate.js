// Before approval, price the targets at standard production scope. This is
// deliberately separate from the exact quote for the work managers can start.
import { ASP, ASPECT_STAGES, UPDATE_TYPES } from './config.js';
import { developmentCost } from './development-costs.js';
import { researchProductionQuote } from './research-progression.js';
import { LIVE_COSMETIC_PRESETS, LIVE_EVENT_PRESETS } from './live-content-catalog.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { createRosterJob } from './roster-production.js';
import { assessUpdateDeadline } from './update-timing.js';
import { activeEndgame, defaultMode, modeWork, ENDGAME_COST } from './live-endgame.js';

export function estimateUpdate(state,plan,directives) {
  const {targets:t,rosterExtras:extras={},goals={}}=directives;
  const jobs=[];
  let cost=0;
  const add=(type,base)=>{
    const quote=researchProductionQuote(state,type,developmentCost(state,base.cost),base.need);
    cost+=quote.cost;
    jobs.push({need:quote.need,stages:base.stages.map(([,role,weight])=>({role,need:quote.need*weight/100}))});
  };
  for(let i=0;i<t.features;i++)add('feature',UPDATE_TYPES.feature);
  for(let i=0;i<t.patches;i++)add('patch',UPDATE_TYPES.patch);
  for(const [type,count] of [['5c',t.characters],['5w',t.weapons],['4c',extras.characters4],['4w',extras.weapons4]]){
    for(let i=0;i<count;i++){
      const quote=quoteRosterScope(state,type);
      cost+=quote.cost;
      jobs.push(createRosterJob({t:type,need:quote.need}));
    }
  }
  for(let i=0;i<t.events;i++){
    const presets=LIVE_EVENT_PRESETS.filter(row=>row.category===(i?'general':'flagship'));
    add('event',presets[(i||plan.id)%presets.length]);
  }
  const areas=ASP.map(([id])=>id).sort((a,b)=>(state.q?.[a]||0)-(state.q?.[b]||0));
  for(let i=0;i<t.improvements;i++){
    const id=areas[i%areas.length],quality=state.q?.[id]||0;
    add('improvement',{cost:12000*(1+Math.floor(quality)),need:20+Math.round(quality)*10,stages:ASPECT_STAGES[id]});
  }
  if(plan.versionBump==='major'||goals.cosmetics===1)
    add('cosmetic',LIVE_COSMETIC_PRESETS.find(row=>row.id==='profile-card'));
  if(goals.endgame===1){
    cost+=ENDGAME_COST;
    jobs.push({need:modeWork(activeEndgame(state)?.modes||[defaultMode('gauntlet')]),roles:['des','eng']});
  }
  const timing=assessUpdateDeadline(state,'major',plan,{jobs,features:t.features});
  return {...timing,cost,count:jobs.length,work:Math.round(jobs.reduce((sum,job)=>sum+job.need,0))};
}
