import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { nextVersion } from './releases.js';
import { pendingReleasePlan } from './release-planning.js';
import { REQUIREMENTS } from './release-scope.js';
import { setSpeed } from './simulation.js';
import { hud, R } from './ui.js';
import { openPitchMeeting, changePitchSeries } from './pitch-meeting-ui.js';
import { selectLiveTab } from './navigation.js';
import { pitchAgenda, pitchEstimate } from './pitch-meeting.js';
import { minimumUpdateWeek, gameWeek, MAX_UPDATE_LEAD_WEEKS } from './update-timing.js';

// An update starts as a named, empty release plan. Features, roster and events
// are commissioned separately and assigned to its package before QA.
function newLiveUpdateOptions(state) {
  return [
    { id: 'major', name: 'Content update', description: 'Choose a feature-series or major-version release.',
      version: nextVersion(state, 'event') }
  ];
}

const scopeNames = {
  features:'features', limitedCharacters:'limited 5★ characters', limitedWeapons:'signature weapons',
  cosmetics:'cosmetic', flagshipEvents:'flagship event', smallEvents:'smaller events', promotions:'promotion'
};
function newLiveVersionOptions(state) {
  return [
    { id: 'minor', name: 'Feature-series update', version: nextVersion(state, 'event'),
      description: '1 limited 5★ character with signature weapon, 1 flagship event and a banner.' },
    { id: 'major', name: 'Major version (2.0 / 3.0)', version: nextVersion(state, 'major'),
      description: REQUIREMENTS.map(row=>row.minimum+' '+scopeNames[row.key]).join(', ')+' and a banner.' }
  ];
}

let creationSession = null;
function openNewLiveUpdate() {
  const state = runtime.S;
  if (state?.ph !== 3 || !state.g) return false;
  if (pendingReleasePlan(state)) {
    state.ui ||= {};
    state.ui.releasePlanError = 'Finish or cancel your current update first.';
    selectLiveTab('releases');
    return false;
  }
  const versions = newLiveVersionOptions(state);
  const name = 'Update ' + versions[0].version;
  const session = { state, gameId:state.gameId, suggestedName:name, token: String((creationSession?.sequence || 0) + 1) };
  session.sequence = Number(session.token);
  creationSession = session;
  const earliest = minimumUpdateWeek(state);
  session.variants={};
  session.agenda=pitchAgenda(state,'update','minor',earliest);
  const suggestion = pitchEstimate(state,session.agenda);
  const recommended = suggestion.weeks;
  session.lastSuggestedWeek = suggestion.releaseWeek;
  const body = '<div class="config-form new-live-update-form" data-new-update-token="' +
    session.token + '">' +
    '<label class="config-field" for="new-live-update-name"><span>Update name</span>' +
    '<input id="new-live-update-name" maxlength="80" value="' + esc(name) +
    '"></label>' +
    '<input type="hidden" name="new-live-update-kind" value="major">' +
    '<fieldset class="config-frame new-update-version-frame" id="new-live-version-choice">' +
    '<legend>Version series</legend>' +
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
    '<small>At least 6 weeks · Suggested <strong id="new-live-recommendation">' + recommended +
    ' weeks</strong></small></label>' +
    '<button type="button" class="bt" id="new-live-use-week" onclick="refreshNewLiveReleaseTiming(true)">Use suggested week</button>'+
    '<div class="pitch-estimate" aria-live="polite"><strong id="new-live-scope"></strong>'+
    '<p id="new-live-timing-impact" class="mu"></p>'+
    '<small id="new-live-balance-detail"></small></div>'+
    '</fieldset><p id="new-live-update-error" class="bad" role="alert"></p></div>';
  session.submit=openPitchMeeting({
    title:'Create new update · '+state.g.n,form:body,mode:'update',week:suggestion.releaseWeek,
    initialAgenda:session.agenda,onScope:agenda=>showPitchScope(session,agenda),
    read:()=>readLiveUpdate(session),
    finish:({plan})=>finishLiveUpdate(plan),
    cancel:()=>{if(creationSession===session)creationSession=null;}
  });
  refreshNewLiveReleaseTiming();
  return true;
}

// A custom title follows the game. Each series remembers its own date.
function showPitchScope(session,agenda) {
  const field=$('#new-live-release-week'),name=$('#new-live-update-name');
  const changed=agenda.series!==session.agenda.series;
  if(changed){
    const previous=session.agenda.series;
    session.variants[previous]={date:field?.value,suggested:session.lastSuggestedWeek};
    const saved=session.variants[agenda.series];
    const version=nextVersion(session.state,agenda.series==='major'?'major':'event');
    const nextName='Update '+version;
    if(name && name.value===session.suggestedName)name.value=nextName;
    session.suggestedName=nextName;
    if(field){
      if(saved){field.value=saved.date;session.lastSuggestedWeek=saved.suggested;}
      else field.value=String(session.lastSuggestedWeek);
    }
  }
  session.agenda=agenda;
  refreshNewLiveReleaseTiming(Number(field?.value)===session.lastSuggestedWeek);
}

function refreshNewLiveVersionChoices() {
  if (!creationSession || creationSession.state !== runtime.S) return false;
  const selected = $('input[name="new-live-version-bump"]:checked')?.value || 'minor';
  if(!changePitchSeries(selected)) {
    const previous=$('input[name="new-live-version-bump"][value="'+(creationSession.series||'minor')+'"]');
    if(previous)previous.checked=true;
    return false;
  }
  creationSession.series=selected;
  const versions = $('#new-live-version-choice');
  if (versions) versions.hidden = false;
  const preview = $('#new-live-major-version-preview');
  const version = nextVersion(runtime.S, selected === 'major' ? 'major' : 'event');
  if (preview) preview.textContent = 'v' + version;
  return true;
}

function refreshNewLiveReleaseTiming(useSuggestion=false) {
  const session=creationSession;
  if (!session || session.state !== runtime.S) return false;
  const field = $('#new-live-release-week'), output = $('#new-live-timing-impact');
  if (!field || !output) return false;
  const state=session.state,agenda=session.agenda;
  const min=minimumUpdateWeek(state),max=gameWeek(state)+MAX_UPDATE_LEAD_WEEKS;
  const assessment=pitchEstimate(state,agenda,useSuggestion?null:Number(field.value));
  session.lastSuggestedWeek=assessment.releaseWeek;
  if(useSuggestion)field.value=String(assessment.releaseWeek);
  const week=Number(field.value);
  const valid=Number.isSafeInteger(week) && week>=min && week<=max;
  const summary=$('#new-live-recommendation'),use=$('#new-live-use-week');
  if(summary)summary.textContent=assessment.weeks+' weeks';
  if(use){
    use.textContent='Use week '+assessment.releaseWeek;
    use.hidden=week===assessment.releaseWeek;
  }
  const scope=$('#new-live-scope');
  if(scope)scope.textContent=assessment.count+' items · '+assessment.work+' WP · '+$f(assessment.cost)+' base production';
  const polish=assessment.projected;
  const penalty=polish.overloadPenalty+polish.underfillPenalty;
  const details=$('#new-live-balance-detail');
  if(details)details.textContent='Team estimate · '+assessment.productionWeeks+' weeks. '+
    (assessment.cost>agenda.values.budget?$f(assessment.cost-agenda.values.budget)+' over budget. ':'')+
    (assessment.missingRoles?'Staffing gaps. ':'')+
    (polish.scopeRangeApplies?'Aim for '+polish.scopeMinimum+'–'+polish.scopeMaximum+' items. ':'')+
    (penalty?'Scope penalty −'+penalty+' Polish. ':'')+'Excludes optional manager picks, payroll and promotion.';
  output.textContent=valid?'Projected Polish '+polish.score+'/100 · Satisfaction '+
    (polish.satisfaction>0?'+':'')+polish.satisfaction.toFixed(2)+' · Sales '+
    (polish.salesMultiplier>=1?'+':'')+Math.round((polish.salesMultiplier-1)*100)+'%' :
    'Choose week '+min+'–'+max+'.';
  return valid;
}

function submitNewLiveUpdate(session = creationSession) {
  return session && session===creationSession && session.submit===runtime.MB?.[0] ? session.submit() : false;
}
function readLiveUpdate(session) {
  if (!session || session !== creationSession || session.state !== runtime.S || session.gameId !== runtime.S.gameId ||
      !runtime.MB?.some(callback => typeof callback === 'function')) return false;
  if (pendingReleasePlan(runtime.S)) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = 'Finish or cancel your current update first.';
    return false;
  }
  const name = $('#new-live-update-name')?.value;
  const versionBump = $('input[name="new-live-version-bump"]:checked')?.value || 'minor';
  const dateField = $('#new-live-release-week');
  const targetWeek = typeof dateField?.value === 'string' && dateField.value.trim() ?
    Number(dateField.value) : null;
  if (!Number.isSafeInteger(targetWeek)) {
    const error = $('#new-live-update-error');
    if (error) error.textContent = 'Choose a release date at least six weeks away.';
    return false;
  }
  const error=$('#new-live-update-error');
  if(error)error.textContent='';
  return {name,series:versionBump,targetWeek};
}
function finishLiveUpdate(plan) {
  creationSession = null;
  runtime.S.ui ||= {};
  // New updates are born un-packaged. Stop a running 1x/3x clock immediately
  // so it cannot advance before the player explicitly selects release work.
  if(runtime.speed) setSpeed(0);
  runtime.S.ui.activeReleasePlanId = plan.id;
  runtime.S.ui.releasePlanError = '';
  // The persistent action-required banner already explains the package handoff.
  // Avoid another copy of that instruction inside Release Planner.
  runtime.S.ui.releasePlanMessage = '';
  selectLiveTab('brief');
  R(); hud();
  return true;
}

export { openNewLiveUpdate, submitNewLiveUpdate, refreshNewLiveVersionChoices, refreshNewLiveReleaseTiming,
  newLiveUpdateOptions, newLiveVersionOptions };
