import { labShare } from './company-resources.js';
import { marketCompetition } from './market-competition.js';
import { activeBanners, availableBannerPool } from './banners.js';
import { polishSalesEffect } from './update-timing.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = value => Number.isFinite(value) ? value : 0;
const hash = text => {
  let value = 2166136261;
  for (const char of String(text)) {
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  }
  return value >>> 0;
};
const TYPES = ['crashes', 'lag', 'disconnects', 'combat', 'interface', 'progression'];
const FRESH_TYPES = new Set(['launch', 'patch', 'event', 'chapter', 'feature', 'improvement']);
const SATISFACTION_GRACE_DAYS = 6 * 7;
const SATISFACTION_DECAY_RESPONSE = .008; // Much slower than the former 5% daily target adjustment.
const SATISFACTION_PASSIVE_DECAY = .015; // Gentle decline between releases.
const SATISFACTION_MAX_DAILY_DROP = .15; // Even adverse conditions cannot cause sudden collapse.
const initialLiveHealth = () => ({ version: 1, lastDay: -1, nextId: 0, issues: [] });
const issueValid = issue => !!issue && Number.isSafeInteger(issue.id) && issue.id > 0 &&
  TYPES.includes(issue.type) && [1, 2, 3].includes(issue.severity) &&
  Number.isSafeInteger(issue.introducedDay) && issue.introducedDay >= 0 &&
  (issue.observedDay === null || Number.isSafeInteger(issue.observedDay) && issue.observedDay >= issue.introducedDay);

function validLiveHealth(state) {
  const health = state?.liveHealth;
  if (health == null) return true;
  return health.version === 1 && Number.isSafeInteger(health.lastDay) && health.lastDay <= state.d &&
    health.lastDay >= -1 && Number.isSafeInteger(health.nextId) && health.nextId >= 0 &&
    Array.isArray(health.issues) && health.issues.length <= 40 &&
    health.issues.every(issueValid) &&
    new Set(health.issues.map(issue => issue.id)).size === health.issues.length &&
    health.issues.every(issue => issue.id <= health.nextId && issue.introducedDay <= state.d &&
      (issue.observedDay === null || issue.observedDay <= state.d));
}
function migrateLiveHealth(state) {
  if (!state.liveHealth) state.liveHealth = initialLiveHealth();
  return state.liveHealth;
}

// The same published version always has the same possible defects. QA and
// technical quality lower the incidence, but never guarantee perfection.
function recordLiveRelease(state, release) {
  if (!release || release.legacy || state?.ph !== 3) return { added: 0, fixed: 0 };
  const health = migrateLiveHealth(state), day = release.day;
  const isPatch = release.type === 'patch' || release.type === 'improvement';
  const reported = health.issues.filter(issue => issue.observedDay !== null);
  const sorted = [...reported, ...health.issues.filter(issue => issue.observedDay === null)]
    .sort((a, b) => b.severity - a.severity || a.introducedDay - b.introducedDay);
  const fixes = isPatch ? 2 + (release.type === 'patch' ? 2 : 1) :
    ['event', 'chapter', 'feature'].includes(release.type) ? 1 : 0;
  // Explicitly assigned bugfixes, never unrelated automatic repairs, for
  // modern planned releases. Retain automatic repair for older/manual content.
  const selected=Array.isArray(release.fixedIssueIds)?release.fixedIssueIds:null;
  const repaired=new Set(selected===null?sorted.slice(0,fixes).map(issue=>issue.id):
    selected.filter(id=>health.issues.some(issue=>issue.id===id)));
  health.issues = health.issues.filter(issue => !repaired.has(issue.id));
  const tech = clamp(finite(state.q?.tech) || 2, 0, 5);
  const lab = Math.min(3, finite(state.staff?.facilities?.qa))*labShare(state);
  const qualityRisk = (5 - tech) * .55 + (3 - lab) * .16 +
    (release.type === 'launch' ? 1 : release.type === 'feature' ? .6 : -.45);
  const variance = (hash((state.rs || 1) + ':' + release.key + ':defects') % 4) / 3 - .5;
  const added = clamp(Math.floor(Math.max(0, qualityRisk + variance + (isPatch ? -1.5 : 0))), 0, 4);
  for (let i = 0; i < added; i++) {
    const seed = hash(release.key + ':' + i + ':' + state.rs);
    health.issues.push({ id: ++health.nextId, type: TYPES[seed % TYPES.length],
      severity: 1 + (seed >>> 8) % 3, introducedDay: day, observedDay: null });
  }
  // Discard the oldest unreported low-impact findings if the backlog becomes huge.
  if (health.issues.length > 40) {
    health.issues.sort((a, b) => Number(a.observedDay !== null) - Number(b.observedDay !== null) ||
      a.severity - b.severity || a.introducedDay - b.introducedDay);
    health.issues = health.issues.slice(-40);
  }
  return { added, fixed: repaired.size };
}
function advanceLiveHealth(state) {
  if (state?.ph !== 3) return [];
  const health = migrateLiveHealth(state), day = Math.max(0, Math.floor(finite(state.d)));
  if (health.lastDay >= day) return [];
  const found = [];
  for (const issue of health.issues) {
    if (issue.observedDay !== null) continue;
    const age = Math.max(0, day - issue.introducedDay);
    const audience = clamp(finite(state.mau), 0, 1e9);
    const chance = clamp((.011 + Math.sqrt(audience) * .00038) *
      issue.severity * (1 + age / 110), .01, .85);
    const roll = hash((state.rs || 1) + ':' + day + ':' + issue.id + ':noticed') / 4294967296;
    if (roll < chance) { issue.observedDay = day; found.push(issue); }
  }
  health.lastDay = day;
  return found;
}
// Six-week passive satisfaction grace is earned by the *scope* of content,
// not the mere act of publishing a patch. Otherwise weekly hotfix spam can
// freeze satisfaction indefinitely. Legacy standalone feature/chapter
// releases predate packaged scopes and retain their meaningful-content status.
function substantialRelease(release) {
  const content=Array.isArray(release?.contentKeys)?release.contentKeys:null;
  const scope=content?new Set(content.filter(key=>typeof key==='string')).size:0;
  return release?.type==='launch' || scope>=3 ||
    content===null && ['feature','chapter'].includes(release?.type);
}
function freshness(state) {
  const day = Math.max(0, Math.floor(finite(state?.d)));
  const releases = (state?.releases || []).filter(release =>
    (FRESH_TYPES.has(release?.type) || Number.isSafeInteger(release?.planId) && release.planId > 0) &&
    Number.isFinite(release.day) && release.day >= 0 && release.day <= day);
  const launchFallback = Math.max(0, Math.min(day, (Math.max(1, finite(state?.lw)) - 1) * 7));
  const latest = releases.length ? Math.max(...releases.map(release => release.day)) : launchFallback;
  const substantial = releases.filter(substantialRelease);
  const lastSubstantial = substantial.length ?
    Math.max(...substantial.map(release=>release.day)) : launchFallback;
  const days = Math.max(0, day - latest);
  const substantialDays = Math.max(0, day - lastSubstantial);
  const rawOverdue = Math.max(0, substantialDays - SATISFACTION_GRACE_DAYS);
  // Finishing maintenance gives brief partial relief but never substitutes
  // for a fresh substantial version or clears an accumulated content drought.
  const minor = releases.filter(release=>!substantialRelease(release));
  const lastMinor=minor.length?Math.max(...minor.map(release=>release.day)):-Infinity;
  const minorReliefDays=day-lastMinor<=7?Math.min(rawOverdue,7):0;
  const overdue=Math.max(0,rawOverdue-minorReliefDays);
  return {days,substantialDays,overdue,minorReliefDays,
    penalty:clamp(overdue/7*.45,0,10)};
}

// Only passive satisfaction changes are paused: explicit publication bonuses
// still apply immediately. Feedback, game quality, bugs and market conditions
// continue to influence the target once the six-week window ends.
function satisfactionAfterRelease(state, target) {
  const current = clamp(finite(state?.sat), 0, 100);
  if (freshness(state).substantialDays <= SATISFACTION_GRACE_DAYS) return current;
  const desired = clamp(finite(target), 0, 100);
  const change = (desired - current) * SATISFACTION_DECAY_RESPONSE - SATISFACTION_PASSIVE_DECAY;
  // Smoothly approach the max daily drop instead of clamping multiple design
  // outcomes to the same number. Better game decisions must still matter.
  const slowed = change < 0
    ? -SATISFACTION_MAX_DAILY_DROP * Math.tanh(-change / SATISFACTION_MAX_DAILY_DROP)
    : change;
  return clamp(current + slowed, 0, 100);
}

function characterControversy(item) {
  if (!item || !item.done || item.releasePending || item.t?.[1] !== 'c') return null;
  const role = String(item.role || '').toLowerCase(), element = String(item.element || '').toLowerCase();
  const weapon = String(item.type || '').toLowerCase(), style = String(item.style || '').toLowerCase();
  let reason = '', severity = 0;
  if (/heal|support/.test(role) && /greatsword|gauntlet|axe/.test(weapon) && /flame|fire|shadow|dark/.test(element)) {
    reason = 'The aggressive weapon, element and healing role feel mismatched'; severity = 2.8;
  } else if (/tank|guardian|defend/.test(role) && /bow|catalyst|gun/.test(weapon) && /storm|lightning|thunder/.test(element)) {
    reason = 'The ranged storm defender kit feels awkward in team compositions'; severity = 2.5;
  } else if (item.r === 5 && /damage|dps|carry|attack/.test(role) &&
      /nature|grass|dendro/.test(element) && /catalyst|staff/.test(weapon)) {
    reason = 'Players expected stronger damage from the premium nature catalyst kit'; severity = 3;
  } else if (item.r === 5 && /cute|playful/.test(style) &&
      /shadow|dark/.test(element) && /greatsword|polearm/.test(weapon)) {
    reason = 'The character theme and combat presentation clash for a premium release'; severity = 2;
  }
  return reason ? { id: item.id, name: item.n, reason, severity } : null;
}
function competitorThreat(state) {
  const market = marketCompetition(state);
  return { level: market.level, name: market.strongest?.studio || 'Rival studios',
    recentReleases: market.launches.length, activeBanners: market.banners.length,
    marketShare: market.sharePercent, response: market.response,
    yearsLive: market.yearsLive, releaseQuality: market.releaseQuality,
    activeOffensives: market.offensives.length, retaliation: market.retaliation,
    acquisitionMultiplier: market.acquisitionMultiplier,
    churnMultiplier: market.churnMultiplier, demandMultiplier: market.demandMultiplier,
    satisfactionPenalty: market.satisfactionPenalty };
}
function livePressure(state) {
  const fresh = freshness(state), day = Math.max(0, Math.floor(finite(state?.d)));
  const issues = state?.liveHealth?.issues || [];
  let bugPenalty = 0, observed = 0;
  for (const issue of issues) {
    if (!issueValid(issue)) continue;
    const detected = issue.observedDay !== null;
    if (detected) observed++;
    const age = detected ? Math.max(0, day - issue.observedDay) : 0;
    bugPenalty += issue.severity * (detected ? .65 + Math.min(2.5, age / 12) : .13);
  }
  bugPenalty = clamp(bugPenalty, 0, 28);
  const rivals = competitorThreat(state);
  const visible = activeBanners(state).flatMap(banner => availableBannerPool(state, banner));
  const controversies = [...new Map(visible.map(item => [item.id, characterControversy(item)])
    .filter(([, flag]) => flag).map(([, flag]) => [flag.id, flag])).values()];
  const backlash = clamp(controversies.reduce((sum, issue) => sum + issue.severity, 0), 0, 10);
  const stale = fresh.penalty, competition = rivals.level;
  const polishRevenueMultiplier = polishSalesEffect(state);
  return { daysSinceUpdate: fresh.days, daysSinceSubstantial: fresh.substantialDays,
    overdueDays: fresh.overdue, stalePenalty: stale,
    bugsOpen: issues.length, bugsReported: observed, bugPenalty, rivalPressure: competition,
    rivalName: rivals.name, rivalReleases: rivals.recentReleases,
    rivalBanners: rivals.activeBanners, rivalOffensives: rivals.activeOffensives,
    rivalRetaliation: rivals.retaliation, marketShare: rivals.marketShare,
    rivalResponse: rivals.response, rivalYearsLive: rivals.yearsLive,
    rivalReleaseQuality: rivals.releaseQuality, marketRevenueMultiplier: rivals.demandMultiplier,
    controversies, backlash,
    polishRevenueMultiplier,
    satisfactionDelta: -(stale + bugPenalty + rivals.satisfactionPenalty + backlash),
    revenueMultiplier: clamp(1 - stale * .011 - bugPenalty * .013 - competition * .018 - backlash * .027, .40, 1),
    demandMultiplier: clamp((1 - stale * .012 - bugPenalty * .016 - backlash * .05) * rivals.demandMultiplier, .38, 1),
    acquisitionMultiplier: clamp((1 - stale * .018 - backlash * .04) * rivals.acquisitionMultiplier, .35, 1),
    churnMultiplier: clamp((1 + stale * .035 + bugPenalty * .038 + backlash * .05) * rivals.churnMultiplier, 1, 3) };
}
export { initialLiveHealth, validLiveHealth, migrateLiveHealth, recordLiveRelease,
  advanceLiveHealth, freshness, substantialRelease, satisfactionAfterRelease, SATISFACTION_GRACE_DAYS,
  characterControversy, competitorThreat, livePressure };
