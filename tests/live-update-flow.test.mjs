import { canCommissionForRelease } from '../src/release-planning.js';
import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { commissionUpdate } from '../src/simulation.js';
import { improve } from './legacy-improvement.mjs';
import { commission } from '../src/roster.js';
import { bannerPlanningStatus } from '../src/banners.js';
import { rosterCtl } from '../src/ui.js';
import { mc } from '../src/ui.js';
import { openNewLiveUpdate, newLiveUpdateOptions, newLiveVersionOptions,
  refreshNewLiveVersionChoices } from '../src/live-update-creation.js';
import { liveScreen, liveOverview, liveProjectDashboard } from '../src/live-ui.js';
import { selectLiveTab } from '../src/navigation.js';
import { migrateExecutivePlanning } from '../src/executive-planning.js';
import { currentGameVersion, nextVersion } from '../src/releases.js';
import { finishReleaseQATest } from '../src/quality.js';
import { load } from '../src/storage.js';
import { createUpdatePlan, saveReleasePlan, availableReleaseContent, releaseReadiness,
  previewReleaseVersion, validReleasePlanningState, completeReleaseContent,
  startReleaseQA, completeReleaseQA, publishReleasePlan, cancelReleasePlan,
  confirmMajorCheckpointPlan } from '../src/release-planning.js';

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
  assert.match(releaseReadiness(state, major.plan).reason, /Include exactly one flagship event/);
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

test('a legacy feature plan containing a patch ships as 1.1.0 and the next hotfix as 1.1.1', t => {
  const { state } = gameFixture(t, 3);
  const key = preparedPatch(state);
  const major = legacyFeatureDraft(state, 'A major bundle');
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


test('from 1.4.0, a major update can advance to either 1.5.0 or 2.0.0', t => {
  const { state } = gameFixture(t, 3);
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.4.0' }];
  state.releaseId = 1;
  assert.equal(currentGameVersion(state), '1.4.0');
  assert.equal(nextVersion(state, 'event'), '1.5.0');
  assert.equal(nextVersion(state, 'major'), '2.0.0');
  assert.deepEqual(newLiveVersionOptions(state).map(option => option.version), ['1.5.0', '2.0.0']);
  const minor = createUpdatePlan(state, 'New adventures', 'major');
  assert.equal(minor.ok, true, minor.error);
  assert.equal(minor.plan.versionBump, 'minor');
  assert.equal(previewReleaseVersion(state, [], minor.plan.updateKind, minor.plan.versionBump), '1.5.0');
  assert.equal(cancelReleasePlan(state, minor.plan.id).ok, true);
  const big = createUpdatePlan(state, 'New era', 'major', 'major');
  assert.equal(big.ok, true, big.error);
  assert.equal(big.plan.versionBump, 'major');
  assert.equal(previewReleaseVersion(state, [], big.plan.updateKind, big.plan.versionBump), '2.0.0');
  assert.match(liveProjectDashboard(state), /Production readiness · v2\.0\.0/);
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(big.plan.majorCheckpointPlan,undefined);
  assert.equal(confirmMajorCheckpointPlan(state,big.plan.id).ok,false);

  // A reload and ordinary content edits must preserve the chosen version.
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S, plan = restored.releasePlans.find(entry => entry.id === big.plan.id);
  assert.equal(plan.versionBump, 'major');
  const key = preparedPatch(restored);
  assert.equal(saveReleasePlan(restored, { name: plan.name, notes: 'Major relaunch', contentKeys: [key] }, plan.id).ok, true);
  assert.equal(plan.versionBump, 'major');
  const beforeEdit = JSON.stringify(restored);
  const change = saveReleasePlan(restored, { name: plan.name, notes: 'Major relaunch',
    contentKeys: [key], versionBump: 'minor' }, plan.id);
  assert.equal(change.ok, false, 'the jump is locked after planning');
  assert.match(change.error, /fixed when the update is created/);
  assert.equal(JSON.stringify(restored), beforeEdit, 'rejected edits do not mutate the save');
  assert.equal(startReleaseQA(restored, plan.id).ok,false,
    'the major-version scope gate now blocks QA for a one-patch 2.0');
  assert.equal(releaseReadiness(restored,plan).majorScope.required,true);
  assert.ok(releaseReadiness(restored,plan).majorScope.missing.length>0);
  assert.equal(publishReleasePlan(restored,plan.id).ok,false);
  assert.equal(currentGameVersion(restored),'1.4.0');
  assert.equal(cancelReleasePlan(restored,plan.id).ok,true);

  const hotfix=createUpdatePlan(restored,'Aftercare','hotfix');
  assert.equal(hotfix.ok,true,hotfix.error);
  assert.equal(previewReleaseVersion(restored,[],hotfix.plan.updateKind),'1.4.1');
  assert.equal(cancelReleasePlan(restored,hotfix.plan.id).ok,true);
  const nextFeature=createUpdatePlan(restored,'New chapter','major','minor');
  assert.equal(nextFeature.ok,true,nextFeature.error);
  assert.equal(previewReleaseVersion(restored,[],nextFeature.plan.updateKind,nextFeature.plan.versionBump),'1.5.0');
});

test('invalid version jumps cannot be assigned to hotfixes or injected into saves', t => {
  const { state } = gameFixture(t, 3);
  for (const [kind, bump] of [
    ['hotfix', 'major'], ['hotfix', 'invalid'], ['major', 'invalid'], ['major', null]
  ]) {
    const before = JSON.stringify(state);
    const rejected = createUpdatePlan(state, 'Invalid version', kind, bump);
    assert.equal(rejected.ok, false, kind + ' / ' + bump);
    assert.equal(JSON.stringify(state), before, 'invalid version choice is atomic');
  }
  const plan = createUpdatePlan(state, 'Valid jump', 'major', 'major');
  assert.equal(plan.ok, true, plan.error);
  const altered = structuredClone(state);
  altered.releasePlans[0].versionBump = 'wrong';
  assert.equal(validReleasePlanningState(altered), false);
  assert.equal(load(JSON.stringify(altered)), false, 'invalid version values are rejected on import');
  altered.releasePlans[0].versionBump = 'major';
  altered.releasePlans[0].updateKind = 'hotfix';
  assert.equal(validReleasePlanningState(altered), false, 'hotfixes cannot contain a major-version choice');
  assert.equal(load(JSON.stringify(altered)), false);
  assert.equal(runtime.S, state, 'invalid imports leave the existing game untouched');
});

test('major-version jump is selectable in Create Update and survives a save', t => {
  const { state, fields } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  state.releases = [{ id: 1, key: 'launch', type: 'launch', day: 0, version: '1.4.0' }];
  state.releaseId = 1;
  assert.equal(openNewLiveUpdate(), true);
  const html = fields.get('#md').innerHTML;
  assert.match(html, /Version series/);
  assert.match(html, /Feature-series update/);
  assert.match(html, /Major version \(2\.0 \/ 3\.0\)/);
  assert.match(html, /v1\.5\.0/);
  assert.match(html, /v2\.0\.0/);
  fields.set('#new-live-update-name', { value: 'Season Two' });
  fields.set('input[name="new-live-update-kind"]:checked', { value: 'major' });
  fields.set('input[name="new-live-version-bump"]:checked', { value: 'major' });
  fields.set('#new-live-release-week', { value: String(Math.floor(state.d / 7) + 7) });
  fields.set('#new-live-version-choice', { hidden: true });
  fields.set('#new-live-major-version-preview', { textContent: 'v1.5.0' });
  assert.equal(refreshNewLiveVersionChoices(), true);
  assert.equal(fields.get('#new-live-version-choice').hidden, false);
  assert.equal(fields.get('#new-live-major-version-preview').textContent, 'v2.0.0');
  mc(0);
  assert.equal(state.releasePlans.length, 0, 'meeting results do not create a draft yet');
  mc(0);
  assert.equal(state.releasePlans.length, 1);
  assert.equal(state.releasePlans[0].updateKind, 'major');
  assert.equal(state.releasePlans[0].versionBump, 'major');
  assert.equal(state.ui.liveTab,'brief', 'new updates open their CEO Brief project tab');
  assert.match(fields.get('#main').innerHTML,/Review &amp; approve/);
  selectLiveTab('releases');
  assert.match(fields.get('#main').innerHTML, /v2\.0\.0/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.releasePlans[0].versionBump, 'major');
});

test('the Overview creation modal only offers feature and major version series', t => {
  const { state, fields } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  assert.deepEqual(newLiveUpdateOptions(state).map(option => option.version), ['1.1.0']);
  assert.match(ceoOfficeScreen(), /Create new update/);
  assert.equal(openNewLiveUpdate(), true);
  assert.doesNotMatch(fields.get('#md').innerHTML, /Minor bugfix|Small hotfix|v1\.0\.1/);
  assert.match(fields.get('#md').innerHTML, /Feature-series update/);
  assert.match(fields.get('#md').innerHTML, /Major version/);
  assert.match(fields.get('#md').innerHTML, /v1\.1\.0/);
  assert.match(fields.get('#md').innerHTML, /Planned release week/);
  assert.match(fields.get('#md').innerHTML, /At least 6 weeks/);
  fields.set('#new-live-update-name', { value: 'The grand return' });
  fields.set('#new-live-release-week', { value: String(Math.floor(state.d / 7) + 7) });
  fields.set('input[name="new-live-update-kind"]:checked', { value: 'major' });
  mc(0);
  assert.equal(state.releasePlans.length, 0, 'meeting results do not create a draft yet');
  mc(0);
  assert.equal(state.releasePlans.length, 1);
  assert.equal(state.releasePlans[0].name, 'The grand return');
  assert.equal(state.releasePlans[0].updateKind, 'major');
  assert.equal(state.releasePlans[0].targetWeek, Math.floor(state.d / 7) + 7);
  assert.equal(state.releasePlans[0].minimumReleaseWeek, Math.floor(state.d / 7) + 7);
  assert.equal(state.releasePlans[0].autoPublish, true);
  assert.equal(state.ui.liveTab, 'brief');
  assert.equal(state.ui.activeReleasePlanId, state.releasePlans[0].id);
  assert.match(fields.get('#main').innerHTML, /Review &amp; approve/);
  selectLiveTab('releases');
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
  assert.match(ceoOfficeScreen(), /Create new update/);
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
  assert.match(fields.get('#new-live-update-error').textContent, /Finish or cancel your current update first/);
});

test('readiness rings appear in Release Planner only after creating the update and route to ten areas', t => {
  const { state } = gameFixture(t, 3);
  state.ui.liveTab = 'releases';
  assert.equal((liveScreen().match(/class="readiness-circle-tile/g) || []).length, 10);
  assert.equal((liveProjectDashboard(state).match(/class="readiness-circle-tile/g) || []).length, 10);
  createUpdatePlan(state, 'Major changes', 'major');
  const html = liveScreen();
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 10);
  const ids = ['features','roster','cosmetics','endgame','events','promotions','bugfix','qa','banners','marketing'];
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
  assert.match(liveScreen(), /Feature catalog/);
  assert.match(liveScreen(), /data-recurring-feature="patch"/);
  assert.doesNotMatch(liveScreen(), /Commission content/);
  assert.match(rosterCtl(), /Plan an update first/);
  const plan = createUpdatePlan(state, 'Opening day content', 'major');
  assert.equal(plan.ok, true, plan.error);
  assert.equal(commissionUpdate('patch'), true);
  assert.equal(commissionUpdate('event'), true);
  assert.equal(canCommissionForRelease(state,'improvement'),false);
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


test('minor hotfix no longer appears in the player update creation choices, preserving legacy hotfix plans',t=>{
  const {state,fields}=gameFixture(t,3);
  assert.deepEqual(newLiveUpdateOptions(state).map(option=>option.id),['major']);
  assert.equal(openNewLiveUpdate(),true);
  const html=fields.get('#md').innerHTML;
  assert.doesNotMatch(html,/Minor bugfix|name="new-live-update-kind" value="hotfix"/);
  assert.match(html,/name="new-live-version-bump" value="minor"/);
  assert.match(html,/name="new-live-version-bump" value="major"/);
  const legacy=createUpdatePlan(state,'Existing saved hotfix','hotfix');
  assert.equal(legacy.ok,true,'historical hotfixes remain valid for save compatibility');
  assert.equal(validReleasePlanningState(state),true);
});
