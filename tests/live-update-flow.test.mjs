import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { commissionUpdate } from '../src/simulation.js';
import { improve } from '../src/development.js';
import { commission } from '../src/roster.js';
import { bannerPlanningStatus } from '../src/banners.js';
import { rosterCtl } from '../src/ui.js';
import { mc } from '../src/ui.js';
import { openNewLiveUpdate, newLiveUpdateOptions } from '../src/live-update-creation.js';
import { liveScreen, liveOverview, liveProjectDashboard } from '../src/live-ui.js';
import { currentGameVersion, nextVersion } from '../src/releases.js';
import { finishReleaseQATest } from '../src/quality.js';
import { load } from '../src/storage.js';
import { createUpdatePlan, saveReleasePlan, availableReleaseContent, releaseReadiness,
  previewReleaseVersion, validReleasePlanningState, completeReleaseContent,
  startReleaseQA, completeReleaseQA, publishReleasePlan, cancelReleasePlan } from '../src/release-planning.js';

function preparedPatch(state, id = 1) {
  state.updates ||= [];
  state.updates.push({ id, type: 'patch', name: 'Stability improvements', bonus: 3, done: false });
  const job = { need: 10, prog: 10, roles: ['eng'], lb: 'Stability improvements',
    designGroup: 'update:patch', releaseManaged: true };
  state.jobs['u:' + id] = job;
  assert.equal(completeReleaseContent(state, 'u:' + id, job), true);
  return 'u:' + id;
}
function finishQA(state, plan) {
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const job = state.jobs['releaseqa:' + plan.id];
  job.prog = job.need;
  assert.equal(finishReleaseQATest(state, plan.id, { roll: 1 }).status, 'passed');
  assert.equal(completeReleaseQA(state, plan.id).ok, true);
  assert.equal(saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], targetWeek: Math.floor(state.d / 7) + 1,
    bannerChoice: false }, plan.id).ok, true);
}

test('a named hotfix or major update starts as an empty, valid and QA-locked plan', t => {
  const { state } = gameFixture(t, 3);
  const before = { cash: state.cash, research: structuredClone(state.research) };
  const invalid = createUpdatePlan(state, 'Broken choice', 'extra-major');
  assert.equal(invalid.ok, false);
  assert.equal(state.releasePlans.length, 0);
  assert.equal(createUpdatePlan(state, ' ', 'hotfix').ok, false);
  const hotfix = createUpdatePlan(state, 'Bug fix week', 'hotfix');
  assert.equal(hotfix.ok, true, hotfix.error);
  const blocked = createUpdatePlan(state, 'New horizons', 'major');
  assert.equal(blocked.ok, false, 'a second active update must not be created');
  assert.match(blocked.error, /already in planning/);
  assert.equal(state.releasePlans.length, 1, 'blocked creation must not change release plans');
  assert.equal(cancelReleasePlan(state, hotfix.plan.id).ok, true);
  const major = createUpdatePlan(state, 'New horizons', 'major');
  assert.equal(major.ok, true, major.error);
  assert.deepEqual([hotfix.plan.updateKind, major.plan.updateKind], ['hotfix', 'major']);
  assert.deepEqual(hotfix.plan.contentKeys, []);
  assert.deepEqual(major.plan.contentKeys, []);
  assert.equal(previewReleaseVersion(state, hotfix.plan.contentKeys, hotfix.plan.updateKind), '1.0.1');
  assert.equal(previewReleaseVersion(state, major.plan.contentKeys, major.plan.updateKind), '1.1.0');
  assert.equal(releaseReadiness(state, major.plan).contentReady, false);
  assert.match(releaseReadiness(state, major.plan).reason, /Add at least one content pipeline/);
  assert.equal(startReleaseQA(state, major.plan.id).ok, false);
  assert.equal(publishReleasePlan(state, major.plan.id).ok, false);
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(state.cash, before.cash);
  assert.deepEqual(state.research, before.research);
});

test('an empty update shell can be cancelled safely and the cancelled save reloads', t => {
  const { state } = gameFixture(t, 3);
  const draft = createUpdatePlan(state, 'Cancelled roadmap', 'major');
  assert.equal(draft.ok, true);
  assert.equal(cancelReleasePlan(state, draft.plan.id).ok, true);
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.releasePlans[0].status, 'cancelled');
  assert.equal(runtime.S.releasePlans[0].updateKind, 'major');
});

test('hotfix numbering stays 1.0.1 even with feature-like content; major numbering stays 1.1.0 for patches', t => {
  const { state } = gameFixture(t, 3);
  const key = preparedPatch(state);
  const major = createUpdatePlan(state, 'A major bundle', 'major').plan;
  assert.equal(saveReleasePlan(state, { name: major.name, notes: major.notes,
    contentKeys: [key] }, major.id).ok, true);
  assert.equal(saveReleasePlan(state, { ...major, updateKind: 'hotfix' }, major.id).ok, false,
    'release type is chosen at creation and cannot silently be changed');
  finishQA(state, major);
  const release = publishReleasePlan(state, major.id);
  assert.equal(release.ok, true, release.error);
  assert.equal(release.release.version, '1.1.0');
  assert.equal(release.release.type, 'patch', 'content-based economy rewards remain unchanged');
  assert.equal(release.release.updateKind, 'major');
  assert.equal(release.release.researchPoints, 10);
  assert.equal(currentGameVersion(state), '1.1.0');
  assert.equal(publishReleasePlan(state, major.id).ok, false);
  const key2 = preparedPatch(state, 2);
  const hotfix = createUpdatePlan(state, 'Minor repairs', 'hotfix').plan;
  assert.equal(saveReleasePlan(state, { name: hotfix.name, notes: '', contentKeys: [key2] },
    hotfix.id).ok, true);
  finishQA(state, hotfix);
  const shipped = publishReleasePlan(state, hotfix.id);
  assert.equal(shipped.ok, true, shipped.error);
  assert.equal(shipped.release.version, '1.1.1');
  assert.equal(currentGameVersion(state), '1.1.1');
  assert.equal(validReleasePlanningState(state), true);
});

test('major milestone choice upgrades 1.4.0 to 2.0.0 instead of 1.5.0 and persists through publication', t => {
  const { state, fields } = gameFixture(t, 3);
  state.releases = [{ id: 1, key: 'launch', version: '1.4.0', type: 'launch', day: 0 }];
  state.releaseId = 1;
  assert.equal(nextVersion(state, 'event'), '1.5.0');
  assert.equal(nextVersion(state, 'generation'), '2.0.0');
  assert.deepEqual(newLiveUpdateOptions(state).map(option => option.version), ['1.4.1','1.5.0','2.0.0']);
  assert.equal(openNewLiveUpdate(), true);
  assert.match(fields.get('#md').innerHTML, /v2\.0\.0/);
  fields.set('#new-live-update-name', { value: 'Chapter Two' });
  fields.set('input[name="new-live-update-kind"]:checked', { value: 'generation' });
  mc(0);
  const plan = state.releasePlans[0];
  assert.equal(plan.updateKind, 'major');
  assert.equal(plan.versionBump, 'generation');
  assert.equal(previewReleaseVersion(state, [], plan.updateKind, plan.versionBump), '2.0.0');
  assert.match(liveProjectDashboard(state), /v2\.0\.0/);
  assert.equal(saveReleasePlan(state, { name: plan.name, contentKeys: [],
    versionBump: 'minor' }, plan.id).ok, false, 'a drafted milestone version cannot be silently changed');
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S.releasePlans[0];
  assert.equal(restored.versionBump, 'generation');
  const key = preparedPatch(runtime.S);
  assert.equal(saveReleasePlan(runtime.S, { name: restored.name,
    contentKeys: [key] }, restored.id).ok, true);
  finishQA(runtime.S, restored);
  const published = publishReleasePlan(runtime.S, restored.id);
  assert.equal(published.ok, true, published.error);
  assert.equal(published.release.version, '2.0.0');
  assert.equal(published.plan.version, '2.0.0');
  assert.equal(published.release.versionBump, 'generation');
  assert.equal(currentGameVersion(runtime.S), '2.0.0');
  assert.equal(nextVersion(runtime.S, 'event'), '2.1.0');
  assert.equal(validReleasePlanningState(runtime.S), true);
});

test('version jumps reject invalid or hotfix requests without touching state', t => {
  const { state } = gameFixture(t, 3);
  const original = JSON.stringify(state);
  for (const [kind, bump] of [
    ['hotfix', 'generation'], ['major', 'minor'], ['major', 'not-real']
  ]) {
    assert.equal(createUpdatePlan(state, 'Invalid jump', kind, bump).ok, false);
    assert.equal(JSON.stringify(state), original);
  }
  const plan = createUpdatePlan(state, 'Minor road map', 'major');
  assert.equal(plan.ok, true);
  assert.equal(plan.plan.versionBump, undefined);
  assert.equal(previewReleaseVersion(state, [], plan.plan.updateKind, plan.plan.versionBump), '1.1.0');
  const saved = JSON.stringify(state);
  assert.equal(saveReleasePlan(state, { name: plan.plan.name, contentKeys: [],
    versionBump: 'generation' }, plan.plan.id).ok, false);
  assert.equal(JSON.stringify(state), saved);
  const invalidSave = structuredClone(state);
  invalidSave.releasePlans[0].versionBump = 'generation';
  invalidSave.releasePlans[0].updateKind = 'hotfix';
  assert.equal(validReleasePlanningState(invalidSave), false);
});

test('the Overview creation modal chooses update type and navigates to Release Planner', t => {
  const { state, fields } = gameFixture(t, 3);
  assert.deepEqual(newLiveUpdateOptions(state).map(option => option.version), ['1.0.1','1.1.0','2.0.0']);
  assert.match(liveOverview(state), /openNewLiveUpdate\(\)/);
  assert.equal(openNewLiveUpdate(), true);
  assert.match(fields.get('#md').innerHTML, /Small hotfix/);
  assert.match(fields.get('#md').innerHTML, /Major update/);
  assert.match(fields.get('#md').innerHTML, /Next generation/);
  assert.match(fields.get('#md').innerHTML, /v2\.0\.0/);
  assert.match(fields.get('#md').innerHTML, /v1\.1\.0/);
  fields.set('#new-live-update-name', { value: 'The grand return' });
  fields.set('input[name="new-live-update-kind"]:checked', { value: 'major' });
  mc(0);
  assert.equal(state.releasePlans.length, 1);
  assert.equal(state.releasePlans[0].name, 'The grand return');
  assert.equal(state.releasePlans[0].updateKind, 'major');
  assert.equal(state.ui.liveTab, 'releases');
  assert.equal(state.ui.activeReleasePlanId, state.releasePlans[0].id);
  assert.match(fields.get('#main').innerHTML, /data-live-readiness="features"/);
  assert.match(fields.get('#main').innerHTML, /data-live-readiness="qa"/);
  assert.match(fields.get('#main').innerHTML, /v1\.1\.0/);
  assert.equal(load(JSON.stringify(state)), true, 'unfinished named plans survive save and reload');
  assert.equal(runtime.S.releasePlans[0].updateKind, 'major');
  assert.deepEqual(runtime.S.releasePlans[0].contentKeys, []);
  assert.equal(validReleasePlanningState(runtime.S), true);
});

test('Overview replaces Create new update with a planning link until the current plan is resolved', t => {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Roadmap update', 'hotfix').plan;
  for (const status of ['draft', 'qa', 'ready']) {
    plan.status = status;
    const overview = liveOverview(state);
    assert.doesNotMatch(overview, /onclick="openNewLiveUpdate\(\)"/);
    assert.match(overview, /Update in planning: Roadmap update/);
    assert.match(overview, /Continue planned update/);
    assert.equal(openNewLiveUpdate(), false, status + ' blocks the creation modal');
    assert.equal(state.ui.liveTab, 'releases', 'blocked creation routes to the existing planner');
    assert.equal(state.releasePlans.length, 1);
  }
  plan.status = 'draft';
  assert.equal(cancelReleasePlan(state, plan.id).ok, true);
  assert.match(liveOverview(state), /onclick="openNewLiveUpdate\(\)"/);
  assert.equal(openNewLiveUpdate(), true, 'cancellation unlocks creation');
});

test('a stale creation modal cannot create a second update after a plan is started elsewhere', t => {
  const { state, fields } = gameFixture(t, 3);
  assert.equal(openNewLiveUpdate(), true);
  const existing = createUpdatePlan(state, 'Already started', 'major');
  assert.equal(existing.ok, true);
  fields.set('#new-live-update-name', { value: 'Stale second update' });
  fields.set('input[name="new-live-update-kind"]:checked', { value: 'hotfix' });
  fields.set('#new-live-update-error', { textContent: '' });
  mc(0);
  assert.equal(state.releasePlans.length, 1);
  assert.equal(state.releasePlans[0].name, 'Already started');
  assert.match(fields.get('#new-live-update-error').textContent, /already in planning/);
});

test('readiness rings appear in Release Planner only after creating the update and route to six tabs', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'releases';
  assert.equal((liveScreen().match(/class="readiness-circle-tile/g) || []).length, 6);
  assert.equal((liveProjectDashboard(state).match(/class="readiness-circle-tile/g) || []).length, 6);
  createUpdatePlan(state, 'Major changes', 'major');
  const html = liveScreen();
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 6);
  const ids = ['features','roster','improvements','cosmetics','events','qa'];
  assert.deepEqual([...html.matchAll(/data-live-readiness="([^"]+)"/g)].map(match => match[1]), ids);
  for (const id of ids) {
    const action = id === 'qa' ? "openLiveProject('qa')" : "selectLiveTab('" + id + "')";
    assert.ok(html.includes('onclick="' + action + '"'),
      'ring opens ' + (id === 'qa' ? 'QA in Release Planner' : id));
  }
  state.ui.liveTab = 'overview';
  assert.doesNotMatch(liveScreen(), /data-live-readiness=/);
  state.ui.liveTab = 'events';
  assert.doesNotMatch(liveScreen(), /Banner calendar/);
  state.ui.liveTab = 'banners';
  assert.match(liveScreen(), /Banner calendar/);
  state.ui.liveTab = 'releases';
  assert.match(liveScreen(), /data-release-plan-qa=/);
});

test('old content-first release plans retain their previous version logic on load', t => {
  const { state } = gameFixture(t, 3);
  const key = preparedPatch(state);
  const legacy = saveReleasePlan(state, { name: 'Classic content plan', contentKeys: [key] });
  assert.equal(legacy.ok, true, legacy.error);
  assert.equal(legacy.plan.updateKind, undefined);
  assert.equal(previewReleaseVersion(state, legacy.plan.contentKeys, legacy.plan.updateKind), '1.0.1');
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.releasePlans[0].updateKind, undefined);
  assert.equal(validReleasePlanningState(runtime.S), true);
});

test('live commissions are blocked without a named update plan and unlock after creation', t => {
  const { state, fields } = gameFixture(t, 3);
  state.research.unlocked.events = true;
  state.research.unlocked['roster-expansion'] = true;
  const before = JSON.stringify({ cash: state.cash, jobs: state.jobs, updates: state.updates, items: state.items });
  assert.equal(commissionUpdate('patch'), false);
  assert.equal(commissionUpdate('event'), false);
  assert.equal(improve('gameplay'), false);
  assert.equal(commission('4c'), false);
  assert.equal(bannerPlanningStatus(state).editable, false);
  assert.equal(JSON.stringify({ cash: state.cash, jobs: state.jobs, updates: state.updates, items: state.items }),
    before, 'blocked commissions must be atomic');
  state.ui.liveTab = 'features';
  assert.match(liveScreen(), /Commission new feature[^<]*<\/button>/);
  assert.match(rosterCtl(), /Plan an update first/);
  const plan = createUpdatePlan(state, 'Opening day content', 'major');
  assert.equal(plan.ok, true, plan.error);
  assert.equal(commissionUpdate('patch'), true);
  assert.equal(commissionUpdate('event'), true);
  assert.equal(improve('gameplay'), true);
  for (const [key, value] of Object.entries({ '#rn': 'New update hero', '#rc': '0', '#rr': 'Damage', '#rt': 'Sword',
    '#rs': 'Heroic', '#rl': 'A new release hero.', '#re': 'Flame' })) fields.set(key, { value });
  fields.set('#roster-commission-error', { textContent: '' });
  fields.set('#rq', { innerHTML: '', textContent: '' });
  assert.equal(commission('4c'), true, fields.get('#roster-commission-error')?.textContent);
  assert.equal(state.items.length, 1);
  assert.equal(state.updates.length, 2);
  assert.equal(bannerPlanningStatus(state).editable, false, 'commissioning does not bypass Release QA');
  assert.equal(cancelReleasePlan(state, plan.plan.id).ok, true);
  assert.equal(commissionUpdate('patch'), false, 'cancelling the plan locks new commissions again');
});
