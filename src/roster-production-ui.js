import { runtime } from './state.js';
import { ROLE } from './config.js';
import { $, esc, $f } from './utils.js';
import { ROSTER_QUALITIES, ROSTER_PRIORITIES } from './roster-catalog.js';
import {
  rosterJobKey, currentRosterStage, rosterCatalog, quoteRosterStage, approveRosterStage,
  rosterQuality, rosterImpact, projectedRosterImpact, rosterProgress
} from './roster-production.js';
import { modal, hud, R, bars } from './ui.js';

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

function configureRosterStage(id, index) {
  const item = runtime.S.items.find(entry => entry.id === id);
  const job = runtime.S.jobs[rosterJobKey(id)];
  const active = job && currentRosterStage(job);
  const catalog = rosterCatalog(job, index);
  if (!item || item.done || !active || active.index !== index || active.stage.approved || !catalog) return;
  const initial = catalog.options.find(option => option.cost === 0) || catalog.options[0];
  const body = '<div id="roster-stage-config" class="config-form" data-item-id="' + id + '" data-stage-index="' + index + '">' +
    '<p class="design-brief"><b>' + esc(item.n) + '</b> · Stage ' + (index + 1) + ' of ' + job.stages.length +
    ' · ' + esc(ROLE[active.stage.role]) + '<br>' + esc(catalog.brief) + '</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Production approach</legend>' +
    '<p class="config-caption">Choose how this stage contributes to this item’s quality.</p><div class="design-options">' +
    catalog.options.map(option => optionCard(option, 'roster-approach', option.id === initial.id)).join('') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Delivery priority</legend>' +
    '<p class="config-caption">The priority combines with your approach. Work multipliers multiply; costs and quality changes add.</p>' +
    '<div class="design-options design-priorities">' + ROSTER_PRIORITIES.map(option =>
      optionCard(option, 'roster-priority', option.id === 'balanced')).join('') + '</div></fieldset>' +
    '<div id="roster-stage-quote" class="design-quote config-summary" aria-live="polite"></div>' +
    '<p id="roster-stage-error" class="bad" role="alert"></p></div>';
  modal('Production: ' + esc(active.stage.name), body,
    [['Approve stage', () => approveRosterStageChoice(id, index)], ['Cancel', () => {}]], 'design-dialog config-dialog');
  refreshRosterStageQuote();
}

function refreshRosterStageQuote(clearError = true) {
  const panel = $('#roster-stage-config');
  if (!panel) return;
  const id = Number(panel.dataset.itemId), index = Number(panel.dataset.stageIndex);
  const item = runtime.S.items.find(entry => entry.id === id);
  const quote = quoteRosterStage(runtime.S, id, index,
    $('input[name="roster-approach"]:checked')?.value, $('input[name="roster-priority"]:checked')?.value);
  const approve = $('#md .modal-actions button');
  const quotePanel = $('#roster-stage-quote');
  if (clearError && $('#roster-stage-error')) $('#roster-stage-error').textContent = '';
  if (!quote || !item) {
    quotePanel.textContent = 'Choose an approach and a delivery priority for the current stage.';
    if (approve) approve.disabled = true;
    return;
  }
  const affordable = runtime.S.cash >= quote.cost;
  const staff = runtime.S.st[runtime.S.jobs[rosterJobKey(id)].stages[index].role] || 0;
  quotePanel.innerHTML = '<h3>Stage summary</h3><b>' + esc(quote.choice) + ' · ' + esc(quote.priority) + '</b>' +
    '<div class="design-quote-metrics"><div><span>Pay on approval</span><strong>' + $f(quote.cost) + '</strong></div>' +
    '<div><span>Stage workload</span><strong>' + amount(quote.need) + ' pts</strong><small>Base: ' + amount(quote.baseNeed) + ' pts</small></div>' +
    '<div><span>Item budget after approval</span><strong>' + $f((item.productionCost ?? item.cost ?? 0) + quote.cost) + '</strong></div></div>' +
    '<div class="design-effects">' + qualityChips(quote.quality) + '</div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Cash after approval: ' + $f(runtime.S.cash - quote.cost) :
      'Need ' + $f(quote.cost - runtime.S.cash) + ' more to approve this configuration.') + '</p>' +
    (!staff ? '<p class="bad">No specialist is assigned to this role. Hire staff in Development before this stage can progress.</p>' : '') +
    '<p class="mu">Baseline approaches are included in the commission. Staff share weekly capacity with other jobs, and each stage needs its own approval.</p>' +
    rosterQualityPanel(item, { quality: quote.projectedQuality, planned: true });
  if (approve) approve.disabled = !affordable;
}

function approveRosterStageChoice(id, index) {
  const result = approveRosterStage(runtime.S, id, index,
    $('input[name="roster-approach"]:checked')?.value, $('input[name="roster-priority"]:checked')?.value);
  if (!result.ok) {
    if ($('#roster-stage-error')) $('#roster-stage-error').textContent = result.error || 'This stage cannot be approved.';
    refreshRosterStageQuote(false);
    return false;
  }
  R();
  hud();
}

function rosterQualityPanel(item, { quality, planned = !item.done } = {}) {
  const scores = quality || rosterQuality(runtime.S, item);
  if (item.done && !item.quality && !item.production?.quality) {
    return '<div class="design-forecast"><b>Existing release preserved</b><p class="mu">This item keeps its original power and banner readiness. It has no additional production quality modifier.</p></div>';
  }
  const impact = planned ? projectedRosterImpact(scores) : rosterImpact(item);
  return '<section class="roster-quality-panel"><h3>' + (planned ? 'Projected release quality' : 'Release quality') + '</h3>' +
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
  if (!stage.design) return stage.choice ? '<small class="mu">Earlier production preserved without an extra charge.</small>' : '';
  const catalog = rosterCatalog(job, index);
  const option = catalog?.options.find(entry => entry.id === stage.design.optionId);
  const priority = ROSTER_PRIORITIES.find(entry => entry.id === stage.design.priorityId);
  if (!option || !priority) return '';
  const quality = Object.fromEntries(Object.keys(ROSTER_QUALITIES).map(key =>
    [key, (option.quality[key] || 0) + (priority.quality[key] || 0)]));
  return '<div class="design-effects stage-design-effects">' + qualityChips(quality) + '</div>';
}

function rosterCard(item) {
  const progress = rosterProgress(runtime.S, item);
  const active = progress.stage;
  const status = item.done ? 'Ready for banners' : active ? (active.approved ?
    (runtime.S.st[active.role] ? 'In production' : 'Waiting for ' + ROLE[active.role]) : 'Awaiting configuration') : 'In production';
  const impact = rosterImpact(item);
  return '<article class="ch roster-card r' + item.r + '" style="background:linear-gradient(160deg,hsl(' +
    ((Number(item.id) || 0) * 47 % 360) + ' 55% 25%),var(--pn2))"><div class="roster-card-heading"><span class="roster-icon" aria-hidden="true">' +
    esc(item.e) + '</span><div><h3>' + esc(item.n) + '</h3><span class="mu">' + '★'.repeat(item.r) + ' · ' +
    (item.t?.[1] === 'w' ? 'Weapon' : 'Character') + '</span></div></div>' +
    '<p class="roster-profile">' + [item.t?.[1] === 'w' ? '' : item.element, item.role, item.type].filter(Boolean).map(esc).join(' · ') + '</p>' +
    '<div class="roster-card-status"><b class="' + (item.done ? 'ok' : !active?.approved ? 'roster-waiting' : '') + '">' + esc(status) +
    '</b><span>' + Math.floor(progress.percent) + '%</span></div>' + bars(progress.percent, 100, 'roster:' + item.id) +
    (active ? '<p class="mu">Stage ' + (progress.index + 1) + ': ' + esc(active.name) + '<br>' +
      esc(ROLE[active.role]) + ' · ' + amount(progress.prog) + ' / ' + amount(progress.need) + ' pts</p>' :
      '<p class="mu">Power ' + amount(item.pw || 0) + ' · ' + amount(progress.need) + ' work points delivered</p>') +
    (item.done ? '<div class="design-effects">' + effectChips(impact) + '</div>' : '') +
    '<div class="roster-card-actions">' + (active && !active.approved ?
      '<button class="bt on" onclick="configureRosterStage(' + item.id + ',' + progress.index + ')">Configure stage</button>' : '') +
      '<button class="bt" onclick="rosterDetails(' + item.id + ')">' + (item.done ? 'Quality report' : 'View pipeline') + '</button></div></article>';
}

export {
  configureRosterStage, refreshRosterStageQuote, approveRosterStageChoice,
  rosterQualityPanel, rosterStageSummary, rosterCard
};
