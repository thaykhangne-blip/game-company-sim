import { postProductionAttention } from './post-production-attention.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { isLaunchAspect } from './project-workspace-nav.js';
import { pendingDesignTabs } from './navigation.js';
import { releaseReadiness,hasPackagedScope,releaseDeadlineDecision } from './release-planning.js';
import { checkpointRequired,checkpointReady } from './release-scope.js';
import { majorScopeDecision, majorPackageDecision } from './release-scope.js';
import { pendingCEOEvent } from './ceo-events.js';
import { needsExecutiveApproval } from './executive-planning.js';
import { pendingManagerRequests } from './department-automation.js';
import { watchPlanningNeeded } from './watch-model.js';
import { activeStage } from './readiness-dashboard.js';

// The simulator groups live design holds under one key. Route the player
// to the specific job that can clear the hold.
export function pendingLiveDesign(state) {
  if(state.ph!==3)return null;
  for(const [key,job] of Object.entries(state.jobs||{})){
    const stage=activeStage(job);
    if(!stage || stage.approved || job.prog>=job.need)continue;
    const [type,value]=key.split(':');
    if(type==='i')return {area:'improvements',key,label:'Improvements'};
    if(type==='r')return {area:'roster',key,label:'Roster'};
    if(type!=='u')continue;
    const update=state.updates?.find(item=>item.id===Number(value));
    if(!update)continue;
    if(update.type==='event')return {area:'events',key,label:'Events'};
    if(update.type==='cosmetic')return {area:'cosmetics',key,label:'Cosmetics'};
    return {area:'features',key,label:'Features'};
  }
  return null;
}

// All update types require a deliberate release-package handoff.
// Commissioning work by itself must never make the clock start.
function emptyReleasePackageDecision(state) {
  if (state?.ph !== 3) return null;
  const plan = (state.releasePlans || []).find(plan =>
    ['draft','qa','ready'].includes(plan?.status) &&
    checkpointReady(plan) && !hasPackagedScope(plan));
  if (!plan) return null;
  const label = plan.updateKind === 'hotfix' ? 'Minor update' :
    plan.versionBump === 'major' ? 'Major update' : 'Feature update';
  return { kind: 'release-package', area: 'releases', count: 1, planId: plan.id,
    message: label + ' needs content in Edit package. Add a project or bug fix before resuming time.' };
}

// A commissioned project is not packaged just because development began.
function unpackagedReleaseContent(state, plan) {
  if (state?.ph !== 3 || !plan || !['draft', 'qa', 'ready'].includes(plan.status)) return [];
  const selected = new Set(plan.contentKeys || []);
  return (state.updates || []).filter(item =>
    item.commissionPlanId === plan.id && item.done !== true &&
    !selected.has('u:' + item.id) &&
    (state.jobs?.['u:' + item.id] || state.releaseContent?.['u:' + item.id]));
}

function pendingDecision(state) {
  if (!state?.g || state.over) return null;
  // The unavoidable deadline acknowledgement outranks every normal hand-off.
  const overdue = releaseDeadlineDecision(state);
  if (overdue) return overdue;
  const ceo = pendingCEOEvent(state);
  if (ceo) return { kind: 'ceo-event', area: 'chat', count: 1,
    message: ceo.sender + ' is waiting for a CEO decision in Chat. Choose a response to continue.' };
  const managerRequests = pendingManagerRequests(state);
  if (managerRequests.length) return { kind:'manager-approval', area:'training',
    count:managerRequests.length,
    message:managerRequests.length + ' manager action(s) await CEO authorization. Open Departments → Human Resources → Managers to review.' };
  const hrCases = state.employeeWellbeing?.cases?.filter(item => item.status === 'open') || [];
  if (hrCases.length) return { kind: 'hr-case', area: 'training', count: hrCases.length,
    message: hrCases.length + ' employee wellbeing case(s) need an HR decision before time can resume.' };
  const executivePlan = needsExecutiveApproval(state);
  if (executivePlan) return { kind: 'executive-approval', area: 'brief', planId: executivePlan.id,
    message: 'Review and approve the plan for ' + executivePlan.name + '.' };
  if (state.ph === 3) {
    const streamPlan = (state.releasePlans || []).find(plan=>watchPlanningNeeded(state,plan));
    if (streamPlan) return {kind:'watch-livestream',area:'watch',planId:streamPlan.id,
      message:'Schedule the developer livestream in Departments → Social & Community → Watch before continuing time.'};
  }
  // Treat the major-version package as one commitment. Do not let time start
  // until every selected target is included in Edit package, even when those
  // projects are still in production.
  if (state.ph === 3) {
    const plans = Array.isArray(state.releasePlans) ? state.releasePlans : [];
    for (const plan of plans) {
      const missing = majorPackageDecision(state, plan);
      if (!missing?.length) continue;
      return { kind: 'major-package', area: 'releases', count: missing.length, planId: plan.id,
        message: 'Add all planned content to Edit package to resume time. Missing: ' +
          missing.map(row => row.label + ' ' + row.count + '/' + row.minimum).join(' · ') + '.' };
    }
  }
  const packageChoice = emptyReleasePackageDecision(state);
  if (packageChoice) return packageChoice;
  // Even a nonempty package cannot start the clock while new projects
  // belonging to the same update are waiting outside Edit package.
  if (state.ph === 3) {
    for (const plan of state.releasePlans || []) {
      const missing = unpackagedReleaseContent(state, plan);
      if (missing.length) return { kind: 'release-package', area: 'releases',
        count: missing.length, planId: plan.id,
        message: 'Add ' + missing.length + ' commissioned project' +
          (missing.length === 1 ? '' : 's') + ' to Edit package before resuming time.' };
    }
  }
  const pending = pendingDesignTabs(state);
  const waiting = Object.entries(pending).filter(([, count]) => count > 0);
  if (waiting.length) {
    const [area, count] = waiting[0];
    if(area==='live'){
      const task=pendingLiveDesign(state);
      return {kind:'design',area:task?.area||'releases',count,
        message:'Review the next production stage in '+(task?.label||'Release Planner')+'.'};
    }
    const title = ({tech:'Technology',comm:'Community',qa:'Release QA',
      economy:'Promotion',roster:'Roster'})[area] ||
      area.slice(0,1).toUpperCase()+area.slice(1);
    return { kind: 'design', area, count: waiting.reduce((sum, [, n]) => sum + n, 0),
      message: area === 'economy' && !state.gacha ?
        'Configure Gacha in Launch-a-Game → Promotion to continue.' :
        area==='qa' ? 'Configure the final QA stage in Launch-a-Game → Bug Fixing.' :
        isLaunchAspect(area) ? 'Review '+title+' in Launch-a-Game → Features.' :
        'Review the pending ' + title + ' decision in Launch-a-Game → ' + title + '.' };
  }
  if (state.ph === 1 && state.gacha && !state.jobs.gacha &&
      !Object.keys(state.jobs || {}).some(key => key.startsWith('a:')) &&
      Array.isArray(state.items) && state.items.every(item => item.done)) {
    const roster = launchRosterStatus(state);
    if (!roster.ready) return { kind:'launch', area:'roster',
      message:'Finish the required launch characters in Launch-a-Game → Roster: ' + launchRosterSummary(roster) + '.' };
    return { kind: 'milestone', area: 'overview', message: 'Production complete. Continue from Launch-a-Game → Release Planner.' };
  }
  // Launch QA keeps its completed job as a historical record. The passed
  // flag, not removal of that job, opens the post-production handoff.
  if (state.ph === 2 && state.qa) {
    if (state.mk == null) return { kind: 'launch', area: 'marketing',
      message: 'Choose the launch campaign in Launch-a-Game → Marketing.' };
    if (!state.lw) return { kind: 'launch', area: 'overview',
      message: 'Set a launch date in Launch-a-Game → Release Planner.' };
    const attention = postProductionAttention(state);
    // Like an update, post-QA launch setup pauses for required decisions.
    for (const area of ['banners', 'events']) {
      if (!attention.roster && attention[area]) return { kind:'launch', area, message:attention[area] + '.' };
    }
  }
  if (state.ph === 3) {
    const plans = Array.isArray(state.releasePlans) ? state.releasePlans : [];
    const needsPlan=plans.find(plan=>['draft','qa','ready'].includes(plan?.status)&&
      checkpointRequired(plan)&&!checkpointReady(plan));
    if(needsPlan)return {kind:'major-planning',area:'releases',
      message:'Choose the major update content for '+(needsPlan.name||'this update')+
        ' in Release Planner to start work.'};
    // A feature or major update may have no production left, but still need a
    // required character, weapon, event, cosmetic, feature or promotion. Do
    // not let idle weeks slip by while Release QA is blocked by that decision.
    for (const plan of plans) {
      if (!['draft','qa','ready'].includes(plan?.status)) continue;
      const missing = majorScopeDecision(state,plan,releaseReadiness(state,plan));
      if (!missing?.length) continue;
      const first=missing[0];
      const summary=missing.map(row => row.label + ' ' + row.count + '/' + row.minimum).join(' · ');
      return { kind:'major-scope', area:first.tab, count:missing.length,
        message:'Work on ' + (plan.name || 'the update') +
          ' is finished, but you still need: ' + summary +
          '. Open Live Operations → ' + (first.tab === 'roster' ? 'Roster' :
            first.tab === 'features' ? 'Features' :
            first.tab === 'cosmetics' ? 'Cosmetics' :
            first.tab === 'events' ? 'Events' : 'Promotion') +
          ' to continue to QA.' };
    }
    // A prepared package is an actionable hand-off: pause when its final
    // selected production item is done, so players can explicitly start QA.
    // No QA prompt for empty drafts, running tests or already-tested plans.
    const readyForQA = plans.find(plan => {
      if (!['draft', 'qa', 'ready'].includes(plan?.status) || !hasPackagedScope(plan) ||
          plan.delayCount > 0) return false;
      const readiness = releaseReadiness(state, plan);
      return readiness.contentReady &&
        !readiness.qaPassed && readiness.qa.status === 'idle';
    });
    if (readyForQA) return { kind: 'release-qa', area: 'releases',
      message: 'Everything for ' + (readyForQA.name || 'the update') +
        ' is ready. Open Release Planner to start QA.' };
    // Once Release QA passes, stop for the explicit banner decision and
    // every event's calendar date. Even delayed releases must not
    // skip this post-QA setup checkpoint.
    for (const plan of plans) {
      if (!['draft', 'qa', 'ready'].includes(plan?.status) || !hasPackagedScope(plan)) continue;
      const readiness = releaseReadiness(state, plan);
      if (!readiness.qaPassed) continue;
      const releaseName = plan.name || 'the update';
      if (plan.bannerRequired !== true && readiness.bannerChoice === null)
        return { kind: 'release-setup', area: 'releases',
          message: 'QA passed for ' + releaseName +
            '. Complete banner setup in Release Planner.' };
      if (!readiness.bannersReady)
        return { kind: 'release-setup', area: 'banners',
          message: 'Release QA passed for ' + releaseName +
            '. Choose its banners in Live Operations → Banners.' };
      if (!Number.isSafeInteger(plan.targetWeek) || plan.targetWeek < 1)
        return { kind: 'release-setup', area: 'releases',
          message: 'Release QA passed for ' + releaseName +
            '. Choose its release week in Release Planner.' };
      if (!readiness.eventsReady) {
        const missing = readiness.eventSchedule?.missing || [];
        return { kind: 'release-setup', area: 'events', count: missing.length,
          message: 'Release QA passed for ' + releaseName + ', but ' + missing.length +
            ' packaged event' + (missing.length === 1 ? ' needs' : 's need') +
            ' a date. Set it in Live Operations → Events.' };
      }
    }
    // Manual releases still pause when due. Opted-in automatic releases must
    // continue ticking, so the scheduler can publish on their chosen week.
    const due = plans.find(plan => plan.status === 'ready' &&
      plan.autoPublish !== true && plan.targetWeek &&
      plan.targetWeek <= Math.floor(state.d / 7) + 1);
    if (due) return { kind: 'release', area: 'releases', message: 'Version ' +
      (due.name || '#' + due.id) + ' is ready. Publish it or choose another week.' };
  }
  return null;
}
export { pendingDecision, emptyReleasePackageDecision, unpackagedReleaseContent };
