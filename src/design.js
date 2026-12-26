import { projectCash } from './company-resources.js';
import { developmentCost } from './development-costs.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { stageEditStatus, quoteStageEdit, recordStageRevision } from './stage-edit.js';
import { qualityJobReady } from './quality.js';
import { recordFinance } from './finance-model.js';

const EPSILON = 1e-8;
const round = (value, digits = 2) => Number(value.toFixed(digits));
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const legacyUpdateGroups = {
  'Seasonal event': 'update:event',
  'Story chapter': 'update:chapter',
  'Quality patch': 'update:patch',
  'Feature update': 'update:feature'
};

// A live improvement replaces the matching released aspect. Repeated updates of
// the same type replace their slots, so commissioning cannot stack endless bonuses.
function stageDesignKey(jobKey, job, index) {
  if (typeof jobKey !== 'string' || !Number.isInteger(index) || index < 0) return null;
  let group;
  if (/^[ai]:(gameplay|story|art|audio|tech|comm)$/.test(jobKey)) group = jobKey.slice(2);
  else if (jobKey === 'gacha' || jobKey === 'qa') group = jobKey;
  else if (/^u:\d+$/.test(jobKey)) {
    group = /^update:(event|chapter|patch|feature)$/.test(job?.designGroup || '')
      ? job.designGroup : legacyUpdateGroups[job?.lb];
  }
  const key = group ? group + ':' + index : null;
  return key && Object.hasOwn(STAGE_DESIGNS, key) ? key : null;
}

function stageCatalog(jobKey, job, index) {
  if(job?.featureProduction)return null;
  const key = stageDesignKey(jobKey, job, index);
  return key ? STAGE_DESIGNS[key] : null;
}

function designParts(catalogKey, optionId, priorityId) {
  if (!Object.hasOwn(STAGE_DESIGNS, catalogKey || '')) return null;
  const option = STAGE_DESIGNS[catalogKey].options.find(item => item.id === optionId);
  const priority = DESIGN_PRIORITIES.find(item => item.id === priorityId);
  if (!option || !priority) return null;
  for (const part of [option, priority]) {
    if (!['cost', 'work', 'satisfaction', 'sales'].every(key => Number.isFinite(part[key])) ||
        part.cost < 0 || part.work <= 0) return null;
  }
  return { option, priority };
}

function canonicalDesign(record, expectedKey = record?.catalogKey) {
  if (!isRecord(record) || record.catalogKey !== expectedKey) return null;
  const parts = designParts(expectedKey, record.optionId, record.priorityId);
  if (!parts) return null;
  return {
    catalogKey: expectedKey,
    optionId: parts.option.id,
    priorityId: parts.priority.id,
    choice: parts.option.label,
    priority: parts.priority.label,
    satisfaction: round(parts.option.satisfaction + parts.priority.satisfaction),
    sales: round(parts.option.sales + parts.priority.sales)
  };
}

function quoteDesign(state, jobKey, index, optionId, priorityId = 'balanced') {
  if(state?.jobs?.[jobKey]?.featureProduction)return null;
  const job = state?.jobs?.[jobKey];
  const stage = job?.stages?.[index];
  const catalogKey = stageDesignKey(jobKey, job, index);
  const parts = designParts(catalogKey, optionId, priorityId);
  if (!stage || !parts) return null;
  const baseNeed = stage.baseNeed ?? stage.need;
  if (!Number.isFinite(baseNeed) || baseNeed <= 0) return null;
  const { option, priority } = parts;
  const changed = stage.design?.optionId !== optionId || stage.design?.priorityId !== priorityId;
  const change = quoteStageEdit(state, job, index, Math.max(0.1, round(baseNeed * option.work * priority.work)), changed);
  if (!change) return null;
  return {
    catalogKey,
    optionId,
    priorityId,
    choice: option.label,
    priority: priority.label,
    description: option.description,
    cost: developmentCost(state, option.cost + priority.cost),
    baseNeed,
    ...change,
    satisfaction: round(option.satisfaction + priority.satisfaction),
    sales: round(option.sales + priority.sales)
  };
}

function phaseAllowsJob(state, jobKey) {
  if (jobKey.startsWith('a:') || jobKey === 'gacha') return state.ph === 1;
  if (jobKey === 'qa') return state.ph === 2;
  if (jobKey.startsWith('i:') || jobKey.startsWith('u:')) return state.ph === 3;
  return false;
}

function canConfigureDesign(state, jobKey, index) {
  return !!stageCatalog(jobKey, state?.jobs?.[jobKey], index) &&
    phaseAllowsJob(state, jobKey) && stageEditStatus(state.jobs[jobKey], index).editable;
}

function approveDesign(state, jobKey, index, optionId, priorityId = 'balanced') {
  const quote = quoteDesign(state, jobKey, index, optionId, priorityId);
  if (!quote) return { ok: false, error: 'Choose an available approach and production priority.' };
  const job = state.jobs[jobKey];
  const stage = job.stages[index];
  if (!phaseAllowsJob(state, jobKey)) return { ok: false, error: 'This stage is not available in the current phase.' };
  if (!canConfigureDesign(state, jobKey, index)) return { ok: false, error: 'Only the current unfinished stage can be configured. Completed stages are locked.' };
  if (quote.revision && !quote.changed) return { ok: false, error: 'This configuration is already approved. Choose a different approach or priority to reconfigure it.' };
  if (!Number.isFinite(state.cash) || projectCash(state) < quote.cost) {
    return { ok: false, error: 'The studio cannot afford this design. Choose a cheaper approach or priority.' };
  }

  // Validate everything before charging. Identical submissions cannot charge or add rework.
  state.cash -= quote.cost;
  recordFinance(state,-quote.cost,'expense','Game development','Approved development design step');
  recordStageRevision(stage, quote, state.d);
  job.need = round(job.need + quote.need - stage.need, 8);
  stage.baseNeed = quote.baseNeed;
  stage.need = quote.need;
  stage.approved = true;
  stage.choice = quote.choice + ' · ' + quote.priority;
  stage.design = { catalogKey: quote.catalogKey, optionId, priorityId };
  stage.cost = quote.cost;
  if (!isRecord(state.designChoices)) state.designChoices = {};
  state.designChoices[jobKey + ':' + index] = { stage: stage.name, ...quote,
    revisions: stage.revisions || 0, reworkWork: stage.reworkWork || 0,
    revisionHistory: (stage.revisionHistory || []).map(record => ({ ...record,
      previousDesign: record.previousDesign ? { ...record.previousDesign } : null })) };
  return { ok: true, quote };
}

function releaseDesigns(state, jobKey, job) {
  if (!Array.isArray(job?.stages) || !Number.isFinite(job.prog) || !Number.isFinite(job.need) ||
      job.need <= 0 || job.prog < job.need - EPSILON || !qualityJobReady(job)) return 0;
  if (!isRecord(state.designDelivered)) state.designDelivered = {};
  let changed = 0;
  for (const [index, stage] of job.stages.entries()) {
    if (!stage?.approved) continue;
    const key = stageDesignKey(jobKey, job, index);
    const design = canonicalDesign(stage.design, key);
    if (!design) continue;
    const previous = state.designDelivered[key];
    if (previous?.optionId !== design.optionId || previous?.priorityId !== design.priorityId) changed++;
    state.designDelivered[key] = {
      catalogKey: key,
      optionId: design.optionId,
      priorityId: design.priorityId,
      choice: design.choice,
      priority: design.priority
    };
  }
  return changed;
}

function designImpact(state, { planned = false, extra = null } = {}) {
  const records = new Map();
  const pending = new Set();
  for (const [key, record] of Object.entries(state?.designDelivered || {})) {
    const design = canonicalDesign(record, key);
    if (design) records.set(key, design);
  }
  // Work in progress is used only for the planning preview, never for live income.
  if (planned) {
    for (const [jobKey, job] of Object.entries(state?.jobs || {})) {
      if (!Array.isArray(job?.stages) || job.prog >= job.need - EPSILON) continue;
      for (const [index, stage] of job.stages.entries()) {
        if (!stage?.approved) continue;
        const key = stageDesignKey(jobKey, job, index);
        const design = canonicalDesign(stage.design, key);
        if (design) {
          records.set(key, design);
          pending.add(key);
        }
      }
    }
  }
  const candidate = canonicalDesign(extra);
  if (candidate) {
    records.set(candidate.catalogKey, candidate);
    pending.add(candidate.catalogKey);
  }
  let rawSatisfaction = 0, rawSales = 0;
  for (const record of records.values()) {
    rawSatisfaction += record.satisfaction;
    rawSales += record.sales;
  }
  rawSatisfaction = round(rawSatisfaction);
  rawSales = round(rawSales);
  // Caps keep design bonuses bounded while preserving negative tradeoffs.
  const satisfaction = clamp(rawSatisfaction, -20, 20);
  const sales = clamp(rawSales, -50, 50);
  return {
    satisfaction, sales,
    multiplier: round(1 + sales / 100, 4),
    rawSatisfaction, rawSales,
    count: records.size,
    pendingCount: pending.size
  };
}

function migrateDesignState(state) {
  const legacy = state.designVersion !== 1;
  if (!isRecord(state.designChoices)) state.designChoices = {};
  if (!isRecord(state.designDelivered)) state.designDelivered = {};
  if (!Number.isFinite(state.bannerRevenue)) state.bannerRevenue = 0;
  for (const [jobKey, job] of Object.entries(state.jobs || {})) {
    if (!isRecord(job)) continue;
    if (jobKey === 'qa' && !Array.isArray(job.stages) && Number.isFinite(job.need) && job.need > 0) {
      job.stages = [{ name: 'QA and polish', role: 'eng', need: job.need }];
    }
    if (!Array.isArray(job.stages)) continue;
    if (jobKey.startsWith('u:') && !job.designGroup && legacyUpdateGroups[job.lb]) {
      job.designGroup = legacyUpdateGroups[job.lb];
    }
    let start = 0;
    for (const stage of job.stages) {
      if (!isRecord(stage)) continue;
      if (!Number.isFinite(stage.baseNeed)) stage.baseNeed = stage.need;
      if (legacy && job.prog > start + EPSILON) stage.approved = true;
      start += stage.need;
    }
  }
  // Old free-text choices remain visible in their stages/history, with no invented effects.
  state.designVersion = 1;
}

export {
  stageDesignKey, stageCatalog, quoteDesign, approveDesign, canConfigureDesign,
  releaseDesigns, designImpact, canonicalDesign, migrateDesignState
};
