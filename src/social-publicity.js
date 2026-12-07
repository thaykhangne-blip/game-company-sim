import { generatePost } from './social-model.js';

// Publicity is intentionally separate from state.hype, which is the combined
// daily banner hype and gets recalculated by the live economy.
const STUDIO_POST_TYPES = [
  { id: 'teaser', label: 'Game teaser', topic: 'story', gain: 9,
    example: 'A new world is taking shape. Which adventures are you hoping to see?' },
  { id: 'devlog', label: 'Development diary', topic: 'gameplay', gain: 7,
    example: 'A little behind the scenes: our team has been refining the gameplay experience.' },
  { id: 'character', label: 'Character spotlight', topic: 'roster', gain: 11,
    example: 'Meet the heroes preparing to join the adventure. Who will be on your team?' },
  { id: 'announcement', label: 'Release announcement', topic: 'release', gain: 10,
    example: 'Big things are coming to the game! Keep an eye out for our next update.' }
];
const POST_COOLDOWN_DAYS = 3;
const MAX_POST_LENGTH = 280;
const MIN_POST_LENGTH = 10;
const MAX_PUBLICITY = 100;
const DECAY_PER_DAY = .975;
const round2 = value => Math.round(value * 100) / 100;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const optionalDay = value => value == null || integer(value);
const typeOf = id => STUDIO_POST_TYPES.find(type => type.id === id);

function defaultSocialPublicity() {
  return { hype: 0, lastPostDay: null, lastDecayDay: null, totalPosts: 0,
    lastGain: 0, lastReach: 0 };
}
function validSocialPublicity(state) {
  const value = state?.socialPublicity;
  if (value == null) return true; // pre-v0.8.28 games
  return typeof value === 'object' && !Array.isArray(value) &&
    nonnegative(value.hype) && value.hype <= MAX_PUBLICITY &&
    optionalDay(value.lastPostDay) && optionalDay(value.lastDecayDay) &&
    integer(value.totalPosts) && nonnegative(value.lastGain) &&
    integer(value.lastReach) &&
    (value.lastPostDay == null || value.lastPostDay <= state.d) &&
    (value.lastDecayDay == null || value.lastDecayDay <= state.d);
}
function migrateSocialPublicity(state) {
  if (state.socialPublicity == null) state.socialPublicity = defaultSocialPublicity();
  return state.socialPublicity;
}
function socialPublicityStatus(state) {
  const p = state?.socialPublicity || defaultSocialPublicity();
  const day = integer(state?.d) ? state.d : 0;
  const nextPostDay = p.lastPostDay == null ? day : p.lastPostDay + POST_COOLDOWN_DAYS;
  const daysRemaining = Math.max(0, nextPostDay - day);
  return {
    hype: round2(p.hype), lastGain: p.lastGain, totalPosts: p.totalPosts, lastReach: p.lastReach,
    daysRemaining, nextPostDay, ready: !!state?.g && !state?.over && daysRemaining === 0
  };
}
function quoteStudioPost(state, typeId, content) {
  const type = typeOf(typeId);
  if (!state?.g || state.over) return { ok: false, error: 'Create an active game before publishing.' };
  if (!type) return { ok: false, error: 'Choose a type of studio post.' };
  if (typeof content !== 'string' || content.trim().length < MIN_POST_LENGTH ||
      content.trim().length > MAX_POST_LENGTH) {
    return { ok: false, error: 'Write a message between 10 and 280 characters.' };
  }
  const status = socialPublicityStatus(state);
  if (!status.ready) return { ok: false, error: 'Your next studio post is available in ' +
    status.daysRemaining + ' in-game day' + (status.daysRemaining === 1 ? '.' : 's.') };
  const reputation = state.ph === 3 && finite(state.sat)
    ? Math.max(-2, Math.min(2, Math.round((state.sat - 60) / 18))) : 0;
  const gain = Math.max(3, Math.min(14, type.gain + reputation));
  const hypeGain = round2(Math.max(0, Math.min(gain, MAX_PUBLICITY - status.hype)));
  const audience = state.ph === 3 ? Math.max(500, Math.round((state.mau || 0) * .08)) : 450;
  const reach = Math.min(40000, Math.round((audience + status.hype * 14) * (1 + gain / 22)));
  return { ok: true, type, content: content.trim(), gain: hypeGain, reach };
}
function publishStudioPost(state, typeId, content) {
  const quote = quoteStudioPost(state, typeId, content);
  if (!quote.ok) return quote;
  // Store an authentic, user-written announcement and simulated player replies.
  // News/system events continue to have no generated engagement.
  migrateSocialPublicity(state);
  const response = state.ph === 3 && state.sat < 42 ? -1 : state.ph === 3 && state.sat >= 70 ? 1 : 0;
  const post = generatePost(state, quote.content, response, quote.type.topic,
    { system: true, engagement: true, reach: quote.reach, postType: quote.type.id });
  if (!post) return { ok: false, error: 'Could not publish the post.' };
  state.socialPublicity.hype = round2(Math.min(MAX_PUBLICITY,
    state.socialPublicity.hype + quote.gain));
  state.socialPublicity.lastPostDay = state.d;
  state.socialPublicity.lastDecayDay = state.d;
  state.socialPublicity.totalPosts++;
  state.socialPublicity.lastGain = quote.gain;
  state.socialPublicity.lastReach = quote.reach;
  return { ok: true, post, gain: quote.gain, reach: quote.reach,
    hype: state.socialPublicity.hype, nextPostDay: state.d + POST_COOLDOWN_DAYS };
}
function decaySocialPublicity(state) {
  const publicity = state?.socialPublicity;
  if (!publicity || publicity.lastDecayDay == null || !integer(state?.d)) return 0;
  const elapsed = Math.max(0, state.d - publicity.lastDecayDay);
  if (elapsed === 0) return publicity.hype;
  publicity.hype = round2(Math.max(0, publicity.hype * Math.pow(DECAY_PER_DAY, elapsed)));
  publicity.lastDecayDay = state.d;
  return publicity.hype;
}
function launchSocialReach(state) {
  return Math.round((state?.socialPublicity?.hype || 0) * 22);
}
function liveSocialAcquisition(state) {
  if (state?.ph !== 3) return 0;
  return round2((state?.socialPublicity?.hype || 0) *
    (Math.max(0, state.mau || 0) * .00004 + .45));
}

export { STUDIO_POST_TYPES, POST_COOLDOWN_DAYS, MAX_PUBLICITY, MAX_POST_LENGTH,
  defaultSocialPublicity, validSocialPublicity, migrateSocialPublicity,
  socialPublicityStatus, quoteStudioPost, publishStudioPost,
  decaySocialPublicity, launchSocialReach, liveSocialAcquisition };
