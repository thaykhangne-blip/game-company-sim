import { runtime } from './state.js';
import { ROLE } from './config.js';
import { $, esc, $f } from './utils.js';
import { ROSTER_QUALITIES, ROSTER_PRIORITIES } from './roster-catalog.js';
import {
  rosterJobKey, currentRosterStage, rosterCatalog, quoteRosterStage, approveRosterStage,
  rosterQuality, rosterImpact, projectedRosterImpact, rosterProgress, characterRoleOptions, canConfigureRoster
} from './roster-production.js';
import { stageReconfigurationSummary } from './design-ui.js';
import { modal, hud, R, bars } from './ui.js';
import { qualityPriorityPreview, stageQualityFeedback } from './quality-ui.js';

const amount = value => Math.round(value * 100) / 100;
const signed = value => (value > 0 ? '+' : '') + amount(value);
const tone = value => value > 0 ? 'ok' : value < 0 ? 'bad' : 'mu';

function qualityChips(quality = {}) {
  const entries = Object.entries(ROSTER_QUALITIES).filter(([key]) => quality[key]);
  return entries.length ? entries.map(([key, label]) =>
    '<span class="design-effect ' + tone(quality[key]) + '">' + esc(label) + ' ' + signed(quality[key]) + '</span>'
  ).join('') : '<span class="design-effect mu">Baseline quality</span>';
}

function effectChips(impact) {
  return '<span class="design-effect ' + tone(impact.sales) + '">Featured sales ' + signed(impact.sales) + '%</span>' +
    '<span class="design-effect ' + tone(impact.satisfaction) + '">Reception ' + signed(impact.satisfaction) + ' pts</span>';
}

function optionCard(option, group, selected) {
  return '<label class="design-option"><input type="radio" name="' + group + '" value="' + esc(option.id) + '" ' +
    (selected ? 'checked ' : '') + 'onchange="refreshRosterStageQuote()"><span class="design-option-body"><b>' + esc(option.label) + '</b>' +
    '<span class="design-description">' + esc(option.description) + '</span><span class="design-effects">' +
    qualityChips(option.quality) + '</span><span class="design-resources">' +
    (option.cost ? $f(option.cost) + ' extra' : 'Included in the commission') + ' · ' + amount(option.work * 100) +
    '% stage work</span></span></label>';
}

function roleDescription(item, characterRole = item.role) {
  return '<p class="config-caption">' + (item.t?.[1] === 'w' ? 'Weapon function' : 'Combat role') +
    ': <b>' + esc(characterRole || 'Unspecified') + '</b></p>';
}

function configureRosterStage(id, index) {
  const item = runtime.S.items.find(entry => entry.id === id);
  const job = runtime.S.jobs[rosterJobKey(id)];
  const active = job && currentRosterStage(job);
  const catalog = rosterCatalog(job, index);
  if (!item || !active || !catalog || !canConfigureRoster(runtime.S, id, index)) return;
  const initial = catalog.options.find(option => option.id === active.stage.design?.optionId) ||
    catalog.options.find(option => option.cost === 0) || catalog.options[0];
  const priority = active.stage.design?.priorityId || 'balanced';
  const editableRole = job.kind === 'character' && index === 0;
  const roles = editableRole ? characterRoleOptions(runtime.S, item) : [];
  const savedRole = item.role && !runtime.S.framework?.roles?.includes(item.role);
  const roleSection = editableRole ?
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Character combat role</legend>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>Combat role</span>' +
    '<select id="roster-character-role" onchange="refreshRosterStageQuote()">' +
    '<option value="" disabled' + (roles.includes(item.role) ? '' : ' selected') + '>Choose a combat role</option>' +
    roles.map(role => '<option value="' + esc(role) + '"' + (role === item.role ? ' selected' : '') + '>' + esc(role) + '</option>').join('') +
    '</select><small>Choose this character’s purpose in combat from your framework. You can revise it while the concept stage is unfinished; it locks when that stage completes.</small></label></div>' +
    (savedRole ? '<p class="config-caption">The saved role remains available even though it is no longer listed in your framework.</p>' : '') +
    (!roles.length ? '<p class="bad">Define character combat roles in Combat framework before approving this concept.</p>' +
      '<button class="bt" onclick="frameworkEditor()">Configure combat framework</button>' : '') + '</fieldset>' :
    roleDescription(item) + (job.kind === 'character' ? '<p class="config-caption">Combat role is locked after concept completion.</p>' : '');
  const approachStep = editableRole ? 2 : 1;
  const body = '<div id="roster-stage-config" class="config-form" data-item-id="' + id + '" data-stage-index="' + index + '">' +
    '<p class="design-brief"><b>' + esc(item.n) + '</b> · Stage ' + (index + 1) + ' of ' + job.stages.length +
    '<br>Production specialist: ' + esc(ROLE[active.stage.role]) + '<br>' + esc(catalog.brief) + '</p>' + roleSection +
    '<fieldset class="config-frame"><legend><span class="config-step">' + approachStep + '</span> Production approach</legend>' +
    '<p class="config-caption">Choose how this stage contributes to this item’s quality.</p><div class="design-options">' +
    catalog.options.map(option => optionCard(option, 'roster-approach', option.id === initial.id)).join('') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">' + (approachStep + 1) + '</span> Delivery priority</legend>' +
    '<p class="config-caption">The priority combines with your approach. Work multipliers multiply; costs and quality changes add.</p>' +
    '<div class="design-options design-priorities">' + ROSTER_PRIORITIES.map(option =>
      optionCard(option, 'roster-priority', option.id === priority)).join('') + '</div></fieldset>' +
    '<div id="roster-stage-quote" class="design-quote config-summary" aria-live="polite"></div>' +
    '<p id="roster-stage-error" class="bad" role="alert"></p></div>';
  modal((active.stage.approved ? 'Reconfigure: ' : 'Production: ') + esc(active.stage.name), body,
    [[active.stage.approved ? 'Apply reconfiguration' : 'Approve stage', () => approveRosterStageChoice(id, index)], ['Cancel', () => {}]], 'design-dialog config-dialog');
  refreshRosterStageQuote();
}

function refreshRosterStageQuote(clearError = true) {
  const panel = $('#roster-stage-config');
  if (!panel) return;
  const id = Number(panel.dataset.itemId), index = Number(panel.dataset.stageIndex);
  const item = runtime.S.items.find(entry => entry.id === id);
  const characterRole = item?.t?.[1] !== 'w' && index === 0 ? $('#roster-character-role')?.value : undefined;
  const quote = quoteRosterStage(runtime.S, id, index,
    $('input[name="roster-approach"]:checked')?.value, $('input[name="roster-priority"]:checked')?.value, characterRole);
  const approve = $('#md .modal-actions button');
  const quotePanel = $('#roster-stage-quote');
  if (clearError && $('#roster-stage-error')) $('#roster-stage-error').textContent = '';
  if (!quote || !item) {
    quotePanel.textContent = 'Choose an available combat role, approach and delivery priority for this character’s concept.';
    if (item?.t?.[1] === 'w' || index !== 0) quotePanel.textContent = 'Choose an approach and a delivery priority for the current stage.';
    if (approve) approve.disabled = true;
    return;
  }
  const unchanged = quote.revision && !quote.changed;
  const cost = unchanged ? 0 : quote.cost;
  const affordable = runtime.S.cash >= cost;
  const staff = runtime.S.st[runtime.S.jobs[rosterJobKey(id)].stages[index].role] || 0;
  quotePanel.innerHTML = '<h3>Stage summary</h3><b>' + esc(quote.choice) + ' · ' + esc(quote.priority) + '</b>' +
    roleDescription(item, quote.characterRole ?? item.role) +
    '<div class="design-quote-metrics"><div><span>Pay on approval</span><strong>' + $f(cost) + '</strong></div>' +
    '<div><span>Stage workload</span><strong>' + amount(quote.need) + ' pts</strong><small>Base: ' + amount(quote.baseNeed) + ' pts</small></div>' +
    '<div><span>Item budget after approval</span><strong>' + $f((item.productionCost ?? item.cost ?? 0) + cost) + '</strong></div></div>' +
    '<div class="design-effects">' + qualityChips(quote.quality) + '</div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Cash after approval: ' + $f(runtime.S.cash - cost) :
      'Need ' + $f(cost - runtime.S.cash) + ' more to approve this configuration.') + '</p>' +
    stageReconfigurationSummary(quote) +
    qualityPriorityPreview(runtime.S.jobs[rosterJobKey(id)], quote.priorityId) +
    (!staff ? '<p class="bad">No production specialist is available for this stage. Hire staff in Development before it can progress.</p>' : '') +
    '<p class="mu">Baseline approaches are included in the commission. Staff share weekly capacity with other jobs, and each stage needs its own approval.</p>' +
    rosterQualityPanel(item, { quality: quote.projectedQuality, planned: true, characterRole: quote.characterRole });
  if (approve) {
    approve.disabled = !affordable || unchanged;
    approve.textContent = quote.revision ? 'Apply reconfiguration' : 'Approve stage';
  }
}

function approveRosterStageChoice(id, index) {
  const item = runtime.S.items.find(entry => entry.id === id);
  const characterRole = item?.t?.[1] !== 'w' && index === 0 ? $('#roster-character-role')?.value : undefined;
  const result = approveRosterStage(runtime.S, id, index,
    $('input[name="roster-approach"]:checked')?.value, $('input[name="roster-priority"]:checked')?.value, characterRole);
  if (!result.ok) {
    if ($('#roster-stage-error')) $('#roster-stage-error').textContent = result.error || 'This stage cannot be approved.';
    refreshRosterStageQuote(false);
    return false;
  }
  R();
  hud();
}

function rosterQualityPanel(item, { quality, planned = !item.done, characterRole = item.role } = {}) {
  const scores = quality || rosterQuality(runtime.S, item);
  if (item.done && !item.quality && !item.production?.quality) {
    return '<div class="design-forecast"><b>Existing release preserved</b>' + roleDescription(item, characterRole) +
      '<p class="mu">This item keeps its original power and banner readiness. It has no additional production quality modifier.</p></div>';
  }
  const impact = planned ? projectedRosterImpact(scores) : rosterImpact(item);
  return '<section class="roster-quality-panel"><h3>' + (planned ? 'Projected release quality' : 'Release quality') + '</h3>' +
    roleDescription(item, characterRole) +
    '<div class="roster-quality-grid">' + Object.entries(ROSTER_QUALITIES).map(([key, label]) => {
      const value = amount(scores[key] ?? 60);
      return '<div><span>' + esc(label) + '</span><b>' + value + '<small>/100</small></b>' +
        bars(value, 100, '') + '</div>';
    }).join('') + '</div><div class="design-effects">' + effectChips(impact) + '</div>' +
    (planned ? '<p class="mu">Includes approved choices' + (quality ? ' and the option shown here' : '') +
      '. Unconfigured stages use baseline quality; this is a forecast until all stages finish.</p>' : '') +
    '<p class="mu">Visual appeal and identity influence paid sales while this completed item is featured. Combat quality and polish influence the satisfaction target after seven live banner days, while its banner remains active. These effects belong to this item and do not stack across the roster.</p>' +
    '<small class="mu">Item limits: ±25% paid featured sales and ±6 reception points.</small></section>';
}

function rosterStageSummary(stage, job, index) {
  const role = stage.characterRole ? '<small>Combat role: <b>' + esc(stage.characterRole) + '</b></small>' : '';
  const revisions = stage.revisions ? '<small class="mu">Reconfigured ' + esc(stage.revisions) + ' time' + (stage.revisions === 1 ? '' : 's') +
    ' · ' + amount(stage.reworkWork || 0) + ' added rework pts</small>' : '';
  if (!stage.design) return role + (stage.choice ? '<small class="mu">Earlier production preserved without an extra charge.</small>' : '');
  const catalog = rosterCatalog(job, index);
  const option = catalog?.options.find(entry => entry.id === stage.design.optionId);
  const priority = ROSTER_PRIORITIES.find(entry => entry.id === stage.design.priorityId);
  if (!option || !priority) return role;
  const quality = Object.fromEntries(Object.keys(ROSTER_QUALITIES).map(key =>
    [key, (option.quality[key] || 0) + (priority.quality[key] || 0)]));
  return role + '<div class="design-effects stage-design-effects">' + qualityChips(quality) + '</div>' + revisions;
}

function rosterCard(item) {
  const progress = rosterProgress(runtime.S, item);
  const active = progress.stage;
  const status = item.done ? (item.releasePending ? 'Developed · awaiting publication' : 'Ready for banners') : active ? (active.approved ?
    (runtime.S.st[active.role] ? 'In production' : 'Waiting for ' + ROLE[active.role]) : 'Awaiting configuration') : 'In production';
  const impact = rosterImpact(item);
  return '<article class="ch roster-card r' + item.r + '" style="background:linear-gradient(160deg,hsl(' +
    ((Number(item.id) || 0) * 47 % 360) + ' 55% 25%),var(--pn2))"><div class="roster-card-heading"><span class="roster-icon" aria-hidden="true">' +
    esc(item.e) + '</span><div><h3>' + esc(item.n) + '</h3><span class="mu">' + '★'.repeat(item.r) + ' · ' +
    (item.t?.[1] === 'w' ? 'Weapon' : 'Character') + '</span></div></div>' +
    '<p class="roster-profile">' + [item.t?.[1] === 'w' ? '' : item.element, item.type].filter(Boolean).map(esc).join(' · ') + '</p>' +
    roleDescription(item) +
    '<div class="roster-card-status"><b class="' + (item.done ? 'ok' : !active?.approved ? 'roster-waiting' : '') + '">' + esc(status) +
    '</b><span>' + Math.floor(progress.percent) + '%</span></div>' + bars(progress.percent, 100, 'roster:' + item.id) +
    (active ? '<p class="mu">Stage ' + (progress.index + 1) + ': ' + esc(active.name) + '<br>' +
      'Production specialist: ' + esc(ROLE[active.role]) + '<br>' + amount(progress.prog) + ' / ' + amount(progress.need) + ' pts</p>' :
      '<p class="mu">Power ' + amount(item.pw || 0) + ' · ' + amount(progress.need) + ' work points delivered</p>') +
    (item.done ? '<div class="design-effects">' + effectChips(impact) + '</div>' : '') +
    (active?.qualityTest?.status === 'rework' ? stageQualityFeedback(runtime.S.jobs[rosterJobKey(item.id)], progress.index) : '') +
    (item.releasePending ? '<p class="mu">Add this completed member to a release plan in Updates. Banner sales begin after publication.</p><button class="bt" onclick="selectDevelopmentTab(\'updates\')">Plan release</button>' : '') +
    '<div class="roster-card-actions">' + (active && canConfigureRoster(runtime.S, item.id, progress.index) ?
      '<button class="bt ' + (active.approved ? '' : 'on') + '" onclick="configureRosterStage(' + item.id + ',' + progress.index + ')">' +
      (active.approved ? 'Reconfigure stage' : 'Configure stage') + '</button>' : '') +
      '<button class="bt" onclick="rosterDetails(' + item.id + ')">' + (item.done ? 'Quality report' : 'View pipeline') + '</button></div></article>';
}

export {
  configureRosterStage, refreshRosterStageQuote, approveRosterStageChoice,
  rosterQualityPanel, rosterStageSummary, rosterCard
};
