import { ASP } from './config.js';
import { esc } from './utils.js';
import { profileFor } from './social-model.js';
import { STUDIO_POST_TYPES, socialPublicityStatus } from './social-publicity.js';

const count = value => Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
const compact = value => count(value) >= 1000000 ? (count(value) / 1000000).toFixed(1) + 'M'
  : count(value) >= 1000 ? (count(value) / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(count(value));

// Earlier feeds stored some names already HTML-escaped. Decode exactly once,
// then escape every field as a whole before creating any HTML.
function safePostText(value) {
  const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  return esc(String(value ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]));
}
function safeColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#657b9a';
}
function avatar(profile, large = false) {
  return '<span class="x-avatar' + (large ? ' x-avatar-large' : '') + '" style="--x-avatar:' + safeColor(profile.color) +
    '" aria-hidden="true">' + esc(profile.avatar) + '</span>';
}
function authorInfo(post, state) {
  const official = !!post.sys;
  if (official) return { name: state.g?.n || 'Studio', handle: 'official', avatar: state.g?.logo || '🎮',
    color: state.g?.col || '#657b9a', official: true };
  if (post.socialVersion === 1) return profileFor(post.author);
  // Historical posts have the name embedded in the text; do not invent author IDs.
  return { name: 'Community archive', handle: 'archive', avatar: '💬', color: '#657b9a' };
}
function topicLabel(topic) {
  return ({ gameplay: 'Gameplay', story: 'Story', art: 'Art', audio: 'Music', tech: 'Performance',
    comm: 'Community', roster: 'Characters', banner: 'Gacha banners', release: 'Updates', studio: 'Official',
    community: 'Community' })[topic] || 'Community';
}
function pollMarkup(post, id) {
  const poll = post.poll;
  if (!id || !poll || !Array.isArray(poll.options)) return '';
  const total = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const voted = Number.isSafeInteger(poll.voted);
  return '<section class="x-poll" aria-label="Community poll"><b>' + esc(poll.question) + '</b>' +
    '<div class="x-poll-options">' + poll.options.map((option, index) => {
      const percent = total ? Math.round(option.votes / total * 100) : 0;
      return '<button type="button" class="x-poll-option' +
        (voted && poll.voted === index ? ' is-selected' : '') + '"' +
        (voted ? ' disabled' : '') + ' onclick="voteSocialPoll(' + id + ',' + index + ')"' +
        ' aria-label="Vote for ' + esc(option.label) + '">' +
        (voted ? '<span class="x-poll-fill" style="width:' + percent + '%"></span>' : '') +
        '<span>' + esc(option.label) + '</span>' +
        (voted ? '<strong>' + percent + '%</strong>' : '') + '</button>';
    }).join('') + '</div><small>' +
    compact(total) + ' community votes' + (voted ? ' · Your vote is saved' : ' · Choose one') +
    '</small></section>';
}
function postCard(post, state) {
  const profile = authorInfo(post, state), modern = post.socialVersion === 1;
  const id = modern && Number.isSafeInteger(post.id) ? post.id : 0;
  const replies = modern && Array.isArray(post.replies) ? post.replies : [];
  const showReplies = id > 0 && state.ui?.socialThreadId === id;
  const color = post.s > 0 ? 'positive' : post.s < 0 ? 'negative' : 'neutral';
  const topic = post.topic || post.a || (post.sys ? 'studio' : 'community');
  const officialType = post.sys ? STUDIO_POST_TYPES.find(type => type.id === post.postType) : null;
  const day = modern && Number.isFinite(post.day) ? 'Day ' + (post.day + 1) : 'Archived';
  const displayText = safePostText(post.t);
  const replyControl = id ? '<button type="button" class="x-action' + (showReplies ? ' x-action-selected' : '') +
    '" onclick="toggleSocialThread(' + id + ')" aria-expanded="' + showReplies + '" aria-label="Show ' +
    replies.length + ' replies"><span aria-hidden="true">💬</span> ' + compact(replies.length) + '</button>' :
    '<span class="x-action x-action-static">💬 —</span>';
  const repostControl = id ? '<button type="button" class="x-action' + (post.reposted ? ' x-action-selected' : '') +
    '" onclick="reactSocialPost(' + id + ',\'repost\')" aria-pressed="' + !!post.reposted +
    '" aria-label="Repost"><span aria-hidden="true">🔁</span> ' + compact(post.reposts) + '</button>' :
    '<span class="x-action x-action-static">🔁 —</span>';
  const likeControl = id ? '<button type="button" class="x-action' + (post.liked ? ' x-action-liked' : '') +
    '" onclick="reactSocialPost(' + id + ',\'like\')" aria-pressed="' + !!post.liked +
    '" aria-label="Like post"><span aria-hidden="true">' + (post.liked ? '♥' : '♡') + '</span> ' + compact(post.likes) + '</button>' :
    '<span class="x-action x-action-static">♡ —</span>';
  const quoted = post.sys ? '' : '<span class="x-sentiment x-sentiment-' + color + '">' +
    (post.s > 0 ? 'Positive' : post.s < 0 ? 'Critical' : 'Discussion') + '</span>';
  const responded = replies.some(reply => reply.author === 'studio');
  const replyList = showReplies ? '<div class="x-thread" role="region" aria-label="Replies to post">' +
    (replies.length ? replies.map((reply, index) => {
      const official = reply.author === 'studio';
      const person = official ? authorInfo({ sys: 1 }, state) : profileFor(reply.author);
      const to = Number.isSafeInteger(reply.replyTo) && replies[reply.replyTo] ?
        '<small class="x-reply-target">Replying to @' + esc(replies[reply.replyTo].author === 'studio' ?
          'official' : replies[reply.replyTo].author) + '</small>' : '';
      return '<div class="x-reply">' + avatar(person) + '<div class="x-reply-body"><div class="x-author"><b>' +
        esc(person.name) + '</b>' + (official ? '<span class="x-verified" aria-label="Official studio">✓</span>' : '') +
        '<span>@' + esc(person.handle) + '</span><span>· Day ' +
        (Number.isSafeInteger(reply.day) ? reply.day + 1 : (post.day || 0) + 1) +
        '</span></div>' + to + '<p>' + safePostText(reply.text) + '</p>' +
        '<button type="button" class="x-reply-like' + (reply.liked ? ' is-liked' : '') +
        '" aria-pressed="' + !!reply.liked + '" onclick="reactSocialReply(' + id + ',' + index +
        ')" aria-label="Like reply">♡ ' + compact(reply.likes) + '</button></div></div>';
    }).join('') : '<p class="mu">No replies yet.</p>') +
    (!post.sys && id && !responded && replies.length < 12 ?
      '<div class="x-studio-response"><strong>Respond as the studio</strong><div>' +
      '<button type="button" onclick="respondSocialPost(' + id + ',\'thank\')">Thank player</button>' +
      '<button type="button" onclick="respondSocialPost(' + id + ',\'acknowledge\')">Acknowledge feedback</button>' +
      '<button type="button" onclick="respondSocialPost(' + id + ',\'ask\')">Ask a question</button>' +
      '</div></div>' : !post.sys && responded ?
        '<p class="x-studio-responded">✓ Your studio has joined this conversation</p>' : '') +
    '</div>' : '';
  return '<article class="x-post" data-post-id="' + id + '">' + avatar(profile, true) +
    '<div class="x-post-body"><div class="x-author"><b>' + esc(profile.name) + '</b>' +
    (profile.official ? '<span class="x-verified" aria-label="Official studio">✓</span>' : '') +
    '<span>@' + esc(profile.handle) + '</span><span aria-hidden="true">·</span><span>' + day + '</span></div>' +
    '<div class="x-topic">' + esc(officialType?.label || topicLabel(topic)) + ' ' + quoted + '</div><p>' + displayText +
    '</p>' + pollMarkup(post, id) + '<div class="x-post-actions">' + replyControl + repostControl + likeControl +
    '<span class="x-action x-action-static" aria-label="Simulated views">▥ ' +
    compact(modern ? (post.likes || 0) * 18 + (post.reposts || 0) * 5 : 0) + '</span></div>' +
    replyList + '</div></article>';
}
function feedOrder(state) {
  const filter = state.ui?.socialTopic || 'all';
  const posts = (Array.isArray(state.posts) ? state.posts : []).filter(post =>
    post && typeof post.t === 'string' &&
    (filter === 'all' || (post.topic || post.a || (post.sys ? 'studio' : 'community')) === filter));
  if (state.ui?.socialFeed === 'latest') return posts.slice().sort((a, b) => (b.day ?? -1) - (a.day ?? -1) ||
    (b.id ?? 0) - (a.id ?? 0));
  if (state.ui?.socialFeed === 'discussions') return posts.filter(post =>
    post.poll || post.replies?.length >= 2 || post.t.includes('?')).sort((a, b) =>
      (b.day ?? -1) - (a.day ?? -1) || (b.id ?? 0) - (a.id ?? 0));
  // Recent and active conversations outrank older viral content.
  const score = post => {
    if (post.socialVersion !== 1) return 0;
    const age = Math.max(0, (state.d || 0) - (post.day || 0));
    const engagement = Math.min(2500, (post.likes || 0) + (post.reposts || 0) * 3 +
      (post.replies?.length || 0) * 24);
    return Math.round(engagement / (1 + age / 6)) + Math.max(0, 120 - age * 8);
  };
  return posts.slice().sort((a, b) => score(b) - score(a) ||
    (b.day ?? -1) - (a.day ?? -1) || (b.id ?? 0) - (a.id ?? 0));
}
function topicTrends(state) {
  const posts = (state.posts || []).filter(post => post?.socialVersion === 1 && !post.sys &&
    (state.d || 0) - post.day <= 28);
  const scores = new Map();
  for (const post of posts) scores.set(post.topic, (scores.get(post.topic) || 0) + 1);
  return [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
}
function studioComposer(state) {
  const status = socialPublicityStatus(state);
  const selectedType = STUDIO_POST_TYPES.find(type => type.id === state.ui?.studioPostType) || STUDIO_POST_TYPES[0];
  const draft = typeof state.ui?.studioPostDraft === 'string' ? state.ui.studioPostDraft : '';
  const error = typeof state.ui?.studioPostError === 'string' ? state.ui.studioPostError : '';
  const options = STUDIO_POST_TYPES.map(type =>
    '<option value="' + type.id + '"' + (type.id === selectedType.id ? ' selected' : '') +
      '>' + esc(type.label) + '</option>').join('');
  return '<section class="x-composer" aria-label="Official studio posting">' +
    '<div class="x-compose-top">' + avatar({ avatar: state.g?.logo || '🎮', color: state.g?.col || '#657b9a' }) +
    '<div><strong>@official · Create a post</strong><small>Promote your game and generate player hype.</small></div></div>' +
    '<label class="x-compose-label" for="studio-post-type">Post category</label>' +
    '<select id="studio-post-type" onchange="setStudioPostType(this.value)">' + options + '</select>' +
    '<label class="x-compose-label" for="studio-post-draft">Write your announcement</label>' +
    '<textarea id="studio-post-draft" maxlength="280" rows="3" placeholder="' +
      esc(selectedType.example) + '" oninput="setStudioPostDraft(this.value)">' + esc(draft) + '</textarea>' +
    '<div class="x-compose-bottom"><div><b>📣 Publicity ' + Math.round(status.hype) + '/100</b>' +
      '<small>' + (status.daysRemaining ? 'Next post in ' + status.daysRemaining +
        ' in-game day(s)' : 'Ready to publish') + ' · Hype fades over time</small>' +
      (error ? '<p class="x-compose-error" role="alert">' + esc(error) + '</p>' : '') + '</div>' +
    '<button type="button" class="x-compose-submit" onclick="submitStudioPost()" ' +
      (!status.ready || draft.trim().length < 10 ? 'disabled' : '') + '>Post</button></div>' +
    '<p class="x-compose-footnote">10–280 characters · One post every 3 in-game days · ' +
    'Publicity improves launch reach and live player discovery.</p></section>';
}

function socialTimeline(state) {
  const posts = feedOrder(state);
  const live = state.ph === 3;
  const trends = topicTrends(state);
  const postsTotal = posts.length;
  const latest = state.ui?.socialFeed === 'latest';
  const discussions = state.ui?.socialFeed === 'discussions';
  const activeTopic = state.ui?.socialTopic || 'all';
  const topics = [['all','All'],['roster','Characters'],['banner','Banners'],
    ['gameplay','Gameplay'],['release','Updates'],['tech','Performance'],['comm','Community']];
  const satisfaction = Math.max(0, Math.min(100, Math.round(Number(state.sat) || 0)));
  const highlights = [
    ['👥 Players', live ? compact(state.mau) : 'Pre-launch'],
    ['💖 Satisfaction', live ? satisfaction + '%' : '—'],
    ['📣 Publicity', Math.round(socialPublicityStatus(state).hype) + '/100'], ['💬 Posts', compact(postsTotal)]
  ];
  return '<div class="x-shell">' +
    '<aside class="x-left-rail" aria-label="Timeline navigation"><div class="x-brand-mark" aria-hidden="true">𝕏</div>' +
    '<button type="button" class="x-rail-link x-rail-active" onclick="setSocialFeed(\'for-you\')">⌂ <span>Home</span></button>' +
    '<button type="button" class="x-rail-link" onclick="setSocialFeed(\'latest\')">⌕ <span>Latest</span></button>' +
    '<button type="button" class="x-rail-link" onclick="setSocialFeed(\'discussions\')">☷ <span>Discussions</span></button>' +
    '<div class="x-rail-profile">' + avatar({ avatar: state.g?.logo || '🎮', color: state.g?.col || '#657b9a' }) +
    '<div><strong>' + esc(state.g?.n || 'Your studio') + '</strong><small>@official</small></div></div></aside>' +
    '<main class="x-main"><div class="x-timeline-head"><h3>Community feed</h3><small>Simulated player conversations · Saved with your game</small></div>' +
    '<div class="x-feed-tabs" role="group" aria-label="Timeline order">' +
    '<button type="button" aria-pressed="' + (!latest && !discussions) + '" class="' + (!latest && !discussions ? 'active' : '') +
    '" onclick="setSocialFeed(\'for-you\')">For you</button>' +
    '<button type="button" aria-pressed="' + latest + '" class="' + (latest ? 'active' : '') +
    '" onclick="setSocialFeed(\'latest\')">Latest</button>' +
    '<button type="button" aria-pressed="' + discussions + '" class="' + (discussions ? 'active' : '') +
    '" onclick="setSocialFeed(\'discussions\')">Discussions</button></div>' +
    '<div class="x-topic-filters" role="group" aria-label="Filter community topics">' +
    topics.map(([topic,label]) => '<button type="button" class="' +
      (activeTopic === topic ? 'active' : '') + '" aria-pressed="' + (activeTopic === topic) +
      '" onclick="setSocialTopic(\'' + topic + '\')">' + esc(label) + '</button>').join('') +
    '</div>' + studioComposer(state) +
    '<p class="x-feed-counter">' + postsTotal + ' saved post' + (postsTotal === 1 ? '' : 's') +
    (activeTopic === 'all' ? '' : ' · ' + esc(topicLabel(activeTopic))) +
    ' · New conversations appear as the game progresses</p>' +
    '<div class="social-post-list x-post-list">' + (posts.length ? posts.map(post => postCard(post, state)).join('') :
      '<div class="empty-state"><h3>No conversations here yet</h3><p>Try another topic, or keep playing to hear from the community.</p></div>') +
    '</div></main><aside class="x-right-rail"><section class="x-side-card"><h3>Studio pulse</h3>' +
    highlights.map(([label, value]) => '<div class="x-pulse"><span>' + esc(label) +
      '</span><b>' + esc(value) + '</b></div>').join('') + '</section>' +
    '<section class="x-side-card"><h3>What’s happening</h3>' +
    (trends.length ? trends.map(([topic, value]) => '<button type="button" class="x-trend" onclick="setSocialTopic(\'' + topic + '\')"><small>Trending this month</small><b>#' +
      esc(topicLabel(topic).replace(/\s/g, '')) + '</b><span>' + value + ' post' + (value === 1 ? '' : 's') +
      '</span></button>').join('') :
      '<p class="mu">Player topics will trend after conversations begin.</p>') +
    '</section><section class="x-side-card"><h3>Community health</h3>' +
    ASP.map(([key, label]) => {
      const quality = Number.isFinite(state.q?.[key]) ? Math.round(state.q[key] * 20) : 0;
      return '<div class="x-health"><span>' + esc(label) + '</span><span>' + quality +
        '%</span><div class="x-health-bar"><i style="width:' + quality + '%"></i></div></div>';
    }).join('') + '</section></aside></div>';
}
export { socialTimeline, safePostText, feedOrder };
