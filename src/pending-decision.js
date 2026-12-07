import { pendingDesignTabs } from './navigation.js';

function pendingDecision(state) {
  if (!state?.g || state.over) return null;
  const pending = pendingDesignTabs(state);
  const waiting = Object.entries(pending).filter(([, count]) => count > 0);
  if (waiting.length) {
    const [area, count] = waiting[0];
    return { kind: 'design', area, count: waiting.reduce((sum, [, n]) => sum + n, 0),
      message: area === 'economy' && !state.gacha ? 'Configure the gacha economy to continue production.' :
        'Approve the waiting ' + area + ' production stage to continue.' };
  }
  if (state.ph === 1 && state.gacha && !state.jobs.gacha &&
      !Object.keys(state.jobs || {}).some(key => key.startsWith('a:')) &&
      state.items?.length && state.items.every(item => item.done))
    return { kind: 'milestone', area: 'overview', message: 'Production is complete. Advance to post-production.' };
  if (state.ph === 2 && state.qa && !state.jobs.qa) {
    if (state.mk == null) return { kind: 'launch', area: 'overview', message: 'Choose pre-launch marketing.' };
    if (!state.lw) return { kind: 'launch', area: 'overview', message: 'Schedule a launch week.' };
  }
  if (state.ph === 3) {
    const due = (state.releasePlans || []).find(plan =>
      plan.status === 'ready' && plan.targetWeek &&
      plan.targetWeek <= Math.floor(state.d / 7) + 1);
    if (due) return { kind: 'release', area: 'releases', message: 'Version ' +
      (due.name || '#' + due.id) + ' is ready and scheduled. Publish or reschedule it.' };
  }
  return null;
}
export { pendingDecision };
