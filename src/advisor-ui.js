import { projectCash } from './company-resources.js';
import { gameFields, otherTitle } from './portfolio-state.js';
import { runtime } from './state.js';
import { save } from './storage.js';
import { appendAdvisorChat, ADVISOR_QUESTION_LIMIT } from './advisor-chat.js';
import { openAdvisorChat, closeAdvisorChat, renderAdvisorChat, registerAdvisorChatResponder,
  advisorChatApplyMessage, selectedAdvisorGame } from './advisor-chat-view.js';
import { $, esc, $f } from './utils.js';
import { RO, ASP } from './config.js';
import { stageDesignKey } from './design.js';
import { marketTrend } from './market-model.js';
import { quoteRosterCommissionPlan } from './roster-commission-plan.js';
import { ROSTER_PIPELINES } from './roster-catalog.js';
import { advisorStatus, recommendStage, recommendRosterStage, recommendRosterPlan,
  recommendConcept, recommendInvestment, recommendCampaign, recommendGacha,
  recommendUpdate, recommendFramework, recommendSavings, recommendPacks,
  recommendBannerLineup, recommendResearch } from './advisor-engine.js';

let lastAdvice = null;
const tabName = key => ({
  stage: 'development design', 'roster-stage': 'roster development',
  roster: 'roster creation', 'roster-plan': 'roster production', 'roster-step': 'roster stage',
  gacha: 'gacha economy', framework: 'combat framework', banner: 'banner planning',
  release: 'release planning', packs: 'microtransactions', theme: 'world theme',
  mechanics: 'RPG mechanics', investment: 'launch features',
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
    id + '\',\'' + arg + '\')">' + (id === 'research' ? '✦ Recommend next research' : '✦ Ask advisor') + '</button></div>';
}
function advisorToolbar(context, target = '') {
  const available = advisorStatus(runtime.S);
  return '<section class="advisor-toolbar" data-advisor-context="' + esc(context) + '">' +
    '<div><strong>✦ Game design advisor</strong><small>' + (available.hired ?
      esc(available.advisor.name) + ' · Skill ' + available.skill + '/5 (' + available.level + ')' :
      'Hire a Game advisor in Recruitment') + '</small></div>' +
    '<button type="button" class="bt advisor-call" onclick="askStudioAdvisor(\'' +
      esc(context) + '\',\'' + esc(target) + '\')">' +
      (available.hired ? 'Message advisor' : 'Open advisor chat') + '</button></section>';
}
function inlineAdvisor(context, target = '') {
  return '<div class="advisor-inline" data-advisor-inline="' + esc(context) + '">' +
    advisorButton(context, target) + '</div>';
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
    const budget = Math.max(0, projectCash(state) - base);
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
  if (context === 'research') return { recommendation: recommendResearch(state) };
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
    return { title: r.index + (r.index===1?' feature':' features'), reason: r.reason,
      details: 'Category cost: ' + $f(r.cost) + '.' };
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
  if (context === 'research') return r.complete ?
    { title: 'Research complete', reason: 'All technologies are unlocked.' } :
    { title: 'Research picks',
      reason: r.version ? 'Based on your latest update and market, research next:' :
        'Based on the current market, research next:',
      steps: r.picks.map(topic => topic.name) };
  if (context === 'release') return { title: 'Target week ' + r.week,
    reason: r.reason, details: 'This is an editable draft, not a promised release date.' };
  return { title: r.name, reason: r.reason, details: '' };
}
let lastConversationContext = null;
function askStudioAdvisor(context, target = '') {
  const state = runtime.S, status = advisorStatus(state);
  if (!state?.g) return false;
  renderAdvisorChat();
  lastConversationContext = { state, gameId: state.gameId, context, target };
  if (!status.hired) {
    lastAdvice = null;
    advisorChatApplyMessage(null);
    openAdvisorChat();
    return false;
  }
  const data = dataFromDraft(state, context, target);
  appendAdvisorChat(state, { role: 'player', name: 'You', context,
    text: 'Could you advise me on ' + tabName(context) +
      (target ? ' (' + target.replace(/[-_:]/g, ' ') + ')' : '') + '?' });
  if (!data?.recommendation) {
    lastAdvice = null;
    advisorChatApplyMessage(null);
    appendAdvisorChat(state, { role: 'advisor', name: status.advisor.name, skill: status.skill,
      context, title: 'More details needed',
      text: 'I cannot compare these options yet. Open the relevant configuration, make the required ' +
        'selections and then ask again for a project-specific recommendation.' });
    save();
    openAdvisorChat();
    return false;
  }
  const recommendation = data.recommendation, note = summarize(context, data);
  const message = appendAdvisorChat(state, { role: 'advisor', name: status.advisor.name,
    skill: status.skill, context, title: note.title, text: note.reason,
    details: note.details, steps: note.steps, actionTab: note.nextTab });
  const canApply = !['marketing','updates','research'].includes(context) &&
    (context !== 'banner' || !!recommendation.pool?.length);
  // Historical advice is always preserved, but an Apply action belongs only to
  // the current editor and the latest advisor snapshot.
  const editor = $('#md')?.querySelector?.('[data-advisor-context]') ||
    $('#main')?.querySelector?.('[data-advisor-inline]') || $('#md')?.firstElementChild || $('#main');
  lastAdvice = canApply && message ? { state, gameId: state.gameId, context, target, data,
    advisorId: status.advisor.id, skill: status.skill,
    sourceNode: editor, sourceUi: state.ui?.tab, messageId: message.id } : null;
  advisorChatApplyMessage(lastAdvice?.messageId || null);
  save();
  openAdvisorChat();
  return !!message;
}
function chatReply(state, question) {
  const query = question.toLowerCase(), trend = marketTrend(state.d);
  const pick = (context, target = '') => {
    // An editor left open in the workspace belongs only to that game.
    if (state !== runtime.S && (context === 'roster' || context === 'banner')) return null;
    const data = dataFromDraft(state, context, target);
    return data?.recommendation ? summarize(context, data) : null;
  };
  // Research questions may also mention the market or latest update; handle
  // their direct unlock recommendation before generic market/update answers.
  if (/research|unlock|technology|tech tree/.test(query)) return pick('research');
  if (/market|trend|competitor|audience|demand|popular/.test(query))
    return { title: 'Market outlook',
      reason: 'Current simulated audience trends favor ' + trend.contentLabel.toLowerCase() +
        '. Compare upcoming rival activity in Market before you commit a major update.',
      details: 'These audience patterns are game estimates and change with the simulated calendar.' };
  if (/invest|production budget|fund (the |our )?game|allocation/.test(query) && state.ph === 0) {
    const aspect = ASP.find(([key, name]) =>
      new RegExp('\\b' + key + '\\b').test(query) || query.includes(name.toLowerCase()));
    if (aspect) {
      const recommendation = recommendInvestment(state, aspect[0]);
      return recommendation ? { title: aspect[1] + ': ' + recommendation.index + (recommendation.index===1?' feature':' features'),
        reason: recommendation.reason,
        details: 'Category cost: ' + $f(recommendation.cost) +
          ' · estimated full plan: ' + $f(recommendation.planCost) + '.' } : null;
    }
    const choices = ASP.map(([key, name]) => ({ name, result: recommendInvestment(state, key) }))
      .filter(item => item.result);
    return { title: 'Launch feature recommendations',
      reason: choices.map(item => item.name + ': ' + item.result.index +
        ' (' + $f(item.result.cost) + ')').join('; ') +
        '. Choose the features in Launch-a-Game → Features.',
      details: 'Advisors compare the current simulated market, competing studios, year-adjusted costs and a payroll reserve.' };
  }
  if (/budget|cash|finance|savings|money|runway/.test(query)) {
    const advice = pick('savings');
    if (state.otherGame && advice) advice.details = state.g.n + ' can spend ' + $f(projectCash(state)) +
      ' including its allocation. Savings use unreserved studio cash.';
    return advice;
  }
  if (/gacha|pity|pull|monetiz|rate/.test(query)) return pick('gacha');
  if (/theme|world|setting/.test(query) && state.ph === 0) return pick('theme');
  if (/mechanic|combat|rpg type/.test(query) && state.ph === 0) return pick('mechanics');
  if (/banner/.test(query)) return pick('banner') ||
    { title: 'Banner planning',
      reason: 'The strongest banner depends on released and eligible characters, rarity and audience demand. ' +
        'Open the banner editor and use Ask advisor for a lineup recommendation.' };
  if (/roster|character|weapon|hero/.test(query)) return pick('roster') ||
    { title: 'Roster planning',
      reason: 'Balance your team around combat roles and your planned release schedule. ' +
        'Open a character or weapon commission and use Ask advisor to compare stage choices.' };

  if (/update|release|next|priorit|feature|focus|content/.test(query))
    return state.ph === 3 ? pick('updates') :
      state.ph === 0 ? pick('theme') :
        { title: 'Production priorities',
          reason: 'Complete the active stages and resolve waiting design approvals. ' +
            'Open Release Planner to see which areas need work.' };
  if (/satisf|quality|bug|fix|improv|test/.test(query)) {
    const lowest = Object.entries(state.q || {}).filter(([,value]) => Number.isFinite(value))
      .sort((a,b)=>a[1]-b[1])[0];
    return { title: 'Quality priorities',
      reason: lowest ? 'Your lowest quality area is ' + lowest[0] +
        '. Review its QA report and consider improvements before starting additional features.' :
        'Review the QA reports and any outstanding player feedback before adding new scope.',
      details: state.ph === 3 ? 'Current player satisfaction: ' + Math.round(state.sat) + '%.' : '' };
  }
  if (/hire|staff|advisor|training|recruit/.test(query))
    return { title: 'Staff & training',
      reason: 'Review staff workloads, recruit missing specialists or train existing employees.' };
  if (lastConversationContext?.state === state && lastConversationContext.gameId === state.gameId) {
    const followup = pick(lastConversationContext.context, lastConversationContext.target);
    if (followup) return followup;
  }
  return { title: 'Topics I can help with',
    reason: 'Ask about the market, budget, gacha rates, character rosters, research, quality or ' +
      'release priorities. Ask from an editor to compare design options.',
    details: 'This is a local simulation chatbot; it does not connect to an external AI service.' };
}
function advisorChatAnswer(question, gameId) {
  const studio = runtime.S;
  if (!studio?.g || !gameId) return false;
  // Read the selected game's own release, staff and market alongside shared
  // resources. Never swap the workspace or save the temporary reverse view.
  const state = gameId === (studio.gameId || 1) ? studio :
    gameId === studio.otherGame?.gameId ? {...otherTitle(studio), otherGame: gameFields(studio)} : null;
  const status = advisorStatus(state);
  if (!state || !status.hired) return false;
  const input = String(question || '').trim().slice(0, ADVISOR_QUESTION_LIMIT);
  if (!input) return false;
  const reply = chatReply(state, input) || { title: 'No recommendation available',
    reason: 'There is not enough project data to compare those options at the moment.' };
  appendAdvisorChat(state, { role: 'player', name: 'You', text: input });
  appendAdvisorChat(state, { role: 'advisor', name: status.advisor.name, skill: status.skill,
    context: 'chat', title: reply.title, text: reply.reason, details: reply.details,
    steps: reply.steps, actionTab: reply.nextTab });
  if (state !== studio) {
    // A legacy game may have just created its first conversation.
    studio.otherGame.advisorChat = state.advisorChat;
  } else {
    lastAdvice = null;
    advisorChatApplyMessage(null);
  }
  save();
  return true;
}
registerAdvisorChatResponder(advisorChatAnswer);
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
  if (!entry || entry.state !== state || entry.gameId !== state.gameId ||
      selectedAdvisorGame() !== (state.gameId || 1) || !advisorStatus(state).hired ||
      advisorStatus(state).skill !== entry.skill ||
      advisorStatus(state).advisor?.id !== entry.advisorId ||
      entry.sourceUi !== state.ui?.tab || entry.sourceNode?.isConnected === false) return false;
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
    ok = !!window.applyFeatureCount?.(target,r.index);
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
  lastAdvice = null;
  advisorChatApplyMessage(null);
  if (ok) {
    appendAdvisorChat(state, { role: 'system', text: 'Applied the recommendation to the current editor. ' +
      'Review the values and confirm the design separately.' });
    save();
    closeAdvisorChat();
  }
  renderAdvisorChat(true);
  return ok;
}
export { advisorModalContext, advisorButton, advisorToolbar, inlineAdvisor,
  askStudioAdvisor, applyStudioAdvisor, dataFromDraft };
