// Test fixtures explicitly start a release before commissioning new live work.
// This mirrors the CEO Office > Create new update action in normal gameplay.
import assert from 'node:assert/strict';
import { createUpdatePlan, pendingReleasePlan, saveReleasePlan, completeReleaseContent, startReleaseQA, completeReleaseQA, setReleaseBannerChoice } from '../../src/release-planning.js';
import { finishReleaseQATest } from '../../src/quality.js';
import { approveExecutivePlan, isExecutiveAuthorized } from '../../src/executive-planning.js';

function planBeforeCommission(state, kind = 'patch') {
  if (state?.ph !== 3) return null;
  const existing = pendingReleasePlan(state);
  if (existing) {
    // A previously commissioned package may have been amended. In the real
    // studio, the CEO approves that revision before adding new work.
    if (existing.status === 'draft' && existing.executive &&
        !isExecutiveAuthorized(state, existing)) {
      const approved = approveExecutivePlan(state, existing.id);
      assert.equal(approved.ok, true, approved.error);
    }
    return existing;
  }
  const executive = state.executivePlanning?.version === 1;
  const targetWeek = executive ? Math.floor(state.d / 7) + 9 : null;
  const result = createUpdatePlan(state, 'Planned live update',
    kind === 'patch' ? 'hotfix' : 'major', 'minor', targetWeek);
  assert.equal(result.ok, true, result.error);
  // This helper commissions real production work. A v0.16 studio must first
  // approve its brief instead of bypassing the newly enforced game gate.
  if (result.plan.executive) {
    const approved = approveExecutivePlan(state, result.plan.id);
    assert.equal(approved.ok, true, approved.error);
  }
  return result.plan;
}

function approveSavedPackage(state, result) {
  if (result.ok && result.plan?.executive && result.plan.status === 'draft' &&
      !isExecutiveAuthorized(state, result.plan)) {
    const approved = approveExecutivePlan(state, result.plan.id);
    assert.equal(approved.ok, true, approved.error);
  }
  return result;
}

function savePlannedRelease(state, input, editId) {
  const draft = pendingReleasePlan(state);
  const id = editId === undefined && draft && draft.contentKeys?.length === 0 &&
    draft.status === 'draft' ? draft.id : editId;
  const plan = (state.releasePlans || []).find(row => row.id === id);
  // A v0.16 update has an immutable six-week creation deadline. Legacy tests
  // used targetWeek:null to defer final banner scheduling, which must not
  // erase the already chosen release target or produce an invalid save.
  const normalized = plan?.minimumReleaseWeek && input.targetWeek === null ?
    { ...input, targetWeek: plan.targetWeek } : input;
  return approveSavedPackage(state, saveReleasePlan(state, normalized, id));
}

// A pre-policy release with real passed QA and a player-controlled Yes/No
// choice. These legacy banner-editor fixtures intentionally cover optional
// banners; modern required flagship/signature/banner coverage lives in
// release-roster-policy and portfolio-production-endurance.
function enableLegacyPostQABanners(state) {
  assert.equal(state.ph, 3);
  state.g ||= { n: 'Banner planning fixture', mon: 1 };
  state.updates ||= [];
  state.jobs ||= {};
  const id = Math.max(0, ...state.updates.map(update => update.id || 0)) + 1;
  const key = 'u:' + id;
  state.updates.push({ id, type: 'patch', name: 'Banner setup test patch', bonus: 3, done: false });
  const job = { need: 10, prog: 10, roles: ['eng'], lb: 'Banner setup test patch',
    designGroup: 'update:patch', releaseManaged: true };
  state.jobs[key] = job;
  assert.equal(completeReleaseContent(state, key, job), true);
  // An old plan had no explicit update kind or new-version policy markers.
  // Construct it through the original save path, never remove modern gates.
  const saved = saveReleasePlan(state, { name: 'Legacy banner setup', notes: '',
    contentKeys: [key] });
  assert.equal(saved.ok, true, saved.error);
  const plan = saved.plan;
  assert.equal(plan.bannerRequired, undefined);
  assert.equal(plan.flagshipRequired, undefined);
  assert.equal(plan.limitedRosterPolicy, undefined);
  const start = startReleaseQA(state, plan.id);
  assert.equal(start.ok, true, start.error);
  const qa = state.jobs['releaseqa:' + plan.id];
  qa.prog = qa.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  const completed = completeReleaseQA(state, plan.id);
  assert.equal(completed.ok, true, completed.error);
  const choice = setReleaseBannerChoice(state, plan.id, true);
  assert.equal(choice.ok, true, choice.error);
  return plan;
}

// Historical feature releases used the 1.x numbering rule and optional
// post-QA banners, before signature pairs, flagship events and CEO briefs.
// Load a saved draft in that format. New plans still go through createUpdatePlan.
function legacyFeatureDraft(state, name, targetWeek = null) {
  const id = Math.max(state.releasePlanId || 0, ...(state.releasePlans || []).map(p=>p.id)) + 1;
  const plan = { id, name, notes:'', createdDay:state.d, editedDay:state.d,
    updateKind:'major', versionBump:'minor', status:'draft', targetWeek,
    autoPublish:targetWeek!==null, contentKeys:[], bugFixIds:[], bannerIds:[],
    bannerOffsets:{}, bannerChoice:null, livestream:false, qa:{ status:'idle', need:8 } };
  if (targetWeek) {
    plan.createdWeek=Math.floor(state.d/7)+1;
    plan.minimumReleaseWeek=plan.createdWeek+6;
  }
  state.releasePlanId=id;
  (state.releasePlans ||= []).push(plan);
  return plan;
}

export { legacyFeatureDraft, planBeforeCommission, savePlannedRelease, enableLegacyPostQABanners };
