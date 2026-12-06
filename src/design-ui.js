import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { ASP, ASPECT_STAGES, GACHA_STAGES, UPDATE_TYPES } from './config.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { stageCatalog, stageDesignKey, quoteDesign, approveDesign, designImpact } from './design.js';
import { modal, hud, R } from './ui.js';

const amount = value => Math.round(value * 100) / 100;
const signed = value => (value > 0 ? '+' : '') + amount(value);
const tone = value => value > 0 ? 'ok' : value < 0 ? 'bad' : 'mu';

function overlappingUpdates() {
  const groups = new Set();
  for (const [key, job] of Object.entries(runtime.S.jobs)) {
    if (!key.startsWith('u:') || job.prog >= job.need) continue;
    const group = stageDesignKey(key, job, 0);
    if (!group) continue;
    if (groups.has(group)) return true;
    groups.add(group);
  }
  return false;
}

function effectChips(satisfaction, sales) {
  return '<span class="design-effect ' + tone(satisfaction) + '">Satisfaction ' + signed(satisfaction) + ' pts</span>' +
    '<span class="design-effect ' + tone(sales) + '">Banner sales ' + signed(sales) + '%</span>';
}

function optionCard(option, group, selected) {
  return '<label class="design-option"><input type="radio" name="' + group + '" value="' + esc(option.id) + '" ' +
    (selected ? 'checked ' : '') + 'onchange="refreshDesignQuote()"><span class="design-option-body"><b>' + esc(option.label) + '</b>' +
    '<span class="design-description">' + esc(option.description) + '</span>' +
    '<span class="design-effects">' + effectChips(option.satisfaction, option.sales) + '</span>' +
    '<span class="design-resources">' + (option.cost ? $f(option.cost) + ' extra' : 'No extra cost') +
    ' · ' + amount(option.work * 100) + '% stage work</span></span></label>';
}

function configureStage(key, index) {
  const job = runtime.S.jobs[key], stage = job?.stages?.[index];
  const catalog = stageCatalog(key, job, index);
  if (!stage || stage.approved || !catalog) return;
  const start = job.stages.slice(0, index).reduce((sum, item) => sum + item.need, 0);
  if (job.prog < start - 1e-8 || job.prog >= start + stage.need - 1e-8) return;
  const initial = catalog.options.find(option => option.cost === 0) || catalog.options[0];
  const body = '<div id="stage-config" class="stage-config" data-job-key="' + esc(key) + '" data-stage-index="' + index + '">' +
    '<p class="design-brief">' + esc(catalog.brief) + '</p>' +
    '<fieldset><legend>1. Choose an approach</legend><div class="design-options">' +
    catalog.options.map(option => optionCard(option, 'stage-approach', option.id === initial.id)).join('') + '</div></fieldset>' +
    '<fieldset><legend>2. Choose a delivery priority</legend><div class="design-options design-priorities">' +
    DESIGN_PRIORITIES.map(option => optionCard(option, 'stage-priority', option.id === 'balanced')).join('') + '</div></fieldset>' +
    '<div id="stage-quote" class="design-quote" aria-live="polite"></div>' +
    '<p id="stage-error" class="bad" role="alert"></p></div>';
  modal('Design: ' + esc(stage.name), body, [['Approve design', () => approveStage(key, index)], ['Cancel', () => {}]], 'design-dialog');
  refreshDesignQuote();
}

function refreshDesignQuote(clearError = true) {
  const panel = $('#stage-config');
  if (!panel) return;
  const key = panel.dataset.jobKey, index = Number(panel.dataset.stageIndex);
  const quote = quoteDesign(runtime.S, key, index, $('input[name="stage-approach"]:checked')?.value, $('input[name="stage-priority"]:checked')?.value);
  const approve = $('#md .modal-actions button');
  if (clearError && $('#stage-error')) $('#stage-error').textContent = '';
  if (!quote) {
    $('#stage-quote').textContent = 'Choose an approach and a delivery priority.';
    if (approve) approve.disabled = true;
    return;
  }
  const forecast = designImpact(runtime.S, { planned: true, extra: quote });
  const affordable = runtime.S.cash >= quote.cost;
  const capped = Math.abs(forecast.rawSatisfaction - forecast.satisfaction) > 0.001 || Math.abs(forecast.rawSales - forecast.sales) > 0.001;
  $('#stage-quote').innerHTML = '<h3>Your configuration</h3><b>' + esc(quote.choice) + ' · ' + esc(quote.priority) + '</b>' +
    '<div class="design-quote-metrics"><div><span>Pay on approval</span><strong>' + $f(quote.cost) + '</strong></div>' +
    '<div><span>Stage workload</span><strong>' + amount(quote.need) + ' pts</strong><small>Base: ' + amount(quote.baseNeed) + ' pts</small></div></div>' +
    '<p class="design-effects">' + effectChips(quote.satisfaction, quote.sales) + '</p>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Cash after approval: ' + $f(runtime.S.cash - quote.cost) : 'Need ' + $f(quote.cost - runtime.S.cash) + ' more to approve this configuration.') + '</p>' +
    '<p class="mu">These effects activate when ' + esc(runtime.S.jobs[key].lb) + ' finishes. Approach and priority work multipliers combine.</p>' +
    '<div class="design-forecast"><b>Projection with this choice and approved work</b><div class="design-effects">' + effectChips(forecast.satisfaction, forecast.sales) + '</div>' +
    (overlappingUpdates() ? '<p class="mu">Updates of the same type overlap. This projection includes the choice you are viewing; the last update to finish determines that type’s released effects.</p>' : '') +
    (capped ? '<small>Forecast includes the product limits: ±20 satisfaction points and ±50% paid banner sales.</small>' : '') + '</div>';
  if (approve) approve.disabled = !affordable;
}

function approveStage(key, index) {
  const result = approveDesign(runtime.S, key, index, $('input[name="stage-approach"]:checked')?.value, $('input[name="stage-priority"]:checked')?.value);
  if (!result.ok) {
    if ($('#stage-error')) $('#stage-error').textContent = result.error || 'This stage cannot be approved.';
    refreshDesignQuote(false);
    return false;
  }
  R();
  hud();
}

function recordEffects(key, record) {
  const option = STAGE_DESIGNS[key]?.options.find(item => item.id === record?.optionId);
  const priority = DESIGN_PRIORITIES.find(item => item.id === record?.priorityId);
  return option && priority ? { option, priority, satisfaction: option.satisfaction + priority.satisfaction, sales: option.sales + priority.sales } : null;
}

function slotLabel(key) {
  const parts = key.split(':'), index = Number(parts.at(-1));
  if (ASPECT_STAGES[parts[0]]) return ASP.find(item => item[0] === parts[0])[1] + ' · ' + ASPECT_STAGES[parts[0]][index][0];
  if (parts[0] === 'gacha') return 'Gacha · ' + GACHA_STAGES[index][0];
  if (parts[0] === 'update') return UPDATE_TYPES[parts[1]].name + ' · ' + UPDATE_TYPES[parts[1]].stages[index][0];
  return 'QA and polish';
}

function stageDesignSummary(stage) {
  if (!stage.design) return stage.choice ? '<small class="mu">Earlier design retained; no new design modifiers.</small>' : '';
  const effects = recordEffects(stage.design.catalogKey, stage.design);
  return effects ? '<div class="design-effects stage-design-effects">' + effectChips(effects.satisfaction, effects.sales) + '</div>' : '';
}

function designImpactCard() {
  const active = designImpact(runtime.S), forecast = designImpact(runtime.S, { planned: true });
  const records = Object.entries(runtime.S.designDelivered || {}).map(([key, record]) => ({ key, effects: recordEffects(key, record) })).filter(item => item.effects);
  const capped = Math.abs(active.rawSatisfaction - active.satisfaction) > 0.001 || Math.abs(active.rawSales - active.sales) > 0.001;
  return '<section class="c design-impact"><h3>Design impact</h3><p class="mu">Completed choices shape your launch satisfaction and live satisfaction target. Banner modifiers apply to paid sales while a banner is active.</p>' +
    '<div class="design-impact-grid"><div><span>Satisfaction target</span><b class="' + tone(active.satisfaction) + '">' + signed(active.satisfaction) + ' pts</b></div>' +
    '<div><span>Paid banner sales</span><b class="' + tone(active.sales) + '">' + signed(active.sales) + '%</b></div>' +
    '<div><span>Completed decisions</span><b>' + active.count + '</b></div>' +
    (runtime.S.ph === 3 ? '<div><span>Banner revenue today</span><b id="banner-revenue-today">' + $f(runtime.S.bannerRevenue || 0) + '</b></div>' : '') + '</div>' +
    (forecast.pendingCount ? '<div class="design-forecast"><b>Projected impact · ' + forecast.pendingCount + ' queued decisions</b><div class="design-effects">' + effectChips(forecast.satisfaction, forecast.sales) + '</div>' +
      (overlappingUpdates() ? '<p class="mu">Updates of the same type overlap. This preview uses the newer update’s approved choices; the last update to finish determines that type’s released effects.</p>' : '') + '</div>' : '') +
    '<p class="mu">' + (capped ? 'Product limit reached. ' : '') + 'Limits: ±20 satisfaction points and ±50% paid banner sales. An improvement or another update of the same type replaces its previous choices.</p>' +
    (runtime.S.gacha?.access === 'Earned only' ? '<p class="mu">Earned-only gacha has no paid banner sales; satisfaction effects still apply.</p>' : '') +
    (records.length ? '<details class="design-history"><summary>Review completed choices (' + records.length + ')</summary><div>' + records.map(({key,effects}) =>
      '<article><b>' + esc(slotLabel(key)) + '</b><p>' + esc(effects.option.label) + ' · ' + esc(effects.priority.label) + '</p><div class="design-effects">' + effectChips(effects.satisfaction, effects.sales) + '</div></article>').join('') + '</div></details>' : '<p class="mu">Complete configured work to establish your game’s design impact.</p>') + '</section>';
}

export { configureStage, refreshDesignQuote, approveStage, designImpactCard, stageDesignSummary };
