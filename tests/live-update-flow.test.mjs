import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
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
  const major = createUpdatePlan(state, 'New horizons', 'major');
  assert.equal(hotfix.ok, true, hotfix.error);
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

test('the Overview creation modal chooses update type and navigates to Release Planner', t => {
  const { state, fields } = gameFixture(t, 3);
  assert.deepEqual(newLiveUpdateOptions(state).map(option => option.version), ['1.0.1','1.1.0']);
  assert.match(liveOverview(state), /openNewLiveUpdate\(\)/);
  assert.equal(openNewLiveUpdate(), true);
  assert.match(fields.get('#md').innerHTML, /Small hotfix/);
  assert.match(fields.get('#md').innerHTML, /Major update/);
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

test('readiness rings appear in Release Planner only after creating the update and route to five tabs', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'releases';
  assert.doesNotMatch(liveScreen(), /class="readiness-circle-tile/);
  assert.equal(liveProjectDashboard(state), '');
  createUpdatePlan(state, 'Major changes', 'major');
  const html = liveScreen();
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 5);
  const ids = ['features','roster','improvements','events','qa'];
  assert.deepEqual([...html.matchAll(/data-live-readiness="([^"]+)"/g)].map(match => match[1]), ids);
  for (const id of ids) assert.ok(html.includes('onclick="selectLiveTab(\'' + id + '\')"'), 'ring opens ' + id);
  state.ui.liveTab = 'overview';
  assert.doesNotMatch(liveScreen(), /data-live-readiness=/);
  state.ui.liveTab = 'events';
  assert.doesNotMatch(liveScreen(), /Banner calendar/);
  state.ui.liveTab = 'banners';
  assert.match(liveScreen(), /Banner calendar/);
  state.ui.liveTab = 'qa';
  assert.match(liveScreen(), /Release QA/);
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
