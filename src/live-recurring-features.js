// Quality patches and story chapters are repeatable content, unlike permanent
// feature unlocks. A new commission belongs to one named release cycle.
const RECURRING_FEATURE_TYPES = Object.freeze(['patch','chapter','feature']);

function recurringCommissionsInPlan(state, type, plan, featureId = null) {
  if (!plan || !RECURRING_FEATURE_TYPES.includes(type)) return [];
  const keys = Array.isArray(plan.contentKeys) ? plan.contentKeys : [];
  return (state?.updates || []).filter(update => {
    if (update.type !== type || (featureId && update.featureId !== featureId)) return false;
    const key = 'u:' + update.id;
    if (update.commissionPlanId === plan.id || keys.includes(key)) return true;
    // Older saves didn't bind patch/chapter commissions to a draft. Preserve
    // their unfinished work and avoid charging a duplicate in that cycle.
    // Work attached to an earlier/cancelled plan does not block a new cycle.
    return update.commissionPlanId == null && !update.done &&
      !!(state.jobs?.[key] || state.releaseContent?.[key] &&
        !state.releaseContent[key].publishedPlanId) &&
      !(state.releasePlans || []).some(other =>
        other.id !== plan.id && (other.contentKeys || []).includes(key));
  });
}
const recurringCommissionInPlan = (state,type,plan) =>
  recurringCommissionsInPlan(state,type,plan)[0] || null;

export { RECURRING_FEATURE_TYPES, recurringCommissionInPlan, recurringCommissionsInPlan };
