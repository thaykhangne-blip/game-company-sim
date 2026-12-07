import { getEventPreset } from './live-content-catalog.js';

const CALENDAR_WEEKS = 8;
const MAX_SCHEDULE_AHEAD = 52;
const currentWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const positive = number => Number.isSafeInteger(number) && number > 0;
const plans = state => Array.isArray(state?.releasePlans) ? state.releasePlans : [];
const isEvent = update => update?.type === 'event';
const eventCategory = update => update?.eventCategory === 'flagship' ||
  getEventPreset(update?.presetId)?.category === 'flagship' ? 'flagship' : 'general';
const eventDuration = update => eventCategory(update) === 'flagship' ? 4 : 2;
function eventOwner(state, update) {
  if (!isEvent(update)) return null;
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
function eventSchedule(state, updateId) {
  const row = eventRows(state).find(row => row.update.id === updateId);
  if (!row) return { ok: false, error: 'Event or release plan not found.' };
  const { update, plan } = row;
  // If a version is delayed, its events shift with the actual publication
  // rather than silently running before the content becomes available.
  const start = positive(update.eventStartWeek)
    ? Math.max(update.eventStartWeek,plan.targetWeek || 0,plan.publishedWeek || 0)
    : plan.status === 'published' ? plan.publishedWeek || update.completed || null : null;
  const min = Math.max(currentWeek(state), plan.targetWeek || 0,
    plan.status === 'published' ? plan.publishedWeek || 0 : 0);
  const locked = plan.status === 'published' && positive(start) && currentWeek(state) >= start;
  return { ok: true, ...row, start, min, locked };
}
function setEventWeek(state, updateId, week) {
  const row = eventSchedule(state, updateId);
  if (state?.ph !== 3 || !row.ok) return { ok: false, error: row.error || 'Live event scheduling starts after launch.' };
  if (!['draft','qa','ready','published'].includes(row.plan.status) || row.locked)
    return { ok: false, error: 'An event already underway cannot be rescheduled.' };
  if (!positive(week) || week < row.min || week > currentWeek(state) + MAX_SCHEDULE_AHEAD)
    return { ok: false, error: 'Choose a week after the planned release, within the next year.' };
  row.update.eventStartWeek = week;
  return { ok: true, week, update: row.update };
}
function clearEventWeek(state, updateId) {
  const row = eventSchedule(state, updateId);
  if (state?.ph !== 3 || !row.ok || row.locked) return { ok: false, error: 'This event cannot be moved.' };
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
  if (!positive(planId) || !positive(skill) || skill > 5) return null;
  const plan = plans(state).find(plan => plan.id === planId && ['draft','qa','ready'].includes(plan.status));
  if (!plan) return null;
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
  if (proposal.some(item => item.week > currentWeek(state) + MAX_SCHEDULE_AHEAD)) return null;
  return { planId, proposal, note: skill >= 4 ?
    'Your advisor spaces activities to keep player interest steady and gives the flagship a headline window.' :
    'Your advisor has prepared a compact schedule. Review spacing to avoid overloading players.' };
}
function applyAdvisorEventSchedule(state, proposal) {
  if (!proposal || !Array.isArray(proposal.proposal) || !proposal.proposal.length ||
      new Set(proposal.proposal.map(item => item.updateId)).size !== proposal.proposal.length)
    return { ok: false, error: 'No valid advisor schedule.' };
  // Prevalidate the entire batch before changing a single scheduled date.
  for (const item of proposal.proposal) {
    const row = eventSchedule(state, item.updateId);
    if (!row.ok || row.plan.id !== proposal.planId || row.locked ||
        !positive(item.week) || item.week < row.min || item.week > currentWeek(state) + MAX_SCHEDULE_AHEAD)
      return { ok: false, error: 'The advisor schedule includes an unavailable week or event.' };
  }
  for (const item of proposal.proposal) {
    const result = setEventWeek(state, item.updateId, item.week);
    if (!result.ok) return result;
  }
  return { ok: true, count: proposal.proposal.length };
}
function activeLiveEvents(state) {
  const week = currentWeek(state);
  return eventRows(state).filter(({ update, plan, duration }) => {
    if (!update.done || plan.status !== 'published') return false;
    const start = positive(update.eventStartWeek)
      ? Math.max(update.eventStartWeek,plan.publishedWeek || 0)
      : plan.publishedWeek || update.completed;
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
  if (!Array.isArray(state?.updates)) return true;
  return state.updates.every(update => !isEvent(update) ||
    (!update.eventCategory || ['general','flagship'].includes(update.eventCategory)) &&
    (update.eventStartWeek == null || positive(update.eventStartWeek) && update.eventStartWeek <= 1000000) &&
    (update.commissionPlanId == null || positive(update.commissionPlanId))) &&
    plans(state).every(plan => validFlagshipPackage(state,plan.id, plan.contentKeys || []));
}
export { CALENDAR_WEEKS, currentWeek, eventCategory, eventOwner, eventRows,
  assignedFlagships, eventSchedule, setEventWeek, clearEventWeek,
  validFlagshipPackage, proposeAdvisorEventSchedule, applyAdvisorEventSchedule,
  activeLiveEvents, eventAcquisitionBonus, validateEventCalendarState };
