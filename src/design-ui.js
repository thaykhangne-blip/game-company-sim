import { developmentCost } from './development-costs.js';
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { ASP, ASPECT_STAGES, GACHA_STAGES, UPDATE_TYPES } from './config.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { stageCatalog, stageDesignKey, quoteDesign, approveDesign, designImpact, canConfigureDesign } from './design.js';
import { modal, hud, R } from './ui.js';
import { qualityPriorityPreview } from './quality-ui.js';
import { friendlyStageBrief, friendlyDesignOption } from './design-language.js';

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

// The quick picks surface three distinct strategies without removing the rest
// of the approved catalog. IDs, prices and simulation effects remain unchanged.
function quickDesignOptions(options) {
  const ranked = [
    [...options].sort((a, b) => a.cost - b.cost || a.work - b.work),
    [...options].sort((a, b) => b.satisfaction - a.satisfaction || a.cost - b.cost),
    [...options].sort((a, b) => b.sales - a.sales || a.cost - b.cost)
  ];
  const featured = [];
  for (const rank of ranked) {
    const option = rank.find(item => !featured.some(chosen => chosen.id === item.id));
    if (option) featured.push(option);
  }
  return { featured, other: options.filter(option => !featured.some(item => item.id === option.id)) };
}

const priorityNames = {
  balanced: 'Balanced', 'player-care': 'Player first',
  'collector-focus': 'Boost banner appeal', 'fast-delivery': 'Finish faster'
};
const priorityHelp = {
  balanced: 'Keep the standard cost and workload.',
  'player-care': 'Spend extra effort to make players happier.',
  'collector-focus': 'Focus more on getting players excited about collecting.',
  'fast-delivery': 'Finish sooner, but lower quality and sales appeal.'
};
function simpleWork(value) {
  if (value < 0.99) return 'Less work';
  if (value > 1.01) return 'More work';
  return 'Standard work';
}
function optionCard(option, group, selected, label) {
  const priority = group === 'stage-priority';
  const name = priority ? priorityNames[option.id] || option.label : option.label;
  const description = priority ? priorityHelp[option.id] || option.description : option.description;
  // Explain the actual gameplay outcome; never hide the important clause after a comma.
  const caption = description;
  const stats = (option.cost ? '+ ' + $f(developmentCost(runtime.S, option.cost)) : 'No extra cost') + ' · ' + simpleWork(option.work);
  return '<label class="design-option design-simple-option"><input type="radio" name="' + group +
    '" value="' + esc(option.id) + '" ' + (selected ? 'checked ' : '') +
    'onchange="refreshDesignQuote()"><span class="design-option-body">' +
    (label ? '<span class="design-pick-label">' + esc(label) + '</span>' : '') +
    '<b>' + esc(name) + '</b><span class="design-description">' + esc(caption) + '</span>' +
    '<span class="design-resources">' + esc(stats) + '</span>' +
    '<span class="design-mini-impact">' +
      (option.satisfaction > 0 ? 'Happier players' : option.satisfaction < 0 ? 'Less happy players' : 'No change to player mood') +
      ' · ' + (option.sales > 0 ? 'More interest in pulls' : option.sales < 0 ? 'Less interest in pulls' : 'No change to pull interest') +
    '</span></span></label>';
}
function approachChoices(options, selected) {
  const picks = quickDesignOptions(options);
  const recommended = { [picks.featured[0]?.id]: 'Simple start',
    [picks.featured[1]?.id]: 'Player-friendly',
    [picks.featured[2]?.id]: 'Collection-focused' };
  return '<p class="design-choice-help">Pick what matters most to your game. These are suggestions, not mandatory choices.</p>' +
    '<div class="design-options design-simple-options">' +
    picks.featured.map(option => optionCard(option, 'stage-approach', option.id === selected, recommended[option.id])).join('') +
    '</div>' + (picks.other.length ?
    '<details class="design-more-choices"' + (picks.other.some(option => option.id === selected) ? ' open' : '') +
    '><summary>See ' + picks.other.length + ' more approaches</summary><div class="design-options design-simple-options">' +
    picks.other.map(option => optionCard(option, 'stage-approach', option.id === selected)).join('') +
    '</div></details>' : '');
}

function configureStage(key, index) {
  const job = runtime.S.jobs[key], stage = job?.stages?.[index];
  const catalog = stageCatalog(key, job, index);
  if (!stage || !catalog || !canConfigureDesign(runtime.S, key, index)) return;
  const catalogKey = stageDesignKey(key, job, index);
  const friendlyOptions = catalog.options.map(option => friendlyDesignOption(catalogKey, option));
  const initial = catalog.options.find(option => option.id === stage.design?.optionId) ||
    catalog.options.find(option => option.cost === 0) || catalog.options[0];
  const priority = stage.design?.priorityId || 'balanced';
  const body = '<div id="stage-config" class="stage-config design-simple" data-job-key="' + esc(key) +
    '" data-stage-index="' + index + '">' +
    '<p class="design-brief">' + esc(friendlyStageBrief(catalogKey, catalog.brief)) + '</p>' +
    '<fieldset><legend>1. What should this stage focus on?</legend>' +
    approachChoices(friendlyOptions, initial.id) + '</fieldset>' +
    '<fieldset><legend>2. How should the team deliver it?</legend>' +
    '<p class="design-choice-help">Balanced is the default. Faster or more polished delivery changes time and outcomes.</p>' +
    '<div class="design-options design-priorities design-simple-options">' +
    DESIGN_PRIORITIES.map(option => optionCard(option, 'stage-priority', option.id === priority)).join('') +
    '</div></fieldset>' +
    '<div id="stage-quote" class="design-quote" aria-live="polite"></div>' +
    '<p id="stage-error" class="bad" role="alert"></p></div>';
  modal((stage.approved ? 'Change design: ' : 'Configure design: ') + esc(stage.name), body,
    [[stage.approved ? 'Apply changes' : 'Approve design', () => approveStage(key, index)], ['Cancel', () => {}]], 'design-dialog');
  refreshDesignQuote();
}

function stageReconfigurationSummary(quote) {
  if (!quote.revision) return '';
  if (!quote.changed) return '<p class="mu">This is the approved configuration. Change a selection to reconfigure; unchanged selections add no charge or delay.</p>';
  const extra = quote.reworkWork > 0 ?
    '<p class="bad"><b>Added rework: ' + amount(quote.reworkWork) + ' pts</b> · ' +
    (quote.estimatedWeeks == null ? 'one week of work for one specialist, once hired.' :
      'about ' + amount(quote.reworkWeeks) + ' extra week' + (quote.reworkWeeks === 1 ? '' : 's') +
      ' of work for the current team, before competing jobs.') + '</p>' +
    '<p class="mu">Progress already earned is preserved. A faster approach cannot remove the remaining work already committed to this started stage.</p>' :
    '<p class="mu">Work has not started on this stage, so this revision adds no rework delay.</p>';
  return '<div class="design-forecast"><b>Reconfiguration impact</b>' + extra +
    (quote.estimatedWeeks == null ? '<p class="mu">Hire the required production specialist to estimate remaining time.</p>' :
      '<p class="mu">Estimated remaining stage time: ' + quote.estimatedWeeks + ' week' + (quote.estimatedWeeks === 1 ? '' : 's') +
      ' at current staffing, before sharing capacity with other jobs. Staffing and workload changes can alter this estimate.</p>') +
    '<p class="mu">The selected approach and priority are charged again at the displayed price. Previous spending is not refunded.</p></div>';
}

function refreshDesignQuote(clearError = true) {
  const panel = $('#stage-config');
  if (!panel) return;
  const key = panel.dataset.jobKey, index = Number(panel.dataset.stageIndex);
  const quote = quoteDesign(runtime.S, key, index, $('input[name="stage-approach"]:checked')?.value, $('input[name="stage-priority"]:checked')?.value);
  const approve = $('#md .modal-actions button');
  if (clearError && $('#stage-error')) $('#stage-error').textContent = '';
  if (!quote) {
    $('#stage-quote').textContent = 'Choose an approach and a delivery priority for the current unfinished stage. Completed stages are locked.';
    if (approve) approve.disabled = true;
    return;
  }
  const forecast = designImpact(runtime.S, { planned: true, extra: quote });
  const unchanged = quote.revision && !quote.changed;
  const cost = unchanged ? 0 : quote.cost;
  const affordable = runtime.S.cash >= cost;
  const capped = Math.abs(forecast.rawSatisfaction - forecast.satisfaction) > 0.001 || Math.abs(forecast.rawSales - forecast.sales) > 0.001;
  const choice = friendlyDesignOption(quote.catalogKey, { id: quote.optionId, label: quote.choice, description: quote.description });
  const priorityName = priorityNames[quote.priorityId] || quote.priority;
  const time = quote.estimatedWeeks == null ? 'Depends on staffing' :
    'About ' + amount(quote.estimatedWeeks) + (quote.estimatedWeeks === 1 ? ' week' : ' weeks');
  $('#stage-quote').innerHTML = '<h3>Your choice</h3><b>' + esc(choice.label) + ' · ' + esc(priorityName) + '</b>' +
    '<p class="design-choice-summary">' + esc(choice.description) + '</p>' +
    '<div class="design-quote-metrics"><div><span>Cost to approve</span><strong>' + $f(cost) + '</strong></div>' +
    '<div><span>Estimated time</span><strong>' + esc(time) + '</strong><small>Before other work or staffing changes</small></div></div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Money left after approval: ' + $f(runtime.S.cash - cost) : 'Need ' + $f(cost - runtime.S.cash) + ' more to approve this configuration.') + '</p>' +
    stageReconfigurationSummary(quote) +
    '<details class="design-technical-details"><summary>See detailed effects and workload</summary>' +
    '<div class="design-quote-metrics"><div><span>Stage workload</span><strong>' + amount(quote.need) +
    ' pts</strong><small>Base: ' + amount(quote.baseNeed) + ' pts</small></div></div>' +
    '<p class="design-effects">' + effectChips(quote.satisfaction, quote.sales) + '</p>' +
    qualityPriorityPreview(runtime.S.jobs[key], quote.priorityId) +
    '<p class="mu">These effects activate when ' + esc(runtime.S.jobs[key].lb) + ' finishes. Approach and priority work multipliers combine.</p>' +
    '<div class="design-forecast"><b>Projection with this choice and approved work</b><div class="design-effects">' + effectChips(forecast.satisfaction, forecast.sales) + '</div>' +
    (overlappingUpdates() ? '<p class="mu">Updates of the same type overlap. This projection includes the choice you are viewing; the last update to finish determines that type’s released effects.</p>' : '') +
    (capped ? '<small>Forecast includes the product limits: ±20 satisfaction points and ±50% paid banner sales.</small>' : '') + '</div></details>';
  if (approve) {
    approve.disabled = !affordable || unchanged;
    approve.textContent = quote.revision ? 'Apply reconfiguration' : 'Approve design';
  }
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
  const namedOption = friendlyDesignOption(key, option);
  const namedPriority = priority ? { ...priority, label: priorityNames[priority.id] || priority.label } : null;
  return namedOption && namedPriority ? { option: namedOption, priority: namedPriority,
    satisfaction: option.satisfaction + priority.satisfaction, sales: option.sales + priority.sales } : null;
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
  const revisions = stage.revisions ? '<small class="mu">Reconfigured ' + esc(stage.revisions) + ' time' + (stage.revisions === 1 ? '' : 's') +
    ' · ' + amount(stage.reworkWork || 0) + ' added rework pts</small>' : '';
  return (effects ? '<div class="design-effects stage-design-effects">' + effectChips(effects.satisfaction, effects.sales) + '</div>' : '') + revisions;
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

export { configureStage, refreshDesignQuote, approveStage, designImpactCard, stageDesignSummary, stageReconfigurationSummary, quickDesignOptions };
