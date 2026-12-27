import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { characterPoster } from '../src/banner-art.js';
import { itemArt } from '../src/gacha-art.js';
import { bannerScheduleContent, bannerCalendarScreen, showBannerFeature } from '../src/banner-ui.js';

const hero = { id: 1, t: '5c', r: 5, done: 1, n: 'Lyra <Dawn>', bannerTier: 'special' };
const supports = ['Ember', 'Sol & Luna', 'Tide'].map((n, i) => ({ id: i + 2, t: '4c', r: 4, done: 1, n }));
const banner = { id: 8, name: 'Wishes "</script>', kind: 'limited', s: 1, w: 4, pool: [2, 1, 4, 3] };

test('a shuffled pool puts the five-star first and shows each four-star once', () => {
  const pool = [supports[0], hero, supports[2], supports[1]];
  const state = { gameId: 7, items: pool };
  const before = JSON.stringify(state);
  const html = characterPoster(state, banner, pool);
  assert.match(html, /banner-key-art"><i class="item-art art-hero art-r5"/);
  assert.equal(html.match(/art-r5/g).length, 1);
  assert.equal(html.match(/art-r4/g).length, 3);
  assert.match(html, /Lyra &lt;Dawn&gt;.*Ember.*Tide.*Sol &amp; Luna/);
  assert.match(html, /Wishes &quot;&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|<\/script|banner-art-slot/);
  const mini = characterPoster(state, banner, pool, { compact: true });
  assert.match(mini, /banner-mini.*art-r5.*art-r4.*art-r4.*art-r4/);
  const frame = markup => markup.match(/style="--art-x:[^"]+"/)[0];
  assert.equal(frame(html), frame(itemArt(state, hero)));
  assert.equal(frame(mini), frame(html));
  assert.equal(JSON.stringify(state), before);
});

test('legacy reruns never invent a supporting cast, and only the editor shows vacancies', () => {
  const rerun = { ...banner, rerun: true };
  const html = characterPoster({}, rerun, [hero]);
  assert.match(html, /Rerun/);
  assert.doesNotMatch(html, /banner-cast|art-r4|banner-art-slot/);
  assert.equal(characterPoster({}, banner, supports), '');
  const partial = characterPoster({}, banner, [supports[0]], { editing: true });
  assert.match(partial, /banner-art-slot">5★.*Ember/);
  assert.equal(partial.match(/banner-art-slot">4★/g).length, 2);
  assert.doesNotMatch(partial, /art-r5/);
  for (const kind of ['standard', 'beginner', 'weapon']) {
    assert.equal(characterPoster({}, { ...banner, kind }, [hero, ...supports]), '');
  }
});

test('browsing simultaneous banners stays on this page, preserves the save and isolates other titles', t => {
  const { state } = gameFixture(t, 2);
  state.d = 0;
  state.lw = 1;
  state.items = [hero, ...supports, { ...hero, id: 5, n: 'Other hero' }];
  state.bans = [banner, { ...banner, id: 9, pool: [5], name: 'Parallel' },
    { ...banner, id: 10, pool: [1], s: 16, name: 'Later' }];
  const outlet = { innerHTML: '' };
  document.getElementById = id => id === 'banner-showcase' ? outlet : null;
  const before = JSON.stringify(state);
  const preview = () => bannerScheduleContent(state).split('id="banner-showcase"')[1];
  assert.match(preview(), /Lyra &lt;Dawn&gt;.*Next banner/);
  showBannerFeature(9);
  assert.match(outlet.innerHTML, /Parallel.*Other hero/);
  showBannerFeature(10);
  assert.doesNotMatch(outlet.innerHTML, /Later/);
  assert.match(preview(), /Other hero/);
  assert.equal(JSON.stringify(state), before);
  state.bans = structuredClone(state.bans);
  assert.match(preview(), /Lyra &lt;Dawn&gt;/);
});

test('a finished banner keeps its actual portraits in history only', t => {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  state.items = [hero, ...supports];
  state.bans = [banner];
  const [calendar, history] = bannerCalendarScreen(state).split('data-detail-key="banner:history"');
  assert.doesNotMatch(calendar, /banner-poster|banner-showcase|banner-mini/);
  assert.match(history, /banner-poster.*art-r5.*art-r4.*art-r4.*art-r4/);
});
