import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { developmentScreen, developmentQA, openReadinessQA, R } from '../src/ui.js';
import { pendingDesignTabs, selectDevelopmentTab } from '../src/navigation.js';
import { readinessSnapshot } from '../src/readiness-dashboard.js';

test('Release QA houses launch QA and polish in pre-production and production', t => {
  const { state, fields } = gameFixture(t, 0);
  state.ui.devTab = 'overview';
  let overview = developmentScreen();
  assert.match(overview, /selectDevelopmentTab\('qa'\)/);
  assert.doesNotMatch(overview, /data-qa-section="launch-qa"|Production testing and quality reports/);
  state.ui.devTab = 'qa';
  let qa = developmentScreen();
  assert.match(qa, /development-qa/);
  assert.match(qa, /<h3>QA &amp; polish<\/h3>/);
  assert.match(qa, /Final QA unlocks in post-production/);
  assert.doesNotMatch(qa, /data-qa-section="launch-qa"|QA starts when the game/);

  state.ph = 1;
  qa = developmentScreen();
  assert.match(qa, /Final QA &amp; polish/);
  assert.match(qa, /Unlocks in post-production/);
  assert.match(qa, /Production testing and quality reports/);
  assert.match(qa, /data-detail-key="qa:quality"/);
  state.ui.devTab = 'overview';
  overview = developmentScreen();
  assert.doesNotMatch(overview, /Production testing and quality reports|data-qa-section="launch-qa"/);
  R();
  assert.match(fields.get('#main').innerHTML, /Production handoff/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /Production testing and quality reports/);
});

test('Post-production QA circle and stage warning open the QA & Polish tab', t => {
  const { state, fields } = gameFixture(t, 2);
  state.qa = 0;
  state.jobs.qa = { need: 30, prog: 10, lb: 'QA and polish', qualityManaged: true,
    stages: [{ name: 'QA and polish', role: 'eng', need: 30, baseNeed: 30, approved: false }] };
  state.ui.devTab = 'overview';
  const snapshot = structuredClone({ cash: state.cash, jobs: state.jobs, qa: state.qa, quality: state.quality });
  let overview = developmentScreen();
  assert.match(overview, /data-readiness-tab="qa"/);
  assert.match(overview, /onclick="selectDevelopmentTab\('qa'\)"/);
  assert.doesNotMatch(overview, /Launch preparation/);
  const board=overview.split('data-launch-release-planner="true"')[1].split('</section>')[0];
  assert.match(board,/readiness-circle-scroll[\s\S]*<\/div><\/div><div class="dashboard-launch-date"/);
  assert.match(board,/for="launch-week".*Release week.*id="launch-week".*onclick="setLaunch\(\)"/);
  assert.equal(overview.match(/id="launch-week"/g).length,1);
  assert.doesNotMatch(overview, /data-qa-section="launch-qa"|data-detail-key="qa:quality"|Production testing and quality reports/);
  const pending = pendingDesignTabs(state);
  assert.equal(pending.qa, 1);
  assert.equal(pending.overview, undefined, 'QA design alerts no longer mark Overview');
  const tile = readinessSnapshot(state).tiles.find(item => item.id === 'qa');
  assert.equal(tile.destination, 'qa');
  assert.equal(tile.pending, 1);
  assert.equal(tile.percent, 33);
  assert.deepEqual({ cash: state.cash, jobs: state.jobs, qa: state.qa, quality: state.quality }, snapshot,
    'rendering QA previews does not mutate QA work or studio funds');

  R();
  assert.match(fields.get('#main').innerHTML, /Release QA: 1 design approval required/);
  selectDevelopmentTab('qa');
  assert.equal(runtime.S.ui.devTab, 'qa');
  const qa = fields.get('#main').innerHTML;
  assert.match(qa, /data-qa-section="launch-qa"/);
  assert.match(qa, /QA &amp; polish/);
  assert.match(qa, /data-detail-key="qa:launch"/);
  assert.match(qa, /configureStage\('qa',0\)/);
  assert.match(qa, /Production testing and quality reports/);
  assert.match(qa, /data-detail-key="qa:quality"/);
  assert.doesNotMatch(qa, /Launch preparation|Launch marketing|launch-week/);

  state.jobs.qa.stages[0].approved = true;
  R();
  assert.doesNotMatch(fields.get('#main').innerHTML, /Release QA: 1 design approval/);
  state.jobs.qa.prog = 30;
  state.qa = 1;
  R();
  assert.match(fields.get('#main').innerHTML, /Passed · locked/);
  assert.match(fields.get('#main').innerHTML, /QA has passed/);
  assert.equal(readinessSnapshot(state).tiles.find(item => item.id === 'qa').percent, 100);
});

test('Legacy QA shortcut, saved QA subtab and post-launch navigation continue to work', t => {
  const { state, fields } = gameFixture(t, 2);
  state.qa = 0;
  state.jobs.qa = { need: 30, prog: 0, stages: [
    { name: 'QA and polish', need: 30, role: 'eng', approved: false }] };
  state.ui.devTab = 'overview';
  assert.equal(openReadinessQA(), true);
  assert.equal(runtime.S.ui.devTab, 'qa');
  assert.match(fields.get('#main').innerHTML, /data-qa-section="launch-qa"/);
  assert.match(fields.get('#main').innerHTML, /data-detail-key="qa:launch"/);
  const savedUi = structuredClone(state.ui);
  R();
  assert.deepEqual(state.ui, savedUi, 'QA navigation is preserved through UI redraws');
  state.ph = 3;
  selectDevelopmentTab('qa');
  assert.equal(state.ui.tab, 'live');
  assert.equal(state.ui.liveTab, 'releases', 'post-launch QA lives inside Release Planner');
  assert.equal(openReadinessQA(), false, 'original-game QA shortcut is gated after launch');
  state.ph = 0;
  assert.equal(openReadinessQA(), false, 'final QA cannot open before post-production');
});
