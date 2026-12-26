import { projectCash } from './company-resources.js';
// Approve a complete development pipeline in one transaction. Stages still
// execute sequentially; this only saves the design decisions ahead of time.
import { developmentCost } from './development-costs.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { stageCatalog, stageDesignKey, quoteDesign } from './design.js';
import { stageEditStatus, recordStageRevision } from './stage-edit.js';
import { recordFinance } from './finance-model.js';

const EPSILON = 1e-8;
const round = (value, digits = 8) => Number(value.toFixed(digits));
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const STRATEGIES = ['balanced', 'quality', 'collector', 'fast'];

function allowsDesignPlan(state, key) {
  return state?.ph === (key.startsWith('a:') || key === 'gacha' ? 1 :
    key === 'qa' ? 2 : key.startsWith('i:') || key.startsWith('u:') ? 3 : -1);
}

function pendingDesignStages(state, key) {
  const job = state?.jobs?.[key];
  if (!allowsDesignPlan(state, key) || !Array.isArray(job?.stages) ||
      !Number.isFinite(job?.prog) || !Number.isFinite(job?.need) ||
      job.prog >= job.need - EPSILON || job.autoConfigured) return [];
  const pending = [];
  for (const [index, stage] of job.stages.entries()) {
    const status = stageEditStatus(job, index);
    const catalog = stageCatalog(key, job, index);
    // Future stages can be planned but not *reconfigured* before they begin.
    // Work already completed is never opened again.
    if (!stage.approved && !status.complete && catalog &&
        (status.active || status.start > job.prog + EPSILON)) {
      pending.push({ index, stage, catalog, key: stageDesignKey(key, job, index) });
    }
  }
  return pending;
}

function strategyDesignChoices(state, key, strategy = 'balanced') {
  if (!STRATEGIES.includes(strategy)) return null;
  return pendingDesignStages(state, key).map(({ index, catalog }) => {
    const options = [...catalog.options];
    const option = strategy === 'quality'
      ? options.sort((a, b) => b.satisfaction - a.satisfaction || a.cost - b.cost)[0]
      : strategy === 'collector'
        ? options.sort((a, b) => b.sales - a.sales || a.cost - b.cost)[0]
        : strategy === 'fast'
          ? options.sort((a, b) => a.work - b.work || a.cost - b.cost)[0]
          : options.sort((a, b) => a.cost - b.cost || a.work - b.work)[0];
    return { index, optionId: option.id,
      priorityId: strategy === 'quality' ? 'player-care' :
        strategy === 'collector' ? 'collector-focus' :
          strategy === 'fast' ? 'fast-delivery' : 'balanced' };
  });
}

// A quote does not mutate the state, charge money, or bypass completed-stage
// locks. All required selections must validate before any approval is possible.
function quoteDesignPlan(state, key, choices) {
  const job = state?.jobs?.[key], pending = pendingDesignStages(state, key);
  if (!job || !pending.length || !Array.isArray(choices) ||
      choices.length !== pending.length) return null;
  const byIndex = new Map();
  for (const choice of choices) {
    if (!Number.isInteger(choice?.index) || byIndex.has(choice.index)) return null;
    byIndex.set(choice.index, choice);
  }
  const steps = [];
  let cost = 0, workDelta = 0, satisfaction = 0, sales = 0;
  for (const entry of pending) {
    const choice = byIndex.get(entry.index);
    const option = entry.catalog.options.find(item => item.id === choice?.optionId);
    const priority = DESIGN_PRIORITIES.find(item => item.id === choice?.priorityId);
    if (!option || !priority) return null;
    const status = stageEditStatus(job, entry.index);
    const baseNeed = entry.stage.baseNeed ?? entry.stage.need;
    if (!Number.isFinite(baseNeed) || baseNeed <= 0 || status.complete) return null;
    let quote;
    if (status.active) {
      // Keep the same pricing and workload formula as the existing stage editor.
      quote = quoteDesign(state, key, entry.index, option.id, priority.id);
    } else {
      // Future, untouched stages are preapproved without advancing production,
      // adding rework, or pretending they are the current editable stage.
      if (status.started || status.start <= job.prog + EPSILON) return null;
      const need = round(Math.max(0.1, round(baseNeed * option.work * priority.work, 2)));
      quote = {
        catalogKey: entry.key, optionId: option.id, priorityId: priority.id,
        choice: option.label, priority: priority.label, description: option.description,
        cost: developmentCost(state, option.cost + priority.cost),
        baseNeed, revision: false, changed: true, started: false,
        need, previousNeed: entry.stage.need, workDelta: round(need - entry.stage.need),
        reworkWork: 0, reworkWeeks: 0, satisfaction: round(option.satisfaction + priority.satisfaction, 2),
        sales: round(option.sales + priority.sales, 2)
      };
    }
    if (!quote || !Number.isFinite(quote.need) || !Number.isFinite(quote.cost) ||
        quote.cost < 0 || quote.revision) return null;
    steps.push({ index: entry.index, name: entry.stage.name, quote });
    cost += quote.cost;
    workDelta += quote.need - entry.stage.need;
    satisfaction += quote.satisfaction;
    sales += quote.sales;
  }
  return { key, steps, count: steps.length, cost: round(cost, 2),
    work: round(job.need + workDelta), satisfaction: round(satisfaction, 2),
    sales: round(sales, 2) };
}

function approveDesignPlan(state, key, choices) {
  const plan = quoteDesignPlan(state, key, choices);
  if (!plan) return { ok: false, error: 'The plan is missing stages or contains an invalid choice. Completed stages remain locked.' };
  if (!Number.isFinite(state.cash) || projectCash(state) < plan.cost)
    return { ok: false, error: 'Not enough funds to approve the full plan. Choose a cheaper approach.' };
  return commitDesignPlan(state,key,plan);
}
function commitDesignPlan(state,key,plan) {
  const job = state.jobs[key];
  // One all-or-nothing charge, and no stage can be charged again by this flow.
  state.cash -= plan.cost;
  if (plan.cost > 0) recordFinance(state, -plan.cost, 'expense', 'Game development', 'Approved full development design plan');
  if (!isRecord(state.designChoices)) state.designChoices = {};
  for (const { index, quote } of plan.steps) {
    const stage = job.stages[index];
    recordStageRevision(stage, quote, state.d);
    stage.baseNeed = quote.baseNeed;
    stage.need = quote.need;
    stage.approved = true;
    stage.choice = quote.choice + ' · ' + quote.priority;
    stage.design = { catalogKey: quote.catalogKey, optionId: quote.optionId, priorityId: quote.priorityId };
    stage.cost = quote.cost;
    state.designChoices[key + ':' + index] = { stage: stage.name, ...quote,
      revisions: stage.revisions || 0, reworkWork: stage.reworkWork || 0,
      revisionHistory: (stage.revisionHistory || []).map(item => ({ ...item,
        previousDesign: item.previousDesign ? { ...item.previousDesign } : null })) };
  }
  job.need = round(plan.work);
  return { ok: true, quote: plan };
}

// A founder can set one direction for the remaining launch work. The
// choices, annual prices and per-stage locks are those of the single editor.
export function launchDesignKeys(state) {
  if(state.ph!==1 || !state.g || state.over)return [];
  return Object.keys(state.jobs).filter(key=>(key.startsWith('a:') || key==='gacha' && state.gacha)
    && pendingDesignStages(state,key).length);
}
export function updateDesignKeys(state,plan) {
  if(state.ph!==3 || !state.g || state.over || !plan || !state.releasePlans?.includes(plan) ||
    plan.status!=='draft' || plan.executive && !['approved','legacy'].includes(plan.executive.status))return [];
  const keys=new Set(plan.contentKeys);
  return Object.keys(state.jobs).filter(key=>
    (key.startsWith('u:') && keys.has(key) || key.startsWith('i:') && keys.has(state.jobs[key]?.releaseKey)) &&
    pendingDesignStages(state,key).length);
}
export function quoteLaunchDesigns(state,strategy) {
  return quoteProjectDesigns(state,strategy,null);
}
export function quoteProjectDesigns(state,strategy,update) {
  if(!STRATEGIES.includes(strategy))return null;
  const keys=update?updateDesignKeys(state,update):launchDesignKeys(state);
  if(!keys.length)return null;
  const plans=keys.map(key=>quoteDesignPlan(state,key,strategyDesignChoices(state,key,strategy)));
  if(plans.some(plan=>!plan))return null;
  const sum=field=>plans.reduce((n,plan)=>n+plan[field],0);
  return {strategy,plans,cost:sum('cost'),count:sum('count'),
    ...(update?{planId:update.id,revision:update.executive?.revision}: {})};
}
export function approveLaunchDesigns(state,preview) {
  return approveProjectDesigns(state,preview,null);
}
export function approveProjectDesigns(state,preview,update) {
  // Requote all rows and check the combined spend before the first write.
  const fresh=quoteProjectDesigns(state,preview?.strategy,update);
  if(!fresh || JSON.stringify(fresh)!==JSON.stringify(preview))
    return {ok:false,error:'Production changed. Reopen the stage plan to review the new quote.'};
  if(!Number.isFinite(projectCash(state)) || projectCash(state)<fresh.cost)
    return {ok:false,error:'Insufficient project funds. Choose a cheaper strategy or plan each area separately.'};
  for(const plan of fresh.plans)commitDesignPlan(state,plan.key,plan);
  return {ok:true,quote:fresh};
}

export { pendingDesignStages, strategyDesignChoices, quoteDesignPlan, approveDesignPlan };
