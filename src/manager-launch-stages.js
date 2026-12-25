// Launch jobs already exist and their scope is locked. Only fill their open
// design slots, using the same quotes and approval path as "Configure all".
import { launchMarketingCost } from './launch-marketing.js';
import { launchQuote } from './launch-features.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { GACHA_SETUP_COST, developmentCost } from './development-costs.js';
import { projectCash } from './company-resources.js';
import { strategyDesignChoices, quoteDesignPlan, approveDesignPlan } from './design-plan.js';

export function remainingLaunchBudget(state, approval) {
  // Forecast at today's price until approval. Never reprice existing orders.
  const preview=state.ph===0;
  const investment=preview ? launchQuote(state).cost : approval?.approvedReport?.financial?.plannedInvestment;
  if ((!preview && approval?.status!=='approved') || !Number.isFinite(investment) || investment<0) return 0;
  const marketing=launchMarketingCost(approval.directives);
  let remaining=approval.directives.budget-investment-marketing-(approval.retiredRosterCost||0);
  for (const event of state.updates || []) {
    if (!event.launchEvent) continue;
    const cost=event.researchSnapshot?.cost;
    if (!Number.isFinite(cost) || cost<0) return 0;
    remaining-=cost;
  }
  for (const item of state.items || []) {
    const paid=item.productionCost ?? item.cost ?? 0;
    if (!Number.isFinite(paid) || paid<0) return 0;
    remaining-=paid;
  }
  for (const [key,choice] of Object.entries(state.designChoices || {})) {
    if (!/^(a:|gacha:|qa:)/.test(key)) continue;
    if (!Number.isFinite(choice?.cost) || choice.cost<0) return 0;
    remaining-=choice.cost;
    if (choice.revisions) {
      // The first purchase predates the revision ledger. Its original design
      // at today's prices is a conservative bound, never a new charge.
      const history=choice.revisionHistory;
      if (!Array.isArray(history) || history.length!==choice.revisions) return 0;
      const first=history[0]?.previousDesign;
      const option=STAGE_DESIGNS[first?.catalogKey]?.options?.find(row=>row.id===first.optionId);
      const priority=DESIGN_PRIORITIES.find(row=>row.id===first?.priorityId);
      if (!option || !priority) return 0;
      remaining-=developmentCost(state,option.cost+priority.cost);
      for (const revision of history.slice(0,-1)) {
        if (!Number.isFinite(revision?.cost) || revision.cost<0) return 0;
        remaining-=revision.cost;
      }
    }
  }
  // Optional design upgrades must leave enough cash for mandatory gacha setup.
  const reserved=Math.max(0,marketing-(state.marketingCampaign?.cost||0));
  const available=projectCash(state)-reserved-(preview ? investment : 0)-(state.gacha ? 0 : GACHA_SETUP_COST);
  return Math.max(0,Math.min(remaining,available));
}

export function configureLaunchDesigns(state,approval,keys,reserve=0) {
  const quality=approval?.directives?.quality;
  const preferred=quality==='polish' ? 'quality' : quality==='speed' ? 'fast' : 'balanced';
  const strategies=preferred==='balanced' ? [preferred] : [preferred,'balanced'];
  let remaining=Math.max(0,remainingLaunchBudget(state,approval)-reserve), count=0, cost=0;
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
