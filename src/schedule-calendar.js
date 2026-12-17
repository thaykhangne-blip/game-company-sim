// Only explicit paging should move the editor away from its release week.
// Keep that UI state out of saves and discard it on navigation or a new date.
const pages = new WeakMap();

export function resetSchedulePage(state) {
  pages.delete(state);
}

export function schedulePage(state, kind, plan) {
  const key = [kind, plan?.id, plan?.targetWeek].join(':');
  let page = pages.get(state);
  if (page?.key !== key) {
    page = { key, week: null };
    pages.set(state, page);
  }
  return page;
}

export function scheduleWindow(now, plan, requestedWeek) {
  const target = plan?.targetWeek;
  const releaseWeek = Number.isSafeInteger(target) && target > 0 ? target : null;
  const firstWeek = releaseWeek ?? now;
  const startWeek = Number.isSafeInteger(requestedWeek) ? Math.max(1, requestedWeek) : firstWeek;
  return { releaseWeek, firstWeek, startWeek, isInitial: startWeek === firstWeek,
    hasPrevious: startWeek > 1 };
}
