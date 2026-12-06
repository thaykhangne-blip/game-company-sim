import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { stagedJob } from '../src/development.js';
import { runtime } from '../src/state.js';
import { pendingDesignTabs } from '../src/navigation.js';
import { R } from '../src/ui.js';
import { createRosterJob } from '../src/roster-production.js';
import { gameFixture } from './helpers/game-fixture.mjs';

test('pending marks follow only the current unfinished stage, including a not-yet-designed gacha', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  state.gacha = null;
  const story = stagedJob('story', 20, 'Story');
  state.jobs['a:story'] = story;
  let pending = pendingDesignTabs(state);
  assert.equal(pending.story, 1);
  assert.equal(pending.economy, 1);
  assert.equal(pending.gameplay, undefined, 'future or missing jobs do not show fake design approvals');
  R();
  assert.match(fields.get('#nav').innerHTML, /Development: design approval required/);
  assert.match(fields.get('#main').innerHTML, /Story: design approval required/);
  assert.match(fields.get('#main').innerHTML, /Economy: design approval required/);
  assert.match(fields.get('#main').innerHTML, /Production readiness/);
  assert.match(fields.get('#main').innerHTML, /Production tasks/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /Detailed task list/);
  assert.match(fields.get('#main').innerHTML, /World and lore/);
  assert.match(fields.get('#main').innerHTML, /Stage 1 of 5: World and lore/);
  assert.match(fields.get('#main').innerHTML, /Awaiting design approval/);
  story.stages[0].approved = true;
  assert.equal(pendingDesignTabs(state).story, undefined, 'approved current stage clears the mark');
  story.prog = story.stages[0].need;
  assert.equal(pendingDesignTabs(state).story, 1, 'next unfinished stage becomes actionable');
  story.prog = story.need;
  assert.equal(pendingDesignTabs(state).story, undefined, 'completed jobs cannot be reconfigured');
  state.gacha = { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8,
    mid: 5.1, pity: 90, featured: 50, carry: true };
  assert.deepEqual(pendingDesignTabs(state), {});
  R();
  assert.doesNotMatch(fields.get('#nav').innerHTML, /pending-design-mark/);
});

test('Production readiness contains the full task list and transition controls in one section', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'overview';
  const story = stagedJob('story', 20, 'Story');
  state.jobs['a:story'] = story;
  state.jobs.gacha = { need: 30, prog: 0, lb: 'Gacha',
    stages: [{ name: 'Core design', role: 'des', need: 30, approved: false }] };
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Mira', need: 16, done: 0 }];
  state.jobs['r:1'] = createRosterJob(state.items[0]);
  R();
  const html = fields.get('#main').innerHTML;
  const readiness = 'data-overview-section="production-readiness"';
  assert.equal(html.split(readiness).length - 1, 1, 'one production readiness container');
  assert.equal(html.split('class="overview-tasks"').length - 1, 1, 'no duplicated task list');
  assert.doesNotMatch(html, /<section class="c overview-task-list">|Detailed task list/);
  const start = html.indexOf(readiness), end = html.indexOf('</section>', start);
  assert.ok(end > start, 'production readiness ends after embedded tasks');
  const section = html.slice(start, end);
  for (const part of [
    'Gacha system complete', 'All game aspects complete', 'Roster:', 'Production tasks',
    'Story development', 'Stage 1 of 5: World and lore', 'Core design',
    'Character: Mira', 'Move to post-production', 'Open roster production', 'Open Economy &amp; Gacha'
  ]) assert.ok(section.includes(part), 'missing in unified section: ' + part);
  assert.match(section, /role="group" aria-label="Production tasks"/);
  assert.match(section, /onclick="toPost\(\)" disabled/, 'production transition remains gated');

  story.stages[0].approved = true;
  R();
  const approvedHtml = fields.get('#main').innerHTML;
  assert.match(approvedHtml, /Story development/);
  assert.doesNotMatch(approvedHtml.match(/data-detail-key="overview:a:story"[\s\S]*?<\/details>/)?.[0] || '',
    /Awaiting design approval/, 'approved current stage should no longer warn');
});

test('roster and live updates show separate pending marks without marking unrelated tabs', t => {
  const { state } = gameFixture(t, 3);
  const item = { id: 7, n: 'Mira', t: '5c', r: 5, need: 16, done: 0 };
  state.items.push(item);
  state.jobs['r:7'] = createRosterJob(item);
  state.jobs['u:3'] = { need: 12, prog: 0, lb: 'Quality patch',
    stages: [{ name: 'Triage', role: 'eng', need: 12, approved: false }] };
  const pending = pendingDesignTabs(state);
  assert.equal(pending.roster, 1);
  assert.equal(pending.updates, 1);
  assert.equal(pending.overview, undefined);
  assert.equal(pending.economy, undefined);
  const roster = state.jobs['r:7'];
  roster.stages[0].approved = true;
  assert.equal(pendingDesignTabs(state).roster, undefined);
  roster.stages[0].approved = false;
  roster.prog = roster.need;
  assert.equal(pendingDesignTabs(state).roster, undefined);
});

test('Overview breaks pre-production and post-production goals into individual actionable steps', t => {
  const { state, fields } = gameFixture(t, 0);
  state.ph = 0;
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  state.inv = {};
  state.ui.devTab = 'overview';
  R();
  let html = fields.get('#main').innerHTML;
  for (const [, label] of ASP) assert.match(html, new RegExp('Plan ' + label));
  for (const name of ['Designer', 'Artist', 'Engineer']) assert.match(html, new RegExp('Hire ' + name));
  assert.match(html, /Fund the approved plan/);
  state.ph = 2;
  state.mk = null;
  state.lw = 0;
  state.qa = 0;
  R();
  html = fields.get('#main').innerHTML;
  for (const title of ['Launch quality assurance', 'Launch-ready roster', 'Pre-launch marketing', 'Launch week']) {
    assert.ok(html.includes(title), 'missing step: ' + title);
  }
  assert.match(html, /Optional launch banner lineup/);
});

test('live Overview includes individual update and release-plan tasks instead of one generic item', t => {
  const { state, fields } = gameFixture(t, 3);
  state.jobs['i:story'] = stagedJob('story', 20, 'Story');
  state.updates = [{ id: 2, type: 'patch', name: 'Daily fixes', done: false }];
  state.jobs['u:2'] = { need: 10, prog: 0, lb: 'Daily fixes',
    stages: [{ name: 'Issue triage', role: 'eng', need: 10, approved: false }] };
  state.releasePlans = [{ id: 3, name: 'Update 1.1', status: 'draft', contentKeys: [], bannerIds: [], notes: '', targetWeek: 0 }];
  state.ui.devTab = 'overview';
  R();
  const html = fields.get('#main').innerHTML;
  assert.match(html, /Detailed task list/);
  assert.match(html, /Aspect improvement: Story/);
  assert.match(html, /Update: Daily fixes/);
  assert.match(html, /Release draft: Update 1.1/);
  assert.match(fields.get('#nav').innerHTML, /pending-design-mark/);
  state.jobs = {};
  state.releasePlans = [];
  R();
  assert.match(fields.get('#main').innerHTML, /Plan the next live release/);
});
