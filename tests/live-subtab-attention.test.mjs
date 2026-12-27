import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { enableLegacyPostQABanners } from './helpers/planned-live-work.mjs';
import { runtime } from '../src/state.js';
import { liveAttentionTabs, liveProjectReadiness } from '../src/live-project-readiness.js';
import { startReleaseQA } from '../src/release-planning.js';
import { liveScreen } from '../src/live-ui.js';
import { R } from '../src/ui.js';

const button = (html, key) => {
  const tag = html.match(new RegExp('<button[^>]*onclick="selectLiveTab\\(\\x27' + key +
    '\\x27\\)"[^>]*>[\\s\\S]*?<\\/button>'))?.[0];
  assert.ok(tag, 'Live ' + key + ' subtab exists');
  return tag;
};
const marked = html => /<span class="pending-design-mark" aria-hidden="true">!<\/span>/.test(html);

test('Live Operations marks the specific subtabs with active unapproved production decisions', t => {
  const { state, fields } = gameFixture(t, 3);
  state.ui.tab = 'live'; state.ui.liveTab = 'releases';
  runtime.tab = 'live';
  state.updates = [
    { id: 1, type: 'patch', name: 'Patch', done: false },
    { id: 2, type: 'event', name: 'Event', done: false },
    { id: 3, type: 'cosmetic', name: 'Cosmetic', done: false }
  ];
  for (const id of [1,2,3]) state.jobs['u:' + id] = {
    need: 20, prog: 4, roles: ['eng'],
    stages: [{ name: 'Design', role: 'eng', need: 20, approved: false }]
  };
  state.items = [{ id: 4, t: '5c', r: 5, n: 'New Hero', done: 0 }];
  state.jobs['r:4'] = { need: 12, prog: 0, roles: ['art'],
    stages: [{ name: 'Create', role: 'art', need: 12, approved: false }] };
  state.jobs['i:gameplay'] = { need: 18, prog: 3, roles: ['des'],
    stages: [{ name: 'Rework', role: 'des', need: 18, approved: false }] };
  const original = structuredClone({ updates: state.updates, items: state.items, jobs: state.jobs, cash: state.cash });
  const alerts = liveAttentionTabs(state);
  assert.deepEqual(Object.keys(alerts).sort(),
    ['features','roster','cosmetics','events'].sort());
  const html = liveScreen();
  for (const tab of ['features','roster','cosmetics','events']) {
    assert.equal(marked(button(html, tab)), true, tab + ' has a red !');
    assert.match(button(html, tab), /aria-label="[^"]+ awaiting design approval"/);
  }
  for (const tab of ['releases','banners'])
    assert.equal(marked(button(html, tab)), false, tab + ' has no unrelated warning');
  assert.doesNotMatch(html,/onclick="selectLiveTab\('overview'\)"/);
  R();
  assert.match(fields.get('#nav').innerHTML, /Update \d+\.\d+\.\d+/);
  assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
  assert.deepEqual({ updates: state.updates, items: state.items, jobs: state.jobs, cash: state.cash }, original,
    'rendering warning badges does not mutate production state');

  state.jobs['u:1'].stages[0].approved = true;
  assert.equal(marked(button(liveScreen(), 'features')), true, 'paid legacy work still needs approval');
  state.jobs['i:gameplay'].stages[0].approved = true;
  assert.equal(marked(button(liveScreen(), 'features')), false);
  state.jobs['r:4'].prog = state.jobs['r:4'].need;
  assert.equal(marked(button(liveScreen(), 'roster')), false);
  for (const key of ['u:2', 'u:3', 'i:gameplay']) state.jobs[key].stages[0].approved = true;
  assert.deepEqual(liveAttentionTabs(state), {});
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /pending-design-mark/,
    'parent Live Operations badge disappears after the last pending decision');
});

test('Release Planner, Release QA and Banners badges follow their own actionable setup gates', t => {
  const { state, fields } = gameFixture(t, 3);
  state.ui.tab = 'live'; state.ui.liveTab = 'releases'; runtime.tab = 'live';
  const plan = enableLegacyPostQABanners(state);
  const pendingBannerRing = liveProjectReadiness(state).tiles.find(tile => tile.id === 'banners');
  assert.equal(pendingBannerRing.percent,0);
  assert.equal(pendingBannerRing.pending,1,'missing linked banners create an actionable ring warning');
  assert.match(pendingBannerRing.status,/Link at least one banner/);
  let alerts = liveAttentionTabs(state);
  assert.ok(alerts.releases.some(message => /set the release week/.test(message)));
  assert.ok(alerts.banners.some(message => /banner lineup/.test(message)));
  assert.equal(alerts.qa, undefined, 'QA no longer has a separate tab');
  assert.equal(marked(button(liveScreen(), 'releases')), true);
  assert.equal(marked(button(liveScreen(), 'banners')), true);
  assert.doesNotMatch(liveScreen(), /onclick="selectLiveTab\('qa'\)"/);
  assert.match(button(liveScreen(), 'banners'), /Complete and link|complete and link/);

  plan.bannerChoice = false;
  const completedBannerRing = liveProjectReadiness(state).tiles.find(tile => tile.id === 'banners');
  assert.equal(completedBannerRing.percent,100);
  assert.equal(completedBannerRing.pending,0);
  assert.match(completedBannerRing.status,/No banners · confirmed/);
  plan.targetWeek = Math.floor(state.d / 7) + 2;
  assert.deepEqual(liveAttentionTabs(state), {}, 'a valid scheduled future release needs no further action');
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /pending-design-mark/);

  plan.targetWeek = null;
  plan.bannerChoice = null;
  alerts = liveAttentionTabs(state);
  assert.ok(alerts.releases.some(message => /choose whether/.test(message)));
  assert.ok(alerts.banners.some(message => /awaiting banner selection/.test(message)),
    'Banners ring and tab flag a post-QA setup decision');
  const passedQA = structuredClone(plan.qa);
  plan.qa.status = 'idle'; plan.status = 'draft';
  alerts = liveAttentionTabs(state);
  assert.ok(alerts.releases.some(message => /start Release QA/.test(message)));
  assert.equal(alerts.banners, undefined);
  assert.equal(marked(button(liveScreen(), 'releases')), true);
  assert.match(liveScreen(), /data-release-plan-qa="/);
  assert.match(liveScreen(), /QA approval pending/);
  const started = startReleaseQA(state, plan.id);
  assert.equal(started.ok, true, started.error);
  assert.equal((liveAttentionTabs(state).releases || []).some(message => /start Release QA/.test(message)), false, 'running QA has no unhandled start action');
  delete state.jobs['releaseqa:' + plan.id];
  plan.qa = passedQA;
  plan.status = 'ready';
  plan.autoPublishError = 'Livestream funding insufficient';
  assert.ok(liveAttentionTabs(state).releases.some(message => /Livestream funding/.test(message)));
  delete plan.autoPublishError;
  state.releasePlans = [];
  assert.deepEqual(liveAttentionTabs(state), {}, 'the badge clears when no active release remains');
  assert.equal(marked(button(liveScreen(), 'releases')), false);
  assert.equal(marked(button(liveScreen(), 'banners')), false);
});

test('An empty or prelaunch Live workspace does not light every tab, and tab selection retains the badge', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'overview';
  assert.deepEqual(liveAttentionTabs(state), {});
  assert.doesNotMatch(liveScreen(), /pending-design-mark/);
  state.jobs['u:12'] = { prog: 2, need: 18,
    stages: [{ name: 'Production design', need: 18, approved: false }] };
  state.updates = [{ id: 12, type: 'patch', name: 'QA fix', done: false }];
  state.ui.liveTab = 'features';
  assert.equal(marked(button(liveScreen(), 'features')), true);
  assert.match(button(liveScreen(), 'features'), /aria-current="page"/);
  state.ph = 2;
  assert.deepEqual(liveAttentionTabs(state), {});
  assert.doesNotMatch(liveScreen(), /pending-design-mark/);
});
