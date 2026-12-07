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
    { id: 'major', name: 'Major update', description: 'New features, roster, story and events.',
      version: nextVersion(state, 'event') }
  ];
}

function newLiveVersionOptions(state) {
  return [
    { id: 'minor', name: 'Next feature version', version: nextVersion(state, 'event'),
      description: 'Continue the current version series with new content.' },
    { id: 'major', name: 'Next major version', version: nextVersion(state, 'major'),
      description: 'Jump to the next major version and start a new series.' }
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
  const versions = newLiveVersionOptions(state);
  const body = '<div class="config-form new-live-update-form" data-new-update-token="' +
    session.token + '"><p class="design-brief">Name your next version and choose its release size. ' +
    'Then commission content in the dedicated Live Operations tabs and package it for QA.</p>' +
    '<label class="config-field" for="new-live-update-name"><span>Update name</span>' +
    '<input id="new-live-update-name" maxlength="80" value="' + esc(name) +
    '"><small>You can edit this name and add release notes later.</small></label>' +
    '<fieldset class="config-frame"><legend>Choose the update type</legend>' +
    '<div class="new-update-type-grid">' + choices.map((choice, index) =>
      '<label class="new-update-choice"><input type="radio" name="new-live-update-kind" value="' +
      choice.id + '"' + (index === 0 ? ' checked' : '') +
      ' onchange="refreshNewLiveVersionChoices()"><span><b>' +
      choice.name + '</b><strong' + (choice.id === 'major' ? ' id="new-live-major-version-preview"' : '') +
      '>v' + esc(choice.version) + '</strong>' +
      '<small>' + choice.description + '</small></span></label>').join('') +
    '</div></fieldset>' +
    '<fieldset class="config-frame new-update-version-frame" id="new-live-version-choice" hidden>' +
    '<legend>Choose the major update version</legend>' +
    '<p class="mu">Continue the current version series or jump to the next major version.</p>' +
    '<div class="new-update-version-grid">' + versions.map((option, index) =>
      '<label class="new-update-choice new-update-version-choice"><input type="radio" name="new-live-version-bump" value="' +
      option.id + '"' + (index === 0 ? ' checked' : '') +
      ' onchange="refreshNewLiveVersionChoices()"><span><b>' +
      esc(option.name) + '</b><strong>v' + esc(option.version) + '</strong>' +
      '<small>' + esc(option.description) + '</small></span></label>').join('') +
    '</div></fieldset><p id="new-live-update-error" class="bad" role="alert"></p></div>';
  modal('Create new update', body, [
    ['Create update', () => submitNewLiveUpdate(session)],
    ['Cancel', () => { if (creationSession === session) creationSession = null; }]
  ], 'design-dialog config-dialog');
  return true;
}

function refreshNewLiveVersionChoices() {
  if (!creationSession || creationSession.state !== runtime.S) return false;
  const kind = $('input[name="new-live-update-kind"]:checked')?.value;
  const selected = $('input[name="new-live-version-bump"]:checked')?.value || 'minor';
  const versions = $('#new-live-version-choice');
  if (versions) versions.hidden = kind !== 'major';
  const preview = $('#new-live-major-version-preview');
  if (preview) preview.textContent = 'v' + nextVersion(runtime.S, selected === 'major' ? 'major' : 'event');
  return kind === 'major';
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
  const kind = $('input[name="new-live-update-kind"]:checked')?.value;
  const versionBump = kind === 'major' ? $('input[name="new-live-version-bump"]:checked')?.value || 'minor' : 'minor';
  const result = createUpdatePlan(runtime.S, name, kind, versionBump);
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

export { openNewLiveUpdate, submitNewLiveUpdate, refreshNewLiveVersionChoices,
  newLiveUpdateOptions, newLiveVersionOptions };
