// Framework categories apply to the whole roster. A confirmed edit starts a new
// roster while keeping the studio, finances and unrelated production intact.
function resetRosterForFramework(state) {
  const removed = {
    items: Array.isArray(state.items) ? state.items.length : 0,
    banners: Array.isArray(state.bans) ? state.bans.length : 0,
    jobs: 0
  };
  state.items = [];
  for (const key of Object.keys(state.jobs || {})) {
    if (key === 'roster' || key.startsWith('r:')) {
      delete state.jobs[key];
      removed.jobs++;
    }
  }
  state.bans = [];
  state.act = 0;
  state.activeBannerIds = [];
  state.hype = 0;
  state.bannerRevenue = 0;
  if (state.ui) for (const key of ['err', 'bs', 'bi', 'bw', 'rosterError', 'rosterDraft', 'bannerError', 'bannerMessage']) delete state.ui[key];
  // IDs stay monotonic so old references cannot point to newly commissioned items.
  return removed;
}

export { resetRosterForFramework };
