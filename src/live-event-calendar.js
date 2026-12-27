import { getEventPreset } from './live-content-catalog.js';

const CALENDAR_WEEKS = 8;
const MAX_SCHEDULE_AHEAD = 52;
export const MAX_EVENT_WEEK = 1000000;
// A launch dated more than a year out must still have an editable calendar.
export function eventCalendarLimit(state) {
  const now=currentWeek(state);
  const anchor=state.ph===2 && positive(state.lw) ? Math.max(now,state.lw) : now;
  return Math.min(MAX_EVENT_WEEK,anchor+MAX_SCHEDULE_AHEAD);
}
const currentWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const positive = number => Number.isSafeInteger(number) && number > 0;
const plans = state => Array.isArray(state?.releasePlans) ? state.releasePlans : [];
const isEvent = update => update?.type === 'event';
const isLaunchEvent = update => isEvent(update) && update.launchEvent === true;
// Launch-scoped content uses a virtual release, not a persistent post-launch
// release plan: id 0 is never a valid Live Operations plan identifier.
function launchEventPlan(state) {
  if (!state || ![1,2,3].includes(state.ph)) return null;
  const published = state.ph === 3;
  return { id:0, name:'Initial launch', status: published ? 'published' : 'draft',
    targetWeek:positive(state.lw) ? state.lw : null,
    ...(published ? { publishedWeek: state.launchPublishedWeek || state.lw || currentWeek(state) } : {}),
    contentKeys:(state.updates || []).filter(isLaunchEvent).map(update => 'u:' + update.id) };
}
function eventPlanningPlan(state) {
  if (state?.ph !== 3) return launchEventPlan(state);
  return plans(state).find(plan => ['draft','qa','ready'].includes(plan.status)) || null;
}
/**
 * Event dates can be assigned only after the containing release date is fixed:
 * initial launch: post-production + launch week; live: planned update week.
 * Published live versions may retain their dates for future, not-yet-started
 * events. Existing saved schedules remain visible/readable in all phases.
 */
function eventSchedulingPermission(state, plan) {
  if (!plan) return { ok:false, error:'Create an update before scheduling events.' };
  if (plan.id === 0) {
    if (state?.ph !== 2)
      return { ok:false, error:'Launch events can be scheduled only during Post-production.' };
    if (!positive(state.lw))
      return { ok:false, error:'Set a launch date in Launch-a-Game → Release Planner before scheduling events.' };
    return { ok:true };
  }
  if (state?.ph !== 3)
    return { ok:false, error:'Live update events can be scheduled only after the game launches.' };
  if (!['draft','qa','ready','published'].includes(plan.status))
    return { ok:false, error:'This update is no longer open for event scheduling.' };
  if (!positive(plan.targetWeek) && !(plan.status === 'published' && positive(plan.publishedWeek)))
    return { ok:false, error:'Set the update release date in Release Planner before scheduling events.' };
  return { ok:true };
}
const eventCategory = update => update?.eventCategory === 'flagship' ||
  getEventPreset(update?.presetId)?.category === 'flagship' ? 'flagship' : 'general';
const eventDuration = update => eventCategory(update) === 'flagship' ? 4 : 2;
function eventOwner(state, update) {
  if (!isEvent(update)) return null;
  if (isLaunchEvent(update)) return launchEventPlan(state);
  // Package ownership wins over the original commission plan. This also lets
  // an unfinished legacy commission be reassigned after cancelling a draft.
  return plans(state).find(plan => plan.status !== 'cancelled' &&
    (plan.contentKeys || []).includes('u:' + update.id)) ||
    plans(state).find(plan => plan.id === update.commissionPlanId && plan.status !== 'cancelled') || null;
}
function eventRows(state) {
  return (state?.updates || []).filter(isEvent).map(update => ({
    update, plan: eventOwner(state, update), category: eventCategory(update),
    duration: eventDuration(update)
  })).filter(row => row.plan);
}
function assignedFlagships(state, planId) {
  return eventRows(state).filter(row => row.plan.id === planId && row.category === 'flagship');
}
// Final post-QA release setup must explicitly date every event included in
// this version's package. Unpackaged commissions never block publication.
// Old or past-due dates are not silently moved into a released event calendar.
function releaseEventScheduleStatus(state, plan) {
  const included = (plan?.contentKeys || []).filter(key => /^u:[1-9]\d*$/.test(key));
  const events = included.map(key => (state?.updates || []).find(update =>
    update.id === Number(key.slice(2)) && update.type === 'event')).filter(Boolean);
  const earliest = Math.max(currentWeek(state), positive(plan?.targetWeek) ? plan.targetWeek : 0);
  const missing = events.filter(update => !positive(update.eventStartWeek) ||
    update.eventStartWeek < earliest);
  return { ready: missing.length === 0, count: events.length,
    scheduled: events.length - missing.length,
    missing: missing.map(update => ({ id: update.id, name: update.name })) };
}

function eventSchedule(state, updateId) {
  const row = eventRows(state).find(row => row.update.id === updateId);
  if (!row) return { ok: false, error: 'Event or release plan not found.' };
  return eventTiming(state, row);
}

// Reuse the resolved owner when displaying an entire calendar or its history.
export function eventTiming(state, row) {
  const { update, plan } = row;
  // If a version is delayed, its events shift with the actual publication
  // rather than silently running before the content becomes available.
  const base = positive(update.eventStartWeek)
    ? Math.max(update.eventStartWeek,plan.targetWeek || 0,plan.publishedWeek || 0)
    : plan.status === 'published' ? plan.publishedWeek || update.completed || null : null;
  // Incomplete launch events become playable only once their stage QA passes.
  // When development runs late, move their full duration forward.
  const start = isLaunchEvent(update) && positive(base) && update.done ?
    Math.max(base,update.completed || 0) : base;
  const min = Math.max(currentWeek(state), plan.targetWeek || 0,
    plan.status === 'published' ? plan.publishedWeek || 0 : 0);
  const locked = plan.status === 'published' && positive(start) &&
    currentWeek(state) >= start && (!isLaunchEvent(update) || !!update.done);
  return { ok: true, ...row, start, min, locked };
}
function setEventWeek(state, updateId, week) {
  const row = eventSchedule(state, updateId);
  if (!row.ok) return { ok:false, error:row.error || 'Event not found.' };
  const permission = eventSchedulingPermission(state,row.plan);
  if (!permission.ok) return permission;
  if (!['draft','qa','ready','published'].includes(row.plan.status) || row.locked)
    return { ok: false, error: 'An event already underway cannot be rescheduled.' };
  if (!positive(week) || week < row.min || week > eventCalendarLimit(state))
    return { ok: false, error: 'Choose a week from '+row.min+' through '+eventCalendarLimit(state)+'.' };
  row.update.eventStartWeek = week;
  return { ok: true, week, update: row.update };
}
function clearEventWeek(state, updateId) {
  const row = eventSchedule(state, updateId);
  if (!row.ok || row.locked)
    return { ok: false, error: 'This event cannot be moved.' };
  const permission = eventSchedulingPermission(state,row.plan);
  if (!permission.ok) return permission;
  delete row.update.eventStartWeek;
  return { ok: true };
}
// A single update version may contain no more than one flagship. General
// activities remain unlimited and do not consume its flagship slot.
function validFlagshipPackage(state, planId, keys) {
  return (state?.updates || []).filter(update => isEvent(update) &&
    eventCategory(update) === 'flagship' && keys.includes('u:' + update.id)).length <= 1;
}
function proposeAdvisorEventSchedule(state, planId, skill) {
  if ((!positive(planId) && planId !== 0) || !positive(skill) || skill > 5) return null;
  const plan = planId === 0 && [1,2].includes(state?.ph) ? launchEventPlan(state) :
    plans(state).find(plan => plan.id === planId && ['draft','qa','ready'].includes(plan.status));
  if (!plan || !eventSchedulingPermission(state,plan).ok) return null;
  const rows = eventRows(state).filter(row => row.plan.id === planId && !eventSchedule(state,row.update.id).locked);
  if (!rows.length) return null;
  const start = Math.max(currentWeek(state), plan.targetWeek || 0);
  const interval = skill >= 4 ? 2 : 1;
  let offset = 0;
  const proposal = rows.sort((a,b) =>
    (a.category === 'flagship' ? -1 : 1) - (b.category === 'flagship' ? -1 : 1) || a.update.id - b.update.id)
    .map(row => {
      const startWeek = start + offset;
      offset += row.category === 'flagship' ? 3 : interval;
      return { updateId: row.update.id, week: startWeek };
    });
  if (proposal.some(item => item.week > eventCalendarLimit(state))) return null;
  return { planId, proposal, note: skill >= 4 ?
    'Your advisor spaces activities to keep player interest steady and gives the flagship a headline window.' :
    'Your advisor has prepared a compact schedule. Review spacing to avoid overloading players.' };
}
export function applyEventDates(state, proposal) {
  if (!proposal || !Array.isArray(proposal.proposal) || !proposal.proposal.length ||
      new Set(proposal.proposal.map(item => item.updateId)).size !== proposal.proposal.length)
    return { ok: false, error: 'No valid event schedule.' };
  // Prevalidate the entire batch before changing a single scheduled date.
  for (const item of proposal.proposal) {
    const row = eventSchedule(state, item.updateId);
    if (!row.ok || row.plan.id !== proposal.planId || row.locked ||
        !eventSchedulingPermission(state,row.plan).ok ||
        !positive(item.week) || item.week < row.min || item.week > eventCalendarLimit(state))
      return { ok: false, error: 'The schedule includes an unavailable week or event.' };
  }
  for (const item of proposal.proposal) {
    const result = setEventWeek(state, item.updateId, item.week);
    if (!result.ok) return result;
  }
  return { ok: true, count: proposal.proposal.length };
}
function activeLiveEvents(state) {
  if (state?.ph !== 3) return [];
  const week = currentWeek(state);
  return eventRows(state).filter(row => {
    const { update, plan, duration } = row;
    if (!update.done || plan.status !== 'published') return false;
    const start = eventTiming(state, row).start;
    return positive(start) && week >= start && week < start + duration;
  });
}
function eventAcquisitionBonus(state) {
  const active = activeLiveEvents(state);
  // Meaningful event activity drives discovery after the scheduled start.
  return Math.min(.08, active.reduce((total, entry) =>
    total + (entry.category === 'flagship' ? .04 : .012), 0));
}
function validateEventCalendarState(state) {
  if (state?.launchPublishedWeek != null &&
      (!positive(state.launchPublishedWeek) || state.launchPublishedWeek > currentWeek(state))) return false;
  if (!Array.isArray(state?.updates)) return true;
  const launch = state.updates.filter(isLaunchEvent);
  if (launch.filter(update => eventCategory(update) === 'flagship').length > 1) return false;
  return state.updates.every(update =>
    (update.launchEvent == null || update.launchEvent === true &&
      isEvent(update) && update.commissionPlanId == null) &&
    (!isEvent(update) ||
      (!update.eventCategory || ['general','flagship'].includes(update.eventCategory)) &&
      (update.eventStartWeek == null || positive(update.eventStartWeek) && update.eventStartWeek <= MAX_EVENT_WEEK) &&
      (update.commissionPlanId == null || positive(update.commissionPlanId)))) &&
    plans(state).every(plan => validFlagshipPackage(state,plan.id, plan.contentKeys || []));
}
export { CALENDAR_WEEKS, MAX_SCHEDULE_AHEAD, currentWeek, eventCategory, isLaunchEvent, launchEventPlan, eventPlanningPlan, eventOwner, eventRows,
  assignedFlagships, releaseEventScheduleStatus, eventSchedule, eventSchedulingPermission, setEventWeek, clearEventWeek,
  validFlagshipPackage, proposeAdvisorEventSchedule, applyEventDates as applyAdvisorEventSchedule,
  activeLiveEvents, eventAcquisitionBonus, validateEventCalendarState };
