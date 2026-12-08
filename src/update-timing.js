// New UI-created updates select a release week during commissioning. Historic
// unscheduled plans remain loadable without changing old release rules.
const MIN_UPDATE_LEAD_WEEKS = 6;
const MAX_UPDATE_LEAD_WEEKS = 52;
const gameWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const minimumUpdateWeek = state => gameWeek(state) + MIN_UPDATE_LEAD_WEEKS;
const round = n => Number(n.toFixed(2));
function updateTiming(state, plan, publishedWeek = gameWeek(state)) {
  if (!Number.isSafeInteger(plan?.minimumReleaseWeek) ||
      !Number.isSafeInteger(plan?.createdWeek) || !Number.isSafeInteger(plan?.targetWeek)) return null;
  const plannedWeeks = Math.max(0, plan.targetWeek - plan.createdWeek - (plan.announcedDelayWeeks || 0));
  const actualWeeks = Math.max(0, publishedWeek - plan.createdWeek);
  // Longer pre-production improves polish, with diminishing returns. Long
  // waits and real delays reduce patience, even when the art is excellent.
  const polish = round(Math.min(2.4, Math.max(0, plannedWeeks - MIN_UPDATE_LEAD_WEEKS) * .24));
  const patience = round(Math.min(3, Math.max(0, actualWeeks - 7) * .16));
  return { plannedWeeks, actualWeeks, polish, patience, net: round(polish - patience) };
}
export { MIN_UPDATE_LEAD_WEEKS, MAX_UPDATE_LEAD_WEEKS, gameWeek, minimumUpdateWeek, updateTiming };
