// Rerun timing is measured from the last featured appearance, not the
// character's original release date. Keep the original Limited/Weapon type so
// existing banner slots, pity rules, and sales attribution remain unchanged.
const FEATURED_KINDS = new Set(['limited', 'weapon']);
const positive = value => Number.isSafeInteger(value) && value > 0;
const weekOf = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const round = (value, places = 2) => Number(value.toFixed(places));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function realBanner(state, banner) {
  if (!positive(banner?.id) || !FEATURED_KINDS.has(banner.kind) ||
      !positive(banner.item) || !positive(banner.s) || !positive(banner.w)) return false;
  const planId = banner.releasePlanId || banner.planningPlanId;
  // A canceled or still-unpublished update must not establish rerun history.
  if (planId && !(state?.releasePlans || []).some(plan =>
    plan.id === planId && plan.status === 'published')) return false;
  return true;
}

function featuredBefore(state, kind, itemId, excludeId) {
  if (!FEATURED_KINDS.has(kind) || !positive(itemId)) return false;
  return (state?.bans || []).some(banner =>
    realBanner(state, banner) && banner.id !== excludeId &&
    banner.kind === kind && banner.item === itemId);
}

function previousFeaturedBanner(state, kind, itemId, startWeek, excludeId) {
  if (state?.ph !== 3 || !FEATURED_KINDS.has(kind) ||
      !positive(itemId) || !positive(startWeek)) return null;
  const now = weekOf(state);
  return (state?.bans || []).filter(banner =>
    realBanner(state, banner) && banner.id !== excludeId &&
    banner.kind === kind && banner.item === itemId &&
    banner.s <= now && banner.s + banner.w <= startWeek &&
    banner.s < startWeek)
    .sort((a, b) => (b.s + b.w) - (a.s + a.w) || b.id - a.id)[0] || null;
}

function rerunForecast(state, banner, excludeId = banner?.id) {
  const itemId = banner?.item ?? banner?.pool?.[0];
  const previous = previousFeaturedBanner(state, banner?.kind, itemId, banner?.s, excludeId);
  if (!previous) return null;
  const gapWeeks = banner.s - (previous.s + previous.w);
  let label, salesMultiplier, satisfaction;
  if (gapWeeks < 8) {
    label = 'Too soon';
    salesMultiplier = .73 + gapWeeks * .03; // players are tired of seeing the same feature
    satisfaction = -3.2 + gapWeeks * .28;
  } else if (gapWeeks <= 28) {
    label = 'Good timing';
    salesMultiplier = 1.08 + .04 * (1 - Math.abs(gapWeeks - 18) / 11);
    satisfaction = 1.5;
  } else if (gapWeeks <= 48) {
    label = 'Long wait';
    // Initial pent-up interest is high; after too long, players move on.
    salesMultiplier = 1.18 - (gapWeeks - 29) * .015;
    satisfaction = -1 - (gapWeeks - 29) * .15;
  } else {
    label = 'Very late';
    salesMultiplier = clamp(.88 - (gapWeeks - 49) * .008, .65, .88);
    satisfaction = clamp(-4.1 - (gapWeeks - 49) * .07, -6, -4.1);
  }
  return { previous, gapWeeks, label, salesMultiplier: round(salesMultiplier, 3),
    satisfaction: round(satisfaction, 1) };
}

function rerunSalesPercent(forecast) {
  return forecast ? Math.round((forecast.salesMultiplier - 1) * 100) : 0;
}

export { featuredBefore, previousFeaturedBanner, rerunForecast, rerunSalesPercent };
