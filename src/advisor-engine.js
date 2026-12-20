// Local, deterministic strategy AI for the studio simulator. It never calls
// a remote service or alters cash, jobs or saved settings when consulted.
// Advice combines game quality, audience trends, time, cost and advisor skill.
import { projectCash, unreservedCash } from './company-resources.js';
import { STAGE_DESIGNS, DESIGN_PRIORITIES } from './design-catalog.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from './roster-catalog.js';
import { GAME_THEMES, RPG_TYPES } from './game-concept.js';
import { MARKET_STUDIOS, marketTrend } from './market-model.js';
import { MARKETING_CAMPAIGNS, quoteMarketingCampaign } from './marketing.js';
import { ASP, INV, UPDATE_TYPES, PACKAGES } from './config.js';
import { requiredResearch, canDevelopLive, researchStatus, RESEARCH } from './research.js';
import { pendingReleasePlan } from './release-planning.js';
import { researchProductionQuote } from './research-progression.js';
import { BANNER_TYPES } from './banners.js';
import { bannerItemName } from './banner-labels.js';
import { characterBannerTier, characterBannerTierLabel } from './character-banner-tier.js';
import { assessInvestment } from './advisor-investment.js';
import { recommendResearchNext } from './advisor-research.js';

const finite = n => typeof n === 'number' && Number.isFinite(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const hash = text => {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
};
function advisorStatus(state) {
  // One employment record, salary and training schedule serve both titles.
  const employees = [state, state?.otherGame].flatMap(game =>
    Array.isArray(game?.staff?.employees) ? game.staff.employees.filter(employee =>
      employee.role === 'advisor' && Number.isInteger(employee.skill) &&
      employee.skill >= 1 && employee.skill <= 5) : []);
  const ranked = employees.map(employee => ({ id: employee.id, name: employee.name,
    skill: employee.skill, trained: !!employee.training,
    effective: Math.max(1, employee.skill - (employee.training ? 1 : 0)) }))
    .sort((a, b) => b.effective - a.effective || b.skill - a.skill || a.id - b.id);
  const best = ranked[0] || null;
  return { hired: !!best, advisor: best, count: ranked.length, skill: best?.effective || 0,
    level: !best ? 'Not hired' : best.effective >= 5 ? 'Expert' :
      best.effective >= 4 ? 'Experienced' : best.effective >= 3 ? 'Capable' :
        best.effective >= 2 ? 'Developing' : 'Junior' };
}
function judgement(state, key, skill) {
  // Junior staff can mistake a compelling pitch for a sound investment.
  // Higher skills progressively remove this bias; skill 5 is fully deliberate.
  const maxError = (5 - skill) * 3.25;
  return ((hash(key + '|' + Math.floor((state?.d || 0) / 28)) % 1001) / 500 - 1) * maxError;
}
function financialPressure(state) {
  const cash = finite(state?.cash) ? Math.max(0, projectCash(state)) : 0;
  return cash < 30000 ? 3 : cash < 100000 ? 1.8 :
    cash < 500000 ? 1 : cash < 2_000_000 ? .65 : .4;
}
function marketMatch(state, context, id) {
  const trend = marketTrend(state?.d || 0), text = (context + ':' + id).toLowerCase();
  const theme = state?.g?.theme || trend.theme;
  const mechanics = state?.g?.mechanics || trend.mechanics;
  let value = 0;
  if (text.includes('story') || text.includes('narrat') || text.includes('origin') ||
      text.includes('chapter')) value += trend.content === 'chapter' ? 2.5 : 0;
  if (text.includes('event') || text.includes('season')) value += trend.content === 'event' ? 2.5 : 0;
  if (text.includes('safety') || text.includes('testing') || text.includes('stabil') ||
      text.includes('reliab') || text.includes('patch')) value += trend.content === 'patch' ? 2 : 0;
  if (text.includes('feature') || text.includes('interface')) value += trend.content === 'feature' ? 2 : 0;
  if (text.includes('action') && mechanics === 'action-rpg') value += 4;
  if (text.includes('turn') && mechanics === 'turn-based-rpg') value += 4;
  if ((text.includes('explor') || text.includes('quest')) && mechanics === 'adventure-rpg') value += 4;
  if ((text.includes('dark') || text.includes('myster')) && theme === 'dark-fantasy') value += 1.2;
  return value;
}
function optionValue(state, type, context, entry) {
  const { option, priority, cost, work } = entry;
  const pressure = financialPressure(state);
  const tempo = state?.ph === 3 ? 9 : 6;
  const budgetPenalty = cost / 850 * pressure;
  const workloadPenalty = (work - 1) * tempo;
  const fit = marketMatch(state, context, option.id);
  if (type === 'design') {
    const satFactor = finite(state?.sat) && state.ph === 3 && state.sat < 55 ? 1.45 : 1;
    const satisfaction = (option.satisfaction + priority.satisfaction) * 13 * satFactor;
    const sales = (option.sales + priority.sales) * (state?.ph === 3 ? 2.5 : 1.9);
    return satisfaction + sales + fit - budgetPenalty - workloadPenalty;
  }
  const q = Object.fromEntries(['combat', 'polish', 'visuals', 'identity'].map(key =>
    [key, (option.quality?.[key] || 0) + (priority.quality?.[key] || 0)]));
  const mechanics = state?.g?.mechanics;
  const combatWeight = mechanics === 'action-rpg' ? 2.1 : mechanics === 'turn-based-rpg' ? 1.9 : 1.5;
  const visualsWeight = state?.g?.theme === 'urban' ? 1.7 : 1.45;
  return q.combat * combatWeight + q.polish * 1.5 +
    q.visuals * visualsWeight + q.identity * 1.6 + fit - budgetPenalty - workloadPenalty;
}
function advisorChoice(state, type, key, options, priorities, budget = projectCash(state) ?? 0) {
  const status = advisorStatus(state);
  if (!status.hired || !Array.isArray(options) || !Array.isArray(priorities)) return null;
  const costLimit = Math.max(0, finite(budget) ? budget : 0);
  const candidates = [];
  for (const option of options) for (const priority of priorities) {
    const cost = (option.cost || 0) + (priority.cost || 0);
    if (cost > costLimit || !finite(cost) || !finite(option.work) || !finite(priority.work))
      continue;
    const entry = { option, priority, cost, work: option.work * priority.work };
    const value = optionValue(state, type, key, entry);
    const perceived = value + judgement(state, type + ':' + key + ':' +
      option.id + ':' + priority.id, status.skill);
    candidates.push({ ...entry, value, perceived });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.perceived - a.perceived ||
    a.cost - b.cost || a.work - b.work || a.option.id.localeCompare(b.option.id));
  const chosen = candidates[0];
  const optimum = Math.max(...candidates.map(candidate => candidate.value));
  return { optionId: chosen.option.id, priorityId: chosen.priority.id,
    optionName: chosen.option.label, priorityName: chosen.priority.label,
    cost: chosen.cost, needMultiplier: chosen.work,
    value: chosen.value, bestValue: optimum,
    skill: status.skill, level: status.level,
    accurate: Math.abs(chosen.value - optimum) < 1e-5,
    reason: (status.skill >= 4 ? 'Compared quality, current audience, production time and cash.' :
      'An early-career assessment of quality and budget; verify it before committing.') +
      ' Additional stage fee: $' + chosen.cost.toLocaleString('en-US') + '.' };
}
function recommendStage(state, catalogKey, budget) {
  const catalog = STAGE_DESIGNS[catalogKey];
  return catalog ? advisorChoice(state, 'design', catalogKey, catalog.options,
    DESIGN_PRIORITIES, budget) : null;
}
function recommendRosterStage(state, kind, index, budget) {
  const catalog = ROSTER_PIPELINES[kind]?.[index];
  return catalog ? advisorChoice(state, 'roster', kind + ':' + index,
    catalog.options, ROSTER_PRIORITIES, budget) : null;
}
function recommendRosterPlan(state, kind, budget = projectCash(state) || 0) {
  if (!advisorStatus(state).hired || !ROSTER_PIPELINES[kind]) return null;
  let available = Math.max(0, finite(budget) ? budget : 0);
  const results = [];
  for (let index = 0; index < ROSTER_PIPELINES[kind].length; index++) {
    // Protect the next stages' budget while still allowing selected upgrades.
    const stepBudget = available / (ROSTER_PIPELINES[kind].length - index);
    const pick = recommendRosterStage(state, kind, index, stepBudget);
    if (!pick) return null;
    results.push(pick);
    available -= pick.cost;
  }
  return { kind, stages: results, extraCost: results.reduce((sum, result) => sum + result.cost, 0),
    skill: advisorStatus(state).skill,
    reason: 'All ' + results.length + ' stages are selected together. Review the combined price ' +
      'and edit any step before commissioning; applying advice never pays for it.' };
}
function recommendConcept(state, kind) {
  const hired = advisorStatus(state);
  if (!hired.hired) return null;
  const trend = marketTrend(state?.d || 0);
  const options = kind === 'theme' ? GAME_THEMES : RPG_TYPES;
  const desired = kind === 'theme' ? trend.theme : trend.mechanics;
  const suggested = hired.skill <= 2 ?
    options[(options.findIndex(option => option.id === desired) + 1) % options.length] :
    options.find(option => option.id === desired);
  return suggested ? { id: suggested.id, name: suggested.name,
    reason: hired.skill >= 3 ?
      'Current simulated consumer interest favors this direction. Theme and core mechanics lock when production begins.' :
      'A junior advisor thinks this direction may grow; compare it against the Market trends before deciding.' } : null;
}
function recommendInvestment(state, aspect) {
  const status = advisorStatus(state);
  if (!status.hired || !ASP.some(([key]) => key === aspect)) return null;
  // Unlike the old fixed skill-to-tier mapping, this compares consumer demand,
  // overlapping competitors, reserves, existing selections and annual inflation.
  // Lower skill affects confidence, not the studio's underlying market.
  return assessInvestment(state, aspect, status.skill,
    judgement(state, 'investment:' + aspect, status.skill));
}
function recommendCampaign(state) {
  if (!advisorStatus(state).hired || !state?.g) return null;
  const skill = advisorStatus(state).skill;
  const choices = MARKETING_CAMPAIGNS.map(campaign => quoteMarketingCampaign(state, campaign.id))
    .filter(q => q.ok && q.cost <= projectCash(state));
  choices.sort((a, b) => {
    const score = q => q.reach / 200 - q.cost / 850 * financialPressure(state) +
      judgement(state, 'campaign:' + q.campaign.id, skill);
    return score(b) - score(a);
  });
  const chosen = choices[0];
  return chosen ? { id: chosen.campaign.id, name: chosen.campaign.name, cost: chosen.cost,
    reach: chosen.reach,
    reason: 'Estimated audience reach ' + chosen.reach.toLocaleString('en-US') +
      ' players at a cost of $' + chosen.cost.toLocaleString('en-US') +
      '. The studio will be charged only if you separately commit this campaign.' } : null;
}
function recommendGacha(state) {
  if (!advisorStatus(state).hired) return null;
  const skill = advisorStatus(state).skill;
  const sat = finite(state.sat) ? state.sat : 60;
  const comfort = state.ph === 3 && sat < 60;
  const rough = skill <= 2;
  return { cost: rough ? 200 : comfort ? 130 : 160,
    rate: rough ? .5 : comfort ? 1.1 : .9,
    mid: rough ? 4.2 : comfort ? 7.0 : 6.2,
    pity: rough ? 110 : comfort ? 75 : 85,
    featured: rough ? 40 : 50,
    access: rough ? 'Earned and purchased' : 'Earned and purchased',
    carry: !rough, featuredGuarantee: !rough,
    reason: rough ? 'A revenue-first proposal. High pity and a low featured share may frustrate players; reconsider the trade-offs.' :
      'Moderate pull pricing with transparent guarantees balances accessibility and paid banner interest. No rate or price is changed until you approve the gacha system.' };
}
function recommendResearch(state) {
  return advisorStatus(state).hired ? recommendResearchNext(state) : null;
}
function recommendUpdate(state) {
  if (!advisorStatus(state).hired || !state?.g) return null;
  const trend = marketTrend(state.d);
  const id = trend.content;
  const preset = UPDATE_TYPES[id];
  const quote = researchProductionQuote(state, id, preset.cost, preset.need);
  const active = pendingReleasePlan(state), researched = canDevelopLive(state, id);
  const topic = RESEARCH.find(item => item.id === requiredResearch(id));
  const destination = id === 'event' ? 'events' : 'features';
  const cash = projectCash(state) || 0;
  const steps = [
    active ? 'Continue your existing update: ' + active.name + '.' :
      'Start an update in CEO Office.',
    ...(!researched && topic ? ['Open R&D Lab → Research and unlock ' + topic.name +
      ' (' + researchStatus(state,topic.id).cost + ' RP).'] : []),
    ...(cash < quote.cost ? ['Set aside ' + Math.ceil(quote.cost - cash) +
      ' more cash before commissioning.'] : []),
    'Open Live Operations → ' + (id === 'event' ? 'Events' : 'Features') +
      (id === 'event' ? ' and choose an event format.' : ' and commission a ' +
        preset.name.toLowerCase() + '.'),
    'After production, add the completed content in Release Planner and run Release QA.'
  ];
  return { id, name: preset.name, reason: trend.contentReason, nextTab: active ? destination : 'overview',
    steps, cost: quote.cost, need: quote.need, researched };
}
// Banner advice uses the selected banner type and the character's collection identity.
// Classification guides lineup strategy, but never changes banner eligibility or sales.
function recommendBannerLineup(state, kind = 'limited') {
  const staff = advisorStatus(state);
  if (!staff.hired || !state?.g) return null;
  const bannerType = BANNER_TYPES.find(type => type.id === kind);
  if (!bannerType) return null;
  const eligible = (state.items || []).filter(item => item && item.done &&
    !item.releasePending && (item.t?.[1] === 'c' || item.t?.[1] === 'w') &&
    [4, 5].includes(item.r) &&
    (bannerType.itemKind === 'any' || (bannerType.itemKind === 'character' ?
      item.t[1] === 'c' : item.t[1] === 'w')));
  const score = item => {
    const tier = characterBannerTier(item);
    const quality = Number.isFinite(item.production?.quality?.visuals) ?
      item.production.quality.visuals : 0;
    const owner = item.t?.[1] === 'w' ?
      state.items.find(hero => hero.id === item.signatureCharacterId && hero.t?.[1] === 'c' &&
        hero.done && !hero.releasePending) : null;
    const ownerTier = owner ? characterBannerTier(owner) : null;
    let fit = kind === 'standard' ? tier === 'standard' ? 13 : tier === 'limited' ? -3 :
        tier === 'special' ? -8 : 4 :
      kind === 'limited' ? tier === 'special' ? 18 : tier === 'limited' ? 13 : 1 :
      kind === 'beginner' ? tier === 'standard' ? 12 : tier === 'limited' ? -3 :
        tier === 'special' ? -9 : 4 :
      ownerTier === 'special' ? 14 : ownerTier === 'limited' ? 10 :
        ownerTier === 'standard' ? 5 : 2;
    if (kind === 'beginner' && item.r === 4) fit += 6;
    if (kind === 'limited' && item.r === 5) fit += 7;
    return fit + item.r * 2 + quality * 1.25 +
      judgement(state, 'banner:' + kind + ':' + item.id, staff.skill);
  };
  const ranked = eligible.slice().sort((a, b) =>
    score(b) - score(a) || b.r - a.r || a.id - b.id);
  const selected = bannerType.multiMember ? ranked.slice(0, 4) : ranked.slice(0, 1);
  const featured = selected[0] || null;
  const tier = featured?.t?.[1] === 'c' ? characterBannerTier(featured) : null;
  const owner = featured?.t?.[1] === 'w' ?
    state.items.find(hero => hero.id === featured.signatureCharacterId &&
      hero.t?.[1] === 'c' && hero.done && !hero.releasePending) : null;
  const reason = !featured ?
    'No released, finished ' + (bannerType.itemKind === 'any' ? 'characters or weapons' :
      bannerType.itemKind + 's') + ' are available. Complete roster production and publication first.' :
    kind === 'standard' ? 'Build a dependable permanent pool around Standard characters and compatible weapons. ' +
      'Save Limited and Special characters for featured banners when possible.' :
    kind === 'beginner' ? 'Prefer accessible Standard characters and useful four-star options to help new players.' :
    kind === 'limited' ? tier === 'special' ?
      featured.n + ' is tagged Special, making this a strong marquee candidate for a limited run.' :
      tier === 'limited' ? featured.n + ' is tagged Limited and suits a dedicated featured banner.' :
      'A Standard character is available, but commission a Limited or Special hero for a stronger themed debut.' :
      owner ? 'This weapon is linked to ' + owner.n + ' (' + characterBannerTierLabel(owner) +
        '). Pair its banner with the character’s featured release when the schedule allows.' :
        'Choose a high-quality finished weapon; a signature weapon for a Limited or Special hero is preferable.';
  return { id: featured?.id ?? null, name: bannerItemName(state, featured) || 'Finish roster production',
    kind, bannerType: bannerType.name, pool: selected.map(item => item.id),
    poolNames: selected.map(item => bannerItemName(state, item) +
      (item.t?.[1] === 'c' ? ' [' + characterBannerTierLabel(item) + ']' : '')),
    tier, reason, skill: staff.skill,
    steps: !featured ? ['Finish and publish an eligible roster member.', 'Reopen this banner editor after the roster is ready.'] :
      ['Select ' + selected.map(item => bannerItemName(state, item)).join(', ') + ' in the roster pool.',
        'Check the start week and schedule before saving the banner.'] };
}
function recommendFramework(state) {
  if (!advisorStatus(state).hired) return null;
  const id = state.g?.mechanics === 'turn-based-rpg' ? 'starrail' :
    state.g?.theme === 'urban' || state.g?.theme === 'dark-fantasy' ? 'wuthering' : 'genshin';
  return { id, name: PACKAGES[id].label,
    reason: 'This starting combat framework matches the game’s theme and RPG format. You may edit every category before saving it.' };
}
function recommendPacks(state, packs) {
  const status = advisorStatus(state);
  if (!status.hired || !Array.isArray(packs) || !packs.length) return null;
  const pull = finite(state.gacha?.cost) ? state.gacha.cost : 160;
  const pricePerPull = status.skill >= 4 ? 2.25 : status.skill >= 3 ? 2.7 :
    status.skill >= 2 ? 3.2 : 3.8;
  const choices = packs.filter(pack => typeof pack.id === 'string' &&
    /^[a-zA-Z0-9-]+$/.test(pack.id) && finite(pack.price) && pack.price > 0)
    .map(pack => ({ id: pack.id, price: pack.price,
      units: Math.min(100000, Math.max(1, Math.round(pack.price * pull / pricePerPull))) }));
  return choices.length ? { choices,
    reason: 'These quantities give players roughly $' + pricePerPull.toFixed(2) +
      ' per pull at the current currency cost, without silently changing your pack prices. ' +
      (status.skill <= 2 ? 'This conservative offer may have low value for players.' :
        'The stronger value proposition may improve goodwill but reduces revenue per pull.') +
      ' Review shop balance before saving.' } : null;
}
function recommendSavings(state) {
  if (!advisorStatus(state).hired) return null;
  const reserve = Math.max(0, Math.floor(Math.max(0, unreservedCash(state)) *
    (advisorStatus(state).skill >= 4 ? .12 : .05) / 100) * 100);
  return { amount: reserve,
    reason: 'This is a suggested liquid reserve deposit, not an investment return promise. Keep enough cash for payroll, production and upcoming releases. Deposits are optional.' };
}
export { advisorStatus, judgement, financialPressure, marketMatch, advisorChoice,
  recommendStage, recommendRosterStage, recommendRosterPlan, recommendConcept,
  recommendInvestment, recommendCampaign, recommendGacha, recommendUpdate, recommendResearch,
  recommendFramework, recommendSavings, recommendPacks, recommendBannerLineup };
