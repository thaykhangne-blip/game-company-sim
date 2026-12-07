import { SOCIAL_PROFILES, REVIEW_HEADLINES } from './social-database.js';
import { STUDIO_COMMENT_DATABASE } from './social-comment-database.js';

const MAX_POSTS = 100;
const MAX_REPLIES = 12;
const INITIAL_REPLIES = 5;
import { communityScene, contextualReply, studioResponse, communityPoll, hashSocial } from './social-conversation-engine.js';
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
const validPoll = poll => !!poll && typeof poll === 'object' && !Array.isArray(poll) &&
  typeof poll.question === 'string' && poll.question.length <= 180 &&
  Array.isArray(poll.options) && poll.options.length >= 2 && poll.options.length <= 4 &&
  poll.options.every(item => item && typeof item.label === 'string' && item.label.length <= 80 &&
    item.label.length > 0 && safeInteger(item.votes)) &&
  (poll.voted === null || Number.isSafeInteger(poll.voted) && poll.voted >= 0 &&
    poll.voted < poll.options.length);
const validSocialActivity = (activity, state) => activity == null || (
  typeof activity === 'object' && !Array.isArray(activity) &&
  (activity.lastDay == null || safeInteger(activity.lastDay) && activity.lastDay <= state.d));
const validReply = reply => !!reply && typeof reply === 'object' && !Array.isArray(reply) &&
  typeof reply.author === 'string' && reply.author.length <= 50 &&
  typeof reply.text === 'string' && reply.text.length <= 600 &&
  safeInteger(reply.likes) &&
  (reply.day == null || safeInteger(reply.day)) &&
  (reply.replyTo == null || safeInteger(reply.replyTo)) &&
  (reply.liked == null || typeof reply.liked === 'boolean');
function validSocialPost(post) {
  if (!post || typeof post !== 'object' || Array.isArray(post) || typeof post.t !== 'string') return false;
  if (post.socialVersion == null) return true; // Legacy posts retain their original rendering.
  return post.socialVersion === 1 && safeInteger(post.id) && post.id > 0 &&
    safeInteger(post.day) && typeof post.author === 'string' && post.author.length <= 50 &&
    typeof post.topic === 'string' && post.topic.length <= 50 &&
    safeInteger(post.likes) && safeInteger(post.reposts) &&
    (post.replies == null || Array.isArray(post.replies) && post.replies.length <= MAX_REPLIES &&
      post.replies.every((reply, index) => validReply(reply) &&
        (reply.replyTo == null || reply.replyTo < index) &&
        (reply.day == null || reply.day >= post.day))) &&
    (post.poll == null || validPoll(post.poll)) &&
    (post.liked == null || typeof post.liked === 'boolean') &&
    (post.reposted == null || typeof post.reposted === 'boolean') &&
    (post.postType == null || post.sys === 1 && Object.hasOwn(STUDIO_COMMENT_DATABASE, post.postType)) &&
    post.t.length <= 1000;
}
function validSocialState(state) {
  return (!state.socialPostId || safeInteger(state.socialPostId)) &&
    Array.isArray(state.posts) && state.posts.length <= MAX_POSTS &&
    state.posts.every(validSocialPost) && validSocialActivity(state.socialActivity, state);
}
function migrateSocialState(state) {
  if (!Array.isArray(state.posts)) state.posts = [];
  state.socialPostId = Math.max(safeInteger(state.socialPostId) ? state.socialPostId : 0,
    ...state.posts.map(post => safeInteger(post?.id) ? post.id : 0));
  state.socialActivity ||= { lastDay: null };
  // Prior versions kept at most 60 posts. Preserve them exactly and allow
  // newly generated content to coexist with that history.
  return state;
}
function profileFor(handle) {
  return handleOf(handle) || { handle: String(handle || 'player').slice(0, 50),
    name: String(handle || 'player').slice(0, 50), avatar: '🎮', color: '#657b9a' };
}
function replyDatabaseEntry(state, post, index) {
  return contextualReply(state, post, index);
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
  const basePost = { id, t: text, author: system ? 'studio' : person.handle, topic, s: sentiment, day,
    sys: system ? 1 : 0,
    ...(system && sponsored && Object.hasOwn(STUDIO_COMMENT_DATABASE, options.postType || '')
      ? { postType: options.postType } : {}) };
  const replies = [];
  if (!system || sponsored) {
    const total = 1 + hash(seed + 'reply-count') % INITIAL_REPLIES;
    for (let index = 0; index < total; index++)
      replies.push(replyDatabaseEntry(state, { ...basePost, replies }, index));
  }
  const record = {
    id, socialVersion: 1, t: plain(text).slice(0, 1000), s: sentiment, day, sys: system ? 1 : 0,
    author: system ? 'studio' : person.handle, topic, ...(aspect ? { a: aspect } : {}),
    ...(system && sponsored && Object.hasOwn(STUDIO_COMMENT_DATABASE, options.postType || '')
      ? { postType: options.postType } : {}),
    likes, reposts: system && !sponsored ? 0 :
      Math.round(likes * (.03 + (hash(seed + 'reposts') % 19) / 100)),
    ...(sponsored ? { promoted: true } : {}), replies,
    ...(options.poll && validPoll(options.poll) ? { poll: options.poll } : {})
  };
  state.posts.unshift(record);
  state.posts = state.posts.slice(0, MAX_POSTS);
  return record;
}
function generateWeeklyConversation(state, slot = 0) {
  const scene = communityScene(state, slot, 'weekly');
  if (!scene) return null;
  return generatePost(state, scene.text, scene.sentiment, scene.topic, { author: scene.author });
}
// Active threads continue to grow between weekly updates. This is bounded and
// idempotent by in-game day; visiting the Social tab never generates content.
function advanceSocialActivity(state) {
  if (!state?.g || state.ph < 2 || !Array.isArray(state.posts) || !safeInteger(state.d)) return [];
  state.socialActivity ||= { lastDay: null };
  if (state.socialActivity.lastDay === state.d) return [];
  const day = state.d;
  const created = [];
  const make = slot => {
    const scene = communityScene(state, slot, 'daily');
    if (!scene) return;
    const poll = day % 10 === 0 ? communityPoll(scene.topic, state, day + ':' + slot) : null;
    const post = generatePost(state, scene.text, scene.sentiment, scene.topic,
      { author: scene.author, ...(poll ? { poll } : {}) });
    if (post) created.push(post);
  };
  if (day % 2 === 0) make(0);
  if (day % 7 === 3 && state.ph === 3) make(1);
  const threads = state.posts.filter(post => post?.socialVersion === 1 &&
    post.replies?.length > 0 && post.replies.length < MAX_REPLIES &&
    day >= post.day && day - post.day <= 14);
  if (day % 3 === 0 && threads.length) {
    // Sustain the conversations people are already engaging with, rather
    // than scattering every follow-up into a new one-reply thread.
    const active = threads.slice().sort((a, b) =>
      b.replies.length - a.replies.length || b.likes - a.likes).slice(0, 4);
    const post = active[hashSocial(day + ':social-thread') % active.length];
    post.replies.push(contextualReply(state, post, post.replies.length));
  }
  for (const post of state.posts.slice(0, 8)) {
    if (post?.socialVersion !== 1 || day - post.day > 14) continue;
    const growth = hashSocial(day + ':engagement:' + post.id) % 4;
    post.likes = Math.min(2000000, post.likes + growth);
    if (post.replies?.length) {
      const reply = post.replies[hashSocial(day + ':reply-like:' + post.id) % post.replies.length];
      reply.likes = Math.min(200000, reply.likes + growth);
    }
  }
  state.socialActivity.lastDay = day;
  return created;
}
function respondToSocialPost(state, id, tone) {
  if (!state?.g || !['thank','acknowledge','ask'].includes(tone) ||
      !validSocialUiAction(state, id)) return false;
  const post = state.posts.find(entry => entry.id === id);
  if (post.sys || !Array.isArray(post.replies) || post.replies.length >= MAX_REPLIES ||
      post.replies.some(reply => reply.author === 'studio')) return false;
  const reply = studioResponse(state, post, tone);
  if (!reply) return false;
  post.replies.push({ author: 'studio', text: reply, likes: 0, day: state.d });
  if (post.replies.length < MAX_REPLIES) post.replies.push(contextualReply(state, post, post.replies.length));
  state.ui ||= {};
  state.ui.socialThreadId = id;
  return true;
}
function reactToSocialReply(state, id, index) {
  if (!validSocialUiAction(state, id) || !safeInteger(index)) return false;
  const reply = state.posts.find(post => post.id === id)?.replies?.[index];
  if (!reply || !validReply(reply)) return false;
  reply.liked = !reply.liked;
  reply.likes = Math.max(0, reply.likes + (reply.liked ? 1 : -1));
  return true;
}
function voteSocialPoll(state, id, index) {
  if (!validSocialUiAction(state, id) || !safeInteger(index)) return false;
  const poll = state.posts.find(post => post.id === id)?.poll;
  if (!validPoll(poll) || poll.voted !== null || index >= poll.options.length) return false;
  poll.options[index].votes++;
  poll.voted = index;
  return true;
}
function socialTopicSelection(state, topic) {
  if (!state || topic !== 'all' && !allowedAspects.has(topic) &&
      !['community','studio'].includes(topic)) return false;
  state.ui ||= {};
  state.ui.socialTopic = topic;
  return true;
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
  if (!state || !['for-you', 'latest', 'discussions'].includes(feed)) return false;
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
  generatePost, generateWeeklyConversation, advanceSocialActivity, reviewHeadline, reactToPost,
  reactToSocialReply, respondToSocialPost, voteSocialPoll, socialTopicSelection,
  socialFeedSelection, toggleSocialReplies };
