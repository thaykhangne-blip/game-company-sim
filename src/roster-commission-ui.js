import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from './roster-catalog.js';
import { friendlyRosterOption, friendlyRosterPriority, rosterStageBrief } from './roster-language.js';
import { $f, esc, $ } from './utils.js';

function characterCommissionSection() {
  return '<fieldset id="roster-character-plan" class="config-frame roster-commission-plan">' +
    '<legend><span class="config-step">5</span> Plan all 8 development steps</legend>' +
    '<p class="config-caption">Choose how your hero will be created from start to finish. ' +
    'All eight steps will be approved when you commission the hero, so you will not need ' +
    'to open Configure Stage for each step.</p>' +
    '<p class="config-caption">Optional approaches and priorities add to the cost paid today. ' +
    'Production still progresses one step at a time, with staff and quality checks required. ' +
    'You can revise the current unfinished step later if you change your mind.</p>' +
    '<div class="roster-commission-steps">' +
    ROSTER_PIPELINES.character.map((stage, index) => {
      const pick = stage.options[0];
      const priorities = ROSTER_PRIORITIES.map(priority => friendlyRosterPriority(priority));
      return '<details class="roster-commission-step"' + (index === 0 ? ' open' : '') + '>' +
        '<summary><span class="roster-commission-number">' + (index + 1) + '</span>' +
        '<span><strong>' + esc(stage.name) + '</strong><small>' +
        esc(rosterStageBrief('character', index, stage.brief)) + '</small></span></summary>' +
        '<div class="roster-commission-fields">' +
        '<label for="roster-plan-option-' + index + '">What should we focus on?' +
        '<select id="roster-plan-option-' + index + '" onchange="refreshCharacterCommissionPlan()">' +
        stage.options.map(option => {
          const friendly = friendlyRosterOption('character', index, option);
          return '<option value="' + esc(option.id) + '"' + (option.id === pick.id ? ' selected' : '') +
            '>' + esc(friendly.label) + (option.cost ? ' (+' + $f(option.cost) + ')' : ' (included)') +
            '</option>';
        }).join('') + '</select></label>' +
        '<p id="roster-plan-option-help-' + index + '" class="config-caption" aria-live="polite">' +
        esc(friendlyRosterOption('character', index, pick).description) + '</p>' +
        '<label for="roster-plan-priority-' + index + '">How should the team deliver it?' +
        '<select id="roster-plan-priority-' + index + '" onchange="refreshCharacterCommissionPlan()">' +
        priorities.map(priority => '<option value="' + esc(priority.id) + '"' +
          (priority.id === 'balanced' ? ' selected' : '') + '>' +
          esc(priority.label) + (priority.cost ? ' (+' + $f(priority.cost) + ')' : ' (included)') +
          '</option>').join('') + '</select></label>' +
        '<p id="roster-plan-priority-help-' + index + '" class="config-caption" aria-live="polite">' +
        esc(priorities.find(priority => priority.id === 'balanced').description) + '</p>' +
        '</div></details>';
    }).join('') +
    '</div><div class="roster-commission-note" id="roster-plan-total" aria-live="polite">' +
    '8 stages included at standard cost · You can upgrade individual steps above.</div></fieldset>';
}

function readCharacterCommissionPlan() {
  if (!$('#roster-character-plan')) return null;
  return ROSTER_PIPELINES.character.map((stage, index) => {
    const optionId = $('#roster-plan-option-' + index)?.value;
    const priorityId = $('#roster-plan-priority-' + index)?.value;
    return { optionId, priorityId };
  });
}

function refreshCharacterCommissionExplanations() {
  if (!$('#roster-character-plan')) return false;
  let extraCost = 0;
  for (const [index, stage] of ROSTER_PIPELINES.character.entries()) {
    const option = stage.options.find(entry => entry.id === $('#roster-plan-option-' + index)?.value);
    const priority = ROSTER_PRIORITIES.find(entry =>
      entry.id === $('#roster-plan-priority-' + index)?.value);
    if (!option || !priority) return false;
    const optionHelp = $('#roster-plan-option-help-' + index);
    const priorityHelp = $('#roster-plan-priority-help-' + index);
    if (optionHelp) optionHelp.textContent = friendlyRosterOption('character', index, option).description;
    if (priorityHelp) priorityHelp.textContent = friendlyRosterPriority(priority).description;
    extraCost += option.cost + priority.cost;
  }
  const total = $('#roster-plan-total');
  if (total) total.textContent = '8 development stages approved at commission · Extra stage choices: ' +
    $f(extraCost) + ' (paid with the base creation cost)';
  return true;
}

export { characterCommissionSection, readCharacterCommissionPlan,
  refreshCharacterCommissionExplanations };
