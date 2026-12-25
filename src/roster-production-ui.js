import { canEditCommission } from './roster-commission-edit.js';
import { itemArt } from './gacha-art.js';
import { synergyLabel } from './character-synergy.js';
import { projectCash } from './company-resources.js';
import { developmentCost } from './development-costs.js';
import { runtime } from './state.js';
import { ROLE } from './config.js';
import { frameworkIcon, frameworkIconLabel } from './roster-framework-icons.js';
import { $, esc, $f } from './utils.js';
import { ROSTER_QUALITIES, ROSTER_PRIORITIES } from './roster-catalog.js';
import {
  rosterJobKey, currentRosterStage, rosterCatalog, quoteRosterStage, approveRosterStage,
  rosterQuality, rosterImpact, projectedRosterImpact, rosterProgress, characterRoleOptions, canConfigureRoster
} from './roster-production.js';
import { stageReconfigurationSummary } from './design-ui.js';
import { rosterStageBrief, friendlyRosterOption, friendlyRosterPriority, rosterQuickOptions } from './roster-language.js';
import { signatureWeaponTarget, signatureWeaponForCharacter } from './signature-weapons.js';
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

function rosterOptionCard(option, group, selected, label = '') {
  const quality = option.quality || {};
  const play = (quality.combat || 0) + (quality.polish || 0);
  const looks = (quality.visuals || 0) + (quality.identity || 0);
  const effects = [
    play > 0 ? 'Feels better to play' : play < 0 ? 'Less polished gameplay' : '',
    looks > 0 ? 'Stronger collector appeal' : looks < 0 ? 'Simpler presentation' : ''
  ].filter(Boolean);
  const work = option.work < .99 ? 'Less work' : option.work > 1.01 ? 'More work' : 'Normal work';
  return '<label class="design-option roster-friendly-choice"><input type="radio" name="' + group +
    '" value="' + esc(option.id) + '" ' + (selected ? 'checked ' : '') +
    'onchange="refreshRosterStageQuote()"><span class="design-option-body">' +
    (label ? '<span class="design-pick-label">' + esc(label) + '</span>' : '') +
    '<b>' + esc(option.label) + '</b>' +
    '<span class="design-description">' + esc(option.description) + '</span>' +
    (effects.length ? '<span class="roster-friendly-effects">' + esc(effects.join(' · ')) + '</span>' : '') +
    '<span class="design-resources">' +
    (option.cost ? '+ ' + $f(developmentCost(runtime.S, option.cost)) : 'No extra cost') + ' · ' + work +
    '</span></span></label>';
}
function rosterStageChoices(options, selected) {
  const { featured, other } = rosterQuickOptions(options);
  const tags = ['Simple start', 'Better gameplay', 'More collectible'];
  return '' +
    '<div class="design-options roster-friendly-options">' +
    featured.map((option, i) => rosterOptionCard(option, 'roster-approach', option.id === selected, tags[i])).join('') +
    '</div>' + (other.length ?
    '<details class="design-more-choices roster-more-choices"' +
      (other.some(option => option.id === selected) ? ' open' : '') +
      '><summary>See ' + other.length + ' more approaches</summary>' +
      '<div class="design-options roster-friendly-options">' +
      other.map(option => rosterOptionCard(option, 'roster-approach', option.id === selected)).join('') +
      '</div></details>' : '');
}

function roleDescription(item, characterRole = item.role) {
  return '<p class="config-caption">' + (item.t?.[1] === 'w' ? 'Weapon function' : 'Combat role') +
    ': <b>' + esc(item.t?.[1] === 'w' ? (characterRole || 'Unspecified') : frameworkIconLabel(runtime.S.framework,'roles',characterRole || 'Unspecified')) + '</b></p>';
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
  const friendlyOptions = catalog.options.map(option => friendlyRosterOption(job.kind, index, option));
  const editableRole = job.kind === 'character' && index === 0;
  const roles = editableRole ? characterRoleOptions(runtime.S, item) : [];
  const savedRole = item.role && !runtime.S.framework?.roles?.includes(item.role);
  const roleSection = editableRole ?
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Choose their team role</legend>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>What should this hero do in battle?</span>' +
    '<select id="roster-character-role" onchange="refreshRosterStageQuote()">' +
    '<option value="" disabled' + (roles.includes(item.role) ? '' : ' selected') + '>Choose a role</option>' +
    roles.map(role => '<option value="' + esc(role) + '"' + (role === item.role ? ' selected' : '') +
      '>' + esc(role) + '</option>').join('') +
    '</select><small>Choose their job in battle. You can change it until this first step is complete.</small></label></div>' +
    (savedRole ? '<p class="config-caption">This previously saved role is still available.</p>' : '') +
    (!roles.length ? '<p class="bad">Create at least one hero role in the Combat framework first.</p>' +
      '<button class="bt" onclick="frameworkEditor()">Edit combat framework</button>' : '') + '</fieldset>' :
    roleDescription(item) + (job.kind === 'character' ?
      '<p class="config-caption">The hero’s team role is now locked because the first stage is complete.</p>' : '');
  const approachStep = editableRole ? 2 : 1;
  const body = '<div id="roster-stage-config" class="config-form roster-friendly-stage" data-item-id="' + id +
    '" data-stage-index="' + index + '">' +
    '<p class="design-brief"><b>' + esc(item.n) + '</b> · Step ' + (index + 1) +
    ' of ' + job.stages.length + '<br>Team needed: ' + esc(ROLE[active.stage.role]) +
    '<br>' + esc(rosterStageBrief(job.kind, index, catalog.brief)) + '</p>' + roleSection +
    '<fieldset class="config-frame"><legend><span class="config-step">' + approachStep +
    '</span> What should we focus on?</legend>' +
    rosterStageChoices(friendlyOptions, initial.id) + '</fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">' + (approachStep + 1) +
    '</span> How should the team make it?</legend>' +
    '' +
    '<div class="design-options roster-friendly-priorities">' +
    ROSTER_PRIORITIES.map(option => {
      const friendly = friendlyRosterPriority(option);
      return rosterOptionCard(friendly, 'roster-priority', option.id === priority);
    }).join('') + '</div></fieldset>' +
    '<div id="roster-stage-quote" class="design-quote config-summary" aria-live="polite"></div>' +
    '<p id="roster-stage-error" class="bad" role="alert"></p></div>';
  modal((active.stage.approved ? 'Change: ' : 'Create: ') + esc(active.stage.name), body,
    [[active.stage.approved ? 'Apply changes' : 'Approve step', () => approveRosterStageChoice(id, index)],
      ['Cancel', () => {}]], 'design-dialog config-dialog');
  refreshRosterStageQuote();
}

function refreshRosterStageQuote(clearError = true) {
  const panel = $('#roster-stage-config');
  if (!panel) return;
  const id = Number(panel.dataset.itemId), index = Number(panel.dataset.stageIndex);
  const item = runtime.S.items.find(entry => entry.id === id);
  const job = runtime.S.jobs[rosterJobKey(id)];
  const characterRole = item?.t?.[1] !== 'w' && index === 0 ?
    $('#roster-character-role')?.value : undefined;
  const quote = quoteRosterStage(runtime.S, id, index,
    $('input[name="roster-approach"]:checked')?.value,
    $('input[name="roster-priority"]:checked')?.value, characterRole);
  const approve = $('#md .modal-actions button');
  const quotePanel = $('#roster-stage-quote');
  if (clearError && $('#roster-stage-error')) $('#roster-stage-error').textContent = '';
  if (!quote || !item) {
    quotePanel.textContent = index === 0 && item?.t?.[1] !== 'w' ?
      'Choose a team role and a development approach.' : 'Choose how to develop this item.';
    if (approve) approve.disabled = true;
    return;
  }
  const unchanged = quote.revision && !quote.changed;
  const cost = unchanged ? 0 : quote.cost;
  const affordable = projectCash(runtime.S) >= cost;
  const staff = runtime.S.st[job.stages[index].role] || 0;
  const choice = friendlyRosterOption(job.kind, index,
    { id: quote.optionId, label: quote.choice, description: quote.description });
  const priority = friendlyRosterPriority(
    { id: quote.priorityId, label: quote.priority, description: '' });
  const estimated = staff ? 'Depends on other work and your team’s speed' : 'Waiting for staff';
  quotePanel.innerHTML = '<h3>Your choice</h3><b>' + esc(choice.label) +
    ' · ' + esc(priority.label) + '</b>' +
    '<p class="roster-choice-summary">' + esc(choice.description) + '</p>' +
    roleDescription(item, quote.characterRole ?? item.role) +
    '<div class="design-quote-metrics"><div><span>Extra cost</span><strong>' + $f(cost) +
    '</strong></div><div><span>Completion</span><strong>' + esc(estimated) +
    '</strong></div></div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' +
    (affordable ? 'Money left after approval: ' + $f(projectCash(runtime.S) - cost) :
      'Need ' + $f(cost - projectCash(runtime.S)) + ' more to approve this configuration.') + '</p>' +
    stageReconfigurationSummary(quote) +
    (!staff ? '<p class="bad">This step needs a specialist. Hire someone in HR → Recruitment to make progress.</p>' : '') +
    '<details class="roster-advanced-summary"><summary>See detailed effects and workload</summary>' +
    '<div class="design-quote-metrics"><div><span>Stage workload</span><strong>' +
    amount(quote.need) + ' pts</strong><small>Base: ' + amount(quote.baseNeed) +
    ' pts</small></div><div><span>Total item budget</span><strong>' +
    $f((item.productionCost ?? item.cost ?? 0) + cost) + '</strong></div></div>' +
    '<div class="design-effects">' + qualityChips(quote.quality) + '</div>' +
    qualityPriorityPreview(job, quote.priorityId) +
    '' +
    rosterQualityPanel(item, { quality: quote.projectedQuality, planned: true,
      characterRole: quote.characterRole }) + '</details>';
  if (approve) {
    approve.disabled = !affordable || unchanged;
    approve.textContent = quote.revision ? 'Apply changes' : 'Approve step';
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
      '<p class="mu">This item keeps its original stats.</p></div>';
  }
  const impact = planned ? projectedRosterImpact(scores) : rosterImpact(item);
  return '<section class="roster-quality-panel"><h3>' + (planned ? 'Projected release quality' : 'Release quality') +
    '</h3><p class="mu">Visuals affect banner sales; combat and polish affect satisfaction.</p>' +
    roleDescription(item, characterRole) +
    '<div class="roster-quality-grid">' + Object.entries(ROSTER_QUALITIES).map(([key, label]) => {
      const value = amount(scores[key] ?? 60);
      return '<div><span>' + esc(label) + '</span><b>' + value + '<small>/100</small></b>' +
        bars(value, 100, '') + '</div>';
    }).join('') + '</div><div class="design-effects">' + effectChips(impact) + '</div>' +
    (planned ? '<p class="mu">Based on your choices' + (quality ? ' and the option shown here' : '') +
      '. Final quality may change as you finish each step.</p>' : '') +
    '<p class="mu">Looks affect banner sales. Combat and polish affect player satisfaction.</p>' +
    '<small class="mu">Possible impact: up to ±25% banner sales and ±6 satisfaction.</small></section>';
}

function rosterStageSummary(stage, job, index) {
  const role = stage.characterRole ? '<small>Combat role: <b>' + esc(stage.characterRole) + '</b></small>' : '';
  const revisions = stage.revisions ? '<small class="mu">Reconfigured ' + esc(stage.revisions) + ' time' + (stage.revisions === 1 ? '' : 's') +
    ' · ' + amount(stage.reworkWork || 0) + ' added rework pts</small>' : '';
  if (!stage.design) return role + (stage.choice ? '<small class="mu">Earlier work was kept at no extra cost.</small>' : '');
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
  const icon = item.t?.[1] === 'w' ? frameworkIcon(runtime.S.framework,'types',item.type) :
    frameworkIcon(runtime.S.framework,'elements',item.element);
  return '<article class="ch roster-card r' + item.r + '"><div class="roster-card-heading">' +
    itemArt(runtime.S,item,{icon}) + '<div><h3>' + esc(item.n) + '</h3><span class="mu">' + '★'.repeat(item.r) + ' · ' +
    (item.t?.[1] === 'w' ? 'Weapon' : 'Character') + '</span></div></div>' +
    '<p class="roster-profile">' + [item.t?.[1] === 'w' ? '' : frameworkIconLabel(runtime.S.framework,'elements',item.element), frameworkIconLabel(runtime.S.framework,'types',item.type)].filter(Boolean).map(esc).join(' · ') + '</p>' +
    roleDescription(item) +
    (synergyLabel(runtime.S.items,item)?'<p class="roster-signature-tag">'+esc(synergyLabel(runtime.S.items,item))+'</p>':'')+
    (item.t?.endsWith('c') && signatureWeaponForCharacter(runtime.S,item.id) ?
      '<p class="roster-signature-tag">✦ Signature: ' +
      esc(signatureWeaponForCharacter(runtime.S,item.id).n) + '</p>' : '') +
    (signatureWeaponTarget(runtime.S, item) ? '<p class="roster-signature-tag">✦ Signature weapon for ' +
      esc(signatureWeaponTarget(runtime.S, item).n) + '</p>' : '') +
    '<div class="roster-card-status"><b class="' + (item.done ? 'ok' : !active?.approved ? 'roster-waiting' : '') + '">' + esc(status) +
    '</b><span>' + Math.floor(progress.percent) + '%</span></div>' + bars(progress.percent, 100, 'roster:' + item.id) +
    (active ? '<p class="mu">Stage ' + (progress.index + 1) + ': ' + esc(active.name) + '<br>' +
      'Assigned to: ' + esc(ROLE[active.role]) + '<br>' + amount(progress.prog) + ' / ' + amount(progress.need) + ' pts</p>' :
      '<p class="mu">Power ' + amount(item.pw || 0) + ' · ' + amount(progress.need) + ' work points delivered</p>') +
    (item.done ? '<div class="design-effects">' + effectChips(impact) + '</div>' : '') +
    (active?.qualityTest?.status === 'rework' ? stageQualityFeedback(runtime.S.jobs[rosterJobKey(item.id)], progress.index) : '') +
    (item.releasePending ? '<p class="mu">Add this finished member to an update before featuring them in a banner.</p><button class="bt" onclick="selectLiveTab(\'releases\')">Plan release</button>' : '') +
    '<div class="roster-card-actions">' +
      (canEditCommission(runtime.S,item) ? '<button class="bt" type="button" data-edit-commission="' + item.id +
        '" onclick="editRosterCommission(' + item.id + ')">Edit commission</button>' : '') +
      (active && canConfigureRoster(runtime.S, item.id, progress.index) ?
      '<button class="bt ' + (active.approved ? '' : 'on') + '" onclick="' +
      (active.approved ? 'reconfigureRosterItem(' : 'configureRosterStage(') +
      item.id + ',' + progress.index + ')">' +
      (active.approved ? 'Reconfigure stage' : 'Configure stage') + '</button>' : '') +
      '<button class="bt" onclick="rosterDetails(' + item.id + ')">' + (item.done ? 'Quality report' : 'View progress') + '</button></div></article>';
}

export {
  configureRosterStage, refreshRosterStageQuote, approveRosterStageChoice,
  rosterQualityPanel, rosterStageSummary, rosterCard
};
