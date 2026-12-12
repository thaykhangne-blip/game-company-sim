import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { generatePost, validSocialState } from '../src/social-model.js';
import { contextualReply } from '../src/social-conversation-engine.js';
import { publishStudioPost } from '../src/social-publicity.js';
import { socialTimeline } from '../src/social-timeline-ui.js';
import { STUDIO_COMMENT_DATABASE, TOPIC_COMMENT_DATABASE, MOOD_COMMENT_DATABASE } from '../src/social-comment-database.js';
import { REPLY_INTENT_DATABASE, socialReplyIntent } from '../src/social-reply-intents.js';

const message = 'Here is a detailed look at what our studio has been working on this week.';

test('every studio post type has a substantial unique contextual comment database', () => {
  assert.deepEqual(Object.keys(STUDIO_COMMENT_DATABASE).sort(),
    ['announcement', 'character', 'devlog', 'teaser']);
  const all = new Set();
  for (const [type, bank] of Object.entries(STUDIO_COMMENT_DATABASE)) {
    for (const mood of ['general', 'positive', 'neutral', 'negative']) {
      assert.ok(bank[mood].length >= 8, type + ' ' + mood);
      for (const line of bank[mood]) {
        assert.ok(line.length > 15 && line.length <= 600);
        assert.ok(!all.has(line), 'a studio comment must not be recycled across types or moods: ' + line);
        all.add(line);
      }
    }
  }
  assert.ok(all.size >= 140);
  assert.ok(Object.keys(TOPIC_COMMENT_DATABASE).length >= 9);
  for (const lines of Object.values(TOPIC_COMMENT_DATABASE)) assert.ok(lines.length >= 10);
  for (const lines of Object.values(MOOD_COMMENT_DATABASE)) assert.ok(lines.length >= 8);
});

test('official replies follow the actual studio message even when its category differs', t => {
  const { state } = gameFixture(t, 3);
  state.g ||= { n: 'Social test', theme: 'fantasy', mechanics: 'action-rpg' };
  state.sat = 80;
  for (const [type, bank] of Object.entries(STUDIO_COMMENT_DATABASE)) {
    state.d += 3;
    const result = publishStudioPost(state, type, message);
    assert.equal(result.ok, true, type);
    assert.equal(result.post.postType, type);
    // The message is explicitly about studio work, irrespective of the
    // selected promotion category. Teaser footage/character pulls are off-topic.
    assert.equal(socialReplyIntent(result.post), 'devlog');
    const allowed = new Set(REPLY_INTENT_DATABASE.devlog);
    assert.ok(result.post.replies.length > 0);
    assert.ok(result.post.replies.every(reply => allowed.has(reply.text)), type);
    assert.equal(new Set(result.post.replies.map(reply => reply.text)).size, result.post.replies.length);
    assert.match(socialTimeline(state),new RegExp('data-post-id="'+result.post.id+'"'),
      'manually published studio posts are restored to the shared timeline');
  }
  assert.equal(validSocialState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.posts.map(post => post.postType), state.posts.map(post => post.postType));
});

test('negative and neutral official posts stay on their announced subject', t => {
  const { state } = gameFixture(t, 3);
  state.sat = 20;
  const critical = publishStudioPost(state, 'character',
    'Character spotlight: A new hero kit is being revealed for upcoming teams.');
  assert.equal(critical.ok, true);
  assert.equal(socialReplyIntent(critical.post), 'characterPreview');
  assert.ok(critical.post.replies.every(reply => REPLY_INTENT_DATABASE.characterPreview.includes(reply.text)));
  state.d += 3;
  state.sat = 55;
  const neutral = publishStudioPost(state, 'announcement',
    'Official update: the next version is planned for Week 35.');
  assert.equal(neutral.ok, true);
  assert.equal(socialReplyIntent(neutral.post), 'upcoming');
  assert.ok(neutral.post.replies.every(reply => REPLY_INTENT_DATABASE.upcoming.includes(reply.text)));
});

test('comments avoid duplicates in a thread and recently active discussions', t => {
  const { state } = gameFixture(t, 3);
  state.d = 40;
  for (let iteration = 0; iteration < 12; iteration++) {
    const post = generatePost(state, 'Testing team rotations ' + iteration, 1, 'gameplay');
    while (post.replies.length < 10) {
      post.replies.push(contextualReply(state, post, post.replies.length));
    }
    assert.equal(new Set(post.replies.map(reply => reply.text)).size, 10);
  }
  assert.equal(validSocialState(state), true);
});

test('malformed studio post types are rejected while legacy untyped posts still load', t => {
  const { state } = gameFixture(t, 3);
  state.d += 3;
  assert.equal(publishStudioPost(state, 'teaser', message).ok, true);
  const good = structuredClone(state);
  delete good.posts[0].postType;
  assert.equal(load(JSON.stringify(good)), true);
  const bad = structuredClone(state);
  bad.posts[0].postType = '__proto__';
  assert.equal(load(JSON.stringify(bad)), false);
  const nonStudio = structuredClone(state);
  nonStudio.posts[0].sys = 0;
  assert.equal(load(JSON.stringify(nonStudio)), false);
});
