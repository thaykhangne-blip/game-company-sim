import { projectResearch } from './company-resources.js';
// Read-only, deterministic research advisor. Uses only published release metrics,
// recorded per-version analytics and the current simulated market; never invents
// missing history or spends RP on behalf of the player.
import { marketTrend, competitorCalendar } from './market-model.js';
import { liveVersionAnalytics } from './live-analytics.js';
import { RESEARCH, researchStatus } from './research.js';
import { researchBranch, researchUnlockBudget } from './research-progression.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const number = value => finite(value) ? value : 0;
const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '') +
  Math.abs(value).toFixed(1);
const money = value => '$' + Math.abs(value).toLocaleString('en-US', {
  maximumFractionDigits: 0
});
const unlocked = (state, id) => state?.research?.unlocked?.[id] === true;
const marketPaths = {
  patch: ['qa-automation', 'qa-observability', 'adaptive-toolchains'],
  event: ['events', 'event-operations', 'event-orchestration', 'event-forecasting'],
  chapter: ['world-expansion', 'narrative-toolchain', 'branching-narratives'],
  feature: ['feature-lab', 'feature-prototyping', 'endless-content', 'cooperative-operations']
};
// When the last release lost engagement, prioritize unlocks that enable new
// content rather than only reducing production costs.
const engagementPaths = {
  patch: ['qa-automation', 'qa-observability'],
  event: ['events', 'cooperative-operations', 'endgame-operations', 'event-operations'],
  chapter: ['world-expansion', 'branching-narratives', 'character-bonds', 'narrative-toolchain'],
  feature: ['feature-lab', 'endless-content', 'cooperative-operations', 'feature-prototyping']
};
const responseAim = {
  patch: 'Speed up release verification so you can address reliability requests in future updates.',
  event: 'Unlock or streamline the live events that players currently want.',
  chapter: 'Unlock or streamline production of additional story content.',
  feature: 'Unlock or streamline new playable features requested by the audience.'
};
const qualityTargets = ['release-polish-methods', 'qa-automation', 'qa-observability', 'adaptive-toolchains'];
const efficiencyTargets = ['qa-automation', 'qa-observability', 'adaptive-toolchains'];

function latestPublishedVersion(state) {
  const day = Number.isSafeInteger(state?.d) ? state.d : 0;
  const releases = Array.isArray(state?.releases) ? state.releases : [];
  return releases.filter(row => row && Number.isSafeInteger(row.day) && row.day <= day &&
    typeof row.version === 'string' && /^\d+\.\d+\.\d+$/.test(row.version) &&
    (row.type === 'launch' || Number.isSafeInteger(row.planId) && row.planId > 0 ||
      ['patch', 'feature', 'chapter', 'event', 'improvement'].includes(row.type)))
    .sort((a, b) => a.day - b.day || (a.id || 0) - (b.id || 0)).at(-1) || null;
}

function researchEvidence(state, release) {
  const versions = liveVersionAnalytics(state);
  const era = release ? versions.findLast(row =>
    row.key === release.key || row.version === release.version &&
      row.releaseDay === release.day) : null;
  const observations = [];
  let weak = false, engagementPressure = false;
  if (release) {
    const released = ['Last published update: v' + release.version];
    if (finite(release.polishScore)) {
      released.push('polish ' + Math.round(release.polishScore) + '/100');
      if (release.polishScore < 65) weak = true;
    }
    if (finite(release.satisfactionGain)) {
      released.push('release satisfaction ' + signed(release.satisfactionGain) + ' pts');
      if (release.satisfactionGain <= -3) weak = true;
    }
    observations.push(released.join(' · '));
  } else observations.push('No published update metrics are available yet');
  if (era && era.days > 0) {
    const tracked = [era.days + ' tracked day' + (era.days === 1 ? '' : 's')];
    if (finite(era.avgSatisfaction)) tracked.push('average satisfaction ' +
      era.avgSatisfaction.toFixed(1) + '/100');
    if (finite(era.perDay)) tracked.push('gross revenue/day ' + money(era.perDay));
    if (finite(era.retention)) tracked.push('daily player survival ' +
      era.retention.toFixed(1) + '%');
    if (era.days >= 7) {
      if (finite(era.change?.satisfaction)) {
        tracked.push('satisfaction ' + signed(era.change.satisfaction) +
          ' pts vs previous tracked version');
        if (era.change.satisfaction <= -6) weak = true;
      }
      if (finite(era.change?.revenuePerDay)) {
        const difference = era.change.revenuePerDay;
        tracked.push('revenue/day ' + (difference >= 0 ? '+' : '−') + money(difference) +
          ' vs previous tracked version');
        const former = era.perDay - difference;
        if (former > 0 && difference / former <= -.15) engagementPressure = true;
      }
      if (era.lostPlayers > era.acquiredPlayers ||
          finite(era.retention) && era.retention < 94) engagementPressure = true;
      if (finite(era.avgSatisfaction) && era.avgSatisfaction < 50) weak = true;
    } else tracked.push('early results; fewer than 7 days tracked');
    observations.push(tracked.join(' · '));
  } else if (release) observations.push('Post-release revenue and retention are not yet tracked');
  // Recorded observations remain distinct from the current market forecast.
  return { observations, weak, engagementPressure };
}

function researchMarketSignal(state, trend) {
  const day = Number.isSafeInteger(state?.d) ? state.d : 0;
  const kind = { patch: 'patch', event: 'event', chapter: 'story', feature: 'feature' }[trend.content];
  const count = competitorCalendar(day + 1, day + 28, day)
    .filter(row => row.kind === kind).length;
  return { count, text: 'Simulated market preference: ' + trend.contentLabel +
    (count ? ' · ' + count + ' rival ' + (kind === 'story' ? 'story' : kind) +
      ' release' + (count === 1 ? '' : 's') + ' scheduled in the next 4 weeks' : '') };
}

function recommendResearchNext(state) {
  if (!state?.g) return null;
  const trend = marketTrend(state.d);
  const release = latestPublishedVersion(state);
  const evidence = researchEvidence(state, release);
  const market = researchMarketSignal(state, trend);
  const candidates = [
    ...(evidence.weak ? qualityTargets : []),
    ...((evidence.engagementPressure ? engagementPaths : marketPaths)[trend.content] || marketPaths.feature),
    ...(evidence.weak ? [] : efficiencyTargets),
    'roster-expansion', 'asset-library', 'endgame-operations'
  ];
  // Rank three *distinct, immediately eligible* research choices. For a
  // long-term goal with prerequisites, nominate its first uncompleted step,
  // never an unreachable technology. No save writes or extra model randomness.
  const picks = [], seen = new Set();
  for (const id of [...candidates, ...RESEARCH.map(topic => topic.id)]) {
    const goal = RESEARCH.find(topic => topic.id === id);
    if (!goal || unlocked(state, goal.id)) continue;
    const budget = researchUnlockBudget(state, goal.id, RESEARCH);
    const nextId = budget.ok ? budget.path[0] : null;
    const nextTopic = RESEARCH.find(topic => topic.id === nextId);
    if (!nextTopic || seen.has(nextTopic.id) || unlocked(state, nextTopic.id)) continue;
    seen.add(nextTopic.id);
    picks.push({ id: nextTopic.id, name: nextTopic.name });
    if (picks.length === 3) break;
  }
  const goal = [...candidates, ...RESEARCH.map(topic => topic.id)]
    .map(id => RESEARCH.find(topic => topic.id === id))
    .find(topic => topic && !unlocked(state, topic.id));
  const context = evidence.observations.join('. ') + '. ' + market.text + '.';
  if (!goal) return {
    complete: true, name: null, picks: [],
    reason: context + ' All ' + RESEARCH.length + ' technologies have already been researched.',
    details: 'No research purchase is available. Invest in content, release polish and operational improvements instead.',
    steps: ['Review the existing upgrades in R&D Lab → Research.', 'Plan content around the current market demand.'],
    nextTab: 'research'
  };
  const path = researchUnlockBudget(state, goal.id, RESEARCH);
  if (!path.ok || !path.path.length) return null;
  const next = RESEARCH.find(topic => topic.id === path.path[0]);
  if (!next) return null;
  const status = researchStatus(state, next.id);
  const available = Math.max(0, number(projectResearch(state)));
  const shortfall = Math.max(0, status.cost - available);
  const branch = researchBranch(next.id);
  const qualityPriority = evidence.weak && qualityTargets.includes(goal.id);
  const direction = qualityPriority ?
    (goal.id === 'release-polish-methods' ?
      'The last update shows quality pressure. Each Release polish methods level adds +2 Polish to subsequent updates, up to +8.' :
    goal.id === 'adaptive-toolchains' ?
      'The last update shows quality pressure. Reduce future production costs to make more room for QA and polish; research alone does not improve quality.' :
      'The last update shows quality or satisfaction pressure. Reduce future Release QA workload before expanding scope.') :
    (evidence.engagementPressure ? 'Latest tracked sales or player retention weakened. Prioritize fresh content that can bring players back, guided by current market demand; research itself does not create engagement.' :
      responseAim[trend.content] || responseAim.feature);
  const explanation = context + ' ' + direction + ' ' +
    (next.id === goal.id ? 'Research ' + next.name + ' next.' :
      'Research ' + next.name + ' first to work toward ' + goal.name + '.');
  const steps = ['Open R&D Lab → Research → ' + (branch?.name || 'All disciplines') + '.'];
  if (state.ph !== 3) steps.push('Launch your first game before purchasing research.');
  else if (shortfall) steps.push('Earn ' + shortfall + ' more RP from published releases; then unlock ' +
    next.name + ' (' + status.cost + ' RP).');
  else steps.push('Unlock ' + next.name + ' (' + status.cost + ' RP) now.');
  if (next.id !== goal.id)
    steps.push('Then follow the prerequisite path toward ' + goal.name +
      ' (' + path.totalCost + ' RP total remaining for the full path).');
  steps.push('Use the unlocked capability when planning the next release; no content is commissioned automatically.');
  return {
    complete: false, picks, id: next.id, name: next.name, cost: status.cost, goalId: goal.id,
    goalName: goal.name, market: trend.content, version: release?.version ?? null,
    reason: explanation,
    details: 'Next unlock: ' + next.name + ' · ' + status.cost + ' RP · Balance: ' +
      available + ' RP' + (state.ph !== 3 ? ' · Unlocks after launch' :
        shortfall ? ' · Need ' + shortfall + ' more RP' : ' · Ready to research') +
      (next.id !== goal.id ? ' · Strategic goal: ' + goal.name : ''),
    steps, nextTab: 'research',
    available: status.available
  };
}

export { latestPublishedVersion, researchEvidence, recommendResearchNext };
