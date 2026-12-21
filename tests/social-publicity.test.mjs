import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { initialLaunchRelease, recordRelease, recordPlayerReview } from '../src/releases.js';
import { storePage } from '../src/app-store-ui.js';
import { socialTimeline } from '../src/social-timeline-ui.js';
import { MAX_PUBLICITY, quoteStudioPost, publishStudioPost,
  socialPublicityStatus, decaySocialPublicity, launchSocialReach,
  liveSocialAcquisition, validSocialPublicity } from '../src/social-publicity.js';

const words = 'A new story is arriving with more heroes and adventures.';

test('studio announcement creates a single official post with replies and bounded hype', t => {
  const { state } = gameFixture(t, 0);
  state.g = { n: 'Test Studio', mon: 1, theme: 'fantasy', mechanics: 'action-rpg', logo: '⭐', col: '#7c5cff' };
  const baseline = { cash: state.cash, rs: state.rs };
  const preview = quoteStudioPost(state, 'teaser', words);
  assert.equal(preview.ok, true);
  const published = publishStudioPost(state, 'teaser', words);
  assert.equal(published.ok, true);
  assert.equal(state.posts.length, 1);
  assert.equal(state.posts[0].author, 'studio');
  assert.equal(state.posts[0].promoted, true);
  assert.ok(state.posts[0].replies.length > 0);
  assert.ok(state.posts[0].likes > 0);
  assert.ok(published.gain > 0);
  assert.equal(state.cash, baseline.cash);
  assert.equal(state.rs, baseline.rs);
  assert.equal(publishStudioPost(state, 'teaser', words).ok, false);
  assert.equal(launchSocialReach(state), Math.round(published.hype * 65));
  const before = structuredClone(state);
  const html = socialTimeline(state);
  assert.match(html, /Community feed/);
  assert.match(html, /A new story is arriving/);
  assert.match(html, /data-studio-post-composer="true"/);
  assert.doesNotMatch(html, /<textarea/);
  assert.deepEqual(state, before, 'rendering never builds free hype or generates posts');
  assert.equal(validSocialPublicity(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.socialPublicity.hype, published.hype);
  assert.equal(publishStudioPost(runtime.S, 'devlog', words).ok, false);
});

test('three-day cooldown, slow decay and hard publicity cap survive long play', t => {
  const { state } = gameFixture(t, 3);
  state.g ||= { n: 'Live', mon: 1 };
  state.mau = 12000;
  const first = publishStudioPost(state, 'announcement', words);
  assert.equal(first.ok, true);
  const initial = state.socialPublicity.hype;
  state.d += 1;
  decaySocialPublicity(state);
  assert.ok(state.socialPublicity.hype < initial);
  assert.equal(socialPublicityStatus(state).daysRemaining, 2);
  assert.equal(publishStudioPost(state, 'teaser', words).ok, false);
  state.d += 2;
  decaySocialPublicity(state);
  assert.equal(socialPublicityStatus(state).ready, true);
  assert.equal(publishStudioPost(state, 'character', words).ok, true);
  for (let i = 0; i < 40; i++) {
    state.d += 3;
    decaySocialPublicity(state);
    publishStudioPost(state, 'announcement', words);
  }
  assert.ok(state.socialPublicity.hype <= MAX_PUBLICITY);
  assert.ok(state.socialPublicity.hype < 95,
    'posting the same free announcement every three days cannot keep hype permanently maxed');
  assert.ok(socialPublicityStatus(state).postFatigue > .25);
  assert.match(socialTimeline(state), /Frequent announcements get less attention/);
  assert.ok(liveSocialAcquisition(state) > 0);
  const once = state.socialPublicity.hype;
  decaySocialPublicity(state);
  assert.equal(state.socialPublicity.hype, once);
  const invalid = structuredClone(state);
  invalid.socialPublicity.hype = 200;
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.equal(load(JSON.stringify(state)), true);
});

test('invalid messages and unrelated posts never generate studio publicity', t => {
  const { state } = gameFixture(t, 3);
  const before = structuredClone(state);
  for (const [topic, text] of [['invalid', words], ['teaser', 'short'], ['teaser', 'x'.repeat(281)]]) {
    assert.equal(publishStudioPost(state, topic, text).ok, false);
  }
  assert.deepEqual(state, before);
  assert.equal(launchSocialReach(state), 0);
  assert.equal(liveSocialAcquisition(state), 0);
});

test('launch and updates create version-specific batches that update store star ratings', t => {
  const { state } = gameFixture(t, 3);
  state.sat = 85;
  const launch = initialLaunchRelease(state);
  assert.ok(launch);
  assert.equal(state.reviews.length, 3);
  assert.equal(state.reviews.every(review => review.version === '1.0.0'), true);
  const initial = storePage(state);
  assert.match(initial, /OVERALL RATING/);
  assert.match(initial, /CURRENT VERSION 1\.0\.0/);
  state.sat = 12;
  const patch = recordRelease(state, { key: 'update:12', type: 'patch', name: 'Bug fixes' });
  assert.equal(patch.version, '1.0.1');
  assert.equal(state.reviews.length, 6);
  assert.equal(state.reviews.filter(review => review.version === '1.0.1').length, 3);
  const page = storePage(state);
  assert.match(page, /CURRENT VERSION 1\.0\.1/);
  assert.match(page, /3 ratings since this release/);
  assert.match(page, /6 saved reviews/);
  assert.match(page, /Bug fixes/);
  assert.notEqual(page, initial);
  const snapshot = JSON.stringify(state);
  assert.equal(recordRelease(state, { key: 'update:12', type: 'patch' }), null);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(load(snapshot), true);
  assert.equal(runtime.S.reviews.length, 6);
  assert.match(storePage(runtime.S), /CURRENT VERSION 1\.0\.1/);
});

test('legacy live saves without publicity metadata remain importable', t => {
  const { state } = gameFixture(t, 3);
  delete state.socialPublicity;
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.socialPublicity.hype, 0);
  assert.equal(socialPublicityStatus(runtime.S).ready, true);
});
