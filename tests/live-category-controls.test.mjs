import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { RO } from '../src/config.js';
import { liveScreen } from '../src/live-ui.js';
import { completeReleaseContent, saveReleasePlan } from '../src/release-planning.js';

const ORDER = ['updates', 'characters', 'weapons', 'improvements', 'qa'];
function frame(html, name) {
  const index = ORDER.indexOf(name);
  const start = html.indexOf('id="live-category-' + name + '"');
  assert.ok(start >= 0, 'missing ' + name + ' category frame');
  const next = ORDER[index + 1];
  const end = next ? html.indexOf('id="live-category-' + next + '"') : html.length;
  assert.ok(end > start);
  return html.slice(start, end);
}

test('the actual update commission drawer is inside Updates, not a separate panel below readiness', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'projects';
  const html = liveScreen();
  const updates = frame(html, 'updates');
  assert.match(updates, /Commission new update/);
  assert.match(updates, /data-detail-key="live:new-updates"/);
  assert.match(updates, /data-live-project-type="patch"/);
  assert.match(updates, /data-live-project-type="event"/);
  assert.match(updates, /data-live-project-type="chapter"/);
  assert.match(updates, /data-live-project-type="feature"/);
  assert.equal((html.match(/data-detail-key="live:new-updates"/g) || []).length, 1);
  assert.doesNotMatch(frame(html, 'characters'), /live:new-updates|Commission new update/);
  assert.doesNotMatch(frame(html, 'weapons'), /live:new-updates|Commission new update/);
  assert.match(updates, /<details class="dashboard-drawer live-new-projects"/,
    'commission options are embedded, not wrapped in a second standalone card');
});

test('character and weapon commission types plus their pipelines live in their respective frames', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'projects';
  state.items = [
    { id: 81, t: '4c', r: 4, e: '🔥', n: 'Ash Scout', done: 0, type: 'Sword', role: 'Damage' },
    { id: 82, t: '5w', r: 5, e: '⚔️', n: 'Solar Blade', done: 0, type: 'Sword' }
  ];
  state.jobs['r:81'] = { need: 20, prog: 8, stages: [
    { need: 20, name: 'Character design', role: 'des', approved: true }] };
  state.jobs['r:82'] = { need: 15, prog: 5, stages: [
    { need: 15, name: 'Weapon blueprint', role: 'art', approved: true }] };
  const before = JSON.stringify(state);
  const html = liveScreen(), characters = frame(html, 'characters'), weapons = frame(html, 'weapons');
  assert.match(characters, /Commission new character/);
  assert.match(characters, /data-detail-key="live:new-characters"/);
  assert.match(characters, /data-live-roster-detail="81"/);
  assert.match(characters, /Ash Scout/);
  assert.match(weapons, /Commission new weapon/);
  assert.match(weapons, /data-detail-key="live:new-weapons"/);
  assert.match(weapons, /data-live-roster-detail="82"/);
  assert.match(weapons, /Solar Blade/);
  for (const type of Object.keys(RO)) {
    const expected = type.endsWith('c') ? characters : weapons;
    const notExpected = type.endsWith('c') ? weapons : characters;
    assert.ok(expected.includes("addItem('" + type + "')"), type + ' belongs inside its matching frame');
    assert.ok(!notExpected.includes("addItem('" + type + "')"), type + ' must not appear in the other frame');
  }
  assert.equal(JSON.stringify(state), before, 'category rendering is read-only');
});

test('Improvements retain their stage actions and Release QA exposes its own plan status and start button', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'projects';
  state.updates = [{ id: 1, type: 'patch', name: 'Urgent repair', bonus: 3, done: false }];
  const job = { need: 10, prog: 10, roles: ['eng'], lb: 'Urgent repair',
    releaseManaged: true, designGroup: 'update:patch' };
  state.jobs['u:1'] = job;
  assert.equal(completeReleaseContent(state, 'u:1', job), true);
  const result = saveReleasePlan(state, { name: 'Emergency maintenance', notes: '',
    contentKeys: ['u:1'], targetWeek: null });
  assert.equal(result.ok, true, result.error);
  const html = liveScreen(), improvements = frame(html, 'improvements'), qa = frame(html, 'qa');
  assert.match(improvements, /data-detail-key="live:quality-improvements"/);
  assert.match(improvements, /onclick="improve\('gameplay'\)"/);
  assert.match(qa, /data-detail-key="live:qa-tasks"/);
  assert.match(qa, /Emergency maintenance/);
  assert.match(qa, /Ready to test/);
  assert.match(qa, new RegExp('onclick="startReleasePlanQA\\(' + result.plan.id + '\\)"'));
  assert.match(qa, /Open Release Planner/);
  assert.doesNotMatch(improvements, /startReleasePlanQA/);
  assert.doesNotMatch(frame(html, 'updates'), /startReleasePlanQA/);
});

test('an empty Projects overview retains one in-card management action per readiness category', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'projects';
  const html = liveScreen();
  assert.match(frame(html, 'updates'), /Commission new update/);
  assert.match(frame(html, 'characters'), /Commission new character/);
  assert.match(frame(html, 'weapons'), /Commission new weapon/);
  assert.match(frame(html, 'improvements'), /Quality improvements · Configure and develop/);
  assert.match(frame(html, 'qa'), /Open Release Planner/);
  assert.equal((html.match(/class="c live-project-group"/g) || []).length, 5);
  assert.equal((html.match(/data-detail-key="live:new-updates"/g) || []).length, 1);
});
