// Offline community writing engine. The scenario and author are selected from
// actual game state; no network request, external model or gameplay RNG is used.
import { SOCIAL_PROFILES, SOCIAL_POST_DATABASE, SOCIAL_CONTEXT_DATABASE, SOCIAL_REPLIES } from './social-database.js';
import { livePressure } from './live-pressure.js';

const hashSocial = value => {
  let valueHash = 2166136261;
  for (const char of String(value)) {
    valueHash ^= char.charCodeAt(0);
    valueHash = Math.imul(valueHash, 16777619);
  }
  return valueHash >>> 0;
};
const chooseSocial = (items, seed) => items[hashSocial(seed) % items.length];
const plain = value => typeof value === 'string' ? value : '';
const recentPublished = state => (state.releases || []).filter(release =>
  Number.isFinite(release?.day) && release.day <= state.d).at(-1);
const liveBanner = state => {
  const currentWeek = Math.floor((state.d || 0) / 7) + 1;
  return (state.bans || []).find(banner => banner?.s <= currentWeek &&
    (banner.w == null || currentWeek < banner.s + banner.w) &&
    (!banner.releasePlanId || (state.releasePlans || []).some(plan =>
      plan.id === banner.releasePlanId && plan.status === 'published')));
};
const characterName = state => {
  const item = (state.items || []).filter(member => member?.done && member.t?.endsWith('c') &&
    !member.releasePending).at(-1);
  return item?.n || 'the newest hero';
};
const REACTIONS = {
  launch: ['Just started {game}. Anyone have beginner tips?', 'The {theme} world in {game} is drawing me in.',
    'Launch week! What should new players focus on first?', 'I tried {game} because of the art. Staying for the music.'],
  update: ['Version {version} is here. What are you trying first?', 'Read the {update} notes. Curious what everyone thinks.',
    'First impressions of {update}? I have a few thoughts.', 'The latest update brought a lot of friends back to {game}.'],
  upcoming: ['The next update is called {update}. What are you hoping it brings?',
    'I am saving resources until we know more about {update}.',
    'Is anyone else making a wishlist for the next version?',
    'I would love some insight into what the team is working on next.'],
  banner: ['Is {banner} worth pulling on if I am saving for future heroes?',
    '{banner} has the whole group chat debating our savings.',
    'Can someone do a pull-value breakdown for {banner}?',
    'I keep changing my mind about the current banner lineup.',
    'Anyone tried building a team around {character} from the current rotation?'],
  roster: ['What is everyone pairing with {character} this week?',
    'My {character} build is finally coming together.',
    'Does {character} work better in fast rotations or longer encounters?',
    'I want more guides that show unusual character team combinations.'],
  event: ['This event has me checking in every day. How far is everyone?',
    'What is the best thing to prioritize during the current event?',
    'I am curious how long the community can keep this event hype going.'],
  recovery: ['A stability patch would make a huge difference for {game}.',
    'Anyone else reporting technical issues this week? More details would help.',
    'The performance complaints deserve a proper follow-up from the studio.'],
  debate: ['I think the game is fun, but the rewards still need some tuning.',
    'Unpopular opinion: {mechanics} is strongest when it stays simple.',
    'I understand the complaints, but there is still a lot to like here.']
};
const TOPIC_REPLIES = {
  gameplay: [
    'Try a shorter rotation before using your big cooldowns.',
    'The timing window feels different once you account for enemy recovery.',
    'I tested a defensive setup and the fight became much more manageable.',
    'Counterpoint: the combat is fine, but the tutorial does not explain the rhythm.'
  ],
  story: [
    'The little detail in the previous chapter changes how I read that scene.',
    'I think that line is foreshadowing, not a confirmed reveal.',
    'No spoilers, but rewatch the earlier dialogue for a clue.',
    'I would like the next chapter to spend more time on the supporting cast.'
  ],
  art: [
    'The lighting is my favorite part; the environments have real personality.',
    'I would love an option to inspect the character models up close.',
    'The effects look great until several abilities overlap.',
    'The older outfits could use a small polish pass.'
  ],
  audio: [
    'The ambient tracks are better with headphones.',
    'I wish there was a separate battle music volume slider.',
    'The boss track really changes the mood of that encounter.',
    'I am still hoping for an official soundtrack playlist.'
  ],
  tech: [
    'Could you share your device and graphics settings? That might narrow it down.',
    'I have seen this on older hardware, but not every session.',
    'A stable frame rate would help more than extra visual effects.',
    'I would rather have a small reliable patch than another rushed feature.'
  ],
  comm: [
    'A clear schedule from the studio would help everyone plan.',
    'The community guides have been more useful than I expected.',
    'A short Q&A could settle half the questions in this thread.',
    'I would love a fan art spotlight or a build showcase.'
  ],
  roster: [
    'Team synergy matters more than raw rarity in that setup.',
    'I would pair that character with a support who can cover downtime.',
    'Has anyone tested the signature weapon against a standard option?',
    'The kit looks great, but I would wait for more actual build testing.'
  ],
  banner: [
    'Check the pity counter before comparing the options.',
    'I would save unless the featured character fills a role you need.',
    'The current rotation is better for new accounts than established teams.',
    'Do not forget that weapon pulls and character pulls have different tradeoffs.'
  ],
  release: [
    'The patch notes helped, but I want to see how the changes feel in play.',
    'I would prioritize stability before the next big content drop.',
    'Nice to see people comparing real experiences instead of guessing.',
    'I hope the team collects this feedback for the next version.'
  ]
};
const STUDIO_RESPONSE_TEMPLATES = {
  thank: {
    tech: 'Thanks for sharing your experience. We appreciate the details and the patience.',
    banner: 'Thanks for the feedback on banners. We are listening to different player perspectives.',
    roster: 'Thanks for taking the time to discuss character builds. We love seeing the experiments.',
    default: 'Thanks for sharing this. We appreciate you being part of the community.'
  },
  acknowledge: {
    tech: 'We hear your performance concerns. Please keep sharing device details so we can review the feedback.',
    banner: 'We hear the concerns about banner value and will keep following the discussion.',
    release: 'We are tracking the feedback on this update and will share news when we have it.',
    default: 'We hear you. We are collecting feedback and will keep the conversation open.'
  },
  ask: {
    tech: 'Which device and settings are you using? Specific details help us understand the reports.',
    roster: 'Which team or build are you running? We would love to hear what you tested.',
    banner: 'Which banner or pull rule would you most like us to revisit?',
    story: 'Which part of the story would you like to see explored next?',
    default: 'What would you change first? We would like to hear more.'
  }
};
const POLLS = {
  gameplay: ['What would improve combat most?', ['New bosses', 'More team options', 'Better tutorials']],
  story: ['What kind of story would you play next?', ['Character quests', 'Main story', 'World lore']],
  tech: ['What should the team prioritize?', ['Performance', 'Bug fixes', 'Accessibility']],
  roster: ['What hero role do you want next?', ['Damage', 'Support', 'Healer']],
  banner: ['How are you handling this rotation?', ['Pulling now', 'Saving', 'Still deciding']],
  release: ['What should the next update focus on?', ['New content', 'Quality fixes', 'Events']],
  comm: ['Which community activity sounds best?', ['Fan art', 'Build sharing', 'Q&A']]
};
const INTERESTS = {
  gameplay: ['combo_lab','raidcoffee','build_crafter','rpg_enthusiast','healerclub'],
  story: ['lore_keeper','story_mode','worldwanderer','theoryboard','rainyquest'],
  art: ['pixelwitch','sakura_main','moonlit_fox','starward'],
  audio: ['nightowl','tea_time_gamer','rainyquest','starward'],
  tech: ['patchnotespls','nightowl','critic_kai','daily_login'],
  comm: ['tea_time_gamer','daily_login','starward','moonlit_fox'],
  roster: ['build_crafter','sakura_main','healerclub','combo_lab','theoryboard'],
  banner: ['f2p_andy','dailydolphin','whalewatcher','soft_pity','pulladdict'],
  release: ['patchnotespls','critic_kai','daily_login','rpg_enthusiast']
};
function expandCommunityText(template, state) {
  const release = recentPublished(state);
  const banner = liveBanner(state);
  const upcoming = (state.releasePlans || []).find(plan => ['draft','qa','ready'].includes(plan?.status));
  const replacements = {
    game: plain(state.g?.n) || 'this game',
    theme: (plain(state.g?.theme) || plain(state.g?.genre) || 'fantasy').replaceAll('-', ' '),
    mechanics: (plain(state.g?.mechanics) || 'RPG').replaceAll('-', ' '),
    character: characterName(state),
    banner: plain(banner?.name) || 'the current banner',
    update: plain(upcoming?.name) || plain(release?.name) || 'the next update',
    version: plain(release?.version) || '1.0.0'
  };
  return template.replace(/\{([a-z]+)\}/g, (_, name) => replacements[name] || '');
}
function scoreMood(state, topic) {
  const q = state.q?.[topic];
  const value = topic === 'banner' && state.gacha?.rate < .6 ? 32 :
    Number.isFinite(q) ? q * 20 : Number.isFinite(state.sat) ? state.sat : 60;
  return value >= 72 ? 'positive' : value < 46 ? 'negative' : 'neutral';
}
function contextScenes(state) {
  const ph = state.ph, day = state.d || 0;
  const pressure = ph === 3 ? livePressure(state) : null;
  const choices = [];
  const add = (topic, mood, lines, weight = 1) => {
    for (let i = 0; i < weight; i++) choices.push({ topic, mood, lines });
  };
  const basics = ph === 2 ? ['story','art','comm','gameplay'] : Object.keys(SOCIAL_POST_DATABASE);
  for (const topic of basics) add(topic, scoreMood(state, topic), SOCIAL_POST_DATABASE[topic][scoreMood(state, topic)]);
  if (ph === 2) add('comm', 'positive', REACTIONS.launch, 4);
  if (ph !== 3) return choices;
  const latest = recentPublished(state);
  if (latest && day - latest.day <= 21) add('release', scoreMood(state, 'release'), REACTIONS.update, 3);
  const upcoming = (state.releasePlans || []).some(plan => ['draft','qa','ready'].includes(plan?.status));
  if (upcoming) add('release', 'neutral', REACTIONS.upcoming, 2);
  if (liveBanner(state)) add('banner', scoreMood(state,'banner'), REACTIONS.banner, 4);
  if ((state.items || []).some(item => item?.done && item.t?.endsWith('c') && !item.releasePending))
    add('roster', scoreMood(state,'roster'), REACTIONS.roster, 2);
  if ((state.updates || []).some(update => update?.type === 'event' && update.done &&
    (!Number.isFinite(update.completed) || Math.abs(Math.floor(day/7)+1-update.completed) < 5)))
    add('comm', 'positive', REACTIONS.event, 2);
  if (pressure?.bugsReported > 0) {
    add('tech', 'negative', SOCIAL_CONTEXT_DATABASE.bugs, 4);
    add('tech', 'negative', REACTIONS.recovery, 2);
  }
  if (pressure?.overdueDays > 0) add('release', 'negative', SOCIAL_CONTEXT_DATABASE.stale, 3);
  if (pressure?.rivalPressure > 2) add('release', 'neutral', SOCIAL_CONTEXT_DATABASE.competition, 2);
  if (pressure?.controversies?.length) add('roster', 'negative', SOCIAL_CONTEXT_DATABASE.backlash, 3);
  if (Number.isFinite(state.sat) && state.sat < 50) add('comm', 'negative', REACTIONS.debate, 2);
  return choices;
}
function authorForTopic(state, topic, seed, exclude = []) {
  const interested = (INTERESTS[topic] || []).map(handle => SOCIAL_PROFILES.find(person => person.handle === handle)).filter(Boolean);
  const everyone = interested.length ? interested : SOCIAL_PROFILES;
  const recent = new Set(exclude);
  const rotated = Array.from({ length: everyone.length }, (_, i) => everyone[(hashSocial(seed) + i) % everyone.length]);
  return (rotated.find(person => !recent.has(person.handle)) ||
    SOCIAL_PROFILES.find(person => !recent.has(person.handle)) || rotated[0]).handle;
}
function communityScene(state, slot = 0, cadence = 'weekly') {
  if (!state?.g || state.ph < 2) return null;
  const seed = [state.d, state.g.n, slot, cadence, state.socialPostId || 0].join(':');
  const scenes = contextScenes(state);
  const chosen = chooseSocial(scenes, seed + ':scene');
  const templates = chosen.lines;
  const recent = new Set((state.posts || []).slice(0, 45).map(post => post?.t));
  const offset = hashSocial(seed + ':text') % templates.length;
  const alternatives = Array.from({ length: templates.length }, (_, i) =>
    expandCommunityText(templates[(offset + i) % templates.length], state));
  const text = alternatives.find(value => !recent.has(value)) || alternatives[0];
  const recentAuthors = (state.posts || []).slice(0, 3).map(post => post?.author);
  const author = authorForTopic(state, chosen.topic, seed + ':author', recentAuthors);
  const sentiment = chosen.mood === 'positive' ? 1 : chosen.mood === 'negative' ? -1 : 0;
  return { text, sentiment, topic: chosen.topic, author };
}
function contextualReply(state, post, index) {
  const topic = TOPIC_REPLIES[post.topic] ? post.topic : 'comm';
  const seed = [post.id, post.t, state.d, index, topic].join(':');
  const templates = TOPIC_REPLIES[topic] || SOCIAL_REPLIES.neutral;
  const recentReplies = new Set((post.replies || []).map(reply => reply.text));
  const offset = hashSocial(seed + ':text') % templates.length;
  const text = Array.from({ length: templates.length }, (_, i) => templates[(offset + i) % templates.length])
    .find(line => !recentReplies.has(line)) || chooseSocial(SOCIAL_REPLIES[post.s > 0 ? 'positive' : post.s < 0 ? 'negative' : 'neutral'], seed + ':fallback');
  const excluded = [post.author, ...(post.replies || []).slice(-2).map(reply => reply.author)];
  const author = authorForTopic(state, topic, seed + ':author', excluded);
  return { author, text, likes: hashSocial(seed + ':likes') % 26,
    day: Math.max(post.day || 0, state.d || 0),
    ...(index > 0 && index % 2 === 1 ? { replyTo: index - 1 } : {}) };
}
function studioResponse(state, post, tone) {
  const group = STUDIO_RESPONSE_TEMPLATES[tone];
  if (!group) return null;
  return expandCommunityText(group[post.topic] || group.default, state);
}
function communityPoll(topic, state, seed) {
  const poll = POLLS[topic];
  if (!poll) return null;
  return { question: poll[0], options: poll[1].map((label, index) => ({
    label, votes: 12 + hashSocial(seed + ':poll:' + index) % 110
  })), voted: null };
}

export { hashSocial, communityScene, contextualReply, studioResponse, communityPoll, authorForTopic };
