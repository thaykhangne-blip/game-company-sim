// Shared, read-only report contract. Full approval and execution ship in v0.16.
// This module must never commission work, mutate state or create expenses.
function manualPlanningReport(state, plan = null) {
  const week = Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
  if (plan) {
    const included = (plan.contentKeys || []).map(key => {
      const content = state?.releaseContent?.[key];
      return { key, name: content?.name || content?.job?.lb || key,
        kind: content?.type || 'unknown' };
    });
    return { version: 1, mode: 'manual', kind: 'live', planId: plan.id,
      name: plan.name || 'Update', createdWeek: plan.createdWeek || week,
      targetWeek: plan.targetWeek || null, proposedBy: 'ceo',
      sections: { development: included, bugFixIds: [...(plan.bugFixIds || [])],
        marketing: [], qa: [], operations: [], hr: [], finance: [] },
      readyToApprove: false, status: 'planning-preview' };
  }
  return { version: 1, mode: 'manual', kind: 'launch', planId: null,
    name: state?.g?.n || 'Original game', createdWeek: week, targetWeek: state?.lw || null,
    proposedBy: 'ceo', sections: {
      development: Object.entries(state?.inv || {}).map(([key, value]) => ({ key, level: value })),
      bugFixIds: [], marketing: [], qa: [], operations: [], hr: [], finance: []
    }, readyToApprove: false, status: 'planning-preview' };
}
export { manualPlanningReport };
