import { C, RO } from './config.js';
import { runtime, wk } from './state.js';
import { $, esc, $f } from './utils.js';
import { BANNER_TYPES, bannerPlanningStatus, bannerState, bannerPool, activeBanners, saveBanner, removeBanner } from './banners.js';
import { rosterImpact } from './roster-production.js';
import { designImpactCard } from './design-ui.js';
import { news } from './simulation.js';
import { releaseReadiness, setReleaseBannerLinked } from './release-planning.js';
import { selectLiveTab } from './navigation.js';
import { modal, mclose, R, hud } from './ui.js';

let editorSession = null;
let editorSequence = 0;
const typeFor = kind => BANNER_TYPES.find(type => type.id === kind);
const statusLabel = { scheduled: 'Scheduled', active: 'Live', ended: 'Ended', invalid: 'Unavailable' };
const signed = value => (value > 0 ? '+' : '') + value;

function bannerType(state, banner) {
  return typeFor(banner.kind) || typeFor(state.items.find(item => item.id === banner.item)?.t?.[1] === 'w' ? 'weapon' : 'limited');
}

function eligibleItems(state, kind) {
  const type = typeFor(kind);
  return type ? state.items.filter(item => item.done && item.r >= 4 && Object.hasOwn(RO, item.t) &&
    (type.itemKind === 'any' || item.t[1] === (type.itemKind === 'weapon' ? 'w' : 'c'))) : [];
}

function canEdit(state, banner, planning = bannerPlanningStatus(state)) {
  const status = bannerState(state, banner);
  return planning.editable && (status === 'scheduled' || status === 'active' && bannerType(state, banner).persistent);
}

function scheduleText(banner, type) {
  return type.persistent ? 'From week ' + banner.s + ' · permanent' :
    'Weeks ' + banner.s + '–' + (banner.s + banner.w - 1) + ' · ' + banner.w + ' week' + (banner.w === 1 ? '' : 's');
}

function bannerCard(banner, planning) {
  const state = runtime.S, type = bannerType(state, banner), status = bannerState(state, banner);
  const pool = bannerPool(state, banner), editable = canEdit(state, banner, planning);
  const removable = planning.editable && status === 'scheduled';
  const locked = !planning.editable ? 'Open a development planning window to make changes.' :
    status === 'active' && !type.persistent ? 'This banner is live. Its lineup and schedule are locked.' :
      status === 'ended' ? 'This banner has ended. Its history is locked.' : '';
  const quality = pool.length === 1 ? rosterImpact(pool[0]) : null;
  const revenue = Number.isFinite(banner.dailyRevenue) ? banner.dailyRevenue : 0;
  return '<article class="c banner-card banner-kind-' + type.id + '"><div class="workspace-header"><div><span class="banner-type-label">' +
    esc(type.name) + '</span><h3>' + esc(banner.name || type.name) + '</h3></div><span class="banner-status banner-status-' + status + '">' +
    statusLabel[status] + '</span></div><p class="banner-schedule">' + scheduleText(banner, type) + '</p>' +
    '<div class="banner-card-metrics"><span>Pool <b>' + pool.length + ' member' + (pool.length === 1 ? '' : 's') + '</b></span><span>5★ rate <b>' +
    esc(banner.rate ?? state.gacha?.rate ?? .8) + '%</b></span><span>Banner revenue today <b>' + $f(revenue) + '</b></span></div>' +
    '<div class="banner-pool-chips">' + (pool.length ? pool.map(item => '<span>' + esc(item.e || (item.t[1] === 'w' ? '⚔️' : '✦')) + ' ' +
      esc(item.n) + ' <small>' + item.r + '★ · ' + (item.t[1] === 'w' ? 'weapon' : 'character') + (item.releasePending ? ' · awaiting publication' : '') + '</small></span>').join('') :
      '<p class="mu">No completed roster members are available in this pool.</p>') + '</div>' +
    (banner.releasePlanId ? '<p class="mu">Linked to release plan #' + banner.releasePlanId + '. Starts after that release is published.</p>' : '') +
    (quality ? '<p class="mu">Featured quality: ' + signed(quality.sales) + '% paid sales · ' + signed(quality.satisfaction) +
      ' reception pts after seven live banner days.</p>' : '') +
    '<div class="workspace-actions"><button class="bt" onclick="openBannerEditor(' + banner.id + ')"' + (editable ? '' : ' disabled') +
    '>Edit banner</button>' + (removable ? '<button class="bt" onclick="deleteBanner(' + banner.id + ')">Remove · refund ' + $f(C.bannerCost) + '</button>' : '') +
    (pool.length === 1 ? '<button class="bt" onclick="rosterDetails(' + pool[0].id + ')">Quality report</button>' : '') + '</div>' +
    (locked ? '<p class="mu banner-lock-note">' + locked + '</p>' : status === 'active' ? '<p class="mu banner-lock-note">The permanent pool and name can be edited during this planning window.</p>' : '') + '</article>';
}

// A release that opted into banners remains blocked until at least one valid
// planned banner is linked. This checklist lives on the Banners page so players
// do not need to return to the release-package editor to select the lineup.
function releaseBannerChecklist(state) {
  if (state.ph !== 3) return '';
  const required = (state.releasePlans || []).filter(plan =>
    ['draft', 'qa', 'ready'].includes(plan.status) && plan.bannerChoice === true &&
    releaseReadiness(state, plan).qaPassed);
  if (!required.length) return '';
  const selected = required.find(plan => plan.id === state.ui?.releaseBannerPlanId) || required[0];
  const linked = new Set(selected.bannerIds || []), readiness = releaseReadiness(state, selected);
  const options = (state.bans || []).filter(banner => linked.has(banner.id) ||
    bannerState(state, banner) === 'scheduled' &&
    !(state.releasePlans || []).some(other => other.id !== selected.id &&
      ['draft', 'qa', 'ready'].includes(other.status) && (other.bannerIds || []).includes(banner.id)));
  return '<section class="c release-banner-checklist" aria-label="Release banner setup">' +
    '<div class="workspace-header"><div><h3>Release #' + selected.id + ' · Banner setup ' +
    (readiness.bannersReady ? '<span class="ok">✓ Complete</span>' : '<span class="bad">! Required</span>') +
    '</h3><p class="mu">You chose Yes for banners in ' + esc(selected.name) + '. Plan a banner below and link ' +
    'at least one valid lineup before publication. QA remains passed when the banner lineup changes.</p></div>' +
    '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">Back to Release planner</button></div>' +
    '<div class="release-banner-candidates">' +
    (options.length ? options.map(banner => {
      const attached = linked.has(banner.id);
      return '<div class="release-banner-choice-row"><span><b>' + esc(banner.name || 'Banner #' + banner.id) +
        '</b><small> · week ' + banner.s + ' · ' + esc(banner.kind) + '</small></span>' +
        '<button type="button" class="bt ' + (attached ? 'on' : '') +
        '" onclick="linkReleaseBanner(' + selected.id + ',' + banner.id + ',' + !attached + ')">' +
        (attached ? 'Remove from release' : 'Link to release') + '</button></div>';
    }).join('') : '<p class="mu">No unstarted banners are available yet. Create one with the banner types below.</p>') +
    '</div><p class="' + (readiness.bannersReady ? 'ok' : 'bad') + '">' +
    (readiness.bannersReady ? 'Banner requirement completed. You can return to the planner and publish when the release week arrives.' :
      'Banner requirement pending. Publication remains locked until you link a valid banner.') +
    '</p></section>';
}

function linkReleaseBanner(planId, bannerId, linked = true) {
  const result = setReleaseBannerLinked(runtime.S, planId, bannerId, linked);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error || 'Cannot change this release banner.';
  if (result.ok) runtime.S.ui.releaseBannerPlanId = planId;
  R(); hud();
  return result.ok;
}

function bannerScreen() {
  const state = runtime.S;
  if (!state.g || state.ph < 2) return '<section class="c empty-state"><h3>Banner planning opens in post-production</h3><p>Finish production, then choose a launch date in Overview to prepare your launch lineup.</p><button class="bt" onclick="selectDevelopmentTab(\'overview\')">Open Overview</button></section>';
  const planning = bannerPlanningStatus(state), live = activeBanners(state);
  const banners = [...state.bans].sort((a, b) => a.s - b.s || a.id - b.id);
  const notice = state.ph === 2 ? '<p>Plan your launch lineup before release. Banners are optional: your game can launch with an empty lineup.</p>' :
    '<p>Plan banner changes while an update, roster project or aspect improvement is in development. Existing banners continue running when the planning window closes.</p>';
  const gate = planning.editable ? '<div class="banner-planning-status ok"><b>Planning window open</b><span>' +
    (state.ph === 2 ? 'Prepare banners for launch week ' + state.lw + ' or later.' : 'An unfinished live development project allows banner planning.') + '</span></div>' :
    '<div class="workspace-notice"><b>Banner planning is locked</b><p>' + esc(planning.reason) + '</p><button class="bt" onclick="selectDevelopmentTab(\'' +
    (state.ph === 2 ? 'overview' : 'updates') + '\')">' + (state.ph === 2 ? 'Set launch date in Overview' : 'Open Updates') + '</button></div>';
  return releaseBannerChecklist(state) + '<section class="c"><div class="workspace-header"><div><h2>Banner lineup</h2><p class="mu">Permanent pools and timed character, weapon and beginner banners.</p></div></div>' + notice + gate +
    '<div class="workspace-stats"><div><span class="mu">Active banners</span><b>' + live.length + '</b></div><div><span class="mu">Planned banners</span><b>' +
    banners.filter(banner => bannerState(state, banner) === 'scheduled').length + '</b></div><div><span class="mu">Banner revenue today</span><b id="banner-revenue-today">' +
    $f(state.bannerRevenue || 0) + '</b></div><div><span class="mu">5★ rate</span><b>' + (state.gacha?.rate ?? .8) + '%</b></div></div>' +
    '<p class="mu">Different banner types may run together. Banners of the same type cannot overlap. Every new banner costs ' + $f(C.bannerCost) +
    '; editing an eligible banner is free. Rates use the approved gacha system.</p>' +
    (state.ui?.bannerError ? '<p class="bad" role="alert">' + esc(state.ui.bannerError) + '</p>' : '') + '</section>' +
    '<div class="banner-type-grid">' + BANNER_TYPES.map(type => '<section class="c banner-type-card banner-kind-' + type.id + '"><h3>' + esc(type.name) +
      '</h3><p class="mu">' + esc(type.description) + '</p><p>' + (type.persistent ? 'Permanent · multiple pool members' :
        type.minWeeks + '–' + type.maxWeeks + ' weeks · ' + (type.multiMember ? 'multiple pool members' : 'one featured ' + type.itemKind)) +
      '</p><button class="bt on" onclick="openBannerEditor(null,\'' + type.id + '\')"' + (planning.editable ? '' : ' disabled') + '>Plan ' + esc(type.name.toLowerCase()) + '</button></section>').join('') + '</div>' +
    '<section class="banner-calendar"><div class="workspace-header"><h3>Banner calendar</h3></div>' + (banners.length ? '<div class="banner-calendar-grid">' +
      banners.map(banner => bannerCard(banner, planning)).join('') + '</div>' : '<div class="c empty-state"><p>Your lineup is empty. Choose a banner type above to plan its pool and schedule.</p></div>') + '</section>' +
    designImpactCard();
}

function editorError(message) {
  const error = $('#banner-editor-error');
  if (error) error.textContent = message;
  return false;
}

function activeEditor(token, submitting = false) {
  const session = editorSession, state = runtime.S, form = $('#banner-editor');
  if (!session || session.state !== state || runtime.MB[0] !== session.submit ||
      (!runtime.modalOpen && !(submitting && session.submitting)) ||
      (token !== undefined && String(token) !== session.token) || form?.dataset?.bannerSession !== session.token ||
      (session.banner && !state.bans.includes(session.banner))) return null;
  return session;
}

function editorInput(session, id) {
  const form = $('#banner-editor');
  return typeof form?.querySelector === 'function' ? form.querySelector('#' + id) : $('#' + id);
}

function readDraft(session) {
  const kind = editorInput(session, 'banner-kind')?.value, name = editorInput(session, 'banner-name')?.value;
  const start = editorInput(session, 'bs'), weeks = editorInput(session, 'bw');
  if (typeof kind !== 'string' || typeof name !== 'string' || !start || !weeks) return null;
  const rendered = typeFor(session.renderedKind);
  const pool = rendered.multiMember ? session.poolItems.filter(item => editorInput(session, 'banner-pool-' + item.id)?.checked).map(item => item.id) :
    [Number(editorInput(session, 'bi')?.value)].filter(id => Number.isSafeInteger(id) && id > 0);
  return { kind, name, pool, s: Number(start.value), w: Number(weeks.value) };
}

function poolMarkup(session, type, draft) {
  session.poolItems = eligibleItems(session.state, type.id);
  if (!session.poolItems.length) return '<p class="mu">No eligible completed ' + (type.itemKind === 'any' ? 'characters or weapons' : type.itemKind + 's') +
    ' are ready. Complete roster production before scheduling this banner.</p>' + (type.multiMember ? '' : '<select id="bi" aria-label="Featured roster member" disabled><option value="">No eligible member</option></select>');
  const onchange = 'refreshBannerEditor(\'' + session.token + '\')';
  if (!type.multiMember) return '<label class="config-field" for="bi"><span>Featured ' + type.itemKind + '</span><select id="bi" onchange="' + onchange + '">' +
    '<option value="">Choose a finished ' + type.itemKind + '</option>' + session.poolItems.map(item => '<option value="' + item.id + '"' +
      (draft.pool.includes(item.id) ? ' selected' : '') + '>' + esc(item.n) + ' · ' + item.r + '★' + (item.releasePending ? ' · awaiting publication' : '') + '</option>').join('') + '</select></label>';
  return '<div class="banner-pool-options">' + session.poolItems.map(item => '<label class="banner-pool-option" for="banner-pool-' + item.id + '"><input type="checkbox" id="banner-pool-' +
    item.id + '"' + (draft.pool.includes(item.id) ? ' checked' : '') + ' onchange="' + onchange + '"><span><b>' + esc(item.e || '✦') + ' ' + esc(item.n) +
    '</b><small>' + esc(RO[item.t][0]) + ' · ' + esc(item.role || item.type || '') + (item.releasePending ? ' · awaiting publication' : '') + '</small></span></label>').join('') + '</div>';
}

function refreshBannerEditor(token) {
  const session = activeEditor(token);
  if (!session) return false;
  const draft = readDraft(session), type = typeFor(draft?.kind);
  if (!draft || !type) return editorError('Choose a valid banner type.');
  if (session.lockedSchedule && type.id !== session.originalKind) return editorError('An active permanent banner keeps its type and schedule.');
  if (type.id !== session.renderedKind) {
    const eligible = eligibleItems(session.state, type.id).map(item => item.id);
    draft.pool = draft.pool.filter(id => eligible.includes(id));
    if (!type.multiMember) draft.pool = draft.pool.slice(0, 1);
    editorInput(session, 'banner-editor-pool').innerHTML = poolMarkup(session, type, draft);
    session.renderedKind = type.id;
  }
  const duration = editorInput(session, 'banner-duration-field');
  if (duration) duration.hidden = type.persistent;
  editorInput(session, 'bw').disabled = type.persistent || session.lockedSchedule;
  draft.w = type.persistent ? null : draft.w;
  session.draft = draft;
  const cost = session.banner ? 0 : C.bannerCost, affordable = cost === 0 || runtime.S.cash >= cost;
  const quote = editorInput(session, 'banner-editor-quote');
  if (quote) quote.innerHTML = '<h3>Banner summary</h3><div class="design-quote-metrics"><div><span>Pay on save</span><strong>' + $f(cost) +
    '</strong></div><div><span>Pool members</span><strong>' + draft.pool.length + '</strong></div><div><span>5★ rate</span><strong>' +
    (session.banner?.rate ?? runtime.S.gacha?.rate ?? .8) + '%</strong></div></div><p>' +
    (type.persistent ? 'Permanent banner from week ' + draft.s + '.' : 'Timed banner from week ' + draft.s + ' for ' + draft.w + ' week' + (draft.w === 1 ? '' : 's') + '.') +
    '</p><p class="' + (affordable ? 'ok' : 'bad') + '">' + (affordable ? 'Cash after save: ' + $f(runtime.S.cash - cost) : 'Need ' + $f(cost - runtime.S.cash) + ' more to save this banner.') +
    '</p><p class="mu">Uses the rate approved in your gacha system. Completed development choices and released pool quality affect paid banner sales.</p>';
  const caption = editorInput(session, 'banner-pool-caption');
  if (caption) caption.textContent = type.multiMember ? 'Select one or more completed characters or weapons for this pool.' : 'Select exactly one completed ' + type.itemKind + ' to feature.';
  editorError('');
  return true;
}

function openBannerEditor(id = null, kind = 'standard') {
  const state = runtime.S, planning = bannerPlanningStatus(state);
  const banner = id === null || id === undefined ? null : Number.isSafeInteger(id) ? state.bans.find(entry => entry.id === id) : null;
  const fail = message => { state.ui ||= {}; state.ui.bannerError = message; if (!runtime.modalOpen) { R(); hud(); } return false; };
  if (!planning.editable) return fail(planning.reason);
  if (id != null && !banner) return fail('This banner is no longer available.');
  if (banner && !canEdit(state, banner, planning)) return fail('Active timed banners and ended banners are locked.');
  const type = banner ? bannerType(state, banner) : typeFor(kind);
  if (!type) return fail('Choose a valid banner type.');
  const session = { state, banner, token: String(++editorSequence), originalKind: type.id, renderedKind: type.id,
    lockedSchedule: !!banner && bannerState(state, banner) === 'active', poolItems: [], submitting: false, submit: null };
  const draft = { kind: type.id, name: banner?.name || type.name + ' lineup', pool: banner ? bannerPool(state, banner).map(item => item.id) : [],
    s: banner?.s ?? planning.minWeek, w: type.persistent ? null : banner?.w ?? type.defaultWeeks };
  session.draft = draft;
  session.submit = () => {
    if (editorSession !== session) return;
    session.submitting = true;
    try { return saveBannerEditor(); } finally { session.submitting = false; }
  };
  editorSession = session;
  const refresh = 'refreshBannerEditor(\'' + session.token + '\')';
  const body = '<div id="banner-editor" class="config-form" data-banner-session="' + session.token + '"><p class="design-brief">' +
    (session.lockedSchedule ? 'Edit the name and pool of this active permanent banner. Its start week and approved rate remain fixed.' :
      'Choose the banner type, select its finished roster members and set a schedule. Different types may run together; the same type cannot overlap.') + '</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Banner identity</legend><div class="config-fields">' +
    '<label class="config-field" for="banner-kind"><span>Banner type</span><select id="banner-kind" onchange="' + refresh + '"' + (session.lockedSchedule ? ' disabled' : '') + '>' +
    BANNER_TYPES.map(option => '<option value="' + option.id + '"' + (option.id === type.id ? ' selected' : '') + '>' + esc(option.name) + '</option>').join('') +
    '</select></label><label class="config-field" for="banner-name"><span>Banner name</span><input id="banner-name" maxlength="60" value="' + esc(draft.name) +
    '" oninput="' + refresh + '"><small>Up to 60 characters.</small></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Roster pool</legend><p id="banner-pool-caption" class="config-caption"></p>' +
    '<div id="banner-editor-pool">' + poolMarkup(session, type, draft) + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Schedule</legend><div class="config-fields"><label class="config-field" for="bs"><span>Start week</span>' +
    '<input id="bs" type="number" min="' + planning.minWeek + '" step="1" value="' + draft.s + '" oninput="' + refresh + '"' + (session.lockedSchedule ? ' disabled' : '') +
    '><small>' + (state.ph === 2 ? 'Launch week ' + state.lw + ' or later.' : 'Current week ' + wk() + ' or later.') + '</small></label>' +
    '<label id="banner-duration-field" class="config-field" for="bw"' + (type.persistent ? ' hidden' : '') + '><span>Duration in weeks</span><input id="bw" type="number" min="1" max="12" step="1" value="' +
    (draft.w ?? 3) + '" oninput="' + refresh + '"' + (type.persistent ? ' disabled' : '') + '><small>Timed banners run for 1–12 weeks.</small></label></div></fieldset>' +
    '<div id="banner-editor-quote" class="design-quote config-summary" aria-live="polite"></div><p id="banner-editor-error" class="bad" role="alert"></p></div>';
  modal(banner ? 'Edit banner' : 'Plan a banner', body, [[banner ? 'Save changes' : 'Add banner', session.submit], ['Cancel', () => {
    if (editorSession === session) editorSession = null;
  }]], 'design-dialog config-dialog');
  refreshBannerEditor(session.token);
  return true;
}

function saveBannerEditor() {
  const session = activeEditor(undefined, true);
  if (!session) return false;
  const draft = readDraft(session), type = typeFor(draft?.kind);
  if (!draft || !type || draft.kind !== session.renderedKind) return editorError('Choose a valid banner type and pool before saving.');
  draft.w = type.persistent ? null : draft.w;
  const result = saveBanner(runtime.S, draft, session.banner?.id);
  if (!result.ok) return editorError(result.error || 'This banner could not be saved.');
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = '';
  news('🗓 Banner ' + (session.banner ? 'updated: ' : 'scheduled: ') + esc(result.banner.name) + '.');
  // A new banner created from the Release Planner's Yes flow is linked right
  // away when eligible. A failed link leaves the paid banner intact and shows
  // a clear action in the banner checklist for fixing the configuration.
  const pendingPlanId = runtime.S.ui?.releaseBannerPlanId;
  if (!session.banner && pendingPlanId) {
    const linked = setReleaseBannerLinked(runtime.S, pendingPlanId, result.banner.id, true);
    if (!linked.ok) runtime.S.ui.bannerError = linked.error;
  }
  editorSession = null;
  mclose();
  R(); hud();
  return true;
}

function deleteBanner(id) {
  const result = removeBanner(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error || 'This banner could not be removed.';
  if (result.ok) news('🗑 Banner removed: ' + esc(result.banner.name) + '. ' + $f(result.refund) + ' refunded.');
  R(); hud();
  return result.ok;
}

export { bannerScreen, releaseBannerChecklist, linkReleaseBanner,
  openBannerEditor, refreshBannerEditor, saveBannerEditor, deleteBanner };
