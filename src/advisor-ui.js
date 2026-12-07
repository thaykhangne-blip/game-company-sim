import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { RO, ASP } from './config.js';
import { stageDesignKey } from './design.js';
import { marketTrend } from './market-model.js';
import { quoteRosterCommissionPlan } from './roster-commission-plan.js';
import { ROSTER_PIPELINES } from './roster-catalog.js';
import { advisorStatus, recommendStage, recommendRosterStage, recommendRosterPlan,
  recommendConcept, recommendInvestment, recommendCampaign, recommendGacha,
  recommendUpdate, recommendFramework, recommendSavings, recommendPacks,
  recommendBannerLineup } from './advisor-engine.js';

let lastAdvice = null;
const tabName = key => ({
  stage: 'development design', 'roster-stage': 'roster development',
  roster: 'roster creation', 'roster-plan': 'roster production', 'roster-step': 'roster stage',
  gacha: 'gacha economy', framework: 'combat framework', banner: 'banner planning',
  release: 'release planning', packs: 'microtransactions', theme: 'world theme',
  mechanics: 'RPG mechanics', investment: 'studio investment',
  marketing: 'launch marketing', updates: 'live content',
  savings: 'finance savings', research: 'research'
})[key] || 'studio planning';

function advisorModalContext(body) {
  if (typeof body !== 'string') return null;
  if (body.includes('id="stage-config"')) return 'stage';
  if (body.includes('id="roster-stage-config"')) return 'roster-stage';
  if (body.includes('id="roster-draft"')) return 'roster';
  if (body.includes('id="gc"')) return 'gacha';
  if (body.includes('id="framework-package"')) return 'framework';
  if (body.includes('id="banner-editor"')) return 'banner';
  if (body.includes('id="release-plan-editor"')) return 'release';
  if (body.includes('class="economy-pack-editor-grid"')) return 'packs';
  return null;
}
function advisorButton(context, target = '') {
  const id = String(context || ''), arg = String(target || '');
  if (!/^[a-z-]+$/.test(id) || !/^[a-zA-Z0-9:_-]*$/.test(arg)) return '';
  return '<div class="advisor-mini"><button type="button" class="bt advisor-call" onclick="askStudioAdvisor(\'' +
    id + '\',\'' + arg + '\')">✦ Ask advisor</button></div>';
}
function advisorToolbar(context, target = '') {
  const available = advisorStatus(runtime.S);
  return '<section class="advisor-toolbar" data-advisor-context="' + esc(context) + '">' +
    '<div><strong>✦ Game design advisor</strong><small>' + (available.hired ?
      esc(available.advisor.name) + ' · Skill ' + available.skill + '/5 (' + available.level + ')' :
      'Hire a Game advisor in HR → Recruitment to unlock suggestions') + '</small></div>' +
    '<button type="button" class="bt advisor-call" onclick="askStudioAdvisor(\'' +
      esc(context) + '\',\'' + esc(target) + '\')">' +
      (available.hired ? 'Get a suggestion' : 'How to unlock advice') + '</button></section>' +
    '<div id="advisor-result" class="advisor-result" aria-live="polite"></div>';
}
function inlineAdvisor(context, target = '') {
  return '<div class="advisor-inline" data-advisor-inline="' + esc(context) + '">' +
    advisorButton(context, target) +
    '<div id="advisor-result-' + esc(context) + (target ? '-' + esc(target) : '') +
      '" class="advisor-result" aria-live="polite"></div></div>';
}
function advicePanel(context, target = '') {
  return $('#advisor-result-' + context + (target ? '-' + target : '')) || $('#advisor-result');
}
const skillNote = status => 'Skill ' + status.skill + '/5 · ' + status.level +
  (status.advisor.trained ? ' (training reduces current judgement)' : '');
function dataFromDraft(state, context, target = '') {
  if (context === 'stage') {
    const panel = $('#stage-config'), index = Number(panel?.dataset?.stageIndex);
    const key = panel?.dataset?.jobKey;
    return panel && state.jobs?.[key] ?
      { key, index, recommendation: recommendStage(state, stageDesignKey(key, state.jobs[key], index)) } : null;
  }
  if (context === 'roster-stage') {
    const panel = $('#roster-stage-config'), index = Number(panel?.dataset?.stageIndex);
    const id = Number(panel?.dataset?.itemId), job = state.jobs?.['r:' + id];
    return job ? { id, index,
      recommendation: recommendRosterStage(state, job.kind, index) } : null;
  }
  if (context === 'roster' || context === 'roster-plan' || context === 'roster-step') {
    const draft = $('#roster-draft'), type = draft?.dataset?.rosterType;
    if (!draft || !RO[type]) return null;
    const parsedStep = context === 'roster-step' ? /^(character|weapon|paired):(\d+)$/.exec(target) : null;
    const key = context === 'roster' ? (type[1] === 'c' ? 'character' : 'weapon') :
      parsedStep ? parsedStep[1] : target;
    if (!['character', 'weapon', 'paired'].includes(key) ||
      (key === 'paired' && !$('#r-add-signature')?.checked)) return null;
    const kind = key === 'character' ? 'character' : 'weapon';
    const base = RO[type][2] + (key === 'paired' ? RO[type[0] + 'w'][2] :
      $('#r-add-signature')?.checked ? RO[type[0] + 'w'][2] : 0);
    const budget = Math.max(0, state.cash - base);
    if (context === 'roster-step') {
      if (!parsedStep) return null;
      const stageKey = parsedStep[1], stageIndex = Number(parsedStep[2]);
      const targetKind = stageKey === 'paired' ? 'weapon' : stageKey;
      return Number.isInteger(stageIndex) ? { kind: targetKind, key: stageKey,
        index: stageIndex, recommendation: recommendRosterStage(state, targetKind, stageIndex, budget) } : null;
    }
    return { kind, key, recommendation: recommendRosterPlan(state, kind, budget) };
  }
  if (context === 'theme' || context === 'mechanics')
    return { recommendation: recommendConcept(state, context) };
  if (context === 'investment') {
    if (!ASP.some(([id]) => id === target)) return null;
    return { recommendation: recommendInvestment(state, target) };
  }
  if (context === 'marketing') return { recommendation: recommendCampaign(state) };
  if (context === 'updates') return { recommendation: recommendUpdate(state) };
  if (context === 'framework') return { recommendation: recommendFramework(state) };
  if (context === 'gacha') return { recommendation: recommendGacha(state) };
  if (context === 'packs') {
    if (!$('#economy-pack-editor-grid') && !document.querySelector?.('.economy-pack-editor-grid')) return null;
    const packs = [...document.querySelectorAll('.economy-pack-editor')].map(element => ({
      id: element.dataset.packId, price: Number($('#pack-' + element.dataset.packId + '-price')?.value)
    }));
    return { recommendation: recommendPacks(state, packs) };
  }
  if (context === 'savings') return { recommendation: recommendSavings(state) };
  if (context === 'banner') {
    if (!$('#banner-editor')) return null;
    const kind = $('#banner-kind')?.value || 'standard';
    return { recommendation: recommendBannerLineup(state, kind) };
  }
  if (context === 'release') {
    if (!$('#release-plan-editor')) return null;
    return { recommendation: { week: Math.floor(state.d / 7) + 3,
      reason: 'Give the team at least two weeks for integration and QA. Adjust the release date to the actual content readiness before publication.' } };
  }
  if (context === 'research') {
    return { recommendation: { name: 'Research player-requested content',
      reason: 'Market trends currently favor ' + marketTrend(state.d).contentLabel.toLowerCase() +
      '. Unlock its related research prerequisite before committing an update.' } };
  }
  return null;
}
function summarize(context, data) {
  const r = data.recommendation;
  if (context === 'stage' || context === 'roster-stage' || context === 'roster-step') {
    return { title: r.optionName + ' · ' + r.priorityName, reason: r.reason,
      details: 'Extra cost ' + $f(r.cost) + ' · Work multiplier ' +
        r.needMultiplier.toFixed(2) + '×. ' +
        (r.accurate ? 'This ranks well against the known design metrics.' :
          'This may not be the strongest trade-off; compare alternatives.') };
  }
  if (context === 'roster' || context === 'roster-plan')
    return { title: 'Plan all ' + r.stages.length + ' ' + data.kind + ' steps',
      reason: r.reason, details: 'Extra stage charges: ' + $f(r.extraCost) +
        '. All choices remain editable before commissioning.' };
  if (context === 'gacha')
    return { title: 'Player-friendly gacha design',
      reason: r.reason, details: 'Suggested: ' + r.cost + ' currency/pull · 5★ ' +
        r.rate + '% · 4★ ' + r.mid + '% · pity ' + r.pity + '.' };
  if (context === 'packs') return { title: 'Adjust pack value',
    reason: r.reason, details: r.choices.length + ' packs can be updated in the editor without saving them yet.' };
  if (context === 'theme' || context === 'mechanics')
    return { title: r.name, reason: r.reason, details: '' };
  if (context === 'investment')
    return { title: r.label + ' investment', reason: r.reason,
      details: 'Proposed allocation: ' + $f(r.cost) + '.' };
  if (context === 'marketing') return { title: r.name, reason: r.reason,
    details: 'Recommended campaign only. Choose and commit it separately to pay.' };
  if (context === 'updates') return { title: r.name, reason: r.reason,
    details: 'Estimated commission: ' + $f(r.cost) + ' · ' + r.need + ' work points.',
    steps: r.steps || [], nextTab: r.nextTab };
  if (context === 'framework') return { title: r.name, reason: r.reason,
    details: 'Loading a preset only fills the current editor. Saving remains manual.' };
  if (context === 'savings') return { title: 'Set aside ' + $f(r.amount),
    reason: r.reason, details: 'Deposit/withdraw remains a separate manual confirmation.' };
  if (context === 'banner') return {
    title: r.pool.length ? r.bannerType + ' · ' + r.name : r.bannerType + ' · roster needed',
    reason: r.reason,
    details: r.poolNames.length ? 'Suggested lineup: ' + r.poolNames.join(' · ') + '.' :
      'There are no published roster members eligible for this banner.',
    steps: r.steps
  };
  if (context === 'release') return { title: 'Target week ' + r.week,
    reason: r.reason, details: 'This is an editable draft, not a promised release date.' };
  return { title: r.name, reason: r.reason, details: '' };
}
function askStudioAdvisor(context, target = '') {
  const state = runtime.S, status = advisorStatus(state), panel = advicePanel(context, target);
  if (!panel || !state?.g) return false;
  if (!status.hired) {
    lastAdvice = null;
    panel.innerHTML = '<div class="advisor-advice"><b>Advisor required</b>' +
      '<p>Hire a Game advisor from HR → Recruitment. Skills 1–3 are available in weekly candidate lists; ' +
      'HR training can increase skill to 5. Higher skill reduces mistakes when weighing costs, player preferences and quality.</p>' +
      '<button type="button" class="bt" onclick="mclose();selectTrainingTab(\'recruitment\')">Open Recruitment</button></div>';
    return false;
  }
  const data = dataFromDraft(state, context, target);
  if (!data?.recommendation) {
    lastAdvice = null;
    panel.textContent = 'No valid options are available for an advisor to compare right now.';
    return false;
  }
  const recommendation = data.recommendation;
  const text = summarize(context, data);
  // Preview only; no cash movement, design approval or saved-game mutation.
  lastAdvice = { state, context, target, data,
    sourcePanel: panel, sourceUi: state.ui?.tab, skill: status.skill };
  const canApply = !['marketing', 'updates', 'research'].includes(context) &&
    (context !== 'banner' || !!recommendation.pool?.length);
  panel.innerHTML = '<div class="advisor-advice"><div class="advisor-advice-head">' +
    '<b>✦ ' + esc(text.title) + '</b><small>' + esc(status.advisor.name) +
      ' · ' + esc(skillNote(status)) + '</small></div>' +
    '<p>' + esc(text.reason) + '</p>' +
    (text.details ? '<p class="mu">' + esc(text.details) + '</p>' : '') +
    (text.steps?.length ? '<div class="advisor-next-steps"><strong>What to do next</strong><ol>' +
      text.steps.map(step => '<li>' + esc(step) + '</li>').join('') + '</ol></div>' : '') +
    '<div class="advisor-actions">' +
    (context === 'updates' && ['overview','features','events'].includes(text.nextTab) ?
      '<button type="button" class="bt on" onclick="selectLiveTab(\'' + text.nextTab + '\')">Open ' +
      (text.nextTab === 'overview' ? 'Overview' : text.nextTab === 'events' ? 'Events' : 'Features') +
      '</button>' : '') +
    (canApply ? '<button type="button" class="bt on" onclick="applyStudioAdvisor()">Apply to editor</button>' : '') +
    '<span class="mu">Advice only — no changes or purchases are made.</span>' +
    '</div></div>';
  return true;
}
function field(id, value, toggle = false) {
  const el = $('#' + id);
  if (!el || el.disabled) return false;
  if (toggle) el.checked = !!value;
  else el.value = String(value);
  return true;
}
function applyStageFields(optionId, priorityId, context) {
  if (context === 'stage' || context === 'roster-stage') {
    const prefix = context === 'stage' ? 'stage' : 'roster';
    const approach = $('input[name="' + (prefix === 'stage' ? 'stage-approach' : 'roster-approach') +
      '"][value="' + optionId + '"]');
    const priority = $('input[name="' + (prefix === 'stage' ? 'stage-priority' : 'roster-priority') +
      '"][value="' + priorityId + '"]');
    if (!approach || !priority) return false;
    approach.checked = true;
    priority.checked = true;
    if (context === 'stage') window.refreshDesignQuote?.();
    else window.refreshRosterStageQuote?.();
    return true;
  }
  return false;
}
function setPlanChoice(key, index, optionId, priorityId) {
  const prefix = key === 'character' ? 'roster' : key === 'weapon' ? 'roster-weapon' : 'roster-paired';
  return field(prefix + '-plan-option-' + index, optionId) &&
    field(prefix + '-plan-priority-' + index, priorityId);
}
function applyStudioAdvisor() {
  const entry = lastAdvice, state = runtime.S;
  if (!entry || entry.state !== state || !advisorStatus(state).hired ||
      advisorStatus(state).skill !== entry.skill || !entry.sourcePanel?.isConnected) return false;
  const { context, target, data } = entry, r = data.recommendation;
  let ok = false, refresh = null;
  if (context === 'stage' || context === 'roster-stage') ok = applyStageFields(r.optionId, r.priorityId, context);
  else if (context === 'roster' || context === 'roster-plan') {
    ok = r.stages.every((choice, index) => setPlanChoice(data.key, index, choice.optionId, choice.priorityId));
    refresh = () => window.refreshRosterCommissionPlan?.();
  }
  else if (context === 'roster-step') {
    ok = setPlanChoice(data.key, data.index, r.optionId, r.priorityId);
    refresh = () => window.refreshRosterCommissionPlan?.();
  }
  else if (context === 'gacha') {
    ok = field('gp', r.cost) && field('gr', r.rate) &&
      field('gm', r.mid) && field('gh', r.pity) && field('gf', r.featured);
    if (ok) { field('ga', r.access); field('gg', r.featuredGuarantee, true);
      field('gy', r.carry, true); }
  }
  else if (context === 'packs') {
    ok = r.choices.every(choice => field('pack-' + choice.id + '-units', choice.units));
    refresh = () => window.refreshEconomyPacksQuote?.();
  }
  else if (context === 'framework') {
    ok = field('framework-package', r.id);
    refresh = () => window.loadFrameworkPackage?.(r.id);
  }
  else if (context === 'theme' || context === 'mechanics') {
    if (state.ph !== 0) return false;
    const action = context === 'theme' ? window.setGameTheme : window.setGameMechanics;
    ok = typeof action === 'function' && !!action(r.id);
  }
  else if (context === 'investment') {
    if (state.ph !== 0 || !ASP.some(([id]) => id === target)) return false;
    state.inv[target] = r.index; ok = true; window.R?.(); window.hud?.();
  }
  else if (context === 'savings') ok = field('finance-amount', r.amount);
  else if (context === 'banner') {
    const editor = $('#banner-editor'), kind = $('#banner-kind')?.value;
    if (!editor || kind !== r.kind || !r.pool?.length) return false;
    if (['standard', 'beginner'].includes(kind)) {
      const controls = Array.from(document.querySelectorAll?.('#banner-editor-pool input[type="checkbox"]') || []);
      const selected = new Set(r.pool);
      if (!controls.length || !r.pool.every(id => controls.some(control =>
        control.id === 'banner-pool-' + id))) return false;
      for (const control of controls) control.checked = selected.has(Number(control.id.slice('banner-pool-'.length)));
      ok = true;
    } else ok = field('bi', r.id);
    refresh = () => window.refreshBannerEditor?.(editor.dataset?.bannerSession);
  }
  else if (context === 'release') {
    ok = field('rp-week', r.week);
    refresh = () => window.refreshReleasePlanEditor?.($('#release-plan-editor')?.dataset?.releaseSession);
  }
  if (refresh && ok) refresh();
  if (ok && entry.sourcePanel.isConnected) entry.sourcePanel.querySelector('.advisor-advice')?.insertAdjacentHTML?.(
    'beforeend', '<p class="ok">Applied to the current editor. Review the values and confirm separately.</p>');
  lastAdvice = null;
  return ok;
}
export { advisorModalContext, advisorButton, advisorToolbar, inlineAdvisor,
  askStudioAdvisor, applyStudioAdvisor, dataFromDraft };
