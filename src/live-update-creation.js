import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { currentGameVersion, nextVersion } from './releases.js';
import { createUpdatePlan, pendingReleasePlan } from './release-planning.js';
import { modal, hud, R } from './ui.js';
import { selectLiveTab } from './navigation.js';

// An update starts as a named, empty release plan. Features, roster and events
// are commissioned separately and assigned to its package before QA.
function newLiveUpdateOptions(state) {
  return [
    { id: 'hotfix', name: 'Small hotfix', description: 'Bug fixes, maintenance and smaller changes.',
      version: nextVersion(state, 'patch') },
    { id: 'major', name: 'Major update', description: 'Next minor version with new features, roster, story and events.',
      version: nextVersion(state, 'event') },
    { id: 'generation', name: 'Next generation', description: 'Jump to the next major version for a milestone release, with the same QA and content requirements.',
      version: nextVersion(state, 'generation') }
  ];
}

let creationSession = null;
function openNewLiveUpdate() {
  const state = runtime.S;
  if (state?.ph !== 3 || !state.g) return false;
  if (pendingReleasePlan(state)) {
    state.ui ||= {};
    state.ui.releasePlanError = 'Finish or cancel the update already in planning before creating another.';
    selectLiveTab('releases');
    return false;
  }
  const name = 'Update ' + currentGameVersion(state);
  const session = { state, token: String((creationSession?.sequence || 0) + 1) };
  session.sequence = Number(session.token);
  creationSession = session;
  const choices = newLiveUpdateOptions(state);
  const body = '<div class="config-form new-live-update-form" data-new-update-token="' +
    session.token + '"><p class="design-brief">Name your next version and choose its release size. ' +
    'Choose a standard version increment or jump to the next generation, then commission and package content for QA.</p>' +
    '<label class="config-field" for="new-live-update-name"><span>Update name</span>' +
    '<input id="new-live-update-name" maxlength="80" value="' + esc(name) +
    '"><small>You can edit this name and add release notes later.</small></label>' +
    '<fieldset class="config-frame"><legend>Choose the update type</legend>' +
    '<div class="new-update-type-grid">' + choices.map((choice, index) =>
      '<label class="new-update-choice"><input type="radio" name="new-live-update-kind" value="' +
      choice.id + '"' + (index === 0 ? ' checked' : '') + '><span><b>' +
      choice.name + '</b><strong>v' + esc(choice.version) + '</strong>' +
      '<small>' + choice.description + '</small></span></label>').join('') +
    '</div></fieldset><p id="new-live-update-error" class="bad" role="alert"></p></div>';
  modal('Create new update', body, [
    ['Create update', () => submitNewLiveUpdate(session)],
    ['Cancel', () => { if (creationSession === session) creationSession = null; }]
  ], 'design-dialog config-dialog');
  return true;
}

function submitNewLiveUpdate(session = creationSession) {
  if (!session || session !== creationSession || session.state !== runtime.S ||
      !runtime.MB?.some(callback => typeof callback === 'function')) return false;
  if (pendingReleasePlan(runtime.S)) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = 'An update is already in planning. Finish or cancel it before creating another.';
    return false;
  }
  const name = $('#new-live-update-name')?.value;
  const choice = $('input[name="new-live-update-kind"]:checked')?.value;
  const kind = choice === 'generation' ? 'major' : choice;
  const result = createUpdatePlan(runtime.S, name, kind,
    choice === 'generation' ? 'generation' : null);
  if (!result.ok) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = result.error;
    return false;
  }
  creationSession = null;
  runtime.S.ui ||= {};
  runtime.S.ui.activeReleasePlanId = result.plan.id;
  runtime.S.ui.releasePlanError = '';
  runtime.S.ui.releasePlanMessage = 'Update created. Commission work under Features, Roster, Improvements and Events, then add it to your release package.';
  selectLiveTab('releases');
  R(); hud();
  return true;
}

export { openNewLiveUpdate, submitNewLiveUpdate, newLiveUpdateOptions };
