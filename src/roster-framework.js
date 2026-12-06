import { reconcileReleasePlanning } from './release-planning.js';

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
  for (const [key, content] of Object.entries(state.releaseContent || {})) {
    if (content.jobKey?.startsWith('r:')) delete state.releaseContent[key];
  }
  state.act = 0;
  state.activeBannerIds = [];
  state.hype = 0;
  state.bannerRevenue = 0;
  reconcileReleasePlanning(state);
  if (state.ui) for (const key of ['err', 'bs', 'bi', 'bw', 'rosterError', 'rosterDraft', 'bannerError', 'bannerMessage']) delete state.ui[key];
  // IDs stay monotonic so old references cannot point to newly commissioned items.
  return removed;
}

export { resetRosterForFramework };
