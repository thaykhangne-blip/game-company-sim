import { SOCIAL_PROFILES, SOCIAL_POST_DATABASE, SOCIAL_REPLIES, REVIEW_HEADLINES, SOCIAL_CONTEXT_DATABASE } from './social-database.js';

const MAX_POSTS = 100;
const MAX_REPLIES = 5;
import { livePressure } from './live-pressure.js';
const safeInteger = value => Number.isSafeInteger(value) && value >= 0;
const plain = value => typeof value === 'string' ? value : '';
const hash = value => {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};
const choose = (list, salt) => list[hash(String(salt)) % list.length];
const handleOf = value => SOCIAL_PROFILES.find(profile => profile.handle === value);
const token = (template, state, character) => template
  .replaceAll('{game}', plain(state.g?.n) || 'this game')
  .replaceAll('{theme}', (plain(state.g?.theme) || plain(state.g?.genre) || 'fantasy').replace(/-/g, ' '))
  .replaceAll('{mechanics}', (plain(state.g?.mechanics) || 'RPG').replace(/-/g, ' '))
  .replaceAll('{character}', plain(character) || 'the new character');
const getSentiment = sentiment => sentiment > 0 ? 'positive' : sentiment < 0 ? 'negative' : 'neutral';
const postKey = (state, text, type) => [
  String(state.d ?? 0), String(state.socialPostId ?? 0), type, text
].join(':');
const allowedAspects = new Set(['gameplay', 'story', 'art', 'audio', 'tech', 'comm', 'roster', 'banner', 'release']);
const validReply = reply => !!reply && typeof reply === 'object' && !Array.isArray(reply) &&
  typeof reply.author === 'string' && reply.author.length <= 50 &&
  typeof reply.text === 'string' && reply.text.length <= 600 &&
  safeInteger(reply.likes);
function validSocialPost(post) {
  if (!post || typeof post !== 'object' || Array.isArray(post) || typeof post.t !== 'string') return false;
  if (post.socialVersion == null) return true; // Legacy posts retain their original rendering.
  return post.socialVersion === 1 && safeInteger(post.id) && post.id > 0 &&
    safeInteger(post.day) && typeof post.author === 'string' && post.author.length <= 50 &&
    typeof post.topic === 'string' && post.topic.length <= 50 &&
    safeInteger(post.likes) && safeInteger(post.reposts) &&
    (post.replies == null || Array.isArray(post.replies) && post.replies.length <= MAX_REPLIES && post.replies.every(validReply)) &&
    (post.liked == null || typeof post.liked === 'boolean') &&
    (post.reposted == null || typeof post.reposted === 'boolean') &&
    post.t.length <= 1000;
}
function validSocialState(state) {
  return (!state.socialPostId || safeInteger(state.socialPostId)) &&
    Array.isArray(state.posts) && state.posts.length <= MAX_POSTS &&
    state.posts.every(validSocialPost);
}
function migrateSocialState(state) {
  if (!Array.isArray(state.posts)) state.posts = [];
  state.socialPostId = Math.max(safeInteger(state.socialPostId) ? state.socialPostId : 0,
    ...state.posts.map(post => safeInteger(post?.id) ? post.id : 0));
  // Prior versions kept at most 60 posts. Preserve them exactly and allow
  // newly generated content to coexist with that history.
  return state;
}
function profileFor(handle) {
  return handleOf(handle) || { handle: String(handle || 'player').slice(0, 50),
    name: String(handle || 'player').slice(0, 50), avatar: '🎮', color: '#657b9a' };
}
function replyDatabaseEntry(state, post, index, mood) {
  const seed = postKey(state, post.t, index);
  const profile = choose(SOCIAL_PROFILES, seed + ':person:' + index);
  // Avoid anonymous self-replies. This is simulated audience discussion, not the studio.
  const author = profile.handle === post.author ? SOCIAL_PROFILES[(SOCIAL_PROFILES.indexOf(profile) + 1) % SOCIAL_PROFILES.length].handle : profile.handle;
  return { author, text: choose(SOCIAL_REPLIES[mood], seed + ':reply:' + index),
    likes: hash(seed + ':likes:' + index) % 23 };
}
function generatePost(state, text, sentiment = 0, aspect, options = {}) {
  if (!state || !Array.isArray(state.posts)) return null;
  const system = options.system === true;
  const day = safeInteger(state.d) ? state.d : 0;
  const seed = postKey(state, text, system ? 'studio' : 'player');
  const person = system ? null : (handleOf(options.author) || choose(SOCIAL_PROFILES, seed + ':author'));
  const mood = getSentiment(sentiment);
  const topic = allowedAspects.has(aspect) ? aspect : system ? 'studio' : 'community';
  const sponsored = system && options.engagement === true;
  const base = sponsored ? Math.max(10, Math.min(60000, Math.floor(options.reach || 500))) :
    system ? 0 : Math.min(60000, Math.max(10, Math.floor((state.mau || 500) * .012)));
  const likes = system && !sponsored ? 0 :
    Math.max(0, Math.round(base * (.12 + (hash(seed + 'likes') % 180) / 100)));
  const id = ++state.socialPostId;
  const replies = system && !sponsored ? [] :
    Array.from({ length: 1 + hash(seed + 'reply-count') % MAX_REPLIES },
      (_, index) => replyDatabaseEntry(state, { t: text, author: system ? 'studio' : person.handle }, index, mood));
  const record = {
    id, socialVersion: 1, t: plain(text).slice(0, 1000), s: sentiment, day, sys: system ? 1 : 0,
    author: system ? 'studio' : person.handle, topic, ...(aspect ? { a: aspect } : {}),
    likes, reposts: system && !sponsored ? 0 :
      Math.round(likes * (.03 + (hash(seed + 'reposts') % 19) / 100)),
    ...(sponsored ? { promoted: true } : {}), replies
  };
  state.posts.unshift(record);
  state.posts = state.posts.slice(0, MAX_POSTS);
  return record;
}
function generateWeeklyConversation(state) {
  if (!state?.g || state.ph < 2) return null;
  const keys = Object.keys(SOCIAL_POST_DATABASE);
  const topics = state.ph === 2 ? ['comm', 'story', 'art'] : keys;
  const day = safeInteger(state.d) ? state.d : 0;
  const pressure = state.ph === 3 ? livePressure(state) : null;
  const contexts = [];
  if (pressure?.overdueDays > 0) contexts.push(['stale', 'release']);
  if (pressure?.bugsReported > 0) contexts.push(['bugs', 'tech']);
  if (pressure?.rivalPressure > 2) contexts.push(['competition', 'release']);
  if (pressure?.controversies.length > 0) contexts.push(['backlash', 'roster']);
  const context = contexts.length && hash(day + ':priority:' + state.g.n) % 4 !== 0 ?
    contexts[hash(day + ':issue:' + state.g.n) % contexts.length] : null;
  const topic = context?.[1] || choose(topics, day + ':' + state.g.n + ':topic');
  const score = topic === 'roster' ? state.sat :
    topic === 'banner' ? (state.gacha?.rate ?? 1) < .6 ? 30 : state.sat :
    topic === 'release' ? state.sat :
    Number.isFinite(state.q?.[topic]) ? state.q[topic] * 20 : state.sat;
  const mood = context ? 'negative' : score >= 70 ? 'positive' : score < 48 ? 'negative' : 'neutral';
  const character = context?.[0] === 'backlash' ? pressure.controversies[0].name :
    (state.items || []).find(item => item?.done && item.t?.endsWith('c'))?.n;
  const pool = context ? SOCIAL_CONTEXT_DATABASE[context[0]] : SOCIAL_POST_DATABASE[topic][mood];
  const recent = new Set((state.posts || []).slice(0, 28).map(post => plain(post.t)));
  const offset = hash(day + ':' + state.g.n + ':' + topic + ':message') % pool.length;
  const sentences = Array.from({ length: pool.length }, (_, index) => pool[(index + offset) % pool.length]);
  const sentence = sentences.find(line => !recent.has(token(line, state, character))) || sentences[0];
  return generatePost(state, token(sentence, state, character),
    mood === 'positive' ? 1 : mood === 'negative' ? -1 : 0, topic);
}
function reviewHeadline(review) {
  const rating = Math.max(1, Math.min(5, Math.round(Number(review?.rating) || 3)));
  return choose(REVIEW_HEADLINES[rating], [review?.author, review?.version, review?.id].join('|'));
}
function validSocialUiAction(state, id) {
  return safeInteger(id) && id > 0 && state?.posts?.some(post => post.socialVersion === 1 && post.id === id);
}
function reactToPost(state, id, action) {
  if (!validSocialUiAction(state, id) || !['like', 'repost'].includes(action)) return false;
  const post = state.posts.find(post => post.id === id);
  const flag = action === 'like' ? 'liked' : 'reposted';
  const count = action === 'like' ? 'likes' : 'reposts';
  post[flag] = !post[flag];
  post[count] = Math.max(0, post[count] + (post[flag] ? 1 : -1));
  return true;
}
function socialFeedSelection(state, feed) {
  if (!state || !['for-you', 'latest'].includes(feed)) return false;
  state.ui ||= {};
  state.ui.socialFeed = feed;
  return true;
}
function toggleSocialReplies(state, id) {
  if (!validSocialUiAction(state, id)) return false;
  state.ui ||= {};
  if (!safeInteger(state.ui.socialThreadId)) state.ui.socialThreadId = 0;
  state.ui.socialThreadId = state.ui.socialThreadId === id ? 0 : id;
  return true;
}

export { MAX_POSTS, SOCIAL_PROFILES, validSocialState, migrateSocialState, profileFor,
  generatePost, generateWeeklyConversation, reviewHeadline, reactToPost, socialFeedSelection, toggleSocialReplies };
