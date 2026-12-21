// Keep CEO-approved, manager-led release marketing moving between campaigns.
// Uses the canonical marketing quote/commission flow: no free hype, bypassed
// cooldowns, fake campaigns, or spending beyond the CEO-approved scope.
import { financePeriod, MONTH_DAYS } from './finance-model.js';
import { projectCash } from './company-resources.js';
import { managerForRing } from './manager-release-commission.js';
import { MARKETING_ACTIVITIES, quoteMarketingActivity,
  startMarketingActivity } from './marketing-activities.js';

const LIVE_STATUS = new Set(['draft','qa','ready']);
const DEFAULT_ORDER = ['gameplay-teaser','dev-diary','fan-art-contest',
  'press-preview','creator-preview','cinematic-trailer','paid-ads',
  'version-livestream','convention-demo'];

function campaignOrder(strategy) {
  if(strategy==='audience')
    return ['fan-art-contest','creator-preview','press-preview','dev-diary',
      ...DEFAULT_ORDER];
  if(strategy==='roster')
    return ['creator-preview','fan-art-contest','gameplay-teaser',...DEFAULT_ORDER];
  return DEFAULT_ORDER;
}

// Only discretionary renewals use this guard. The first campaign of an
// approved plan and manual CEO purchases keep their existing quote rules.
// Both titles see the same rolling ledger, including today's spending.
function renewalAllowance(state) {
  const recent=financePeriod(state,state.d-MONTH_DAYS+1,state.d);
  const costs=recent.categories;
  const running=['Payroll','Servers','Staff benefits','Live service operations','Platform fees']
    .reduce((sum,key)=>sum-(costs[key]||0),0);
  if(!running)return projectCash(state);
  // Keep two months of observed running costs. During a loss cap repeat
  // advertising at 20% of the month's actual game sales.
  const available=Math.max(0,projectCash(state)-2*running);
  if(recent.profit>=0)return available;
  const sales=(costs['Base game sales']||0)+(costs['Gacha purchases']||0);
  return Math.max(0,Math.min(available,sales*.2+(costs['Live marketing']||0)));
}

function continueManagerMarketing(state) {
  if(state?.ph!==3 || state.over || !Number.isSafeInteger(state.d))
    return {ok:true,started:false};
  // Match startMarketingActivity's own release association: never fund an
  // unrelated update if multiple old plan records survive a migration.
  const plan=(state.releasePlans||[]).find(row=>LIVE_STATUS.has(row?.status));
  if(!plan || plan.updateKind==='hotfix' || plan.executive?.status!=='approved')
    return {ok:true,started:false};
  if(plan.executive.directives?.goals?.marketing===0)
    return {ok:true,started:false,reason:'Marketing excluded by CEO'};
  const manager=managerForRing(state,'marketing');
  if(!manager)return {ok:true,started:false};
  const history=state.marketingActivities?.history||[];
  const scoped=history.filter(entry=>entry.planId===plan.id && entry.phase===3);
  if(scoped.some(entry=>entry.endDay>state.d))
    return {ok:true,started:false,reason:'Campaign still running'};
  const approved=plan.executive.directives?.budget||0;
  const spent=plan.delegatedScope?.spent||0;
  const budgetLeft=Math.max(0,approved-spent);
  if(budgetLeft===0)return {ok:true,started:false,reason:'CEO budget exhausted'};

  const allowance=Math.min(budgetLeft,renewalAllowance(state));
  if(!allowance)return {ok:true,started:false,reason:'Protecting studio operating cash'};

  // Alternate creative channels rather than repeating one cheap campaign.
  // The canonical quote also enforces global slot and 21-day cooldown rules.
  const preferred=[...new Set(campaignOrder(plan.executive.directives.strategy))]
    .filter(id=>MARKETING_ACTIVITIES.some(activity=>
      activity.id===id && activity.phases.includes(3)));
  const lastUsed=new Map();
  for(const entry of scoped)if(!lastUsed.has(entry.type))
    lastUsed.set(entry.type,entry.day);
  const ordered=preferred.map((id,priority)=>({id,priority}))
    .sort((a,b)=>(lastUsed.get(a.id)??-1)-(lastUsed.get(b.id)??-1) ||
      a.priority-b.priority);
  const next=ordered.map(({id})=>({id,quote:quoteMarketingActivity(state,id)}))
    .find(candidate=>candidate.quote.ok &&
      candidate.quote.cost<=allowance && candidate.quote.gain>0);
  if(!next)return {ok:true,started:false,reason:'Campaign unavailable, on cooldown, or over budget'};

  const result=startMarketingActivity(state,next.id);
  if(!result.ok)return {ok:false,started:false,error:result.error};
  plan.delegatedScope ||= {};
  plan.delegatedScope.spent=spent+next.quote.cost;
  plan.delegatedScope.optional ||= {};
  plan.delegatedScope.optional.marketing='planned';
  return {ok:true,started:true,planId:plan.id,managerId:manager.managerId,
    activity:result.activity,entry:result.entry,cost:next.quote.cost};
}

export { continueManagerMarketing };
