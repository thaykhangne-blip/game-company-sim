import { developmentCost } from './development-costs.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from './roster-catalog.js';
import { createRosterJob } from './roster-production.js';

// One commission can approve the full character OR weapon pipeline. Quotes
// never touch state/cash; real production still runs each stage and its QA.
function quoteRosterCommissionPlan(item, choices, state = null) {
  const kind = item?.t?.[1] === 'w' ? 'weapon' : 'character';
  if (!item || !['4c', '5c', '4w', '5w'].includes(item.t) ||
      !Number.isFinite(item.need) || item.need <= 0 ||
      !Array.isArray(choices) || choices.length !== ROSTER_PIPELINES[kind].length) return null;
  const job = createRosterJob(item);
  let extraCost = 0;
  const summary = [];
  for (const [index, stage] of job.stages.entries()) {
    const catalog = ROSTER_PIPELINES[kind][index];
    const selection = choices[index];
    const option = catalog.options.find(entry => entry.id === selection?.optionId);
    const priority = ROSTER_PRIORITIES.find(entry => entry.id === selection?.priorityId);
    if (!option || !priority) return null;
    const price = developmentCost(state, option.cost + priority.cost);
    const scope = stage.baseNeed * option.work * priority.work;
    const need = option.work === 1 && priority.work === 1 ? stage.baseNeed :
      Math.max(.01, Math.round(scope * 10000) / 10000);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(need) || need <= 0) return null;
    extraCost += price;
    stage.need = need;
    stage.cost = price;
    stage.approved = true;
    stage.design = { optionId: option.id, priorityId: priority.id };
    stage.choice = option.label + ' · ' + priority.label;
    if (kind === 'character' && index === 0 && item.role) stage.characterRole = item.role;
    summary.push({ stageId: catalog.id, optionId: option.id, priorityId: priority.id,
      name: catalog.name, price, work: need });
  }
  const changedWork = summary.some((entry, index) => entry.work !== job.stages[index].baseNeed);
  job.need = changedWork ?
    Math.round(job.stages.reduce((sum, stage) => sum + stage.need, 0) * 1e8) / 1e8 : item.need;
  if (!Number.isFinite(extraCost) || extraCost < 0 || !Number.isFinite(job.need) || job.need <= 0)
    return null;
  return { job, extraCost, work: job.need, summary };
}

function defaultRosterCommissionPlan(kind = 'character') {
  return (ROSTER_PIPELINES[kind] || []).map(stage => ({
    optionId: stage.options[0].id, priorityId: 'balanced'
  }));
}

// Preserve the public helpers used by earlier versions/tests.
function quoteCharacterCommissionPlan(item, choices) {
  return item?.t?.endsWith('c') ? quoteRosterCommissionPlan(item, choices) : null;
}
function defaultCharacterCommissionPlan() {
  return defaultRosterCommissionPlan('character');
}
function quoteWeaponCommissionPlan(item, choices) {
  return item?.t?.endsWith('w') ? quoteRosterCommissionPlan(item, choices) : null;
}

export { quoteRosterCommissionPlan, defaultRosterCommissionPlan,
  quoteCharacterCommissionPlan, defaultCharacterCommissionPlan, quoteWeaponCommissionPlan };
