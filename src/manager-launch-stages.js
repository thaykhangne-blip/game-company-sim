// Launch jobs already exist and their scope is locked. Only fill their open
// design slots, using the same quotes and approval path as "Configure all".
import { GACHA_SETUP_COST } from './development-costs.js';
import { projectCash } from './company-resources.js';
import { strategyDesignChoices, quoteDesignPlan, approveDesignPlan } from './design-plan.js';

function remainingDesignBudget(state, approval) {
  const investment=approval?.approvedReport?.financial?.plannedInvestment;
  // A historic save without a priced brief permits only no-cost approaches.
  if (approval?.status!=='approved' || !Number.isFinite(investment) || investment<0) return 0;
  let remaining=approval.directives.budget-investment;
  for (const [key,choice] of Object.entries(state.designChoices || {})) {
    if (!/^(a:|gacha:|qa:)/.test(key)) continue;
    // Revised designs do not always retain their original purchase price.
    if (choice?.revisions || !Number.isFinite(choice?.cost) || choice.cost<0) return 0;
    remaining-=choice.cost;
  }
  // Optional design upgrades must leave enough cash for mandatory gacha setup.
  const available=projectCash(state)-(state.gacha ? 0 : GACHA_SETUP_COST);
  return Math.max(0,Math.min(remaining,available));
}

export function configureLaunchDesigns(state,approval,keys) {
  const quality=approval?.directives?.quality;
  const preferred=quality==='polish' ? 'quality' : quality==='speed' ? 'fast' : 'balanced';
  const strategies=preferred==='balanced' ? [preferred] : [preferred,'balanced'];
  let remaining=remainingDesignBudget(state,approval), count=0, cost=0;
  for (const key of keys) {
    for (const strategy of strategies) {
      const choices=strategyDesignChoices(state,key,strategy);
      if (!choices.length) break;
      const plan=quoteDesignPlan(state,key,choices);
      if (!plan || plan.cost>remaining) continue;
      const result=approveDesignPlan(state,key,choices);
      if (!result.ok) break;
      count+=result.quote.count;
      cost+=result.quote.cost;
      remaining-=result.quote.cost;
      break;
    }
  }
  return {count,cost};
}
