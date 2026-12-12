import { SOCIAL_PROFILES, REVIEW_HEADLINES } from './social-database.js';
import { STUDIO_COMMENT_DATABASE } from './social-comment-database.js';

const MAX_POSTS = 100;
const MAX_REPLIES = 12;
const INITIAL_REPLIES = 5;
import { communityScene, contextualReply, studioResponse, communityPoll, hashSocial } from './social-conversation-engine.js';
import { rerunRequestCandidates } from './banner-demand.js';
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
const allowedAspects = new Set(['gameplay', 'story', 'art', 'audio', 'tech', 'comm', 'roster', 'banner', 'release', 'event']);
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
    (post.autoKind == null || post.sys === 1 && ['hype','teaser','release'].includes(post.autoKind)) &&
    (post.autoKey == null || typeof post.autoKey === 'string' && post.autoKey.length <= 120) &&
    (post.rerunItemId == null && post.rerunKind == null ||
      Number.isSafeInteger(post.rerunItemId) && post.rerunItemId > 0 &&
      ['limited', 'weapon'].includes(post.rerunKind) &&
      post.topic === 'banner' && post.sys === 0) &&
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
function positiveRerunRequest(options, system, topic) {
  return !system && topic === 'banner' &&
    Number.isSafeInteger(options.rerunItemId) && options.rerunItemId > 0 &&
    ['limited', 'weapon'].includes(options.rerunKind);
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
    ...(positiveRerunRequest(options, system, topic) ?
      { rerunItemId: options.rerunItemId, rerunKind: options.rerunKind } : {}),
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
// Official teasers, releases and hype coexist with player discussion posts;
// routine system/production logs are not surfaced as social messages.
function automaticSocialPost(state, kind, key, text, topic = 'release', sentiment = 1) {
  if (!state?.g || !Array.isArray(state.posts) || !['hype','teaser','release'].includes(kind) ||
      typeof key !== 'string' || key.length > 110 ||
      state.posts.some(post => post.autoKey === key)) return null;
  const reach = Math.max(350,Math.min(28000,Math.round((Number(state.mau)||0)*.035)));
  const post = generatePost(state,String(text).slice(0,280),sentiment,topic,{
    system:true, engagement:true,
    postType:kind === 'release' ? 'announcement' : 'teaser',
    reach
  });
  if (!post) return null;
  post.autoKind=kind;
  post.autoKey=key;
  return post;
}
function autoMessage(state) {
  const game=plain(state.g?.n)||'our game';
  const plan=(state.releasePlans||[]).find(p=>
    ['draft','qa','ready'].includes(p.status)&&Number.isSafeInteger(p.targetWeek));
  const now=Math.floor(state.d/7)+1;
  const banner=(state.bans||[]).find(b=>state.ph===3&&
    Number.isSafeInteger(b.s)&&b.s>=now&&b.s<=now+3);
  if(banner&&(!plan||state.d%8===0))return{kind:'hype',topic:'banner',
    key:'banner-hype:'+banner.id+':'+state.d,
    text:'Something exciting is coming to the summoning lineup: '+
      (plain(banner.name)||'a new banner')+'. Keep your wishes ready!'};
  if(state.ph===3&&plan)return{
    kind:'teaser',topic:'release',key:'preview:'+plan.id+':'+state.d,
    text:now+2>=plan.targetWeek?
      'Almost here: '+plan.name+' arrives in Week '+plan.targetWeek+
      '. Get ready for the next chapter of '+game+'!':
      'A new update is in development: '+plan.name+'. Planned for Week '+
      plan.targetWeek+' — more surprises are on the way.'
  };
  if(state.ph===2)return{kind:'teaser',topic:'release',
    key:'launch-teaser:'+state.d,
    text:Number.isSafeInteger(state.lw)&&state.lw>0?
      game+' is preparing for launch in Week '+state.lw+
      '. The countdown begins — look forward to the adventure!':
      'The launch of '+game+' is getting closer. Special teasers are coming soon!'};
  if(state.ph===1)return{kind:'teaser',topic:'gameplay',
    key:'development-teaser:'+state.d,
    text:'A new adventure is taking shape in '+game+
      '. First looks and more surprises are on the way!'};
  return{kind:'hype',topic:'release',
    key:'hype:'+state.d,
    text:'New adventures in '+game+' are on the horizon. Stay tuned for the next reveal!'};
}
// Generates release announcements on the day they are published, and
// promotional previews at most once every four game days. Idempotent per day
// and independent of opening the Social tab or the main gameplay RNG.
function advanceSocialActivity(state) {
  if(!state?.g||state.ph<1||!Array.isArray(state.posts)||!safeInteger(state.d))return [];
  state.socialActivity||={lastDay:null};
  if(state.socialActivity.lastDay===state.d)return [];
  const day=state.d,created=[];
  for(const release of (state.releases||[]).filter(r=>!r.legacy&&r.day===day).slice(-3)){
    const text=release.type==='launch'?
      (plain(state.g?.n)||'Our game')+' is now live! The adventure officially begins today.':
      'Version '+(release.version||'')+' is live! '+
        (plain(release.name)||'The latest update')+
        ' is here — jump in and discover what is new.';
    const post=automaticSocialPost(state,'release','release:'+release.id,text,'release');
    if(post)created.push(post);
  }
  if(!created.some(post=>post.autoKind==='release') &&
      (day%4===0||!state.posts.some(post=>post.autoKind))){
    const message=autoMessage(state);
    const post=automaticSocialPost(state,message.kind,message.key,message.text,message.topic);
    if(post)created.push(post);
  }
  // The world feels alive without a network service: every day generates
  // actual player discussion and every fifth day includes a player poll.
  // All changes are saved and made only on the daily tick, never on render.
  if(state.ph>=2){
    // A few organic, named rerun requests appear among normal player posts.
    // Only previously featured, published characters/weapons can be requested.
    if (state.ph === 3 && day % 11 === 7) {
      const available = rerunRequestCandidates(state);
      if (available.length) {
        const pick = hashSocial((state.rs || 1) + ':rerun:' + day);
        const wanted = available[pick % available.length];
        const templates = [
          'Please rerun {name}! I missed the last banner and have been saving ever since.',
          'Anyone else hoping for a {name} rerun? The wait feels endless.',
          'I really want {name} back on a banner. Please give us another chance!',
          'I skipped {name} last time and still regret it. A rerun would be incredible.'
        ];
        const request = templates[pick % templates.length].replace('{name}', wanted.name);
        const post = generatePost(state, request, 1, 'banner',
          { rerunItemId: wanted.itemId, rerunKind: wanted.kind });
        if (post) created.push(post);
      }
    }
    const scene=communityScene(state,0,'daily');
    if(scene){
      // The poll must be about the post underneath it. A separate rotating
      // list previously attached unrelated banner/roster polls to other topics.
      const poll=day%5===0?communityPoll(scene.topic,state,'community:'+day):null;
      const post=generatePost(state,scene.text,scene.sentiment,scene.topic,
        {author:scene.author,...(poll?{poll}:{})});
      if(post)created.push(post);
    }
    if(state.ph===3&&day%3===1){
      const second=communityScene(state,1,'daily');
      if(second){
        const post=generatePost(state,second.text,second.sentiment,second.topic,{author:second.author});
        if(post)created.push(post);
      }
    }
  }
  const threads=state.posts.filter(post=>post?.socialVersion===1&&

    post.replies?.length>0&&post.replies.length<MAX_REPLIES&&
    day>=post.day&&day-post.day<=14);
  if(day%3===0&&threads.length){
    const active=threads.slice().sort((a,b)=>
      b.replies.length-a.replies.length||b.likes-a.likes).slice(0,4);
    const post=active[hashSocial(day+':announcement-thread')%active.length];
    post.replies.push(contextualReply(state,post,post.replies.length));
  }
  for(const post of state.posts.filter(post=>post?.socialVersion===1).slice(0,10)){
    if(post.socialVersion!==1||day-post.day>14)continue;
    const growth=hashSocial(day+':engagement:'+post.id)%4;
    post.likes=Math.min(2000000,post.likes+growth);
    if(post.replies?.length){
      const reply=post.replies[hashSocial(day+':reply-like:'+post.id)%post.replies.length];
      reply.likes=Math.min(200000,reply.likes+growth);
    }
  }
  state.socialActivity.lastDay=day;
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
function socialPostTypeSelection(state, type) {
  if (!state || !['all','hype','teaser','release','players','polls'].includes(type)) return false;
  state.ui ||= {};
  state.ui.socialPostType = type;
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
  generatePost, generateWeeklyConversation, automaticSocialPost, advanceSocialActivity, reviewHeadline, reactToPost,
  reactToSocialReply, respondToSocialPost, voteSocialPoll, socialTopicSelection,
  socialFeedSelection, socialPostTypeSelection, toggleSocialReplies };
