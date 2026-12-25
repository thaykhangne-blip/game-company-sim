import { LIVE_EVENT_PRESETS } from './live-content-catalog.js';
import { eventCategory, isLaunchEvent } from './live-event-calendar.js';
import { remainingLaunchBudget } from './manager-launch-stages.js';
import { developmentCost } from './development-costs.js';
import { researchProductionQuote } from './research-progression.js';
import { managerForRing } from './manager-release-commission.js';
import { commitUpdateJob } from './update-job.js';
import { roleCapacity } from './studio-staff.js';
import { guidedStudio } from './tutorial-model.js';

// The approved target includes manually commissioned and completed events.
// Only production may buy the missing work. Dates remain a post-production task.
export function launchEventOrder(state,reserve=0) {
  const approval=state.executivePlanning?.launch;
  const target=approval?.directives?.targets?.events;
  if (!Number.isSafeInteger(target) || target<=0 || !state.g || state.over || guidedStudio(state) || approval.status==='legacy' ||
      !(state.ph===0 || state.ph===1 && approval.status==='approved')) return null;
  const existing=(state.updates||[]).filter(isLaunchEvent);
  const missing=target-existing.length;
  if (missing<=0) return null;
  const manager=managerForRing(state,'events');
  if (!manager) return {target,missing,manager:null};
  const remaining=Math.max(0,remainingLaunchBudget(state,approval)-reserve);
  const used=new Set(existing.map(row=>row.presetId));
  const options=LIVE_EVENT_PRESETS.filter(preset=>
    !preset.stages.some(([,role])=>role==='cm' && !roleCapacity(state,'cm'))
  ).map(preset=>({preset,quote:researchProductionQuote(state,'event',developmentCost(state,preset.cost),preset.need)}));
  const general=options.filter(row=>row.preset.category==='general')
    .sort((a,b)=>Number(used.has(a.preset.id))-Number(used.has(b.preset.id)));
  const flagship=options.find(row=>row.preset.category==='flagship');
  const lines=existing.some(row=>eventCategory(row)==='flagship') ? [] : [flagship];
  for (let i=0;lines.length<missing;i++) lines.push(general[i%general.length]);
  const total=()=>lines.reduce((sum,row)=>sum+row.quote.cost,0);
  // A launch does not require a flagship. Use lower-cost formats when needed.
  if (total()>remaining) {
    general.sort((a,b)=>a.quote.cost-b.quote.cost);
    for (let i=0;i<missing;i++) lines[i]=general[i%general.length];
  }
  return {target,missing,manager,remaining,cost:total(),lines};
}

export function commissionLaunchEvents(state,reserve) {
  if (state.ph!==1) return null;
  const order=launchEventOrder(state,reserve);
  if (!order?.manager || order.cost>order.remaining) return null;
  for (const {preset,quote} of order.lines) commitUpdateJob(state,'event',quote,{preset});
  return order;
}
