import { BANNER_TYPES, bannerState } from './banners.js';

// Six adjacent in-game weeks mirror the reference calendar's column layout.
// This is a presentation-only projection: banners retain their real start
// weeks, durations, state, rates and release-plan associations.
const TIMELINE_WEEKS = 6;
const currentWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;

function kindOf(state, banner) {
  if (BANNER_TYPES.some(type => type.id === banner.kind)) return banner.kind;
  const featured = (state.items || []).find(item => item.id === banner.item);
  return featured?.t?.[1] === 'w' ? 'weapon' : 'limited';
}

function bannerTimeline(state, requestedWeek = currentWeek(state), scope = 'all') {
  const now = currentWeek(state);
  const startWeek = Number.isSafeInteger(requestedWeek) && requestedWeek >= now ? requestedWeek : now;
  const endWeek = startWeek + TIMELINE_WEEKS - 1;
  const current = [], history = [], unavailable = [];
  const plan = scope === 'version' && state.ph === 3 ?
    (state.releasePlans || []).find(plan => ['draft', 'qa', 'ready'].includes(plan.status)) : null;
  // Previous-version lineups remain on Overview but never appear in the
  // current version's calendar, even if the old banner is still running.
  const banners = scope === 'version' && state.ph === 3 ?
    (state.bans || []).filter(banner => !!plan &&
      (banner.releasePlanId === plan.id || banner.planningPlanId === plan.id ||
        (plan.bannerIds || []).includes(banner.id))) : state?.bans || [];
  for (const banner of banners) {
    const status = bannerState(state, banner);
    const item = { banner, status, kind: kindOf(state, banner) };
    if (status === 'ended') history.push(item);
    else if (status === 'active' || status === 'scheduled') current.push(item);
    else unavailable.push(item);
  }
  current.sort((a, b) => a.banner.s - b.banner.s || a.banner.id - b.banner.id);
  history.sort((a, b) => (b.banner.s + (b.banner.w || 0)) - (a.banner.s + (a.banner.w || 0)) ||
    b.banner.id - a.banner.id);
  let lastRelevantWeek = endWeek;
  for (const { banner, kind } of current) {
    const persistent = BANNER_TYPES.some(type => type.id === kind && type.persistent);
    const last = persistent ? banner.s : banner.s + banner.w - 1;
    if (Number.isFinite(last)) lastRelevantWeek = Math.max(lastRelevantWeek, last);
  }
  const rows = BANNER_TYPES.flatMap(type => {
    const entries = current.filter(item => item.kind === type.id).flatMap(item => {
      const { banner } = item;
      const stop = type.persistent ? Infinity : banner.s + banner.w; // exclusive
      const shownStart = Math.max(startWeek, banner.s);
      const shownStop = Math.min(endWeek + 1, stop);
      if (shownStop <= shownStart) return [];
      return [{ ...item, startColumn: shownStart - startWeek + 2,
        span: shownStop - shownStart, continuesBefore: banner.s < startWeek,
        continuesAfter: stop > endWeek + 1 }];
    });
    if (type.id !== 'limited') return [{ type, entries, slot: 0 }];
    // Split overlapping limited characters into two visible lanes instead of
    // stacking their cards in the same CSS grid cell.
    const slots = [[], []], ends = [-Infinity, -Infinity];
    for (const entry of entries) {
      const first = ends.findIndex(end => end <= entry.banner.s);
      const preferred = entry.banner.slot;
      const slot = (preferred===0||preferred===1) && ends[preferred] <= entry.banner.s ?
        preferred : first < 0 ? 1 : first;
      slots[slot].push(entry);
      ends[slot] = entry.banner.s + entry.banner.w;
    }
    // Keep the optional second lane visible while planning, even if it is
    // still empty. The player can drop either a rerun or a new Limited 5★.
    return slots.map((items, slot) => ({ type, entries: items, slot }));
  });
  const nextScheduledWeek = current.filter(item => item.banner.s > endWeek)
    .reduce((minimum, item) => Math.min(minimum, item.banner.s), Infinity);
  return {
    currentWeek: now, startWeek, endWeek, rows, current, history, unavailable,
    hasPrevious: startWeek > now, hasNext: lastRelevantWeek > endWeek,
    nextScheduledWeek: Number.isFinite(nextScheduledWeek) ? nextScheduledWeek : null,
    weekNumbers: Array.from({ length: TIMELINE_WEEKS }, (_, index) => startWeek + index)
  };
}

export { TIMELINE_WEEKS, currentWeek, bannerTimeline };
