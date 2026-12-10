import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { criticSnapshot, criticReview, CRITIC_OUTLETS, setCriticVersion } from '../src/critic-model.js';
import { criticPage } from '../src/critic-ui.js';
import { storePage } from '../src/app-store-ui.js';
import { storeVersionHistory } from '../src/store-version-history.js';
import { socialScreen } from '../src/social-ui.js';
import { selectSocialTab, normalizeNavigation } from '../src/navigation.js';
import { load } from '../src/storage.js';

function populate(state) {
  state.releases = [
    { id: 1, key: 'launch', version: '1.0.0', type: 'launch', name: 'First launch',
      notes: ['Open beta'], satisfaction: 52, players: 1000, day: 0, week: 1, researchPoints: 40 },
    { id: 2, key: 'plan:2', version: '1.1.0', type: 'feature', name: 'The <new> world',
      notes: ['Better <script> combat', 'New quests'], satisfaction: 88, players: 4000,
      day: 70, week: 11, researchPoints: 35, livestream: true, livestreamViewers: 2840 }
  ];
  state.reviews = [
    { id: 1, version: '1.0.0', rating: 2, day: 0, week: 1, author: 'Sora', text: 'Needs polish' },
    { id: 2, version: '1.0.0', rating: 3, day: 2, week: 1, author: 'Cal', text: 'Promising' },
    { id: 3, version: '1.1.0', rating: 5, day: 71, week: 11, author: 'Nora', text: 'Great!' },
    { id: 4, version: '1.1.0', rating: 4, day: 72, week: 11, author: 'Vale', text: 'Much better' }
  ];
}
test('low release polish reduces critic scores at identical satisfaction', t => {
  const {state}=gameFixture(t,3);
  const release={version:'1.4.0',type:'feature',satisfaction:75,reviewPenalty:0};
  const outlet=CRITIC_OUTLETS[0];
  const low=criticReview({...release,polishScore:30},outlet);
  const medium=criticReview({...release,polishScore:70},outlet);
  const high=criticReview({...release,polishScore:95},outlet);
  assert.ok(low.score<medium.score);
  assert.ok(medium.score<high.score);
});

test('critics are fictional, deterministic and saved-version specific', t => {
  const { state } = gameFixture(t, 3);
  populate(state);
  const before = structuredClone(state);
  const early = criticSnapshot(state, '1.0.0');
  const latest = criticSnapshot(state);
  assert.equal(early.release.version, '1.0.0');
  assert.equal(latest.release.version, '1.1.0');
  assert.equal(early.reviews.length, CRITIC_OUTLETS.length);
  assert.equal(latest.reviews.length, CRITIC_OUTLETS.length);
  assert.ok(latest.metascore > early.metascore);
  assert.ok(latest.metascore >= 0 && latest.metascore <= 100);
  assert.equal(early.userScore, 5.0);
  assert.equal(latest.userScore, 9.0);
  assert.equal(latest.userCount, 2);
  assert.equal(latest.positive + latest.mixed + latest.negative, CRITIC_OUTLETS.length);
  assert.deepEqual(criticSnapshot(state), latest);
  assert.deepEqual(criticReview(state.releases[1], CRITIC_OUTLETS[0]),
    criticReview(state.releases[1], CRITIC_OUTLETS[0]));
  assert.deepEqual(state, before, 'rendering and querying critics must not change a save');
});

test('Metacritic-style page renders review outlets, scores and version selectors without injection', t => {
  const { state } = gameFixture(t, 3);
  populate(state);
  state.ui.socialTab = 'critics';
  const before = structuredClone(state);
  const page = socialScreen();
  assert.match(page, /Metacritic/);
  assert.match(page, /Fictional critic simulation/);
  assert.match(page, /Metascore/);
  assert.match(page, /User score/);
  assert.match(page, /The Pixel Ledger/);
  assert.match(page, /changeCriticVersion\('1\.0\.0'\)/);
  assert.match(page, /&lt;new&gt;/);
  assert.doesNotMatch(page, /<script>|<new>/);
  assert.doesNotMatch(page, /id="social-tab-history"/);
  assert.deepEqual(state, before);
  assert.equal(setCriticVersion(state, '1.0.0'), true);
  const old = criticPage(state);
  assert.match(old, /First launch/);
  assert.doesNotMatch(old, /The &lt;new&gt; world<\/h3>/);
  assert.equal(setCriticVersion(state, 'not.a.version'), false);
  assert.equal(state.ui.criticVersion, '1.0.0');
  assert.equal(setCriticVersion(state, '9.9.9'), false);
});

test('unreleased games have no invented critic ratings or player scores', t => {
  const { state } = gameFixture(t, 1);
  state.releases = [];
  state.reviews = [];
  const before = JSON.stringify(state);
  const info = criticSnapshot(state);
  assert.equal(info.released, false);
  assert.equal(info.metascore, null);
  assert.match(criticPage(state), /Not reviewed yet/);
  assert.doesNotMatch(criticPage(state), /The Pixel Ledger/);
  assert.equal(JSON.stringify(state), before);
});

test('complete version history is embedded within the App Store listing, not another Social tab', t => {
  const { state } = gameFixture(t, 3);
  populate(state);
  state.ui.socialTab = 'reviews';
  const before = structuredClone(state);
  const page = socialScreen();
  assert.match(page, /id="social-tab-reviews"/);
  assert.match(page, /id="social-tab-critics"/);
  assert.doesNotMatch(page, /id="social-tab-history"/);
  assert.match(page, /Version History/);
  assert.match(page, /id="store-version-history"/);
  assert.match(page, /Version 1\.1\.0/);
  assert.match(page, /First launch/);
  assert.match(page, /The &lt;new&gt; world/);
  assert.match(page, /Better &lt;script&gt; combat/);
  assert.match(page, /Developer livestream hosted/);
  assert.doesNotMatch(page, /<script>|<new>/);
  assert.match(page, /onclick="openStoreVersionHistory\(\)"/);
  assert.deepEqual(state, before);
  assert.match(storePage(state), /id="store-version-history"/);
  assert.match(storeVersionHistory(state), /2 releases/);
});

test('old saved History tab routes migrate into the App Store, preserving releases', t => {
  const { state } = gameFixture(t, 3);
  populate(state);
  state.ui.socialTab = 'history';
  normalizeNavigation(state, runtime);
  assert.equal(state.ui.socialTab, 'reviews');
  selectSocialTab('history');
  assert.equal(state.ui.socialTab, 'reviews');
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.ui.socialTab, 'reviews');
  assert.match(socialScreen(), /Version 1\.1\.0/);
});
