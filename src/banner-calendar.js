import { scheduleWindow } from './schedule-calendar.js';
import { pendingReleasePlan } from './release-planning.js';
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

export function bannerCalendarPlan(state, scope) {
  if (state.ph === 2) return { id: 0, targetWeek: state.lw };
  return state.ph === 3 && scope === 'version' ? pendingReleasePlan(state) : null;
}

function bannerTimeline(state, requestedWeek, scope = 'all', plan = bannerCalendarPlan(state, scope)) {
  const now = currentWeek(state);
  const range = scheduleWindow(now, plan, requestedWeek);
  const { startWeek } = range;
  const endWeek = startWeek + TIMELINE_WEEKS - 1;
  const current = [], history = [], unavailable = [];
  const belongsToCurrent= banner=>!!plan &&
    (banner.releasePlanId===plan.id || banner.planningPlanId===plan.id ||
      (plan.bannerIds||[]).includes(banner.id));
  // Earlier release banners still occupying one of the two Limited/Weapon
  // lanes must be visible in the current-version calendar. Otherwise the
  // first Weapon draft can appear to overlap an empty row.
  const banners = scope === 'version' && state.ph === 3 ?
    (state.bans || []).filter(banner => !!plan && (
      belongsToCurrent(banner) ||
      ['limited','weapon'].includes(kindOf(state,banner)) &&
      ['scheduled','active'].includes(bannerState(state,banner)) &&
      banner.s <= endWeek && banner.s + banner.w > startWeek
    )) : state?.bans || [];
  for (const banner of banners) {
    const status = bannerState(state, banner);
    const item = { banner, status, kind: kindOf(state, banner),
      outsideVersion: scope==='version' && !belongsToCurrent(banner) };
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
    if (!['limited', 'weapon'].includes(type.id)) return [{ type, entries, slot: 0 }];
    // Limited characters and weapons each have an optional second lane.
    // Keep their parallel placements in distinct calendar rows.
    const slots = [[], []], ends = [-Infinity, -Infinity];
    for (const entry of entries) {
      const first = ends.findIndex(end => end <= entry.banner.s);
      const preferred = entry.banner.slot;
      const slot = (preferred===0||preferred===1) && ends[preferred] <= entry.banner.s ?
        preferred : first < 0 ? 1 : first;
      slots[slot].push(entry);
      ends[slot] = entry.banner.s + entry.banner.w;
    }
    // Keep both lanes visible, including the optional rerun/new 5-star row.
    return slots.map((items, slot) => ({ type, entries: items, slot }));
  });
  const nextScheduledWeek = current.filter(item => item.banner.s > endWeek)
    .reduce((minimum, item) => Math.min(minimum, item.banner.s), Infinity);
  return {
    currentWeek: now, ...range, endWeek, rows, current, history, unavailable,
    hasNext: lastRelevantWeek > endWeek,
    nextScheduledWeek: Number.isFinite(nextScheduledWeek) ? nextScheduledWeek : null,
    weekNumbers: Array.from({ length: TIMELINE_WEEKS }, (_, index) => startWeek + index)
  };
}

export { TIMELINE_WEEKS, currentWeek, bannerTimeline };
