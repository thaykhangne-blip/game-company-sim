import { projectCash } from './company-resources.js';
import { developmentCost } from './development-costs.js';
import { RO } from './config.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES, ROSTER_QUALITIES } from './roster-catalog.js';
import { stageEditStatus, quoteStageEdit, recordStageRevision } from './stage-edit.js';
import { qualityJobReady } from './quality.js';
import { recordFinance } from './finance-model.js';

const EPSILON = 1e-8;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value, digits = 2) => Number(value.toFixed(digits));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const rosterJobKey = id => 'r:' + id;
const kindOf = item => item.t?.[1] === 'w' ? 'weapon' : 'character';
const baseQuality = () => Object.fromEntries(Object.keys(ROSTER_QUALITIES).map(key => [key, 60]));

function characterRoleOptions(state, item) {
  if (kindOf(item) !== 'character') return [];
  const roles = Array.isArray(state?.framework?.roles) ? state.framework.roles : [];
  // A framework edit must not invalidate an existing character's saved role.
  return [...new Set([...roles, item.role].filter(role =>
    typeof role === 'string' && role.trim() && role.length <= 40))];
}

function characterRoleError(state, item, index, selectedRole) {
  // Older callers/saves can retain an unspecified role without losing earned work.
  if (selectedRole === undefined) return '';
  if (kindOf(item) !== 'character') return 'Character combat roles apply only to characters. Keep the weapon function.';
  if (index !== 0 && selectedRole !== item.role) return 'The character combat role is locked after concept completion.';
  if (!characterRoleOptions(state, item).includes(selectedRole)) return 'Choose a character combat role from your framework or keep the saved role.';
  return '';
}

function createRosterJob(item, progress = 0) {
  const kind = kindOf(item);
  const need = Number.isFinite(item.need) && item.need > 0 ? item.need : (RO[item.t]?.[3] ?? 8);
  const stages = ROSTER_PIPELINES[kind].map(stage => ({
    id: stage.id, name: stage.name, role: stage.role,
    baseNeed: need * stage.weight / 100, need: need * stage.weight / 100
  }));
  return { itemId: item.id, kind, need, prog: clamp(finite(progress), 0, need),
    lb: item.n, roles: [], stages };
}

function currentRosterStage(job) {
  if (!Array.isArray(job?.stages) || !Number.isFinite(job.prog)) return null;
  let end = 0;
  for (const [index, stage] of job.stages.entries()) {
    const start = end;
    end += stage.need;
    if (job.prog < end - EPSILON) return { stage, start, end, index };
  }
  return null;
}

function rosterCatalog(job, index) {
  if (!Number.isInteger(index) || index < 0 || !Object.hasOwn(ROSTER_PIPELINES, job?.kind || '')) return null;
  const catalog = ROSTER_PIPELINES[job.kind][index];
  return catalog && job.stages?.[index]?.id === catalog.id ? catalog : null;
}

function designParts(job, index, optionId, priorityId) {
  const catalog = rosterCatalog(job, index);
  const option = catalog?.options.find(option => option.id === optionId);
  const priority = ROSTER_PRIORITIES.find(priority => priority.id === priorityId);
  return option && priority ? { option, priority } : null;
}

function qualityDelta(parts) {
  return Object.fromEntries(Object.keys(ROSTER_QUALITIES).map(key =>
    [key, (parts.option.quality[key] || 0) + (parts.priority.quality[key] || 0)]));
}

// Roster quality belongs to one item. It never enters the global design bonus ledger.
function rosterQuality(state, item, { extra = null } = {}) {
  const quality = baseQuality();
  const job = state?.jobs?.[rosterJobKey(item.id)] ||
    (item.production?.stages ? { kind: kindOf(item), stages: item.production.stages } : null);
  if (!job) {
    const released = item.quality || item.production?.quality;
    if (item.done && released) for (const key of Object.keys(quality)) {
      quality[key] = clamp(finite(released[key], 60), 0, 100);
    }
    return quality;
  }
  for (const [index, stage] of job.stages.entries()) {
    const selection = extra?.stageIndex === index ? extra : stage.approved ? stage.design : null;
    if (!selection) continue;
    const parts = designParts(job, index, selection.optionId, selection.priorityId);
    if (!parts) continue;
    const delta = qualityDelta(parts);
    for (const key of Object.keys(quality)) quality[key] += delta[key];
  }
  for (const key of Object.keys(quality)) quality[key] = round(clamp(quality[key], 0, 100));
  return quality;
}

function projectedRosterImpact(quality) {
  const q = baseQuality();
  for (const key of Object.keys(q)) q[key] = clamp(finite(quality?.[key], 60), 0, 100);
  const sales = round(clamp((q.visuals * .6 + q.identity * .4 - 60) * .625, -25, 25));
  const satisfaction = round(clamp((q.combat * .65 + q.polish * .35 - 60) * .15, -6, 6));
  return { sales, satisfaction, multiplier: 1 + sales / 100 };
}

function rosterImpact(item) {
  const quality = item?.quality || item?.production?.quality;
  if (!item?.done || !quality) return { sales: 0, satisfaction: 0, multiplier: 1, quality: null };
  return { ...projectedRosterImpact(quality), quality };
}

function quoteRosterStage(state, id, index, optionId, priorityId = 'balanced', characterRole = undefined) {
  const item = state?.items?.find(item => item.id === id);
  const job = state?.jobs?.[rosterJobKey(id)];
  const stage = job?.stages?.[index];
  const parts = designParts(job, index, optionId, priorityId);
  if (!item || !stage || !parts || item.done || job.itemId !== id) return null;
  if (characterRoleError(state, item, index, characterRole)) return null;
  const baseNeed = stage.baseNeed ?? stage.need;
  if (!Number.isFinite(baseNeed) || baseNeed <= 0) return null;
  const { option, priority } = parts;
  const selectedRole = characterRole ?? item.role;
  const changed = stage.design?.optionId !== optionId || stage.design?.priorityId !== priorityId ||
    (kindOf(item) === 'character' && selectedRole !== item.role);
  const change = quoteStageEdit(state, job, index, Math.max(.01, round(baseNeed * option.work * priority.work, 4)), changed);
  if (!change) return null;
  const quote = {
    stageIndex: index, optionId, priorityId, choice: option.label, priority: priority.label,
    description: option.description, cost: developmentCost(state, option.cost + priority.cost), baseNeed,
    ...change,
    quality: qualityDelta(parts)
  };
  if (kindOf(item) === 'character') quote.characterRole = characterRole ?? item.role;
  quote.projectedQuality = rosterQuality(state, item, { extra: quote });
  return { ...quote, ...projectedRosterImpact(quote.projectedQuality) };
}

function canConfigureRoster(state, id, index) {
  const item = state?.items?.find(item => item.id === id);
  const job = state?.jobs?.[rosterJobKey(id)];
  return !!item && !item.done && [1, 2, 3].includes(state.ph) && job?.itemId === id &&
    !!rosterCatalog(job, index) && stageEditStatus(job, index).editable;
}

function approveRosterStage(state, id, index, optionId, priorityId = 'balanced', characterRole = undefined) {
  const item = state?.items?.find(item => item.id === id);
  const roleError = item && characterRoleError(state, item, index, characterRole);
  if (roleError) return { ok: false, error: roleError };
  const quote = quoteRosterStage(state, id, index, optionId, priorityId, characterRole);
  if (!quote) return { ok: false, error: 'Choose an available roster approach and production priority.' };
  const job = state.jobs[rosterJobKey(id)];
  const stage = job.stages[index];
  if (![1, 2, 3].includes(state.ph)) return { ok: false, error: 'Roster production is not available in this phase.' };
  if (!canConfigureRoster(state, id, index)) return { ok: false, error: 'Only the current unfinished stage can be configured. Completed stages are locked.' };
  if (quote.revision && !quote.changed) return { ok: false, error: 'This configuration is already approved. Choose a different role, approach or priority to reconfigure it.' };
  if (!Number.isFinite(state.cash) || projectCash(state) < quote.cost) {
    return { ok: false, error: 'The studio cannot afford this approach. Choose a cheaper approach or priority.' };
  }
  // Validate first; one approval is one charge, and other items are unaffected.
  state.cash -= quote.cost;
  recordFinance(state,-quote.cost,'expense','Roster production','Approved hero or weapon production step');
  recordStageRevision(stage, quote, state.d);
  item.productionCost = finite(item.productionCost, finite(item.cost)) + quote.cost;
  job.need = round(job.need + quote.need - stage.need, 8);
  item.need = job.need;
  stage.baseNeed = quote.baseNeed;
  stage.need = quote.need;
  stage.approved = true;
  stage.choice = quote.choice + ' · ' + quote.priority;
  stage.design = { optionId, priorityId };
  stage.cost = quote.cost;
  if (kindOf(item) === 'character' && typeof quote.characterRole === 'string' && quote.characterRole.trim()) {
    item.role = quote.characterRole;
    stage.characterRole = quote.characterRole;
  }
  return { ok: true, quote };
}

function completeRosterJob(state, key, roll = .5) {
  const job = state?.jobs?.[key];
  const item = state?.items?.find(item => rosterJobKey(item.id) === key);
  if (!item || item.done || !job || job.itemId !== item.id ||
      !Number.isFinite(job.need) || !Number.isFinite(job.prog) || job.need <= 0 ||
      job.prog < job.need - EPSILON || !job.stages?.length ||
      job.stages.some(stage => !stage.approved) || !qualityJobReady(job)) return null;
  item.quality = rosterQuality(state, item);
  item.done = 1;
  item.need = job.need;
  // Existing rarity, game quality and commissioned features still determine power/hype.
  // The new quality affects sales and reception separately, without adding to power twice.
  item.pw = clamp(Math.round((item.r === 5 ? 60 : 40) + clamp(finite(roll, .5), 0, 1) * 8 +
    (finite(state.q?.gameplay) + finite(state.q?.art)) * 2 + finite(item.appeal)), 0, 100);
  item.production = {
    stages: job.stages.map(stage => ({ ...stage, ...(stage.design ? { design: { ...stage.design } } : {}) })),
    quality: { ...item.quality }, cost: finite(item.productionCost, finite(item.cost)),
    need: job.need, completedWeek: Math.floor(finite(state.d) / 7) + 1
  };
  if (kindOf(item) === 'character' && item.role) item.production.characterRole = item.role;
  delete state.jobs[key];
  return item;
}

function rosterProgress(state, item) {
  const job = state?.jobs?.[rosterJobKey(item.id)];
  const need = finite(job?.need, finite(item.need));
  const prog = item.done ? need : clamp(finite(job?.prog), 0, need);
  const active = job && !item.done ? currentRosterStage(job) : null;
  return { need, prog, percent: item.done ? 100 : need > 0 ? clamp(prog / need * 100, 0, 100) : 0,
    stage: active?.stage || null, index: active?.index ?? -1,
    approved: !!active?.stage.approved, done: !!item.done };
}

function migrateRosterState(state) {
  state.jobs ??= {};
  const shared = state.jobs.roster;
  let precedingNeed = 0;
  let highestId = finite(state.iid);
  for (const item of state.items || []) {
    if (!item || !RO[item.t]) continue;
    highestId = Math.max(highestId, finite(item.id));
    const key = rosterJobKey(item.id);
    const oldNeed = Number.isFinite(item.need) && item.need > 0 ? item.need : RO[item.t][3];
    const progress = shared ? clamp(finite(shared.prog) - precedingNeed, 0, oldNeed) : 0;
    precedingNeed += oldNeed;
    item.productionCost = finite(item.productionCost, finite(item.cost, RO[item.t][2]));
    if (item.done) {
      // Old releases remain ready at their original power and receive no invented quality bonus.
      item.production ??= { legacy: true, cost: item.productionCost, need: oldNeed };
      delete state.jobs[key];
      continue;
    }
    if (state.jobs[key]) continue;
    const job = createRosterJob(item, progress);
    item.need = job.need;
    let start = 0;
    for (const stage of job.stages) {
      if (progress > start + EPSILON) {
        stage.approved = true;
        stage.choice = 'Preserved legacy work';
        stage.legacy = true;
      }
      start += stage.need;
    }
    if (progress >= job.need - EPSILON) {
      item.done = 1;
      if (!item.pw) item.pw = clamp(Math.round((item.r === 5 ? 60 : 40) + 4 +
        (finite(state.q?.gameplay) + finite(state.q?.art)) * 2 + finite(item.appeal)), 0, 100);
      item.production = { legacy: true, stages: job.stages, cost: item.productionCost, need: job.need };
    } else {
      state.jobs[key] = job;
    }
  }
  delete state.jobs.roster;
  state.iid = highestId;
  state.rosterVersion = 1;
}

export {
  createRosterJob, rosterJobKey, currentRosterStage, rosterCatalog, rosterQuality,
  projectedRosterImpact, rosterImpact, quoteRosterStage, approveRosterStage,
  completeRosterJob, rosterProgress, migrateRosterState, characterRoleOptions, canConfigureRoster
};
