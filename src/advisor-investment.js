import { aspectSelections, aspectTotals } from './aspect-features.js';
import { projectCash } from './company-resources.js';
import { CATALOG } from './feature-areas.js';
import { forGroup, technologyCost } from './game-technology.js';
import { launchTechnologyFor, selectedLaunchFeatures } from './launch-features.js';
// Fictional market-informed investment advice for pre-production.
// This is a deterministic planning heuristic, not a revenue prediction.
// Nothing here changes game state, player cash or the gameplay RNG.
import { ASP, INV } from './config.js';
import { MARKET_STUDIOS, marketTrend } from './market-model.js';
import { developmentCost, developmentYear } from './development-costs.js';

const BASE_PRIORITY = Object.freeze({
  gameplay: 4.8, story: 4.1, art: 4.25, audio: 3.25, tech: 5.0, comm: 3.4
});
const DEMAND_BONUS = Object.freeze({
  patch:   { gameplay: .7, story: 0, art: 0, audio: 0, tech: 2.4, comm: .4 },
  event:   { gameplay: .4, story: .3, art: 1.55, audio: .6, tech: .3, comm: 1.9 },
  chapter: { gameplay: .1, story: 2.5, art: 1.15, audio: .65, tech: 0, comm: .1 },
  feature: { gameplay: 2.2, story: .1, art: .6, audio: 0, tech: 1.6, comm: .5 }
});
const money = value => '$' + Math.round(Math.max(0, value)).toLocaleString('en-US');
const validTier = index => Number.isInteger(index) && index >= 0 && index < INV.length;
const cap = (x, low, high) => Math.max(low, Math.min(high, x));
const cashOf = state => Number.isFinite(state?.cash) ? Math.max(0, projectCash(state)) : 0;

function marketInvestmentSignal(state, aspect) {
  if (!Object.hasOwn(BASE_PRIORITY, aspect)) return null;
  const trend = marketTrend(state?.d || 0), game = state?.g || {};
  const theme = game.theme || trend.theme, mechanics = game.mechanics || trend.mechanics;
  const rivals = MARKET_STUDIOS.filter(rival => rival.theme === theme ||
    rival.mechanics === mechanics);
  const directRivals = MARKET_STUDIOS.filter(rival => rival.theme === theme &&
    rival.mechanics === mechanics);
  const demandBonus = DEMAND_BONUS[trend.content]?.[aspect] || 0;
  const themeAligned = !!game.theme && game.theme === trend.theme;
  const mechanicsAligned = !!game.mechanics && game.mechanics === trend.mechanics;
  const themeBonus = themeAligned && ['story', 'art'].includes(aspect) ? .75 : 0;
  const mechanicsBonus = mechanicsAligned && ['gameplay', 'tech'].includes(aspect) ? .7 : 0;
  const competitionBonus = Math.min(1.0, directRivals.length * .38 +
    Math.max(0, rivals.length - directRivals.length) * .11) *
    (['gameplay', 'art', 'tech'].includes(aspect) ? 1 : .45);
  const priority = BASE_PRIORITY[aspect] + demandBonus + themeBonus +
    mechanicsBonus + competitionBonus;
  return { priority: Number(priority.toFixed(2)), trend, demandBonus,
    themeAligned, mechanicsAligned, competitors: rivals.length,
    directCompetitors: directRivals.length, theme, mechanics,
    provisional: !game.theme || !game.mechanics };
}

// Keep funding for all other selected aspects, a minimal budget for those not
// planned yet, and a staffing/launch contingency. Check the *total* against
// exactly the same year-adjusted cost formula used by Begin Production.
function investmentBudget(state, aspect) {
  if (!ASP.some(([key]) => key === aspect)) return null;
  const cash = cashOf(state);
  const payroll = Array.isArray(state?.staff?.employees) ?
    state.staff.employees.reduce((sum, employee) =>
      sum + (Number.isFinite(employee.salary) ? Math.max(0, employee.salary) : 0), 0) : 0;
  const facilities = state?.staff?.facilities || {};
  const upkeep = 750 * (facilities.office || 0) +
    400 * (facilities.training || 0) + 600 * (facilities.qa || 0);
  const reserve = developmentCost(state, 90000) + (payroll + upkeep) * 12;
  const otherCost = ASP.filter(([key]) => key !== aspect).reduce((sum, [key]) => {
    const features=aspectSelections(state.launchFeatures,key);
    const selected = state?.inv?.[key]-features.length;
    return sum + INV[validTier(selected) ? selected : 0][1] + technologyCost(launchTechnologyFor(state,key)).cost+
      aspectTotals(features).cost;
  }, 0);
  // Match applyFeatureCount's ordering when a recommendation drops a
  // package and its optional settings.
  const selected=new Set(selectedLaunchFeatures(state));
  const packages=CATALOG[aspect].filter(([id])=>selected.has(id));
  const kept=aspectTotals(aspectSelections(state.launchFeatures,aspect));
  const options = INV.slice(0,CATALOG[aspect].length+1).map(([name, base, work], index) => {
    const extra=technologyCost(packages.slice(0,index).flatMap(([id])=>forGroup(state.launchTechnology||[],id)));
    base+=kept.cost;
    work+=kept.work;
    const cost = developmentCost(state, base+extra.cost);
    const total = developmentCost(state, otherCost + base+extra.cost);
    work+=extra.work;
    return { index, name, cost, work, total,
      affordable: cash >= total + reserve };
  });
  return { reserve, cash, payroll: payroll + upkeep, otherCost, options };
}

function assessInvestment(state, aspect, skill, error = 0) {
  if (!state?.g || state.ph !== 0 || !Number.isInteger(skill) ||
      skill < 1 || skill > 5) return null;
  const signal = marketInvestmentSignal(state, aspect);
  const budget = investmentBudget(state, aspect);
  if (!signal || !budget) return null;
  // Skill 5 follows the evidence; junior advisors can misread it. The fixed
  // tier mapping from skill to Low/Medium/High has been removed.
  const perceived = signal.priority + cap(error, -13, 13) * .13;
  const preferred = Math.min(CATALOG[aspect].length, perceived >= 6 ? 3 : perceived >= 4 ? 2 : 1);
  const chosen = budget.options.slice(0, preferred + 1).reverse()
    .find(option => option.affordable) || budget.options[0];
  const actuallyAffordable = chosen.affordable;
  const budgetBound = chosen.index < preferred;
  const tier = chosen.name;
  const label = ASP.find(([key]) => key === aspect)?.[1] || aspect;
  const demand = signal.trend.contentLabel.toLowerCase();
  const financialDetails = actuallyAffordable ?
    'The proposed production plan leaves at least ' + money(budget.reserve) +
      ' for payroll and initial roster/launch contingency.' :
    'Even skipping this category would leave less than the ' +
      money(budget.reserve) + ' contingency. Increase available funds or reduce other commitments.';
  const evidence = 'Market: players currently want ' + demand + '; ' +
    signal.competitors + ' competitors overlap ' +
    (signal.provisional ? 'the current provisional theme/combat assumptions' :
      'your game theme or combat style') +
    (signal.directCompetitors ? ' (' + signal.directCompetitors + ' overlap both)' : '') +
    '. Market priority for ' + label + ': ' + signal.priority.toFixed(2) + '/10.';
  const reason = (chosen.index ? 'Choose '+chosen.index+(chosen.index===1?' feature':' features')+' for ' : 'Skip ')+
    label+'. '+(actuallyAffordable ? '' : 'Your current plan needs more funding. ')+
    (budgetBound ? 'More features would reduce your cash reserve. ' : '') +
    evidence + ' Year ' + developmentYear(state) + ' estimated cost: ' +
    money(chosen.cost) + '. ' + financialDetails + ' ' +
    (skill >= 4 ? 'This assessment uses the current market and complete production budget.' :
      'This is a less experienced advisor’s estimate; verify it with Market trends.');
  return { index: chosen.index, label: tier, cost: chosen.cost,
    planCost: chosen.total, reserve: budget.reserve, affordable: actuallyAffordable,
    priority: signal.priority, preferredIndex: preferred,
    market: { year: signal.trend.year, theme: signal.trend.theme,
      mechanics: signal.trend.mechanics, content: signal.trend.content,
      competitors: signal.competitors, directCompetitors: signal.directCompetitors },
    reason };
}

export { marketInvestmentSignal, investmentBudget, assessInvestment };
