// Players sometimes request older limited characters and weapons on Social.
// Banner planning uses those actual saved posts as its community-demand signal.
import { previousFeaturedBanner } from './banner-reruns.js';

const DAYS_VISIBLE = 45;
const positive = value => Number.isSafeInteger(value) && value > 0;
const nowWeek = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;

function rerunRequestCandidates(state) {
  if (state?.ph !== 3 || !Array.isArray(state?.bans) || !Array.isArray(state?.items)) return [];
  const now = nowWeek(state), candidates = new Map();
  for (const banner of state.bans) {
    const kind = banner?.kind, itemId = banner?.item;
    if (!['limited', 'weapon'].includes(kind) || !positive(itemId)) continue;
    const previous = previousFeaturedBanner(state, kind, itemId, now);
    if (!previous) continue;
    const item = state.items.find(member => member.id === itemId && member.done && !member.releasePending);
    if (!item) continue;
    // Do not keep asking for a rerun that is already scheduled or running.
    const announced = state.bans.some(other => other !== previous &&
      other.kind === kind && other.item === itemId && other.s >= now &&
      (other.rerun === true || other.rerunOf === previous.id));
    if (announced) continue;
    const key = kind + ':' + itemId;
    const record = { itemId, kind, name: item.n, previousId: previous.id,
      lastWeek: previous.s + previous.w - 1, weeksSince: now - (previous.s + previous.w) };
    if (!candidates.has(key) || candidates.get(key).lastWeek < record.lastWeek)
      candidates.set(key, record);
  }
  return [...candidates.values()].sort((a, b) => b.weeksSince - a.weeksSince ||
    a.itemId - b.itemId);
}

function rerunDemandSignals(state) {
  if (state?.ph !== 3 || !Array.isArray(state.posts)) return [];
  const candidates = rerunRequestCandidates(state), recent = Math.max(0, (state.d || 0) - DAYS_VISIBLE);
  return candidates.map(candidate => {
    const posts = state.posts.filter(post =>
      post.sys === 0 && post.topic === 'banner' && post.rerunItemId === candidate.itemId &&
      post.rerunKind === candidate.kind && Number.isSafeInteger(post.day) &&
      post.day >= recent && post.day <= state.d);
    if (!posts.length) return null;
    const engagement = posts.reduce((total, post) =>
      total + (Math.max(0, post.likes || 0) + Math.max(0, post.reposts || 0)), 0);
    const latest = [...posts].sort((a, b) => b.day - a.day || b.id - a.id)[0];
    return { ...candidate, requests: posts.length, engagement, lastRequestDay: latest.day,
      example: latest.t, author: latest.author,
      demand: engagement >= 1200 || posts.length >= 3 ? 'High' :
        engagement >= 350 || posts.length >= 2 ? 'Growing' : 'Some interest' };
  }).filter(Boolean).sort((a, b) => b.requests - a.requests ||
    b.engagement - a.engagement || b.lastRequestDay - a.lastRequestDay);
}

export { rerunRequestCandidates, rerunDemandSignals, DAYS_VISIBLE };
