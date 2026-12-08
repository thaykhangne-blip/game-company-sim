import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { currentGameVersion, nextVersion } from './releases.js';
import { createUpdatePlan, pendingReleasePlan } from './release-planning.js';
import { checkpointRequired } from './release-scope.js';
import { setSpeed } from './simulation.js';
import { modal, hud, R } from './ui.js';
import { selectLiveTab } from './navigation.js';
import { minimumUpdateWeek, gameWeek, MAX_UPDATE_LEAD_WEEKS, assessUpdateDeadline, recommendedUpdateWeeks, releasePolish } from './update-timing.js';

// An update starts as a named, empty release plan. Features, roster and events
// are commissioned separately and assigned to its package before QA.
function newLiveUpdateOptions(state) {
  return [
    { id: 'hotfix', name: 'Minor bugfix', description: 'Bug fixing and quality patches only.',
      version: nextVersion(state, 'patch') },
    { id: 'major', name: 'Content update', description: 'New features, roster, story and events.',
      version: nextVersion(state, 'event') }
  ];
}

function newLiveVersionOptions(state) {
  return [
    { id: 'minor', name: 'Feature-series update', version: nextVersion(state, 'event'),
      description: 'Continue the current version series with new content.' },
    { id: 'major', name: 'Major version (2.0 / 3.0)', version: nextVersion(state, 'major'),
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
  const earliest = minimumUpdateWeek(state);
  const suggestion = assessUpdateDeadline(state, 'hotfix');
  const recommended = suggestion.weeks;
  session.lastSuggestedWeek = suggestion.releaseWeek;
  const body = '<div class="config-form new-live-update-form" data-new-update-token="' +
    session.token + '">' +
    '<label class="config-field" for="new-live-update-name"><span>Update name</span>' +
    '<input id="new-live-update-name" maxlength="80" value="' + esc(name) +
    '"></label>' +
    '<fieldset class="config-frame"><legend>Update type ' + '' + '</legend>' +
    '<div class="new-update-type-grid">' + choices.map((choice, index) =>
      '<label class="new-update-choice"><input type="radio" name="new-live-update-kind" value="' +
      choice.id + '"' + (index === 0 ? ' checked' : '') +
      ' onchange="refreshNewLiveVersionChoices()"><span><b>' +
      choice.name + '</b><strong' + (choice.id === 'major' ? ' id="new-live-major-version-preview"' : '') +
      '>v' + esc(choice.version) + '</strong>' +
      '<small>' + choice.description + '</small></span></label>').join('') +
    '</div></fieldset>' +
    '<fieldset class="config-frame new-update-version-frame" id="new-live-version-choice" hidden>' +
    '<legend>Version series ' + '' + '</legend>' +
    '<div class="new-update-version-grid">' + versions.map((option, index) =>
      '<label class="new-update-choice new-update-version-choice"><input type="radio" name="new-live-version-bump" value="' +
      option.id + '"' + (index === 0 ? ' checked' : '') +
      ' onchange="refreshNewLiveVersionChoices()"><span><b>' +
      esc(option.name) + '</b><strong>v' + esc(option.version) + '</strong>' +
      '<small>' + esc(option.description) + '</small></span></label>').join('') +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend>Release date</legend>' +
    '<label class="config-field" for="new-live-release-week"><span>Planned release week</span>' +
    '<input id="new-live-release-week" type="number" min="' + earliest +
    '" max="' + (gameWeek(state) + MAX_UPDATE_LEAD_WEEKS) + '" step="1" value="' + session.lastSuggestedWeek +
    '" oninput="refreshNewLiveReleaseTiming()">' +
    '<small>Minimum: 6 weeks · Balanced suggestion: <strong id="new-live-recommendation">' + recommended +
    ' weeks</strong></small></label>' +
    '<p id="new-live-timing-impact" class="mu" aria-live="polite">' +
      'Projected Polish: ' + suggestion.score + '/100 · Satisfaction ' +
      (suggestion.satisfaction > 0 ? '+' : '') + suggestion.satisfaction.toFixed(2) +
      ' · Sales ' + (suggestion.salesMultiplier >= 1 ? '+' : '') +
      Math.round((suggestion.salesMultiplier - 1) * 100) + '%</p>' +
    '<small id="new-live-balance-detail">Team production: ' + suggestion.productionWeeks +
      ' weeks · Staffing, current work, QA, market pressure and finances considered. ' +
      'For 1.x feature-series updates, aim for 3–8 packaged content items; too few or too many lowers final Polish.</small>' +
    '</fieldset><p id="new-live-update-error" class="bad" role="alert"></p></div>';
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
  const suggested = gameWeek(runtime.S) + recommendedUpdateWeeks(runtime.S, kind);
  const date = $('#new-live-release-week');
  if (date && (Number(date.value) === creationSession.lastSuggestedWeek || !date.value)) date.value = String(suggested);
  creationSession.lastSuggestedWeek = suggested;
  refreshNewLiveReleaseTiming();
  return kind === 'major';
}

function refreshNewLiveReleaseTiming() {
  if (!creationSession || creationSession.state !== runtime.S) return false;
  const field = $('#new-live-release-week'), output = $('#new-live-timing-impact');
  if (!field || !output) return false;
  const week = Number(field.value), min = minimumUpdateWeek(runtime.S);
  const valid = Number.isSafeInteger(week) && week >= min &&
    week <= gameWeek(runtime.S) + MAX_UPDATE_LEAD_WEEKS;
  const kind = $('input[name="new-live-update-kind"]:checked')?.value || 'hotfix';
  const assessment = assessUpdateDeadline(runtime.S, kind);
  const recommended = assessment.weeks;
  const summary = $('#new-live-recommendation');
  if (summary) summary.textContent = recommended + ' weeks';
  const details = $('#new-live-balance-detail');
  if (details) details.textContent = 'Team production: ' + assessment.productionWeeks +
    ' weeks · Staffing, current work, QA, market pressure and finances considered.'+
    (kind==='major' && ($('input[name="new-live-version-bump"]:checked')?.value||'minor')==='minor' ?
      ' Feature-series scope: 3–8 content items; under- or overfilling lowers Polish.' : '');
  const polish = valid ? releasePolish(runtime.S,
    { updateKind: kind, createdWeek: gameWeek(runtime.S), targetWeek: week }) : null;
  output.textContent = polish ? 'Projected Polish: ' + polish.score + '/100' +
    ' · Satisfaction ' + (polish.satisfaction > 0 ? '+' : '') + polish.satisfaction.toFixed(2) +
    ' · Sales ' + (polish.salesMultiplier >= 1 ? '+' : '') +
    Math.round((polish.salesMultiplier - 1) * 100) + '%' :
    'Choose week ' + min + ' or later.';
  return valid;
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
  const dateField = $('#new-live-release-week');
  const targetWeek = typeof dateField?.value === 'string' && dateField.value.trim() ?
    Number(dateField.value) : null;
  if (!Number.isSafeInteger(targetWeek)) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = 'Choose a release date at least six weeks away.';
    return false;
  }
  const result = createUpdatePlan(runtime.S, name, kind, versionBump, targetWeek);
  if (!result.ok) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = result.error;
    return false;
  }
  creationSession = null;
  runtime.S.ui ||= {};
  // New updates are born un-packaged. Stop a running 1x/3x clock immediately
  // so it cannot advance before the player explicitly selects release work.
  if(runtime.speed) setSpeed(0);
  runtime.S.ui.activeReleasePlanId = result.plan.id;
  runtime.S.ui.releasePlanError = '';
  runtime.S.ui.releasePlanMessage = checkpointRequired(result.plan) ?
    'New major series created. Plan and approve all seven mandatory checkpoints before production.' :
    'Update created. The clock is paused until you commission content and add it to Edit package.';
  selectLiveTab('releases');
  R(); hud();
  return true;
}

export { openNewLiveUpdate, submitNewLiveUpdate, refreshNewLiveVersionChoices, refreshNewLiveReleaseTiming,
  newLiveUpdateOptions, newLiveVersionOptions };
