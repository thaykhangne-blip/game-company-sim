import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveScreen, LIVE_TABS, liveOverview } from '../src/live-ui.js';
import { completeReleaseContent, saveReleasePlan } from '../src/release-planning.js';

function tab(state, key) { state.ui.liveTab = key; return liveScreen(); }

test('Features includes recurring patch and chapter in catalog without a separate commission box', t => {
  const { state } = gameFixture(t, 3);
  const html = tab(state, 'features');
  assert.match(html, /data-live-category="features"/);
  assert.match(html, /data-live-project-type="feature"/);
  assert.match(html, /data-live-feature="quality-patch" data-recurring-feature="patch"/);
  assert.match(html, /data-live-feature="story-chapter" data-recurring-feature="chapter"/);
  assert.match(html, /commissionUpdate\('patch'\)/);
  assert.match(html, /data-research-step="world-expansion"/);
  assert.doesNotMatch(html, /commissionUpdate\('chapter'\)/);
  assert.doesNotMatch(html, /data-live-project-type="patch"|data-live-project-type="chapter"/);
  assert.doesNotMatch(html, /Commission content|data-detail-key="live:new-updates"/);
  assert.doesNotMatch(html, /\+ Commission new feature/);
  assert.doesNotMatch(html, /data-live-project-type="event"/);
  assert.match(html, /Feature catalog/);
  assert.match(html, /data-feature-group="tech"/);
  assert.match(html, /data-feature-group="story"/);
  assert.doesNotMatch(html, /<table class="feature-table"/);
  assert.match(html, /data-feature-collection="recurring"/);
});

test('commissioned rows retain legacy approval controls without a separate production list', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [{ id: 1, type: 'chapter', name: 'Story chapter', done: false }];
  state.jobs['u:1'] = { prog: 0, need: 20, designGroup: 'update:chapter',
    stages: [{ name: 'Narrative', role: 'des', need: 10, approved: false },
      { name: 'Integration', role: 'eng', need: 10, approved: false }] };
  const html = tab(state, 'features');
  assert.match(html, /data-live-feature="story-chapter"[^>]+data-feature-state="production"/);
  assert.doesNotMatch(html,/live-work-progress-card|<h3>In production<\/h3>/);
  assert.match(html, /data-live-project-detail="1"/);
  assert.match(html, /Narrative/);
  assert.match(html, /Integration/);
  assert.match(html, /configureStage\('u:1',0\)/);
  assert.equal((html.match(/data-detail-key="live:update:1"/g) || []).length, 1);
  assert.doesNotMatch(html, /View production stages/);
});

test('active improvement stages are displayed beside the top progress, not repeated below', t => {
  const { state } = gameFixture(t, 3);
  state.jobs['i:gameplay'] = { prog: 0, need: 10, designGroup: 'improve:gameplay',
    stages: [{ name: 'Planning', role: 'des', need: 10, approved: false }] };
  const html = tab(state, 'improvements');
  assert.match(html, /data-detail-key="live:improvement:gameplay"/);
  assert.match(html, /configureStage\('i:gameplay',0\)/);
  assert.equal((html.match(/class="stage-list"/g) || []).length, 1);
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
  assert.match(banners, /Banner Studio/);
  assert.doesNotMatch(banners, /Banner lineup|Banner setup/);
  assert.match(banners, /Banner calendar/);
  assert.match(banners, /Past banner history/);
  assert.doesNotMatch(banners, /data-live-project-type="event"/);
});

test('Roster retains character/weapon commissions and Improvements their own production controls', t => {
  const { state } = gameFixture(t, 3);
  const roster = tab(state, 'roster');
  assert.match(roster, /<h3>Create roster<\/h3>/);
  assert.match(roster, /roster-creation-shared/);
  assert.match(roster, /data-roster-rarity="4"/);
  assert.match(roster, /data-roster-rarity="5"/);
  assert.match(roster, /addItem\('4c'\)/);
  assert.match(roster, /addItem\('5w'\)/);
  const improvements = tab(state, 'improvements');
  assert.match(improvements, /data-live-category="improvements"/);
  assert.match(improvements, /data-live-improvement="gameplay"/);
  assert.match(improvements, /onclick="improve\('gameplay'\)"/);
  assert.doesNotMatch(improvements, /data-live-project-type="event"/);
});

test('Release QA status and Start QA control live in Release Planner', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [{ id: 1, type: 'patch', name: 'Urgent repair', bonus: 3, done: false }];
  const job = { need: 10, prog: 10, roles: ['eng'], lb: 'Urgent repair',
    releaseManaged: true, designGroup: 'update:patch' };
  state.jobs['u:1'] = job;
  assert.equal(completeReleaseContent(state, 'u:1', job), true);
  const draft = saveReleasePlan(state, { name: 'Emergency maintenance', notes: '',
    contentKeys: ['u:1'], targetWeek: null });
  assert.equal(draft.ok, true, draft.error);
  const html = tab(state, 'releases');
  assert.match(html, /data-release-plan-qa="/, 'Release QA is inside the planner');
  assert.match(html, /Emergency maintenance/);
  assert.match(html, /Ready for QA/);
  assert.match(html, new RegExp('startReleasePlanQA\\(' + draft.plan.id + '\\)'));
  assert.match(html, /QA approval pending/);
  assert.doesNotMatch(html, /data-live-category="qa"/);
  assert.doesNotMatch(tab(state, 'features'), /startReleasePlanQA/);
});

test('readiness remains in Release Planner and Live tabs include End-game and Promotions but exclude QA', t => {
  const { state } = gameFixture(t, 3);
  assert.deepEqual(LIVE_TABS.map(([key]) => key),
    ['brief', 'releases', 'bugfix', 'features', 'roster', 'improvements', 'cosmetics', 'events', 'endgame', 'promotions', 'marketing', 'banners']);
  const noPlan = tab(state, 'releases');
  assert.match(noPlan, /Create an update from CEO Office/);
  assert.equal((noPlan.match(/data-live-readiness=/g) || []).length, 11,
    'all eleven Live Operations readiness areas are available without an update');
  const overview = liveOverview(state);
  assert.match(ceoOfficeScreen(), /Create new update/);
  assert.doesNotMatch(overview, /data-live-readiness=/);
  assert.doesNotMatch(tab(state,'brief'),/id="live-overview"/);
});
