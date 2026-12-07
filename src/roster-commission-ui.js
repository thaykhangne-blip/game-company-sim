import { developmentCost } from './development-costs.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from './roster-catalog.js';
import { runtime } from './state.js';
import { friendlyRosterOption, friendlyRosterPriority, rosterStageBrief } from './roster-language.js';
import { $f, esc, $ } from './utils.js';
import { advisorButton } from './advisor-ui.js';

const planIds = {
  character: { marker: 'roster-character-plan', prefix: 'roster',
    update: 'refreshCharacterCommissionPlan()' },
  weapon: { marker: 'roster-weapon-plan', prefix: 'roster-weapon',
    update: 'refreshRosterCommissionPlan()' },
  paired: { marker: 'roster-paired-plan', prefix: 'roster-paired',
    update: 'refreshRosterCommissionPlan()' }
};
function rosterCommissionSection(kind = 'character', key = kind, editing = null) {
  const plan = planIds[key], stages = ROSTER_PIPELINES[kind];
  if (!plan || !stages) return '';
  const count = stages.length, title = editing ? 'Production stages' :
    key === 'paired' ? 'Plan all 6 signature weapon steps' :
      'Plan all ' + count + ' development steps';
  return '<fieldset id="' + plan.marker + '" class="config-frame roster-commission-plan">' +
    '<legend><span class="config-step">' + (key === 'character' ? '5' : key === 'weapon' ? '6' : '•') +
      '</span> ' + title + '</legend>' +
    (editing ? '<p class="config-caption">Completed stages are locked. Only the current unfinished stage can be changed. ' +
      'Previously commissioned identity, scope and costs stay intact.</p>' :
      '<p class="config-caption">Choose the approaches for all ' + count + ' stages now. All are approved ' +
      'when you commission; you will not need to open Configure Stage at every step.</p>' +
      '<p class="config-caption">Upgrades cost extra today, but production still moves through each stage ' +
      'in order and must pass quality checks. You may revise the active unfinished stage later.</p>') +
    (editing ? '' : '<div class="roster-commission-presets">' + advisorButton('roster-plan', key) +
    '<label for="' + plan.prefix + '-plan-preset">' +
    '<b>Quick setup — apply to all ' + count + ' stages</b>' +
    '<select id="' + plan.prefix + '-plan-preset" onchange="applyRosterCommissionPreset(\'' + key + '\', this.value)">' +
    '<option value="balanced">Balanced (included, no extra cost)</option>' +
    '<option value="quality">Better gameplay &amp; polish</option>' +
    '<option value="collector">More collectible</option>' +
    '<option value="fast">Finish sooner</option></select></label>' +
    '<small>Start with one preset, then open any step below to customize it.</small></div>') +
    '<div class="roster-commission-steps">' +
    stages.map((stage, index) => {
      const saved = editing?.job?.stages?.[index];
      const choice = stage.options.find(entry => entry.id === saved?.design?.optionId) || stage.options[0];
      const priorityId = ROSTER_PRIORITIES.some(entry => entry.id === saved?.design?.priorityId) ?
        saved.design.priorityId : 'balanced';
      const locked = !!editing && index !== editing.index;
      const badge = !editing ? '' : index < editing.index ? ' · Complete · locked' :
        index > editing.index ? ' · Upcoming · locked' : ' · Current stage';
      const priorities = ROSTER_PRIORITIES.map(entry => friendlyRosterPriority(entry));
      return '<details class="roster-commission-step"' + (index === (editing?.index ?? 0) ? ' open' : '') + '>' +
        '<summary><span class="roster-commission-number">' + (index + 1) + '</span>' +
        '<span><strong>' + esc(stage.name) + '</strong><small>' +
        esc(rosterStageBrief(kind, index, stage.brief)) + esc(badge) + '</small></span></summary>' +
        '<div class="roster-commission-fields">' +
        (editing ? '' : advisorButton('roster-step', key + ':' + index)) +
        '<label for="' + plan.prefix + '-plan-option-' + index + '">What should we focus on?' +
        '<select id="' + plan.prefix + '-plan-option-' + index + '" onchange="' + plan.update +
          '"' + (locked ? ' disabled' : '') + '>' +
        stage.options.map(entry => {
          const friendly = friendlyRosterOption(kind, index, entry);
          return '<option value="' + esc(entry.id) + '"' + (entry.id === choice.id ? ' selected' : '') +
            '>' + esc(friendly.label) + (entry.cost ? ' (+' + $f(developmentCost(runtime.S, entry.cost)) + ')' : ' (included)') +
            '</option>';
        }).join('') + '</select></label>' +
        '<p id="' + plan.prefix + '-plan-option-help-' + index +
          '" class="config-caption" aria-live="polite">' +
          esc(friendlyRosterOption(kind, index, choice).description) + '</p>' +
        '<label for="' + plan.prefix + '-plan-priority-' + index + '">How should the team deliver it?' +
        '<select id="' + plan.prefix + '-plan-priority-' + index + '" onchange="' + plan.update +
          '"' + (locked ? ' disabled' : '') + '>' +
        priorities.map(entry => '<option value="' + esc(entry.id) + '"' +
          (entry.id === priorityId ? ' selected' : '') + '>' +
          esc(entry.label) + (entry.cost ? ' (+' + $f(developmentCost(runtime.S, entry.cost)) + ')' : ' (included)') +
          '</option>').join('') + '</select></label>' +
        '<p id="' + plan.prefix + '-plan-priority-help-' + index +
          '" class="config-caption" aria-live="polite">' +
          esc(priorities.find(entry => entry.id === priorityId).description) + '</p>' +
        '</div></details>';
    }).join('') + '</div>' +
    '<div class="roster-commission-note" id="' + plan.prefix +
      '-plan-total" aria-live="polite">' +
      (editing ? 'Only the current unfinished step may change. Earlier approvals remain locked.' :
        count + ' development stages approved at commission · Optional upgrades cost extra.') +
      '</div></fieldset>';
}
function readRosterCommissionPlan(kind = 'character', key = kind) {
  const plan = planIds[key];
  if (!plan || !$('#' + plan.marker) || !ROSTER_PIPELINES[kind]) return null;
  return ROSTER_PIPELINES[kind].map((stage, index) => ({
    optionId: $('#' + plan.prefix + '-plan-option-' + index)?.value,
    priorityId: $('#' + plan.prefix + '-plan-priority-' + index)?.value
  }));
}
function refreshRosterCommissionExplanations(kind = 'character', key = kind, editing = false) {
  const plan = planIds[key];
  if (!plan || !$('#' + plan.marker) || !ROSTER_PIPELINES[kind]) return false;
  let extraCost = 0;
  for (const [index, stage] of ROSTER_PIPELINES[kind].entries()) {
    const option = stage.options.find(entry =>
      entry.id === $('#' + plan.prefix + '-plan-option-' + index)?.value);
    const priority = ROSTER_PRIORITIES.find(entry =>
      entry.id === $('#' + plan.prefix + '-plan-priority-' + index)?.value);
    if (!option || !priority) return false;
    const optionHelp = $('#' + plan.prefix + '-plan-option-help-' + index);
    const priorityHelp = $('#' + plan.prefix + '-plan-priority-help-' + index);
    if (optionHelp) optionHelp.textContent = friendlyRosterOption(kind, index, option).description;
    if (priorityHelp) priorityHelp.textContent = friendlyRosterPriority(priority).description;
    extraCost += developmentCost(runtime.S, option.cost + priority.cost);
  }
  const total = $('#' + plan.prefix + '-plan-total');
  if (total) total.textContent = editing ?
    'Earlier stages are locked. Changes to the current step are quoted below.' :
    ROSTER_PIPELINES[kind].length + ' development stages approved at commission · Extra stage choices: ' +
    $f(extraCost) + ' (included in the total upfront cost)';
  return true;
}
const characterCommissionSection = () => rosterCommissionSection('character', 'character');
const weaponCommissionSection = () => rosterCommissionSection('weapon', 'weapon');
const pairedWeaponCommissionSection = () => rosterCommissionSection('weapon', 'paired');
const readCharacterCommissionPlan = () => readRosterCommissionPlan('character', 'character');
const refreshCharacterCommissionExplanations = () =>
  refreshRosterCommissionExplanations('character', 'character');

export { rosterCommissionSection, characterCommissionSection, weaponCommissionSection,
  pairedWeaponCommissionSection, readRosterCommissionPlan, readCharacterCommissionPlan,
  refreshRosterCommissionExplanations, refreshCharacterCommissionExplanations };
