import { C } from './config.js';
import { roleCapacity, liveUpdateRoleCapacity } from './studio-staff.js';

const EPSILON = 1e-8;
const round = value => Number(value.toFixed(8));

// Evaluate the old stage boundaries before changing a workload. Increasing the
// requirement must never reopen a completed stage or make a future one editable.
function stageEditStatus(job, index) {
  const closed = { editable: false, complete: false, active: false, approved: false,
    started: false, start: 0, end: 0, worked: 0 };
  if (!Array.isArray(job?.stages) || !Number.isInteger(index) || index < 0 || index >= job.stages.length ||
      !Number.isFinite(job.prog) || job.prog < 0 || !Number.isFinite(job.need) || job.need <= 0 ||
      job.stages.some(stage => !Number.isFinite(stage?.need) || stage.need <= 0)) return closed;
  const stage = job.stages[index];
  const start = job.stages.slice(0, index).reduce((sum, stage) => sum + stage.need, 0);
  const end = start + stage.need;
  const complete = job.prog >= end - EPSILON || job.prog >= job.need - EPSILON;
  const active = !complete && job.prog >= start - EPSILON;
  const worked = Math.max(0, Math.min(stage.need, job.prog - start));
  return { editable: active, complete, active, approved: !!stage.approved,
    started: worked > EPSILON, start, end, worked };
}

function quoteStageEdit(state, job, index, scopeNeed, changed) {
  const status = stageEditStatus(job, index);
  if (!status.editable || !Number.isFinite(scopeNeed) || scopeNeed <= 0) return null;
  const stage = job.stages[index];
  const revision = status.approved;
  const capacity = job.releaseManaged === true ? liveUpdateRoleCapacity(state, stage.role) : roleCapacity(state, stage.role);
  const reworkWeeks = revision && changed && status.started ? 1 : 0;
  // Replanning adds a full current team's weekly workload. A missing specialist
  // still adds one person's week of work, to be done once that role is staffed.
  const reworkWork = reworkWeeks * (capacity > 0 ? capacity : C.pts);
  const need = revision && !changed ? stage.need : round(
    (revision && status.started ? Math.max(stage.need, scopeNeed) : scopeNeed) + reworkWork);
  const remainingNeed = round(need - status.worked);
  return { revision, changed: !!changed, started: status.started, scopeNeed,
    previousNeed: stage.need, need, remainingNeed, reworkWork, reworkWeeks,
    workDelta: round(need - stage.need), worked: status.worked,
    estimatedWeeks: capacity > 0 ? Math.max(1, Math.ceil((remainingNeed - EPSILON) / capacity)) : null };
}

function recordStageRevision(stage, quote, day) {
  if (!quote.revision) return;
  stage.revisions = (Number.isInteger(stage.revisions) ? stage.revisions : 0) + 1;
  stage.reworkWork = round((Number.isFinite(stage.reworkWork) ? stage.reworkWork : 0) + quote.reworkWork);
  if (!Array.isArray(stage.revisionHistory)) stage.revisionHistory = [];
  stage.revisionHistory.push({ day, previousChoice: stage.choice || '',
    previousDesign: stage.design ? { ...stage.design } : null,
    ...(stage.characterRole ? { previousCharacterRole: stage.characterRole } : {}),
    previousNeed: stage.need, need: quote.need, reworkWork: quote.reworkWork, cost: quote.cost });
}

export { stageEditStatus, quoteStageEdit, recordStageRevision };
