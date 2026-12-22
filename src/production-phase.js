// Derive the phase from this title's own release. No persisted flag is needed.
export const scopeLocked = plan => plan?.status === 'qa' || plan?.status === 'ready';
export const scopeLockMessage = 'Production is locked during post-production. Schedule banners and events in Release Planner.';

export function postProduction(state) {
  return state?.ph === 2 || (state?.ph === 3 && (state.releasePlans || []).some(scopeLocked));
}

// The package handoff must happen before locking. Older saves can have
// unselected work from after QA. Keep it for a later draft without pausing.
export function unpackagedReleaseContent(state, plan) {
  if (state?.ph !== 3 || plan?.status !== 'draft') return [];
  const selected = new Set(plan.contentKeys || []);
  return (state.updates || []).filter(item =>
    item.commissionPlanId === plan.id && item.done !== true &&
    !selected.has('u:' + item.id) &&
    (state.jobs?.['u:' + item.id] || state.releaseContent?.['u:' + item.id]));
}
