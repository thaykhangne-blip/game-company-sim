// Immediate reception to a published live update. Unlike the long-term
// designImpact target, this capped gain uses only shipped content and choices.
import { canonicalDesign, stageDesignKey } from './design.js';
import { rosterImpact } from './roster-production.js';
import { releasePolish } from './update-timing.js';
import { majorScopeStatus } from './release-scope.js';
import { plannedBugIds } from './live-bugfixes.js';

const round = value => Number(value.toFixed(2));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = value => Number.isFinite(value);
const CONTENT_WEIGHT = {
  patch: .65, cosmetic: .45, event: .85, chapter: 1.1, feature: 1.1,
  character: .8, weapon: .5, improvement: .85
};
const ASPECTS = {
  patch: ['tech', 'comm'], cosmetic: ['art', 'audio'],
  event: ['gameplay', 'story', 'comm'], chapter: ['story', 'art', 'audio'],
  feature: ['gameplay', 'tech'], character: ['gameplay', 'art', 'story'],
  weapon: ['gameplay', 'art']
};

// Two updates with similar production volume can perform differently because
// of aspect quality, decisions, roster polish, QA and content variety. The
// square-root content term prevents farming large bonuses via trivial jobs.
function releaseSatisfaction(state, plan, entries, technology=0) {
  let weight = 0, aspectTotal = 0, aspectCount = 0;
  let choiceTotal = 0, choiceCount = 0, rosterTotal = 0, rosterCount = 0;
  let testTotal = 0, testCount = 0;
  const types = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || !Object.hasOwn(CONTENT_WEIGHT, entry.type)) continue;
    const update = state?.updates?.find(item => item.id === entry.updateId);
    const item = state?.items?.find(item => item.id === entry.itemId);
    const job = entry.job;
    types.add(entry.type);
    weight += CONTENT_WEIGHT[entry.type] +
      (entry.type === 'event' && update?.eventCategory === 'flagship' ? .25 : 0) +
      (finite(update?.bonus) ? clamp((update.bonus - 4) * .035, -.14, .21) : 0);
    const aspects = entry.type === 'improvement' && entry.aspect ?
      [entry.aspect] : (ASPECTS[entry.type] || []);
    const scores = aspects.map(aspect => state?.q?.[aspect]).filter(finite);
    if (scores.length) {
      aspectTotal += scores.reduce((sum, score) => sum + clamp(score, 0, 5), 0) / scores.length;
      aspectCount++;
    }
    if (Array.isArray(job?.stages)) {
      for (const [index, stage] of job.stages.entries()) {
        const design = canonicalDesign(stage?.design, stageDesignKey(entry.jobKey, job, index));
        if (design) { choiceTotal += design.satisfaction; choiceCount++; }
        if (stage?.qualityTest?.status === 'passed') {
          testTotal += stage.qualityTest.policy === 'thorough' ? .5 :
            stage.qualityTest.policy === 'smoke' ? -.3 : 0;
          testCount++;
        }
      }
    }
    if (item) {
      const result = rosterImpact(item);
      if (result.quality) { rosterTotal += result.satisfaction; rosterCount++; }
    }
  }
  const polish = Number.isSafeInteger(plan?.createdWeek) ? releasePolish(state, plan) : null;
  const major = majorScopeStatus(state,plan);
  const factors = {
    ...(technology?{technology}:{}),
    content: round((plan?.updateKind === 'major' ? .8 : .55) + 1.4 * Math.sqrt(weight)),
    aspects: round(aspectCount ? clamp((aspectTotal / aspectCount - 3) * .45, -.9, .9) : 0),
    decisions: round(choiceCount ? clamp(choiceTotal / choiceCount * .85, -1.35, 1.5) : 0),
    roster: round(rosterCount ? clamp(rosterTotal / rosterCount * .2, -1.15, 1.15) : 0),
    qa: round((plan?.qa?.status === 'passed' ? .3 : 0) +
      (testCount ? clamp(testTotal / testCount * .14, -.16, .16) : 0)),
    variety: round(Math.min(3, Math.max(0, types.size - 1)) * .16),
    ...(polish ? { polish: round(clamp((polish.score - 75) *
      (polish.score < 75 ? .20 : .10), -12, 2.2)) } : {}),
    ...(major.required ? {scope:Number((-major.featureDeficit*.48+
      Math.min(1.3,Math.max(0,major.counts.features-8)*.18)).toFixed(2))} : {}),
    ...(plannedBugIds(plan).length ? {bugs:Number(Math.min(2.4,plannedBugIds(plan).length*.65).toFixed(2))} : {})
  };
  const potential = types.size || plannedBugIds(plan).length ?
    round(clamp(Object.values(factors).reduce((sum, value) => sum + value, 0), -12, 8)) : 0;
  const current = clamp(finite(state?.sat) ? state.sat : 0, 0, 100);
  return { potential, gain: round(clamp(potential, -current, 100 - current)), factors };
}

export { releaseSatisfaction };
