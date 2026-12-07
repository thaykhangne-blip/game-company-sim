import { generatePost } from './social-model.js';
import { migrateSocialPublicity } from './social-publicity.js';
import { recordFinance } from './finance-model.js';

// In-game event run once on publication, not when merely editing or drafting.
// A livestream raises temporary community hype and generates real simulated
// audience engagement. It is optional and costs nothing if not selected.
const LIVESTREAM_COST = 8000;
const LIVESTREAM_HYPE = 14;
const finite = value => typeof value === 'number' && Number.isFinite(value);
function livestreamQuote(state, enabled) {
  if (!enabled) return { enabled: false, cost: 0, hype: 0, viewers: 0 };
  const players = finite(state?.mau) ? Math.max(0, state.mau) : 0;
  return { enabled: true, cost: LIVESTREAM_COST, hype: LIVESTREAM_HYPE,
    viewers: Math.min(50000, Math.max(600, Math.round(players * .18 + 1200))) };
}
function hostReleaseLivestream(state, release) {
  if (!state || !release?.version || !release?.name || !Array.isArray(state.posts) ||
      !finite(state.cash) || state.cash < LIVESTREAM_COST) return null;
  const quote = livestreamQuote(state, true);
  const message = '🔴 LIVE: ' + release.name + ' · Version ' + release.version +
    ' is here! Join our developer livestream for a first look at the update and the new content.';
  const post = generatePost(state, message, 1, 'release',
    { system: true, engagement: true, reach: quote.viewers });
  if (!post) return null;
  migrateSocialPublicity(state);
  state.cash -= quote.cost;
  recordFinance(state, -quote.cost, 'expense', 'Live marketing',
    'Release livestream for version ' + release.version);
  state.socialPublicity.hype = Math.min(100,
    Math.round((state.socialPublicity.hype + quote.hype) * 100) / 100);
  state.socialPublicity.lastDecayDay = state.d;
  state.socialPublicity.lastGain = quote.hype;
  state.socialPublicity.lastReach = quote.viewers;
  state.socialPublicity.totalPosts += 1;
  return { cost: quote.cost, hype: quote.hype, viewers: quote.viewers, postId: post.id };
}
export { LIVESTREAM_COST, LIVESTREAM_HYPE, livestreamQuote, hostReleaseLivestream };
