import { pendingDesignTabs } from './navigation.js';
import { releaseReadiness,hasPackagedScope,releaseDeadlineDecision } from './release-planning.js';
import { checkpointRequired,checkpointReady } from './release-scope.js';
import { majorScopeDecision } from './release-scope.js';
import { pendingCEOEvent } from './ceo-events.js';

function pendingDecision(state) {
  if (!state?.g || state.over) return null;
  // The unavoidable deadline acknowledgement outranks every normal hand-off.
  const overdue = releaseDeadlineDecision(state);
  if (overdue) return overdue;
  const ceo = pendingCEOEvent(state);
  if (ceo) return { kind: 'ceo-event', area: 'chat', count: 1,
    message: ceo.sender + ' is waiting for a CEO decision in Chat. Choose a response to continue.' };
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
    const plans = Array.isArray(state.releasePlans) ? state.releasePlans : [];
    const needsPlan=plans.find(plan=>['draft','qa','ready'].includes(plan?.status)&&
      checkpointRequired(plan)&&!checkpointReady(plan));
    if(needsPlan)return {kind:'major-planning',area:'releases',
      message:'Finish the mandatory 2.0 / 3.0 checkpoint plan for '+(needsPlan.name||'this update')+
        ' in Live Operations → Release Planner before production can begin.'};
    // Commissioned work alone does not unblock the clock. The player selects
    // both commissioned content and bug fixes inside Edit package.
    const emptyPackage=plans.find(plan=>['draft','qa','ready'].includes(plan?.status) &&
      checkpointReady(plan) && !hasPackagedScope(plan));
    if(emptyPackage)return {kind:'release-package',area:'releases',
      message:'The release package for '+(emptyPackage.name||'the next update')+
        ' is empty. Open Release Planner → Edit package and add commissioned content or player-reported bugs.'+
        ' The game clock stays paused until content is selected.'};
    // A major x.0 version may have no production left, but still need a
    // required character, weapon, event, cosmetic, feature or promotion. Do
    // not let idle weeks slip by while Release QA is blocked by that decision.
    for (const plan of plans) {
      if (!['draft','qa','ready'].includes(plan?.status)) continue;
      const missing = majorScopeDecision(state,plan,releaseReadiness(state,plan));
      if (!missing?.length) continue;
      const first=missing[0];
      const summary=missing.map(row => row.label + ' ' + row.count + '/' + row.minimum).join(' · ');
      return { kind:'major-scope', area:first.tab, count:missing.length,
        message:'All commissioned production for ' + (plan.name || 'the major update') +
          ' is complete, but version requirements are missing: ' + summary +
          '. Open Live Operations → ' + (first.tab === 'roster' ? 'Roster' :
            first.tab === 'features' ? 'Features' :
            first.tab === 'cosmetics' ? 'Cosmetics' :
            first.tab === 'events' ? 'Events' : 'Promotion') +
          ' to complete the checklist before Release QA.' };
    }
    // A prepared package is an actionable hand-off: pause when its final
    // selected production item is done, so players can explicitly start QA.
    // No QA prompt for empty drafts, running tests or already-tested plans.
    const readyForQA = plans.find(plan => {
      if (!['draft', 'qa', 'ready'].includes(plan?.status) || !hasPackagedScope(plan) ||
          plan.delayCount > 0) return false;
      const readiness = releaseReadiness(state, plan);
      return readiness.contentReady && !readiness.qaPassed && readiness.qa.status === 'idle';
    });
    if (readyForQA) return { kind: 'release-qa', area: 'releases',
      message: 'All production for ' + (readyForQA.name || 'the update') +
        ' is finished. Open Live Operations → Release Planner to start QA.' };
    // Once Release QA passes, stop for the explicit banner decision and
    // every packaged event's calendar date. Even delayed releases must not
    // skip this post-QA setup checkpoint.
    for (const plan of plans) {
      if (!['draft', 'qa', 'ready'].includes(plan?.status) || !hasPackagedScope(plan)) continue;
      const readiness = releaseReadiness(state, plan);
      if (!readiness.qaPassed) continue;
      const releaseName = plan.name || 'the update';
      if (readiness.bannerChoice === null)
        return { kind: 'release-setup', area: 'releases',
          message: 'Release QA passed for ' + releaseName +
            '. Open Live Operations → Release Planner and choose whether to include banners.' };
      if (!readiness.bannersReady)
        return { kind: 'release-setup', area: 'banners',
          message: 'Release QA passed for ' + releaseName +
            '. Complete and link its banner lineup in Live Operations → Banners.' };
      if (!Number.isSafeInteger(plan.targetWeek) || plan.targetWeek < 1)
        return { kind: 'release-setup', area: 'releases',
          message: 'Release QA passed for ' + releaseName +
            '. Schedule its release week in Live Operations → Release Planner.' };
      if (!readiness.eventsReady) {
        const missing = readiness.eventSchedule?.missing || [];
        return { kind: 'release-setup', area: 'events', count: missing.length,
          message: 'Release QA passed for ' + releaseName + ', but ' + missing.length +
            ' packaged event' + (missing.length === 1 ? ' needs' : 's need') +
            ' scheduling. Open Live Operations → Events to place every event on the calendar.' };
      }
    }
    // Manual releases still pause when due. Opted-in automatic releases must
    // continue ticking, so the scheduler can publish on their chosen week.
    const due = plans.find(plan => plan.status === 'ready' &&
      plan.autoPublish !== true && plan.targetWeek &&
      plan.targetWeek <= Math.floor(state.d / 7) + 1);
    if (due) return { kind: 'release', area: 'releases', message: 'Version ' +
      (due.name || '#' + due.id) + ' is ready and scheduled. Publish or reschedule it.' };
  }
  return null;
}
export { pendingDecision };
