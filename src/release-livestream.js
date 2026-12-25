import { projectCash } from './company-resources.js';
import { generatePost } from './social-model.js';
import { migrateSocialPublicity } from './social-publicity.js';
import { recordFinance } from './finance-model.js';

// In-game event run once on publication, not when merely editing or drafting.
// A livestream raises temporary community hype and generates real simulated
// audience engagement. It is optional and costs nothing if not selected.
const LIVESTREAM_COST = 8000;
const LIVESTREAM_HYPE = 14;
const SHOWCASE_HYPE = 7;
const finite = value => typeof value === 'number' && Number.isFinite(value);
function livestreamQuote(state, enabled) {
  if (!enabled) return { enabled: false, cost: 0, hype: 0, viewers: 0 };
  const players = finite(state?.mau) ? Math.max(0, state.mau) : 0;
  return { enabled: true, cost: LIVESTREAM_COST, hype: LIVESTREAM_HYPE,
    viewers: Math.min(50000, Math.max(600, Math.round(players * .18 + 1200))) };
}
// Award the organic premiere buzz even when the studio cannot afford paid
// livestream promotion. The caller is responsible for firing this only once.
function grantVideoHype(state,gain,viewers=0){
  if(!state||!Number.isSafeInteger(state.d)||state.d<0)return 0;
  const publicity=migrateSocialPublicity(state);
  const before=finite(publicity.hype)?Math.max(0,Math.min(100,publicity.hype)):0;
  const after=Math.min(100,Math.round((before+Math.max(0,gain))*100)/100);
  publicity.hype=after;
  publicity.lastDecayDay=state.d;
  publicity.lastGain=Math.round((after-before)*100)/100;
  publicity.lastReach=Math.max(0,Math.round(finite(viewers)?viewers:0));
  return publicity.lastGain;
}
function grantLivestreamHype(state,viewers=0){
  return grantVideoHype(state,LIVESTREAM_HYPE,viewers);
}
function grantShowcaseHype(state,viewers=0){
  return grantVideoHype(state,SHOWCASE_HYPE,viewers);
}
function hostReleaseLivestream(state, release) {
  if (!state || !release?.version || !release?.name || !Array.isArray(state.posts) ||
      !finite(state.cash) || projectCash(state) < LIVESTREAM_COST) return null;
  const quote = livestreamQuote(state, true);
  const message = release.type==='launch' ?
    '🔴 LIVE: '+release.name+' is out now! Meet the launch heroes on our developer livestream.' :
    '🔴 LIVE: ' + release.name + ' · Version ' + release.version +
    ' is here! Join our developer livestream for a first look at the update and the new content.';
  const post = generatePost(state, message, 1, 'release',
    { system: true, engagement: true, reach: quote.viewers });
  if (!post) return null;
  state.cash -= quote.cost;
  recordFinance(state, -quote.cost, 'expense', 'Live marketing',
    'Release livestream for version ' + release.version);
  const hype=grantLivestreamHype(state,quote.viewers);
  state.socialPublicity.totalPosts += 1;
  return { cost: quote.cost, hype, viewers: quote.viewers, postId: post.id };
}
export { LIVESTREAM_COST, LIVESTREAM_HYPE, SHOWCASE_HYPE, livestreamQuote, hostReleaseLivestream, grantLivestreamHype, grantShowcaseHype };
