import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from './roster-catalog.js';
import { createRosterJob } from './roster-production.js';

// The eight design decisions are made once, when a character is commissioned.
// This builds a fresh, fully-approved pipeline without touching studio cash,
// saved jobs or the active production stage. QA remains a separate gate.
function quoteCharacterCommissionPlan(item, choices) {
  if (!item || !['4c', '5c'].includes(item.t) ||
      !Number.isFinite(item.need) || item.need <= 0 ||
      !Array.isArray(choices) || choices.length !== ROSTER_PIPELINES.character.length) return null;
  const job = createRosterJob(item);
  let extraCost = 0;
  const summary = [];
  for (const [index, stage] of job.stages.entries()) {
    const catalog = ROSTER_PIPELINES.character[index];
    const selection = choices[index];
    const option = catalog.options.find(entry => entry.id === selection?.optionId);
    const priority = ROSTER_PRIORITIES.find(entry => entry.id === selection?.priorityId);
    if (!option || !priority) return null;
    const price = option.cost + priority.cost;
    const scope = stage.baseNeed * option.work * priority.work;
    // The unchanged baseline retains the original workload exactly.
    const need = option.work === 1 && priority.work === 1 ? stage.baseNeed :
      Math.max(.01, Math.round(scope * 10000) / 10000);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(need) || need <= 0) return null;
    extraCost += price;
    stage.need = need;
    stage.cost = price;
    stage.approved = true;
    stage.design = { optionId: option.id, priorityId: priority.id };
    stage.choice = option.label + ' · ' + priority.label;
    if (index === 0 && item.role) stage.characterRole = item.role;
    summary.push({ stageId: catalog.id, optionId: option.id, priorityId: priority.id,
      name: catalog.name, price, work: need });
  }
  const changedWork = summary.some((stage, index) =>
    stage.work !== job.stages[index].baseNeed);
  job.need = changedWork ?
    Math.round(job.stages.reduce((sum, stage) => sum + stage.need, 0) * 1e8) / 1e8 :
    item.need;
  if (!Number.isFinite(extraCost) || extraCost < 0 || !Number.isFinite(job.need) || job.need <= 0)
    return null;
  return { job, extraCost, work: job.need, summary };
}

function defaultCharacterCommissionPlan() {
  return ROSTER_PIPELINES.character.map(stage => ({
    optionId: stage.options[0].id, priorityId: 'balanced'
  }));
}

export { quoteCharacterCommissionPlan, defaultCharacterCommissionPlan };
