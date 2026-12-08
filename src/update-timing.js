// A release always ships on its selected week. The tradeoff is its quality:
// smaller teams and short schedules reduce polish, satisfaction and sales.
// Legacy release plans retain their original dates without being rescheduled.
import { liveUpdateRoleCapacity } from './studio-staff.js';

const MIN_UPDATE_LEAD_WEEKS = 6;
const MAX_UPDATE_LEAD_WEEKS = 52;
const gameWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const minimumUpdateWeek = state => gameWeek(state) + MIN_UPDATE_LEAD_WEEKS;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const round = n => Number(n.toFixed(2));
const ROLE_WORK = {
  hotfix: { des: 14, art: 8, eng: 42, cm: 10 },
  major: { des: 100, art: 95, eng: 110, cm: 45 }
};
const ROLES = ['des', 'art', 'eng', 'cm'];

function contentWorkload(state, plan) {
  if (!plan?.contentKeys?.length) return null;
  const workload = Object.fromEntries(ROLES.map(role => [role, 0]));
  let matched = 0;
  for (const key of plan.contentKeys) {
    const held = state?.releaseContent?.[key];
    const job = held?.job || (key.startsWith('improvement:') ?
      Object.values(state?.jobs || {}).find(job => job?.releaseKey === key) :
      state?.jobs?.[key]);
    if (!job) continue;
    matched++;
    if (Array.isArray(job.stages) && job.stages.length) {
      for (const stage of job.stages) {
        if (ROLES.includes(stage.role)) workload[stage.role] += Math.max(0, Number(stage.need) || 0);
      }
    } else {
      const jobsRoles = (job.roles || []).filter(role => ROLES.includes(role));
      for (const role of jobsRoles) workload[role] += (Math.max(0, Number(job.need) || 0) / jobsRoles.length);
    }
  }
  return matched === plan.contentKeys.length ? workload : null;
}

function recommendedUpdateWeeks(state, kind = 'major', plan = null) {
  const workload = contentWorkload(state, plan) || ROLE_WORK[kind === 'hotfix' ? 'hotfix' : 'major'];
  const rates = Object.fromEntries(ROLES.map(role =>
    [role, Math.max(0, liveUpdateRoleCapacity(state, role))]));
  // Small missing teams can eventually finish with outsourcing and overtime,
  // but cannot achieve a highly polished turnaround in six weeks.
  const bottleneck = Math.max(...ROLES.map(role =>
    (workload[role] || 0) / Math.max(5, rates[role])));
  const qaWeeks = (10 + (plan?.contentKeys?.length || 2) * 2) / Math.max(5, rates.eng);
  const missingRoles = ROLES.filter(role => (workload[role] || 0) > 0 && rates[role] <= 0).length;
  return clamp(Math.ceil(bottleneck + qaWeeks + 1 + missingRoles * 1.5),
    MIN_UPDATE_LEAD_WEEKS, MAX_UPDATE_LEAD_WEEKS);
}

function releasePolish(state, plan, releaseWeek = plan?.targetWeek) {
  const created = Number.isSafeInteger(plan?.createdWeek) ? plan.createdWeek : gameWeek(state);
  const recommended = recommendedUpdateWeeks(state, plan?.updateKind, plan);
  const selected = Number.isSafeInteger(releaseWeek) ? releaseWeek : created + recommended;
  const leadWeeks = Math.max(0, selected - created);
  const score = clamp(Math.round(72 + (leadWeeks - recommended) * 8), 8, 98);
  const satisfaction = round(clamp((score - 65) * .12, -7, 4));
  const salesMultiplier = round(clamp(.66 + score * .0048, .65, 1.14));
  return { score, recommendedWeeks: recommended, leadWeeks, satisfaction, salesMultiplier };
}

// Sales impact naturally fades over the first eight weeks after each version.
// Later releases replace the previous polish effect rather than stack it.
function polishSalesEffect(state) {
  const last = [...(state?.releases || [])].reverse().find(release =>
    Number.isInteger(release.polishScore) && release.polishScore >= 0 &&
    release.polishScore <= 100 && Number.isSafeInteger(release.day));
  if (!last) return 1;
  const age = Math.max(0, (Number(state?.d) || 0) - last.day);
  const intensity = clamp(1 - age / 56, 0, 1);
  return round(1 + (releasePolishSalesMultiplier(last.polishScore) - 1) * intensity);
}
function releasePolishSalesMultiplier(score) {
  return round(clamp(.66 + score * .0048, .65, 1.14));
}

export { MIN_UPDATE_LEAD_WEEKS, MAX_UPDATE_LEAD_WEEKS, gameWeek,
  minimumUpdateWeek, recommendedUpdateWeeks, releasePolish, polishSalesEffect,
  releasePolishSalesMultiplier };
