import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { socialTimeline, feedOrder } from '../src/social-timeline-ui.js';
import { tick } from '../src/simulation.js';
import { communityScene, contextualReply, communityPoll, authorForTopic } from '../src/social-conversation-engine.js';
import { advanceSocialActivity, generateWeeklyConversation, generatePost, automaticSocialPost, MAX_POSTS,
  respondToSocialPost, reactToSocialReply, voteSocialPoll, socialTopicSelection, socialFeedSelection,
  toggleSocialReplies, validSocialState } from '../src/social-model.js';

test('community writing responds to game context with relevant releases, banners, roles and personas', t => {
  const { state } = gameFixture(t, 3);
  state.d = 77;
  state.releases = [{ id: 1, day: 77, name: 'Moonlit Festival', version: '1.1.0', type: 'event' }];
  state.bans = [{ id: 1, s: 10, w: 4, kind: 'limited', name: 'Aurora Spotlight' }];
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Aurora', done: 1 }];
  const rs = state.rs, cash = state.cash;
  const results = Array.from({ length: 24 }, (_, slot) => communityScene(state, slot, 'weekly'));
  assert.ok(results.every(result => result && result.text.length > 12));
  assert.ok(results.some(result => /Moonlit Festival|1\.1\.0/.test(result.text)),
    'recent release information contributes to conversations');
  assert.ok(results.some(result => /Aurora Spotlight|Aurora/.test(result.text)),
    'live banner and released roster appear in conversations');
  assert.ok(results.every(result => typeof result.author === 'string'));
  assert.notEqual(authorForTopic(state, 'roster', 'a', ['sakura_main']),
    'sakura_main', 'conversation personas avoid an excluded author');
  assert.equal(state.rs, rs);
  assert.equal(state.cash, cash);
  assert.equal(state.posts.length, 0, 'writing a preview does not publish content');
});

test('daily activity generates new posts and deepens threads only once per in-game day', t => {
  const { state } = gameFixture(t, 3);
  const before = { rs: state.rs, cash: state.cash, sat: state.sat };
  state.d = 70;
  const first = advanceSocialActivity(state);
  assert.ok(first.length >= 1);
  assert.ok(first.every(post => post.socialVersion === 1 && post.replies.length <= 5));
  const previous = structuredClone(state);
  assert.deepEqual(advanceSocialActivity(state), []);
  assert.deepEqual(state, previous, 'repeated daily updates cannot duplicate activity');
  for (let day = 71; day <= 105; day++) {
    state.d = day;
    advanceSocialActivity(state);
  }
  assert.ok(state.posts.length >= 8, 'the promotional timeline remains active between weekly turns');
  assert.ok(state.posts.some(post => post.replies.length > 5), 'active discussions gain follow-ups');
  assert.ok(state.posts.length <= MAX_POSTS);
  assert.equal(state.rs, before.rs, 'generated activity never consumes game RNG');
  assert.equal(state.cash, before.cash);
  assert.equal(state.sat, before.sat);
  assert.equal(validSocialState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.socialActivity.lastDay, 105);
});

test('thread replies are topical, branch into discussions and use different player handles', t => {
  const { state } = gameFixture(t, 3);
  const post = generatePost(state, 'Frame drops keep interrupting my boss fights.', -1, 'tech');
  const original = post.replies.map(reply => reply.author);
  assert.ok(post.replies.every(reply => /device|graphics|hardware|frame|patch|stability|performance|settings|reports|reliable|effects/i.test(reply.text)),
    'technical threads include relevant advice or criticism');
  for (let i = post.replies.length; i < 10; i++) {
    const reply = contextualReply(state, post, i);
    post.replies.push(reply);
  }
  assert.equal(post.replies.length, 10);
  assert.ok(post.replies.some(reply => Number.isSafeInteger(reply.replyTo)));
  assert.ok(post.replies.every(reply => reply.author !== post.author));
  assert.ok(new Set(original).size >= Math.min(2, original.length));
  assert.equal(validSocialState(state), true);
});

test('the studio can join player discussions once, with context-aware responses and no free hype', t => {
  const { state } = gameFixture(t, 3);
  const post = generatePost(state, 'These performance problems are frustrating.', -1, 'tech');
  const before = { cash: state.cash, rs: state.rs, hype: state.socialPublicity.hype };
  assert.equal(toggleSocialReplies(state, post.id), true);
  assert.doesNotMatch(socialTimeline(state), /Respond as the studio|Acknowledge feedback/,
    'generic player discussions are now hidden from the promotional timeline');
  assert.equal(respondToSocialPost(state, post.id, 'acknowledge'), true);
  assert.equal(post.replies.filter(reply => reply.author === 'studio').length, 1);
  assert.match(post.replies.find(reply => reply.author === 'studio').text, /performance concerns/);
  assert.equal(respondToSocialPost(state, post.id, 'thank'), false, 'cannot spam official replies');
  assert.equal(respondToSocialPost(state, post.id, 'invalid'), false);
  assert.doesNotMatch(socialTimeline(state), /Your studio has joined this conversation/);
  assert.deepEqual({ cash: state.cash, rs: state.rs, hype: state.socialPublicity.hype }, before);
  assert.equal(validSocialState(state), true);
});

test('players can like individual replies, with invalid and repeated actions guarded', t => {
  const { state } = gameFixture(t, 3);
  const post = automaticSocialPost(state, 'hype', 'reply-like-test', 'New roster teasers are on the way!', 'roster');
  const likes = post.replies[0].likes;
  assert.equal(reactToSocialReply(state, post.id, 0), true);
  assert.equal(post.replies[0].likes, likes + 1);
  assert.equal(post.replies[0].liked, true);
  assert.equal(reactToSocialReply(state, post.id, 0), true);
  assert.equal(post.replies[0].likes, likes);
  assert.equal(reactToSocialReply(state, post.id, 999), false);
  assert.equal(reactToSocialReply(state, -1, 0), false);
  toggleSocialReplies(state, post.id);
  assert.match(socialTimeline(state), /onclick="reactSocialReply\(/);
});

test('polls count exactly one vote per player and survive save/load', t => {
  const { state } = gameFixture(t, 3);
  const poll = communityPoll('roster', state, 'poll-test');
  const post = generatePost(state, 'What kind of new hero would you like?', 0, 'roster',
    { poll, system:true,engagement:true,postType:'teaser' });
  post.autoKind='teaser';post.autoKey='poll-test';
  assert.ok(post.poll);
  const prior = post.poll.options[1].votes;
  assert.match(socialTimeline(state), /Community poll/);
  assert.match(socialTimeline(state), /voteSocialPoll\(/);
  assert.equal(voteSocialPoll(state, post.id, 1), true);
  assert.equal(voteSocialPoll(state, post.id, 1), false);
  assert.equal(voteSocialPoll(state, post.id, 44), false);
  assert.equal(post.poll.options[1].votes, prior + 1);
  assert.equal(post.poll.voted, 1);
  assert.match(socialTimeline(state), /Your vote is saved/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.posts[0].poll.voted, 1);
});

test('legacy topic filters do not change the streamlined newest-first announcement feed', t => {
  const { state } = gameFixture(t,3);
  const roster=automaticSocialPost(state,'teaser','roster-preview','Meet the next heroes soon!','roster');
  const next=automaticSocialPost(state,'hype','update-hype','Big announcements are coming!','release');
  const ids=[next.id,roster.id];
  assert.equal(socialTopicSelection(state,'roster'),true);
  assert.equal(socialFeedSelection(state,'latest'),true);
  assert.deepEqual(feedOrder(state).map(post=>post.id),ids);
  assert.equal(socialFeedSelection(state,'discussions'),true);
  assert.deepEqual(feedOrder(state).map(post=>post.id),ids);
  assert.equal(socialTopicSelection(state,'__proto__'),false);
  assert.equal(socialFeedSelection(state,'unknown'),false);
  const snapshot=structuredClone(state);
  const html=socialTimeline(state);
  assert.match(html,/Announcements/);
  assert.doesNotMatch(html,/Filter community topics|setSocialFeed\('discussions'\)/);
  assert.deepEqual(state,snapshot);
  assert.equal(socialTopicSelection(state,'all'),true);
  assert.equal(feedOrder(state).length,2);
});

test('malformed poll, reply chain and activity metadata are rejected without damaging older saves', t => {
  const { state } = gameFixture(t, 3);
  const post = generatePost(state, 'A new team idea?', 0, 'roster', { poll: communityPoll('roster', state, 'abc') });
  const baseline = structuredClone(state);
  for (const broken of [
    copy => { copy.posts[0].poll.options[0].votes = -1; },
    copy => { copy.posts[0].poll.voted = 999; },
    copy => { copy.posts[0].replies[0].replyTo = 0; },
    copy => { copy.socialActivity = { lastDay: copy.d + 1 }; }
  ]) {
    const invalid = structuredClone(baseline);
    broken(invalid);
    assert.equal(load(JSON.stringify(invalid)), false);
  }
  assert.equal(post.id, 1);
  assert.deepEqual(state, baseline);
  delete state.socialActivity;
  assert.equal(load(JSON.stringify(state)), true, 'old games without activity metadata remain compatible');
  assert.equal(runtime.S.socialActivity.lastDay, null);
});

test('the actual game clock advances the community without requiring Social to be opened', t => {
  const { state } = gameFixture(t, 3);
  state.d = 71;
  assert.equal(state.posts.length, 0);
  tick();
  assert.equal(state.d, 72);
  assert.ok(state.posts.some(post => post.socialVersion === 1));
  assert.equal(state.socialActivity.lastDay, 72);
  const before = structuredClone(state);
  socialTimeline(state);
  assert.deepEqual(state, before, 'UI rendering cannot manufacture posts');
});

test('weekly conversations still produce topical saved posts with no game RNG consumption', t => {
  const { state } = gameFixture(t, 3);
  const before = state.rs;
  const a = generateWeeklyConversation(state, 0);
  const b = generateWeeklyConversation(state, 1);
  assert.ok(a && b);
  assert.ok(a.replies.length <= 5 && b.replies.length <= 5);
  assert.equal(state.rs, before);
  assert.equal(validSocialState(state), true);
});
