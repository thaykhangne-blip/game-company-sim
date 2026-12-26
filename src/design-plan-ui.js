import { projectCash } from './company-resources.js';
// One modal, one consultation (optional), and one approval per production pipeline.
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { modal, R, hud } from './ui.js';
import { advisorStatus, recommendStage } from './advisor-engine.js';
import { pendingDesignStages, strategyDesignChoices, quoteDesignPlan, approveDesignPlan,
  quoteProjectDesigns, approveProjectDesigns } from './design-plan.js';

const session = { key: null, state: null };
const strategies = [
  ['balanced', 'Balanced', 'Budget-friendly baseline'],
  ['quality', 'Player first', 'Focus on satisfaction'],
  ['collector', 'Collection appeal', 'Favor banner sales'],
  ['fast', 'Faster delivery', 'Reduce production work']
];

export function reviewLaunchDesigns() {
  return reviewProjectDesigns(null);
}
export function reviewUpdateDesigns(id) {
  const plan=runtime.S.releasePlans?.find(row=>row.id===id);
  return !!plan && reviewProjectDesigns(plan);
}
function reviewProjectDesigns(plan) {
  const state=runtime.S,game=state.g;
  const quality=(plan?plan.executive:state.executivePlanning?.launch)?.directives?.quality;
  let preview=quoteProjectDesigns(state,quality==='polish'?'quality':quality==='speed'?'fast':'balanced',plan);
  if(!preview)return false;
  const rows=()=>'<dl class="launch-ledger">'+preview.plans.map(plan=>
    '<div><dt>'+esc(state.jobs[plan.key].lb)+' · '+plan.count+(plan.count===1?' stage':' stages')+
    '</dt><dd>'+Number((plan.work-state.jobs[plan.key].prog).toFixed(1))+' WP · '+$f(plan.cost)+'</dd></div>'
  ).join('')+'<div><dt><strong>'+preview.count+' stages</strong></dt><dd><strong>'+$f(preview.cost)+
    '</strong></dd></div></dl><small class="mu">Project funds · '+$f(projectCash(state))+'</small>';
  const body='<label class="config-field">Production strategy<select id="launch-design-strategy">'+
    strategies.map(([id,label,description])=>'<option value="'+id+'"'+(id===preview.strategy?' selected':'')+'>'+
      label+' · '+description+'</option>').join('')+'</select></label>'+
    '<div id="launch-design-quote" aria-live="polite">'+rows()+'</div>'+
    '<p class="mu">Applies to unapproved stages only. Your team still builds and tests each stage.</p>'+
    '<p id="launch-design-error" class="bad" role="alert"></p>';
  modal('Plan remaining stages',body,[['Approve stages',()=>{
    if(runtime.S!==state || state.g!==game)return;
    const result=approveProjectDesigns(state,preview,plan);
    if(!result.ok){
      $('#launch-design-error').textContent=result.error;
      return false;
    }
    R();hud();
  }],['Cancel',()=>{}]],'design-dialog config-dialog');
  const selector=$('#launch-design-strategy');
  if(selector)selector.onchange=()=>{
    preview=quoteProjectDesigns(state,selector.value,plan);
    $('#launch-design-quote').innerHTML=preview?rows():'';
    $('#launch-design-error').textContent='';
  };
  return true;
}

function planFields(key) {
  const pending = pendingDesignStages(runtime.S, key);
  if (!pending.length) return [];
  return pending.map(({ index }) => ({
    index, optionId: $('#design-plan-option-' + index)?.value,
    priorityId: $('#design-plan-priority-' + index)?.value
  }));
}
function designPlanRows(key, choices) {
  const selected = new Map(choices.map(choice => [choice.index, choice]));
  return pendingDesignStages(runtime.S, key).map(({ index, stage, catalog }) => {
    const choice = selected.get(index);
    return '<div class="design-plan-stage"><div><strong>' + (index + 1) + '. ' +
      esc(stage.name) + '</strong><small>Preapprove this stage; production still happens in sequence</small></div>' +
      '<label>Approach<select id="design-plan-option-' + index + '" onchange="refreshDesignPlan()">' +
      catalog.options.map(option => '<option value="' + esc(option.id) + '"' +
        (option.id === choice?.optionId ? ' selected' : '') + '>' + esc(option.label) +
        '</option>').join('') + '</select></label>' +
      '<label>Delivery<select id="design-plan-priority-' + index + '" onchange="refreshDesignPlan()">' +
      [
        ['balanced', 'Balanced'], ['player-care', 'Player first'],
        ['collector-focus', 'Collector focus'], ['fast-delivery', 'Faster']
      ].map(([id, label]) => '<option value="' + id + '"' +
        (id === choice?.priorityId ? ' selected' : '') + '>' + label +
        '</option>').join('') + '</select></label></div>';
  }).join('');
}
function configureDesignPlan(key) {
  if (!pendingDesignStages(runtime.S, key).length) return false;
  const job = runtime.S.jobs[key];
  session.key = key;
  session.state = runtime.S;
  const choices = strategyDesignChoices(runtime.S, key, 'balanced');
  const body = '<section id="design-plan-editor" data-key="' + esc(key) + '">' +
    '' +
    '<label for="design-plan-strategy"><strong>Production strategy</strong></label><small class="mu">Applies to all unfinished stages.</small>' +
    '<select id="design-plan-strategy" onchange="applyDesignPlanStrategy(this.value)">' +
    strategies.map(([id, label, description]) => '<option value="' + id + '">' +
      label + ' · ' + description + '</option>').join('') + '</select>' +
    '<div class="workspace-actions"><button type="button" class="bt advisor-call" onclick="consultDesignPlanAdvisor()">✦ Consult advisor for all stages</button></div>' +
    '<p id="design-plan-advisor-note" class="mu" role="status">' +
      (advisorStatus(runtime.S).hired ? 'Advisor consultation is optional.' :
        'Hire one Game advisor in Recruitment to unlock tailored suggestions. Manual configuration works without one.') +
    '</p>' +
    '<details class="design-plan-details"><summary>Customize each stage (optional)</summary>' +
    '<div class="design-plan-stage-list">' + designPlanRows(key, choices) + '</div></details>' +
    '<div id="design-plan-quote" class="design-quote" aria-live="polite"></div>' +
    '<p id="design-plan-error" class="bad" role="alert"></p></section>';
  modal('Configure all stages: ' + esc(job.lb), body, [
    ['Approve entire plan', () => confirmDesignPlan(key)],
    ['Cancel', () => {}]
  ], 'design-dialog design-plan-dialog');
  refreshDesignPlan();
  return true;
}
function applyPlanChoices(choices) {
  if (!session.key || runtime.S !== session.state ||
      choices.length !== pendingDesignStages(runtime.S, session.key).length) return false;
  for (const choice of choices) {
    const option = $('#design-plan-option-' + choice.index);
    const priority = $('#design-plan-priority-' + choice.index);
    if (!option || !priority || ![...option.options].some(item => item.value === choice.optionId) ||
        ![...priority.options].some(item => item.value === choice.priorityId)) return false;
  }
  for (const choice of choices) {
    $('#design-plan-option-' + choice.index).value = choice.optionId;
    $('#design-plan-priority-' + choice.index).value = choice.priorityId;
  }
  return refreshDesignPlan();
}
function applyDesignPlanStrategy(strategy) {
  const choices = strategyDesignChoices(runtime.S, session.key, strategy);
  return choices ? applyPlanChoices(choices) : false;
}
function consultDesignPlanAdvisor() {
  if (!session.key || runtime.S !== session.state || !$('#design-plan-editor')) return false;
  const status = advisorStatus(runtime.S);
  const note = $('#design-plan-advisor-note');
  if (!status.hired) {
    if (note) note.textContent = 'Hire a Game advisor in Recruitment before consulting. You can still choose your own strategy.';
    return false;
  }
  const pending = pendingDesignStages(runtime.S, session.key);
  let remaining = projectCash(runtime.S);
  const choices = [];
  for (const { index, key } of pending) {
    const choice = recommendStage(runtime.S, key, Math.max(0, remaining / (pending.length - choices.length)));
    if (!choice) {
      if (note) note.textContent = 'Your advisor could not produce an affordable full plan. Try Balanced.';
      return false;
    }
    choices.push({ index, optionId: choice.optionId, priorityId: choice.priorityId });
    remaining -= choice.cost;
  }
  const ok = applyPlanChoices(choices);
  if (ok) {
    const strategy = $('#design-plan-strategy');
    if (strategy) strategy.selectedIndex = -1;
    if (note) note.textContent = status.advisor.name + ' (skill ' + status.skill +
      '/5) suggested all ' + choices.length + ' stages. Review the preview and approve once; consulting does not spend money.';
  }
  return ok;
}
function refreshDesignPlan() {
  if (!session.key || runtime.S !== session.state || !$('#design-plan-editor')) return false;
  const quote = quoteDesignPlan(runtime.S, session.key, planFields(session.key));
  const output = $('#design-plan-quote');
  const button = $('#md .modal-actions button');
  if ($('#design-plan-error')) $('#design-plan-error').textContent = '';
  if (!quote) {
    if (output) output.textContent = 'Select valid approaches for each unfinished stage.';
    if (button) button.disabled = true;
    return false;
  }
  const affordable = projectCash(runtime.S) >= quote.cost;
  if (output) output.innerHTML = '<h3>Complete pipeline preview</h3>' +
    '<p><b>' + quote.count + ' stages configured together</b></p>' +
    '<div class="design-quote-metrics"><div><span>One-time design cost</span><strong>' +
    $f(quote.cost) + '</strong></div><div><span>Total pipeline work</span><strong>' +
    Math.round(quote.work * 100) / 100 + ' pts</strong></div></div>' +
    '<p class="design-effects">Satisfaction ' + (quote.satisfaction >= 0 ? '+' : '') +
    quote.satisfaction + ' · Banner sales ' + (quote.sales >= 0 ? '+' : '') +
    quote.sales + '% (before global caps)</p>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' +
    (affordable ? 'Cash after approval: ' + $f(projectCash(runtime.S) - quote.cost) :
      'Insufficient funds: need ' + $f(quote.cost - projectCash(runtime.S)) + ' more.') + '</p>';
  if (button) button.disabled = !affordable;
  return affordable;
}
function confirmDesignPlan(key) {
  if (key !== session.key || runtime.S !== session.state || !$('#design-plan-editor')) return false;
  const result = approveDesignPlan(runtime.S, key, planFields(key));
  if (!result.ok) {
    if ($('#design-plan-error')) $('#design-plan-error').textContent = result.error;
    return false;
  }
  session.key = null;
  session.state = null;
  R();
  hud();
  return true;
}

export { configureDesignPlan, refreshDesignPlan, applyDesignPlanStrategy, consultDesignPlanAdvisor };
