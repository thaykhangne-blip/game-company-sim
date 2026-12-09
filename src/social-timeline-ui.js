import { ASP } from './config.js';
import { esc } from './utils.js';
import { profileFor } from './social-model.js';
import { STUDIO_POST_TYPES, socialPublicityStatus, studioPostPreview,
  quoteStudioPost } from './social-publicity.js';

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
  const group=postGroup(post);
  const officialType=post.sys?STUDIO_POST_TYPES.find(type=>type.id===post.postType):null;
  const tagLabel=post.sys?(officialType?.label || ({hype:'Hype',teaser:'Teaser',release:'Release'})[group] || 'Official'):
    post.poll?'Community poll':'Player discussion';
  const tagClass=post.poll&&!post.sys?'polls':group;
  const postTypeTag='<button type="button" class="x-post-type-tag x-post-type-' + tagClass +
    '" onclick="setSocialPostType(\'' + (post.sys?group:post.poll?'polls':'players') + '\')" aria-label="Filter ' +
    esc(tagLabel) + ' posts">' + esc(tagLabel) + '</button>';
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
    '<div class="x-topic">' + postTypeTag + '<span class="x-post-topic-label">' +
      esc(topicLabel(topic)) + '</span>' + quoted + '</div><p>' + displayText +
    '</p>' + pollMarkup(post, id) + '<div class="x-post-actions">' + replyControl + repostControl + likeControl +
    '<span class="x-action x-action-static" aria-label="Simulated views">▥ ' +
    compact(modern ? (post.likes || 0) * 18 + (post.reposts || 0) * 5 : 0) + '</span></div>' +
    replyList + '</div></article>';
}
const VISIBLE_POSTS = 30;
const POST_TYPES = [['all','All','⌂'],['hype','Hype','✦'],
  ['teaser','Teasers','◈'],['release','Releases','↗'],
  ['players','Players','☺'],['polls','Polls','▤']];

function selectedPostType(state) {
  const type = state?.ui?.socialPostType;
  return POST_TYPES.some(([id]) => id === type) ? type : 'all';
}
// Retain the old X-like shell, but mix official posts and real player topics.
// System news and production logs remain excluded. The 30-post window is
// applied before tags, so selecting a tag never digs up stale activity.
function postGroup(post) {
  if(!post.sys)return 'players';
  if(['hype','teaser','release'].includes(post.autoKind))return post.autoKind;
  if(post.postType==='announcement')return 'release';
  if(['teaser','devlog','character'].includes(post.postType))return 'teaser';
  return 'hype';
}
function newestFeedPosts(state) {
  return (Array.isArray(state?.posts)?state.posts:[])
    .filter(post=>post?.socialVersion===1&&(!post.sys||post.autoKind||
      STUDIO_POST_TYPES.some(type=>type.id===post.postType)))
    .sort((a,b)=>(b.day??0)-(a.day??0)||(b.id??0)-(a.id??0))
    .slice(0,VISIBLE_POSTS);
}
function matchesTag(post,tag) {
  return tag==='all'||tag==='polls'&&!!post.poll||
    tag==='players'&&!post.sys||post.sys&&postGroup(post)===tag;
}
function feedOrder(state) {
  const type=selectedPostType(state);
  return newestFeedPosts(state).filter(post=>matchesTag(post,type));
}
function studioComposer(state) {
  const selected=STUDIO_POST_TYPES.some(type=>type.id===state.ui?.studioPostType)?
    state.ui.studioPostType:'hype';
  const status=socialPublicityStatus(state),quote=quoteStudioPost(state,selected);
  const suggested=studioPostPreview(state,selected);
  const details=status.ready&&quote.ok?'+ '+quote.gain.toFixed(1)+' publicity · ~'+compact(quote.reach)+' reach':
    status.daysRemaining?'Available in '+status.daysRemaining+' game day'+(status.daysRemaining===1?'':'s'):
      'Create a game to start studio announcements';
  return '<section class="x-composer x-quick-publisher" data-studio-post-composer="true">'+
    '<div class="x-compose-top"><div class="x-compose-studio-mark">'+
      avatar({avatar:state.g?.logo||'🎮',color:state.g?.col||'#657b9a'})+'</div>'+
    '<div><strong>Post as '+esc(state.g?.n||'Your studio')+'</strong>'+
      '<small>Choose a campaign · caption generated automatically</small></div></div>'+
    '<div class="x-studio-post-types" role="group" aria-label="Choose studio post type">'+
      STUDIO_POST_TYPES.map(type=>'<button type="button" data-studio-post-type="'+type.id+'"'+
        ' class="'+(type.id===selected?'active':'')+'" aria-pressed="'+(type.id===selected)+'"'+
        ' onclick="setStudioPostType(\''+type.id+'\')">'+esc(type.label)+'</button>').join('')+
      '</div>'+
    '<div class="x-studio-post-preview"><small>Generated post preview</small><p>'+safePostText(suggested)+
      '</p></div><div class="x-compose-bottom"><div><b>'+details+'</b>'+
      '<small>Hype fades between posts. Cooldown: 3 game days.</small>' +
      (status.postFatigue >= .15 ?
        '<small>Frequent announcements get less attention. Space them out.</small>' : '') +
      '</div>'+
      '<button type="button" class="x-compose-submit" onclick="submitStudioPost()"'+
        (quote.ok?'':' disabled')+'>Publish post</button></div>'+
    (state.ui?.studioPostError?'<p class="x-compose-error" role="alert">'+
      esc(state.ui.studioPostError)+'</p>':'')+
    (state.ui?.studioPostMessage?'<p class="x-compose-success" role="status">'+
      esc(state.ui.studioPostMessage)+'</p>':'')+'</section>';
}
function socialTimeline(state) {
  const type = selectedPostType(state);
  const recent = newestFeedPosts(state);
  const posts = recent.filter(post=>matchesTag(post,type));
  const live = state.ph === 3;
  const satisfaction = Math.max(0,Math.min(100,Math.round(Number(state.sat)||0)));
  const pulse = [
    ['👥 Players',live ? compact(state.mau) : 'Pre-launch'],
    ['♥ Satisfaction',live ? satisfaction + '%' : '—'],
    ['📣 Publicity',Math.round(socialPublicityStatus(state).hype) + '/100'],
    ['💬 Posts',String(recent.length)]
  ];
  const counts = Object.fromEntries(POST_TYPES.map(([id]) => [id,
    id === 'all' ? recent.length : recent.filter(post=>matchesTag(post,id)).length]));
  const studio = { avatar: state.g?.logo || '🎮',color: state.g?.col || '#657b9a' };
  return '<div class="x-shell x-announcement-shell" data-social-announcements="true" data-community-feed="true">' +
    '<aside class="x-left-rail" aria-label="Timeline navigation">' +
    '<div class="x-brand-mark" aria-hidden="true">𝕏</div>' +
    POST_TYPES.map(([id,label,mark]) =>
      '<button type="button" class="x-rail-link' + (type === id ? ' x-rail-active' : '') +
        '" aria-pressed="' + (type === id) + '" onclick="setSocialPostType(\'' + id + '\')">' +
        '<span aria-hidden="true">' + mark + '</span><span>' + label + '</span></button>').join('') +
    '<div class="x-rail-profile">' + avatar(studio) +
      '<div><strong>' + esc(state.g?.n || 'Your studio') +
      '</strong><small>@official</small></div></div></aside>' +
    '<main class="x-main x-announcement-main">' +
    '<div class="x-timeline-head"><h3>Community feed</h3>' +
      '<small>Studio Announcements · Player discussions · Polls · Live</small></div>' +
    studioComposer(state) +
    '<div class="x-topic-filters x-type-filters" role="group" aria-label="Filter posts by type">' +
      POST_TYPES.map(([id,label]) =>
        '<button type="button" data-post-type="' + id + '" class="' +
          (type === id ? 'active' : '') + '" aria-pressed="' + (type === id) +
          '" onclick="setSocialPostType(\'' + id + '\')">' + label + '</button>').join('') +
    '</div>' +
    '<p class="x-feed-counter" aria-live="polite">Showing ' + posts.length +
      ' of the 30 most recent posts' +
      (type === 'all' ? '' : ' · ' + POST_TYPES.find(([id]) => id === type)[1]) + '</p>' +
    '<div class="social-post-list x-post-list" aria-live="polite">' +
      (posts.length ? posts.map(post => postCard(post,state)).join('') :
        '<div class="empty-state"><h3>No posts in this category</h3>' +
          '<p>New community messages and announcements appear as the game progresses.</p></div>') +
    '</div></main>' +
    '<aside class="x-right-rail" aria-label="Community information">' +
      '<section class="x-side-card"><h3>Studio pulse</h3>' +
        pulse.map(([label,value]) => '<div class="x-pulse"><span>' +
          esc(label) + '</span><b>' + esc(value) + '</b></div>').join('') +
      '</section>' +
      '<section class="x-side-card"><h3>Post types</h3>' +
        POST_TYPES.slice(1).map(([id,label]) =>
          '<button type="button" class="x-trend x-type-trend" onclick="setSocialPostType(\'' +
            id + '\')"><b>' + label + '</b><span>' + counts[id] +
            ' recent</span></button>').join('') +
      '</section>' +
      '<section class="x-side-card"><h3>Community health</h3>' +
        ASP.map(([key,label]) => {
          const quality = Number.isFinite(state.q?.[key]) ?
            Math.max(0,Math.min(100,Math.round(state.q[key] * 20))) : 0;
          return '<div class="x-health"><span>' + esc(label) + '</span><span>' +
            quality + '%</span><div class="x-health-bar"><i style="width:' +
            quality + '%"></i></div></div>';
        }).join('') +
      '</section></aside></div>';
}
export { socialTimeline, safePostText, feedOrder };
