import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import { liveScreen } from '../src/live-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { stagedJob } from '../src/development.js';
import { runtime } from '../src/state.js';
import { pendingDesignTabs } from '../src/navigation.js';
import { R } from '../src/ui.js';
import { createRosterJob } from '../src/roster-production.js';
import { gameFixture } from './helpers/game-fixture.mjs';

test('pending marks appear on affected circle tiles and Development navigation only', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  state.gacha = null;
  const story = stagedJob('story', 20, 'Story');
  state.jobs['a:story'] = story;
  let pending = pendingDesignTabs(state);
  assert.equal(pending.story, 1);
  assert.equal(pending.economy, 1);
  assert.equal(pending.gameplay, undefined);
  R();
  const html = fields.get('#main').innerHTML;
  assert.match(fields.get('#nav').innerHTML, /Launch-a-Game: 2 design approvals required/);
  assert.match(html, /Features: 1 design approval required/);
  assert.match(html, /Gacha &amp; shop: 1 design approval required/);
  assert.match(html, /Roster: Launch roster incomplete: 5★ characters 0\/3 · 4★ characters 0\/5/);
  assert.match(html, /data-readiness-tab="features"[^>]*data-completion="83"/);
  assert.match(html, /data-readiness-tab="economy"[^>]*data-completion="0"/);
  assert.match(html, /Design approval needed/);
  assert.match(html, /2 design approvals required/);
  assert.equal(html.split('class="readiness-circle-tile has-pending"').length - 1, 3,
    'two design issues and the missing launch roster each mark their own readiness circle');
  assert.match(html, /data-readiness-tab="roster"[^>]*aria-label="Roster, 0% complete\. Launch character requirement incomplete/);
  assert.match(html, /5★ characters 0\/3 · 4★ characters 0\/5/);
  assert.doesNotMatch(html, /Detailed task list|Production tasks|World and lore/);
  story.stages[0].approved = true;
  assert.equal(pendingDesignTabs(state).story, undefined, 'approval clears the warning');
  story.prog = story.stages[0].need;
  assert.equal(pendingDesignTabs(state).story, 1, 'next stage becomes actionable');
  story.prog = story.need;
  assert.equal(pendingDesignTabs(state).story, undefined, 'completed stages remain locked');
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8,
    mid: 5.1, pity: 90, featured: 50, carry: true };
  assert.deepEqual(pendingDesignTabs(state), {}, 'launch shortages are not design approvals');
  R();
  assert.match(fields.get('#nav').innerHTML, /Launch-a-Game: Launch roster incomplete/);
  assert.match(fields.get('#main').innerHTML, /Roster: Launch roster incomplete/);
  assert.equal((fields.get('#nav').innerHTML.match(/pending-design-mark/g) || []).length, 1,
    'parent navigation retains one launch warning after both design approvals clear');
});

test('Launch Release Planner shows clickable readiness rings with compact handoff controls below', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  const story = stagedJob('story', 20, 'Story');
  state.jobs['a:story'] = story;
  state.jobs.gacha = { need: 30, prog: 12, lb: 'Gacha',
    stages: [{ name: 'Core design', role: 'des', need: 30, approved: true }] };
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Mira', need: 16, done: 0 }];
  state.jobs['r:1'] = createRosterJob(state.items[0]);
  R();
  const html = fields.get('#main').innerHTML;
  assert.equal(html.split('data-overview-section="production-readiness"').length - 1, 1);
  assert.equal(html.split('class="readiness-circle-tile').length - 1, 7);
  assert.equal(html.split('data-readiness-tab=').length - 1, 7);
  assert.match(html, /data-readiness-tab="economy"[^>]*data-completion="40"/);
  assert.match(html, /aria-label="Gacha &amp; shop, 40% complete/);
  assert.match(html, /onclick="selectDevelopmentTab\('economy'\)"/);
  assert.match(html, /data-readiness-tab="features"[^>]*onclick="selectDevelopmentTab\('features'\)"/);
  assert.match(html, /data-overview-section="production-controls"/);
  assert.match(html, /Gacha system/);
  assert.match(html, /Roster/);
  assert.match(html, /data-readiness-tab="qa" data-ring-state="locked" disabled/);
  assert.doesNotMatch(html, /onclick="toPost\(\)"/);
  assert.doesNotMatch(html, /overview-task-pipeline|class="overview-tasks"|Detailed task list|Aspect summary|class="lifecycle"|<h3>Team<\/h3>/);
  assert.doesNotMatch(html, /Production testing and quality reports/);
  assert.match(html, /selectDevelopmentTab\('qa'\)/,
    'the Release QA subtab appears in Development navigation');

  // When production is delivered, the existing gate still enables the transition.
  state.jobs = {};
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8,
    mid: 5.1, pity: 90, featured: 50, carry: true };
  state.items[0].done = 1;
  state.items.push(...Array.from({length:2},(_,i)=>({id:i+2,t:'5c',r:5,n:'Extra five '+i,done:1})),
    ...Array.from({length:5},(_,i)=>({id:i+4,t:'4c',r:4,n:'Four '+i,done:1})));
  R();
  assert.match(fields.get('#main').innerHTML, /onclick="toPost\(\)">Start Release QA/);
});

test('roster and live updates show separate pending marks without marking unrelated tabs', t => {
  const { state } = gameFixture(t, 3);
  const item = { id: 7, n: 'Mira', t: '5c', r: 5, need: 16, done: 0 };
  state.items.push(item);
  state.jobs['r:7'] = createRosterJob(item);
  state.jobs['u:3'] = { need: 12, prog: 0, lb: 'Quality patch',
    stages: [{ name: 'Triage', role: 'eng', need: 12, approved: false }] };
  const pending = pendingDesignTabs(state);
  assert.equal(pending.live, 2, 'live stages for roster and updates share the parent indicator');
  assert.equal(pending.overview, undefined);
  assert.equal(pending.economy, undefined);
  const roster = state.jobs['r:7'];
  roster.stages[0].approved = true;
  assert.equal(pendingDesignTabs(state).live, 1);
  roster.stages[0].approved = false;
  roster.prog = roster.need;
  assert.equal(pendingDesignTabs(state).live, 1);
});

test('pre-production uses compact checks; post-production checks QA and links to Marketing', t => {
  const { state, fields } = gameFixture(t, 0);
  state.ph = 0;
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  state.inv = {};
  state.ui.devTab = 'overview';
  R();
  let html = fields.get('#main').innerHTML;
  for (const [key] of ASP) assert.ok(!html.includes('data-readiness-tab="'+key+'"'));
  assert.equal(html.split('data-readiness-tab="features"').length-1,1);
  assert.match(html, /Before production/);
  assert.match(html, /Choose a world theme in CEO Brief|World theme/);
  assert.match(html, /data-readiness-tab="features"[^>]*onclick="selectDevelopmentTab\('features'\)"/);
  assert.doesNotMatch(html, /onclick="setGameTheme\(/);
  assert.match(html, /Core team/);
  assert.match(html, /Choose at least one feature/);
  assert.match(html, /Production funds/);
  assert.match(html, /data-release-next="features"/);
  assert.doesNotMatch(html, /onclick="openLaunchExecutiveReview\(\)"(?! disabled)/);
  assert.doesNotMatch(html, /Pre-production checklist|Aspect summary|Detailed task list/);
  state.ph = 2;
  state.mk = null;
  state.lw = 0;
  state.qa = 0;
  state.jobs.qa = { need: 30, prog: 10, qualityManaged: true, lb: 'QA and polish',
    stages: [{ name: 'QA and polish', role: 'eng', need: 30, baseNeed: 30 }] };
  R();
  html = fields.get('#main').innerHTML;
  for (const area of ['qa','roster','marketing','banners','events']) {
    assert.ok(html.includes('data-readiness-tab="'+area+'"'), 'missing readiness ring: ' + area);
  }
  assert.doesNotMatch(html,/Launch preparation|readiness-check-grid/);
  assert.doesNotMatch(html, /data-qa-section="launch-qa"|Production testing and quality reports/,
    'QA stage controls and reports belong exclusively to the QA subtab');
  assert.match(html, /Final launch QA must pass before launch/,
    'the QA ring explicitly requires a passed QA check');
  assert.match(html, /data-readiness-tab="qa"/);
  assert.match(html, /onclick="selectDevelopmentTab\('qa'\)"/);
  assert.doesNotMatch(html, /data-detail-key="overview:marketing"/,
    'the launch campaign editor must not appear on Overview');
  assert.match(html, /onclick="selectDevelopmentTab\('marketing'\)"/,
    'the marketing readiness check links to the Marketing subtab');
  assert.match(html, /id="launch-week"/);
  assert.match(html, /onclick="setLaunch\(\)"/);
  assert.match(html, /onclick="selectDevelopmentTab\('banners'\)"/);
  assert.doesNotMatch(html, /Detailed task list|Aspect summary|<h3>Team<\/h3>/);
  state.ui.devTab = 'marketing';
  R();
  html = fields.get('#main').innerHTML;
  assert.match(html, /Choose a launch campaign/,
    'launch campaign selection belongs to Development Marketing');
});

test('Development drops Updates ring and Live Operations owns version packaging', t => {
  const { state, fields } = gameFixture(t, 3);
  state.jobs['i:story'] = stagedJob('story', 20, 'Story');
  state.updates = [{ id: 2, type: 'patch', name: 'Daily fixes', done: false }];
  state.jobs['u:2'] = { need: 10, prog: 5, lb: 'Daily fixes',
    stages: [{ name: 'Issue triage', role: 'eng', need: 10, approved: false }] };
  state.releasePlans = [{ id: 3, name: 'Update 1.1', status: 'draft', contentKeys: [],
    bannerIds: [], notes: '', targetWeek: 0 }];
  state.ui.devTab = 'overview';
  R();
  let html = fields.get('#main').innerHTML;
  assert.doesNotMatch(html, /data-readiness-tab="updates"/);
  state.ui.liveTab = 'releases';
  assert.match(liveScreen(), /NEXT VERSION/);
  assert.match(liveScreen(), /Production readiness/);
  assert.match(html, /Launch-a-Game archive/);
  assert.match(html, /selectCEOTab\('overview'\)">Open CEO Office/);
  state.ui.ceoTab = 'performance';
  assert.match(ceoOfficeScreen(), /Live performance/);
  assert.match(liveScreen(), /Release Planner/);
  assert.doesNotMatch(liveScreen(), /Live performance/);
  assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
  assert.doesNotMatch(html, /Detailed task list|overview-task-pipeline|stage-list|Aspect summary/);
  state.jobs = {};
  state.releasePlans = [];
  R();
  html = fields.get('#main').innerHTML;
  state.ui.liveTab='brief';
  assert.match(liveScreen(), /Start an update in CEO Office/);
  assert.match(html, /Original game design/);
});
