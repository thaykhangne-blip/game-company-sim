import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { socialScreen } from '../src/social-ui.js';
import { socialTimeline, safePostText } from '../src/social-timeline-ui.js';
import { storePage, setReviewSort, showMoreReviews, showLessReviews, STORE_REVIEW_PAGE_SIZE } from '../src/app-store-ui.js';
import { SOCIAL_PROFILES, SOCIAL_POST_DATABASE, SOCIAL_REPLIES } from '../src/social-database.js';
import { generatePost, generateWeeklyConversation, automaticSocialPost, reactToPost, toggleSocialReplies,
  socialFeedSelection, migrateSocialState, validSocialState } from '../src/social-model.js';

test('fictional player database has a broad, reusable set of profiles, topics and replies', () => {
  assert.ok(SOCIAL_PROFILES.length >= 20);
  assert.equal(new Set(SOCIAL_PROFILES.map(profile => profile.handle)).size, SOCIAL_PROFILES.length);
  for (const [key, category] of Object.entries(SOCIAL_POST_DATABASE)) {
    for (const sentiment of ['positive', 'neutral', 'negative'])
      assert.ok(category[sentiment].length >= 3, key + ' needs varied templates');
  }
  for (const entries of Object.values(SOCIAL_REPLIES)) assert.ok(entries.length >= 10);
});

test('social posts, threads, and reactions are created once and retain deterministic saved data', t => {
  const { state } = gameFixture(t, 3);
  state.g.n = 'Crystal Legends';
  state.mau = 12000;
  state.d = 49;
  const oldRandom = state.rs, oldCash = state.cash;
  const post = automaticSocialPost(state,'teaser','rework-test','A first look at Crystal Legends is coming soon!','release');
  assert.ok(post && post.socialVersion === 1);
  assert.equal(post.author,'studio');
  assert.ok(post.t.length > 20);
  assert.ok(post.replies.length >= 1 && post.replies.length <= 5);
  assert.equal(state.rs, oldRandom, 'social generation must not consume the gameplay RNG');
  assert.equal(state.cash, oldCash, 'social generation does not charge the studio');
  const initial = structuredClone(state);
  const rendered = socialTimeline(state);
  assert.match(rendered, /Community feed/);
  assert.match(rendered, /onclick="reactSocialPost/);
  assert.match(rendered, /onclick="toggleSocialThread/);
  assert.deepEqual(state, initial, 'opening timeline is read-only');
  assert.equal(reactToPost(state, post.id, 'like'), true);
  assert.equal(post.liked, true);
  assert.equal(post.likes, initial.posts[0].likes + 1);
  assert.equal(reactToPost(state, post.id, 'like'), true);
  assert.equal(post.liked, false);
  assert.equal(post.likes, initial.posts[0].likes);
  assert.equal(toggleSocialReplies(state, post.id), true);
  assert.match(socialTimeline(state), /role="region" aria-label="Replies to post"/);
  assert.equal(socialFeedSelection(state, 'latest'), true);
  assert.equal(state.ui.socialFeed, 'latest');
  assert.equal(reactToPost(state, post.id, 'publish'), false);
  assert.equal(reactToPost(state, -1, 'like'), false);
  assert.equal(validSocialState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.posts[0].id, post.id);
  assert.deepEqual(runtime.S.posts[0].replies, post.replies);
  assert.equal(runtime.S.ui.socialFeed, 'latest');
});

test('old and escaped posts are hidden from the auto-announcement feed while escaping remains safe', t => {
  const { state } = gameFixture(t, 3);
  state.posts = [
    { t: '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Hero&quot; &#39;name&#39;', s: 1 },
    { t: '<script>alert(1)</script>', sys: 1 },
    { t: '&amp;lt;still text&amp;gt;', s: -1 }
  ];
  const before = structuredClone(state);
  state.ui.socialTab = 'media';
  const html = socialScreen();
  assert.match(html, /Showing 0 of the 30 most recent posts/);
  assert.doesNotMatch(html, /img src=x|still text|<script/);
  assert.deepEqual(state, before);
  assert.equal(safePostText('<script>'), '&lt;script&gt;');
  assert.match(safePostText('&lt;img src=x&gt;'), /&lt;img src=x&gt;/);
});

test('the new model rejects malformed persisted posts without discarding legacy saves', t => {
  const { state } = gameFixture(t, 3);
  state.posts = [{ t: 'Hello from an older save', s: 1, a: 'story' }];
  delete state.socialPostId;
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.posts[0].t, 'Hello from an older save');
  assert.equal(runtime.S.socialPostId, 0);
  const before = structuredClone(runtime.S);
  const invalid = structuredClone(before);
  invalid.posts = [{ socialVersion: 1, id: 1, t: 'bad', author: 'player', likes: -10,
    reposts: 0, replies: [], day: 0, topic: 'story' }];
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.deepEqual(runtime.S, before);
});

test('App Store page displays game icon, version history, rating breakdown, previews and saved reviews', t => {
  const { state } = gameFixture(t, 3);
  state.g.n = 'Crystal Legends';
  state.g.theme = 'fantasy';
  state.g.mechanics = 'action-rpg';
  state.g.logo = '🌟';
  state.ui.socialTab = 'reviews';
  state.reviews = [
    { id: 1, author: 'first', text: 'Loved this update!', rating: 5, version: '1.0.0', day: 14 },
    { id: 2, author: 'second', text: 'Performance needs work', rating: 1, version: '1.0.0', day: 21 },
    { id: 3, author: 'third', text: '<img onerror=alert(1)>', rating: 3, version: '1.0.0', day: 28 }
  ];
  state.releases = [{ id: 1, version: '1.0.0', type: 'launch', name: 'Launch',
    notes: ['A world worth exploring'], day: 7, week: 2 }];
  const before = structuredClone(state);
  const html = socialScreen();
  assert.match(html, /App Store/);
  assert.match(html, /Crystal Legends/);
  assert.match(html, /3 saved reviews/);
  assert.match(html, /review-rating">3\.0/);
  assert.match(html, /Version 1\.0\.0/);
  assert.match(html, /A world worth exploring/);
  assert.match(html, /Ratings &amp; Reviews/);
  assert.match(html, /store-screenshots/);
  assert.match(html, /&lt;img onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img/);
  assert.deepEqual(state, before);
  assert.equal(setReviewSort(state, 'lowest'), true);
  assert.match(storePage(state), /aria-pressed="true" onclick="setStoreReviewSort\('lowest'\)"/);
  assert.equal(setReviewSort(state, 'unknown'), false);
});

test('generated player posts are limited and cannot exceed saved feed capacity', t => {
  const { state } = gameFixture(t, 3);
  for (let index = 0; index < 125; index++) {
    state.d++;
    generatePost(state, 'Chat topic ' + index, index % 2 ? 1 : -1, 'story');
  }
  assert.equal(state.posts.length, 100);
  assert.equal(new Set(state.posts.map(post => post.id)).size, state.posts.length);
  assert.equal(validSocialState(state), true);
  assert.equal(state.socialPostId, 125);
});

test('App Store starts with eight comments and reveals more in batches without changing ratings',t=>{
  const {state}=gameFixture(t,3);
  state.ui.socialTab='reviews';
  state.reviews=Array.from({length:23},(_,index)=>({
    id:index+1,author:'player'+index,rating:index%5+1,
    day:index+10,week:Math.floor((index+10)/7)+1,version:'1.0.0',
    text:'Review '+index+' is personal and different.'
  }));
  const original=structuredClone(state.reviews), ratings=storePage(state).match(/23 saved reviews/);
  assert.ok(ratings,'all review ratings remain in the summary');
  const countCards=()=> (storePage(state).match(/class="store-review-card review-card/g)||[]).length;
  assert.equal(STORE_REVIEW_PAGE_SIZE,8);
  assert.equal(countCards(),8);
  assert.match(storePage(state),/Showing 8 of 23 reviews/);
  assert.match(storePage(state),/data-store-more="true" onclick="showMoreStoreReviews\(\)">See more \(8\)/);
  assert.match(storePage(state),/store-review-positive/);
  assert.match(storePage(state),/store-review-mixed/);
  assert.match(storePage(state),/store-review-negative/);
  assert.equal(showMoreReviews(state),true);
  assert.equal(countCards(),16);
  assert.match(storePage(state),/Showing 16 of 23 reviews/);
  assert.match(storePage(state),/Show less/);
  assert.equal(showMoreReviews(state),true);
  assert.equal(countCards(),23);
  assert.doesNotMatch(storePage(state),/See more \(/);
  assert.equal(showMoreReviews(state),false,'cannot paginate past the total');
  assert.equal(showLessReviews(state),true);
  assert.equal(countCards(),8);
  assert.equal(showLessReviews(state),false);
  assert.equal(showMoreReviews(state),true);
  assert.equal(setReviewSort(state,'lowest'),true);
  assert.equal(countCards(),8,'changing sort returns to first page');
  assert.match(storePage(state),/id="store-review-list"/);
  assert.deepEqual(state.reviews,original,'no reviews or ratings are modified by paging');
  assert.equal(load(JSON.stringify(state)),true,'visible count survives a valid save');
  assert.equal(runtime.S.ui.storeReviewVisible,8);
});

test('App Store shows fewer than eight reviews without an unnecessary See more control',t=>{
  const {state}=gameFixture(t,3);
  state.ui.socialTab='reviews';
  state.reviews=[{id:1,author:'Sarah',rating:5,day:10,version:'1.0.0',text:'Love the update'}];
  assert.equal((storePage(state).match(/class="store-review-card review-card/g)||[]).length,1);
  assert.doesNotMatch(storePage(state),/store-review-footer/);
  assert.equal(showMoreReviews(state),false);
  state.reviews=[];
  assert.match(storePage(state),/Waiting for player reviews/);
  assert.doesNotMatch(storePage(state),/See more/);
});
