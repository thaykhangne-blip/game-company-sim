import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveScreen, LIVE_TABS } from '../src/live-ui.js';
import { completeReleaseContent, saveReleasePlan } from '../src/release-planning.js';

function tab(state, key) { state.ui.liveTab = key; return liveScreen(); }

test('Features includes patch, chapter and feature commissions but not seasonal event commissioning', t => {
  const { state } = gameFixture(t, 3);
  const html = tab(state, 'features');
  assert.match(html, /data-live-category="features"/);
  assert.match(html, /data-live-project-type="patch"/);
  assert.match(html, /data-live-project-type="chapter"/);
  assert.match(html, /data-live-project-type="feature"/);
  assert.doesNotMatch(html, /data-live-project-type="event"/);
  assert.match(html, /Commission new feature/);
  assert.equal((html.match(/data-detail-key="live:new-updates"/g) || []).length, 1);
});

test('Events contains event production only; Banners is an independent tab', t => {
  const { state } = gameFixture(t, 3);
  const html = tab(state, 'events');
  assert.match(html, /data-live-category="events"/);
  assert.match(html, /Commission event/);
  assert.match(html, /data-live-project-type="event"/);
  assert.doesNotMatch(html, /data-live-project-type="patch"/);
  assert.doesNotMatch(html, /Banner lineup|Banner calendar|Past banner history/);
  assert.equal((html.match(/data-detail-key="live:new-updates"/g) || []).length, 1);
  const banners = tab(state, 'banners');
  assert.match(banners, /Banner lineup/);
  assert.match(banners, /Banner calendar/);
  assert.match(banners, /Past banner history/);
  assert.doesNotMatch(banners, /data-live-project-type="event"/);
});

test('Roster retains character/weapon commissions and Improvements their own production controls', t => {
  const { state } = gameFixture(t, 3);
  const roster = tab(state, 'roster');
  assert.match(roster, /Character &amp; weapon studio/);
  assert.match(roster, /addItem\('4c'\)/);
  assert.match(roster, /addItem\('5w'\)/);
  const improvements = tab(state, 'improvements');
  assert.match(improvements, /data-live-category="improvements"/);
  assert.match(improvements, /data-live-improvement="gameplay"/);
  assert.match(improvements, /onclick="improve\('gameplay'\)"/);
  assert.doesNotMatch(improvements, /data-live-project-type="event"/);
});

test('Release QA has its own plan status and eligible Start QA control', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [{ id: 1, type: 'patch', name: 'Urgent repair', bonus: 3, done: false }];
  const job = { need: 10, prog: 10, roles: ['eng'], lb: 'Urgent repair',
    releaseManaged: true, designGroup: 'update:patch' };
  state.jobs['u:1'] = job;
  assert.equal(completeReleaseContent(state, 'u:1', job), true);
  const draft = saveReleasePlan(state, { name: 'Emergency maintenance', notes: '',
    contentKeys: ['u:1'], targetWeek: null });
  assert.equal(draft.ok, true, draft.error);
  const html = tab(state, 'qa');
  assert.match(html, /data-live-category="qa"/);
  assert.match(html, /Emergency maintenance/);
  assert.match(html, /Ready to test/);
  assert.match(html, new RegExp('startReleasePlanQA\\(' + draft.plan.id + '\\)'));
  assert.match(html, /Open Release Planner/);
  assert.doesNotMatch(tab(state, 'features'), /startReleasePlanQA/);
});

test('readiness appears only in Release Planner and eight tabs exclude Projects and History', t => {
  const { state } = gameFixture(t, 3);
  assert.deepEqual(LIVE_TABS.map(([key]) => key),
    ['overview', 'releases', 'features', 'roster', 'improvements', 'events', 'banners', 'qa']);
  const noPlan = tab(state, 'releases');
  assert.match(noPlan, /Create new update/);
  assert.doesNotMatch(noPlan, /data-live-readiness=/);
  const overview = tab(state, 'overview');
  assert.match(overview, /openNewLiveUpdate\(\)/);
  assert.doesNotMatch(overview, /data-live-readiness=/);
});
