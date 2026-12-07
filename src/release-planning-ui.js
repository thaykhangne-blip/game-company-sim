import { runtime, wk } from './state.js';
import { $, esc, $f } from './utils.js';
import { RELEASE_REWARDS, currentGameVersion } from './releases.js';
import { livestreamQuote } from './release-livestream.js';
import { releasePackageEditor } from './release-package-ui.js';
import { researchProductionQuote } from './research-progression.js';
import { bannerState } from './banners.js';
import { selectLiveTab } from './navigation.js';
import {
  availableReleaseContent, previewReleaseVersion, releaseReadiness,
  saveReleasePlan as savePlan, setReleaseBannerChoice as chooseBanners, setReleaseLivestream as setStream,
  cancelReleasePlan as cancelPlan,
  startReleaseQA as beginQA, publishReleasePlan as publishPlan
} from './release-planning.js';
import { bars, modal, mclose, R, hud } from './ui.js';
import { stageQualityFeedback } from './quality-ui.js';

const CONTENT_TYPES = { patch: 'Quality patch', event: 'Event', chapter: 'Story chapter', feature: 'Feature',
  character: 'Character', weapon: 'Weapon', improvement: 'Aspect improvement' };
const activePlan = plan => plan && !['published', 'cancelled'].includes(plan.status);
const plansOf = state => Array.isArray(state.releasePlans) ? state.releasePlans : [];
const amount = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const work = value => Number(amount(value).toFixed(1));
const sameSelection = (left = [], right = []) => left.length === right.length && left.every(value => right.includes(value));
let releaseModalSession = null;
let releaseModalSequence = 0;

function contentRoute(content) {
  return content.itemId ? 'roster' : content.aspect ? 'improvements' :
    content.type === 'event' ? 'events' : 'features';
}

function contentSummary(content, key = '') {
  const complete = content.ready === true;
  return '<div class="release-plan-item"><div class="release-plan-item-heading"><b>' + esc(content.name || content.key) + '</b><span class="' +
    (complete ? 'ok' : 'mu') + '">' + (complete ? 'Production complete' : work(content.prog) + ' / ' + work(content.need) + ' work points') + '</span></div>' +
    bars(complete ? 1 : content.prog, complete ? 1 : content.need, key) + '<small>' + esc(CONTENT_TYPES[content.type] || 'Content') +
    (complete ? ' · held for publication' : ' · ' + work(content.remaining) + ' work points remain') + '</small>' +
    (!complete ? '<button class="bt" onclick="selectLiveTab(\'' + contentRoute(content) + '\')">Open production</button>' : '') + '</div>';
}

function planCard(plan) {
  const state = runtime.S, readiness = releaseReadiness(state, plan), qa = readiness.qa || { status: 'idle', need: 0, prog: 0 };
  const content = readiness.content || [], missing = readiness.missing || [];
  const canQA = readiness.contentReady && !readiness.qaPassed && qa.status !== 'running';
  const scheduled = Number.isSafeInteger(plan.targetWeek) && plan.targetWeek > 0;
  const stream = livestreamQuote(state, plan.livestream === true);
  const canPublish = readiness.ready && readiness.due && scheduled && (!stream.enabled || state.cash >= stream.cost);
  const plannedVersion = plan.status === 'published' ? plan.version : previewReleaseVersion(state, plan.contentKeys, plan.updateKind);
  const label = qa.status === 'running' ? 'Release QA' : readiness.qaPassed ? !scheduled ? 'QA passed' : !readiness.due ? 'Scheduled' : 'Ready to publish' :
    readiness.contentReady ? 'Ready for QA' : 'In development';
  const statusClass = readiness.qaPassed ? scheduled && !readiness.due ? 'is-scheduled' : 'is-ready' : '';
  const banners = (Array.isArray(state.bans) ? state.bans : []).filter(banner => plan.bannerIds?.includes(banner.id));
  return '<article class="c release-plan-card"><div class="workspace-header"><div><h3>' + esc(plan.name) + '</h3><p class="mu">Release plan #' + plan.id +
    ' · v' + esc(plannedVersion) + (plan.updateKind ? ' · ' + (plan.updateKind === 'hotfix' ? 'Small hotfix' : 'Major update') : '') + '</p></div><span class="release-plan-status ' + statusClass + '">' + label + '</span></div>' +
    '<div class="release-plan-meta"><span>' + content.filter(item => item.ready).length + ' / ' + plan.contentKeys.length + ' content items ready</span><span>' +
    work(readiness.remaining) + ' production work points remain</span><span>' + (scheduled ? 'Release week ' + plan.targetWeek : 'Release week not set') + '</span></div>' +
    bars(readiness.prog, readiness.need, 'release-plan:' + plan.id + ':content') +
    (plan.notes ? '<p class="release-plan-notes">' + esc(plan.notes) + '</p>' : '<p class="mu">No release notes yet. Add notes before publication.</p>') +
    '<div class="release-plan-content-list">' + content.map(item => contentSummary(item, 'release-plan:' + plan.id + ':' + item.key)).join('') + '</div>' +
    (missing.length ? '<p class="bad">Some selected content is unavailable: ' + missing.map(entry => esc(typeof entry === 'string' ? entry : entry.name || entry.key)).join(', ') +
      '. Edit this plan to choose replacement content.</p>' : '') +
    (banners.length ? '<p class="mu"><b>Linked banners:</b> ' + banners.map(banner => esc(banner.name || 'Banner #' + banner.id)).join(' · ') +
      '. The earliest starts when this release is published; later banners keep their relative timing.</p>' : '') +
    '<section class="release-plan-qa"><div class="release-plan-item-heading"><b>Release QA</b><span class="' + (readiness.qaPassed ? 'ok' : 'mu') + '">' +
    (readiness.qaPassed ? 'Passed' : qa.status === 'running' ? 'In progress' : 'Not started') + '</span></div>' +
    (qa.status === 'running' || readiness.qaPassed ? bars(readiness.qaPassed ? 1 : qa.prog, readiness.qaPassed ? 1 : qa.need, 'release-plan:' + plan.id + ':qa') : '') +
    '<p class="mu">' + (readiness.qaPassed ? 'QA is complete. You can now set release banners, week and livestream. Changing the selected content will require QA again; banner adjustments do not reset QA.' :
      qa.status === 'running' ? work(qa.prog) + ' / ' + work(qa.need) + ' engineer work points. Engineers share capacity with other active work.' :
        'Finish all selected content, then run release QA. Required workload: ' + work(qa.need) + ' engineer work points.') + '</p>' +
    (qa.workMultiplier < 1 ? '<p class="ok">Release QA automation: 10% less base QA work. This workload is saved when QA starts.</p>' : '') +
    stageQualityFeedback(state.jobs['releaseqa:' + plan.id] || (plan.qa?.quality ? { qualityManaged: true, qualityTest: plan.qa.quality } : null), -1) +
    (!readiness.qaPassed && qa.status !== 'running' ? '<button class="bt" onclick="startReleasePlanQA(' + plan.id + ')"' + (canQA ? '' : ' disabled') + '>Start release QA</button>' : '') +
    (qa.status === 'running' && !state.st?.eng ? '<p class="bad">Hire engineers in Overview to progress release QA.</p>' : '') + '</section>' +
    (readiness.qaPassed ?
      '<section class="release-plan-setup" aria-label="Post-QA release setup">' +
      '<h4>Release setup <span class="ok">· QA passed</span></h4>' +
      '<fieldset class="config-frame release-banner-choice"><legend>Include banners with this release?</legend>' +
      '<label class="release-choice-option" for="release-banners-yes-' + plan.id + '">' +
      '<input id="release-banners-yes-' + plan.id + '" type="radio" name="release-banners-' + plan.id +
      '" ' + (readiness.bannerChoice === true ? 'checked ' : '') +
      'onchange="chooseReleaseBanners(' + plan.id + ',true)"><span>Yes — set up and link banners</span></label>' +
      '<label class="release-choice-option" for="release-banners-no-' + plan.id + '">' +
      '<input id="release-banners-no-' + plan.id + '" type="radio" name="release-banners-' + plan.id +
      '" ' + (readiness.bannerChoice === false ? 'checked ' : '') +
      'onchange="chooseReleaseBanners(' + plan.id + ',false)"><span>No — release without banners</span></label>' +
      (readiness.bannerChoice === null ? '<p class="bad">Required choice: select Yes or No before publishing.</p>' : '') +
      (readiness.bannerChoice === true ?
        '<div class="release-banner-task"><p class="' + (readiness.bannersReady ? 'ok' : 'bad') + '"><b>' +
        (readiness.bannersReady ? '✓ Banner setup complete' : '! Banner setup pending') +
        '</b> · ' + banners.length + ' linked banner' + (banners.length === 1 ? '' : 's') +
        '. At least one valid banner must be linked before publishing.</p>' +
        '<button type="button" class="bt ' + (readiness.bannersReady ? '' : 'on') +
        '" onclick="selectLiveTab(\'events\')">Open Events & Banners to ' +
        (readiness.bannersReady ? 'edit lineup' : 'complete setup') + '</button></div>' : '') +
      '</fieldset>' +
      '<div class="release-plan-actions"><button class="bt" onclick="openReleaseSchedule(' + plan.id +
      ')">' + (scheduled ? 'Change release week' : 'Choose release week') + '</button>' +
      '<label class="release-stream-toggle" for="release-stream-' + plan.id + '">' +
      '<input type="checkbox" id="release-stream-' + plan.id + '"' + (stream.enabled ? ' checked' : '') +
      ' onchange="toggleReleaseLivestream(' + plan.id + ',this.checked)">' +
      '<span><b>Host a developer livestream</b><small>' +
      (stream.enabled ? $f(stream.cost) + ' at publication · +' + stream.hype + ' hype' :
        'Optional showcase after QA. No cost unless enabled.') +
      '</small></span></label></div>' +
      (stream.enabled && state.cash < stream.cost ?
        '<p class="bad">Insufficient funds for the livestream. Add funds or switch it off.</p>' : '') +
      '</section>' :
      '<section class="release-plan-setup is-locked"><h4>Release setup <span class="mu">· Locked</span></h4>' +
      '<p class="mu">Pass release QA before choosing banners, a release week or livestream.</p>' +
      '<button class="bt" type="button" disabled>Choose release week</button></section>') +
    '<div class="release-plan-actions"><button class="bt" onclick="openReleasePlanEditor(' + plan.id + ')">Edit package</button>' +
    '<button class="bt on" onclick="publishReleasePlanNow(' + plan.id + ')"' +
    (canPublish ? '' : ' disabled') + '>Publish release</button>' +
    '<button class="bt" onclick="cancelReleasePlanDraft(' + plan.id + ')">Cancel plan · keep work</button></div>' +
    '<p class="mu release-plan-message">' + (canPublish ? 'Ready to publish now. Publication applies this content’s effects and research rewards once.' :
      esc(readiness.reason || 'Finish content, pass release QA and choose a release week before publishing.')) +
    ' Publication is manual. Canceling keeps production progress and completed content; linked banners stay on hold until assigned to another release.</p></article>';
}

function releasePlannerScreen() {
  const state = runtime.S;
  if (!state.g || state.ph !== 3) return '<section class="c release-planner empty-state"><h3>Release planning opens after launch</h3><p>Bundle new content, complete release QA and choose when to publish your next update.</p></section>';
  const available = availableReleaseContent(state), free = available.filter(content => content.reservedBy == null);
  const plans = plansOf(state), active = plans.filter(activePlan), published = plans.filter(plan => plan.status === 'published').slice().reverse();
  return '<section class="release-planner"><div class="c"><div class="workspace-header"><div><h2>Release planner</h2><p class="mu">Current version ' +
    esc(currentGameVersion(state)) + ' · commission work, complete QA, and publish your next version.</p></div><button class="bt on" onclick="openNewLiveUpdate()">+ Create new update</button></div><div class="workspace-stats"><div><span class="mu">Active plans</span><b>' + active.length +
    '</b></div><div><span class="mu">Available content</span><b>' + free.length + '</b></div><div><span class="mu">Ready and unassigned</span><b>' +
    free.filter(content => content.ready).length + '</b></div></div><p class="mu">First create a named Hotfix or Major update. Commission work in the dedicated Live tabs and package the finished content. '
    + 'Pass the release QA gate, choose a week, then publish explicitly when that week arrives. Linked banners move with the release.</p>' +
    (!free.length ? '<p class="mu">' + (available.length ? 'All available content is already reserved. Edit an active plan, or start another project below.' :
      'Develop work under Features, Roster, Improvements or Events to make content available for a release.') + '</p>' : '') +
    (state.ui?.releasePlanError ? '<p class="bad release-plan-message" role="alert">' + esc(state.ui.releasePlanError) + '</p>' : '') +
    (state.ui?.releasePlanMessage ? '<p class="ok release-plan-message" role="status">' + esc(state.ui.releasePlanMessage) + '</p>' : '') + '</div>' +
    (active.length ? '<div class="release-plan-grid">' + active.map(planCard).join('') + '</div>' : '<div class="c empty-state"><h3>No active update</h3><p>Choose Create new update in Overview to name and classify your next version, then plan it here.</p><button class="bt on" onclick="openNewLiveUpdate()">Create new update</button></div>') +
    (published.length ? '<details class="c" style="margin-top:12px"><summary>Published plans (' + published.length + ')</summary><div class="release-plan-content-list">' +
      published.map(plan => '<article class="release-plan-item"><div class="release-plan-item-heading"><b>' + esc(plan.name) + '</b><span class="release-plan-status is-published">Published</span></div>' +
        '<small>' + plan.contentKeys.length + ' content item' + (plan.contentKeys.length === 1 ? '' : 's') + ' · publication and rewards are locked.</small>' +
        (plan.notes ? '<p class="release-plan-notes">' + esc(plan.notes) + '</p>' : '') + '</article>').join('') + '</div><button class="bt" onclick="openStoreVersionHistory()">Open App Store version history</button></details>' : '') + '</section>';
}

function planFeedback(result, successMessage) {
  runtime.S.ui ||= {};
  runtime.S.ui.releasePlanError = result?.ok ? '' : result?.error || 'This release action could not be completed.';
  runtime.S.ui.releasePlanMessage = result?.ok ? successMessage : '';
  R(); hud();
  return result?.ok === true;
}

function modalError(message) {
  const error = $('#release-plan-error');
  if (error) error.textContent = message;
  return false;
}

function currentSession(mode, token, submitting = false) {
  const session = releaseModalSession;
  if (!session || session.mode !== mode || session.state !== runtime.S || runtime.MB[0] !== session.submit ||
      (!runtime.modalOpen && !(submitting && session.submitting)) || (token !== undefined && String(token) !== session.token) ||
      (session.plan && (!plansOf(runtime.S).includes(session.plan) || !activePlan(session.plan)))) return null;
  const form = $('#' + (mode === 'plan' ? 'release-plan-editor' : 'release-schedule-editor'));
  return form?.dataset?.releaseSession === session.token ? session : null;
}

function makeSession(mode, plan) {
  const session = { mode, state: runtime.S, plan, token: String(++releaseModalSequence), submitting: false, submit: null };
  session.submit = () => {
    if (releaseModalSession !== session) return;
    session.submitting = true;
    try { return mode === 'plan' ? saveReleasePlanEditor() : saveReleaseSchedule(); }
    finally { session.submitting = false; }
  };
  releaseModalSession = session;
  return session;
}

function editablePlan(id) {
  if (runtime.S.ph !== 3 || !runtime.S.g) return { ok: false, error: 'Release planning opens after launch.' };
  const plan = id == null ? null : Number.isSafeInteger(id) ? plansOf(runtime.S).find(entry => entry.id === id) : null;
  if (id != null && !plan) return { ok: false, error: 'This release plan is no longer available.' };
  if (plan && !activePlan(plan)) return { ok: false, error: 'Published and canceled release plans are locked.' };
  return { ok: true, plan };
}

function readPlanDraft(session) {
  const name = $('#rp-name')?.value, notes = $('#rp-notes')?.value;
  if (typeof name !== 'string' || typeof notes !== 'string') return null;
  return { name, notes,
    contentKeys: session.content.filter((_, index) => $('#rp-content-' + index)?.checked)
      .map(content => content.key) };
}

function openReleasePlanEditor(id, selectedKey) {
  const checked = editablePlan(id);
  if (!checked.ok) return planFeedback(checked, '');
  const state = runtime.S, plan = checked.plan, session = makeSession('plan', plan);
  const selected = plan?.contentKeys || (typeof selectedKey === 'string' ? [selectedKey] : []);
  const candidates = availableReleaseContent(state);
  session.content = [...candidates, ...selected.filter(key => !candidates.some(content => content.key === key)).map(key =>
    ({ key, name: key, type: 'missing', ready: false, remaining: 0, need: 0, prog: 0, reservedBy: plan.id, missing: true }))];
  const refresh = 'refreshReleasePlanEditor(\'' + session.token + '\')';
  const contentOptions = session.content.map((content, index) => {
    const reserved = content.reservedBy != null && content.reservedBy !== plan?.id;
    const owner = reserved ? plansOf(state).find(entry => entry.id === content.reservedBy) : null;
    return '<label class="release-selection-option" for="rp-content-' + index + '"><input id="rp-content-' + index + '" type="checkbox"' +
      (selected.includes(content.key) ? ' checked' : '') + (reserved ? ' disabled' : '') + ' onchange="' + refresh + '"><span><b>' + esc(content.name) +
      '</b><span class="release-selection-meta"><span>' + esc(CONTENT_TYPES[content.type] || 'Unavailable content') + '</span><span>' +
      (content.missing ? 'Remove this missing selection' : content.ready ? 'Production complete' : work(content.remaining) + ' work points remain') + '</span></span>' +
      (reserved ? '<small>Reserved by ' + esc(owner?.name || 'another release plan') + '.</small>' : '') + '</span></label>';
  }).join('');
  const body = releasePackageEditor({
    plan, token: session.token, refresh, contentOptions,
    version: previewReleaseVersion(state, selected, plan?.updateKind)
  });
  modal(plan ? 'Edit release plan' : 'Draft a release', body, [['Save draft', session.submit], ['Cancel', () => {
    if (releaseModalSession === session) releaseModalSession = null;
  }]], 'design-dialog config-dialog');
  refreshReleasePlanEditor(session.token);
  return true;
}

function refreshReleasePlanEditor(token) {
  const session = currentSession('plan', token);
  if (!session) return false;
  const draft = readPlanDraft(session);
  if (!draft) return false;
  const selected = session.content.filter(content => draft.contentKeys.includes(content.key));
  const remaining = selected.reduce((sum, content) => sum + amount(content.remaining), 0);
  const rewards = selected.reduce((sum, content) => sum + (RELEASE_REWARDS[content.type] || 0), 0);
  const qaReset = !!session.plan && !sameSelection(draft.contentKeys, session.plan.contentKeys);
  const qaNeed = session.plan && !qaReset ? releaseReadiness(runtime.S, session.plan).qa.need :
    researchProductionQuote(runtime.S, 'release-qa', 0, 8 + 2 * selected.length).need;
  const version = previewReleaseVersion(runtime.S, draft.contentKeys, session.plan?.updateKind);
  const numberLabel = $('#rp-auto-version');
  if (numberLabel) numberLabel.textContent = 'v' + version;
  const preview = $('#release-plan-preview');
  if (preview) preview.innerHTML = '<h3>Release package · v' + esc(version) + '</h3><div class="design-quote-metrics"><div><span>Content ready</span><strong>' + selected.filter(content => content.ready).length +
    ' / ' + selected.length + '</strong></div><div><span>Production remaining</span><strong>' + work(remaining) + ' pts</strong></div><div><span>Release QA</span><strong>' +
    work(qaNeed) + ' pts</strong></div><div><span>Research on publication</span><strong>+' + rewards + ' RP</strong></div></div>' +
    '<p class="mu">After the selected content passes release QA, choose banners, publication week and optional livestream.</p>' +
    '<p class="' + (qaReset ? 'bad' : 'mu') + '">' + (qaReset ?
      'Changing selected content will reset release QA and clear previous release setup.' :
      'Changing the release name or notes preserves QA. Banners are configured separately after QA.') + '</p>';
  modalError('');
  return true;
}

function saveReleasePlanEditor() {
  const session = currentSession('plan', undefined, true);
  if (!session) return false;
  const input = readPlanDraft(session);
  if (!input) return modalError('The release form is incomplete. Reopen this draft and try again.');
  const result = savePlan(runtime.S, input, session.plan?.id);
  if (!result.ok) return modalError(result.error || 'This release draft could not be saved.');
  releaseModalSession = null;
  mclose();
  return planFeedback(result, 'Release draft saved. Complete its content, then run release QA.');
}

function openReleaseSchedule(id) {
  const checked = editablePlan(id);
  if (!checked.ok || !checked.plan) return planFeedback(checked.ok ? { ok: false, error: 'Choose an existing release plan.' } : checked, '');
  if (!releaseReadiness(runtime.S, checked.plan).qaPassed)
    return planFeedback({ ok: false, error: 'Pass release QA before setting a release week.' }, '');
  const session = makeSession('schedule', checked.plan), plan = checked.plan;
  const body = '<div id="release-schedule-editor" class="config-form" data-release-session="' + session.token + '"><p class="design-brief">' + esc(plan.name) +
    '</p><fieldset class="config-frame"><legend>Publication week</legend><label class="config-field" for="release-target-week"><span>Target week</span><input id="release-target-week" type="number" min="' +
    wk() + '" step="1" value="' + (plan.targetWeek || wk() + 1) + '"><small>Current week: ' + wk() + '. Publish explicitly on or after the target week, once all content and release QA are complete.</small></label></fieldset>' +
    '<p class="config-caption">The chosen week preserves passed QA. Linked banners move with the release; a late publication shifts their dates together.</p>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
  modal('Schedule release', body, [['Save release week', session.submit], ['Cancel', () => {
    if (releaseModalSession === session) releaseModalSession = null;
  }]], 'design-dialog config-dialog');
  return true;
}

function saveReleaseSchedule() {
  const session = currentSession('schedule', undefined, true);
  if (!session) return false;
  const field = $('#release-target-week');
  const targetWeek = typeof field?.value === 'string' && field.value.trim() ? Number(field.value) : null;
  if (targetWeek == null) return modalError('Choose a target week before saving the schedule.');
  const plan = session.plan;
  const result = savePlan(runtime.S, { name: plan.name, notes: plan.notes,
    livestream: plan.livestream === true, contentKeys: [...plan.contentKeys],
    bannerIds: [...(plan.bannerIds || [])], targetWeek }, plan.id);
  if (!result.ok) return modalError(result.error || 'This release week could not be saved.');
  releaseModalSession = null;
  mclose();
  return planFeedback(result, 'Release scheduled for week ' + targetWeek + '. Publish it explicitly when the week arrives and the banner checklist is complete.');
}

function chooseReleaseBanners(id, include) {
  const result = chooseBanners(runtime.S, id, include);
  if (!planFeedback(result, include ? 'Banner setup selected. Create and link your lineup before release.' :
    'Banners skipped. Set a release week before publishing.')) return false;
  if (include) {
    runtime.S.ui ||= {};
    runtime.S.ui.releaseBannerPlanId = id;
    selectLiveTab('banners');
  } else if (runtime.S.ui?.releaseBannerPlanId === id) delete runtime.S.ui.releaseBannerPlanId;
  return true;
}

function toggleReleaseLivestream(id, enabled) {
  return planFeedback(setStream(runtime.S, id, enabled),
    enabled ? 'Livestream selected for release.' : 'Livestream turned off.');
}

function startReleasePlanQA(id) {
  return planFeedback(beginQA(runtime.S, id), 'Release QA started. Engineers now share weekly capacity with this gate.');
}

function publishReleasePlanNow(id) {
  return planFeedback(publishPlan(runtime.S, id), 'Release published. Its content, version history and research rewards are now live.');
}

function cancelReleasePlanDraft(id) {
  return planFeedback(cancelPlan(runtime.S, id), 'Release plan canceled. Production progress and completed content are available for another plan. Linked banners stay on hold until reassigned.');
}

export { releasePlannerScreen, openReleasePlanEditor, refreshReleasePlanEditor, saveReleasePlanEditor,
  startReleasePlanQA, openReleaseSchedule, saveReleaseSchedule, chooseReleaseBanners,
  toggleReleaseLivestream, publishReleasePlanNow, cancelReleasePlanDraft };
