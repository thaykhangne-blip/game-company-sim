// Test fixtures explicitly start a release before commissioning new live work.
// This mirrors the Overview > Create new update action in normal gameplay.
import assert from 'node:assert/strict';
import { createUpdatePlan, pendingReleasePlan, saveReleasePlan } from '../../src/release-planning.js';

function planBeforeCommission(state, kind = 'patch') {
  if (state?.ph !== 3) return null;
  const existing = pendingReleasePlan(state);
  if (existing) return existing;
  const result = createUpdatePlan(state, 'Planned live update', kind === 'patch' ? 'hotfix' : 'major');
  assert.equal(result.ok, true, result.error);
  return result.plan;
}

function savePlannedRelease(state, input, editId) {
  if (editId === undefined) {
    const draft = pendingReleasePlan(state);
    if (draft && draft.contentKeys?.length === 0 && draft.status === 'draft')
      return saveReleasePlan(state, input, draft.id);
  }
  return saveReleasePlan(state, input, editId);
}

export { planBeforeCommission, savePlannedRelease };
