import { recordFinance } from './finance-model.js';
import { migrateSocialPublicity } from './social-publicity.js';

// Fictional campaign prices and impacts, informed by real game-publishing
// patterns: Genshin Impact's preregistration, trailers and version streams,
// and Wuthering Waves' community creative challenges and creator livestreams.
// References: https://genshin.hoyoverse.com/m/en/news/detail/5552
// https://genshin.hoyoverse.com/en/news/detail/5775
// https://genshin.hoyoverse.com/en/news/detail/159031
// https://wutheringwaves.kurogames.com/m/en/main/news
const MARKETING_TYPES = [
  { id: 'all', name: 'All' },
  { id: 'community', name: 'Community' },
  { id: 'video', name: 'Trailers & videos' },
  { id: 'creators', name: 'Creators & press' },
  { id: 'paid', name: 'Paid promotion' },
  { id: 'showcase', name: 'Showcases' }
];
const MARKETING_ACTIVITIES = [
  { id: 'studio-reveal', type: 'community', name: 'Studio reveal & press kit',
    phases: [0, 1], cost: 7000, gain: 12, days: 10, daily: .4,
    description: 'Introduce your studio, the world and the game concept.' },
  { id: 'dev-diary', type: 'community', name: 'Developer diary',
    phases: [0, 1, 2, 3], cost: 5000, gain: 8, days: 10, daily: .35,
    description: 'Share sketches, development stories and behind-the-scenes work.' },
  { id: 'preregistration', type: 'paid', name: 'Pre-registration & wishlist drive',
    phases: [0, 1, 2], cost: 22000, gain: 20, days: 18, daily: .55,
    description: 'Build an audience before launch with sign-up goals and rewards.' },
  { id: 'closed-beta', type: 'showcase', name: 'Closed beta preview',
    phases: [1, 2], cost: 19000, gain: 16, days: 14, daily: .45,
    description: 'Invite selected players to see early gameplay and share feedback.' },
  { id: 'gameplay-teaser', type: 'video', name: 'Gameplay teaser',
    phases: [1, 2, 3], cost: 14000, gain: 16, days: 12, daily: .4,
    description: 'Show combat, exploration or an upcoming feature in a short video.' },
  { id: 'cinematic-trailer', type: 'video', name: 'Cinematic trailer',
    phases: [2, 3], cost: 34000, gain: 23, days: 18, daily: .65,
    description: 'Launch a major story or version trailer across video channels.' },
  { id: 'creator-preview', type: 'creators', name: 'Creator previews & streams',
    phases: [1, 2, 3], cost: 28000, gain: 18, days: 14, daily: .6,
    description: 'Invite game creators to preview the world and its characters.' },
  { id: 'press-preview', type: 'creators', name: 'Press preview',
    phases: [2, 3], cost: 16000, gain: 14, days: 10, daily: .45,
    description: 'Share a press kit and invite journalists to try the game.' },
  { id: 'fan-art-contest', type: 'community', name: 'Fan-art contest',
    phases: [1, 2, 3], cost: 9500, gain: 11, days: 13, daily: .55,
    description: 'Encourage fans to create and share game-inspired artwork.' },
  { id: 'version-livestream', type: 'showcase', name: 'Version reveal livestream',
    phases: [3], cost: 26000, gain: 21, days: 12, daily: .65,
    description: 'Present upcoming content with a developer-hosted broadcast.' },
  { id: 'paid-ads', type: 'paid', name: 'Paid digital ad campaign',
    phases: [2, 3], cost: 38000, gain: 17, days: 15, daily: .55,
    description: 'Run video and app-store ads to reach new players.' },
  { id: 'convention-demo', type: 'showcase', name: 'Convention booth & demo',
    phases: [1, 2, 3], cost: 62000, gain: 23, days: 16, daily: .65,
    description: 'Show playable content at a fan or gaming convention.' }
];
const MAX_HYPE = 100;
const HISTORY_LIMIT = 60;
const COOLDOWN_DAYS = 21;
const MAX_SIMULTANEOUS = 2;
const round = value => Math.round(value * 100) / 100;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const activityFor = id => MARKETING_ACTIVITIES.find(activity => activity.id === id);
const initialMarketingActivities = () => ({ version: 1, nextId: 0, lastDay: null, history: [] });

function validMarketingActivities(state) {
  const data = state?.marketingActivities;
  if (data == null) return true; // old saves; migration initializes without grants
  if (!record(data) || data.version !== 1 || !integer(data.nextId) ||
      data.lastDay !== null && (!integer(data.lastDay) || data.lastDay > state.d) ||
      !Array.isArray(data.history) || data.history.length > HISTORY_LIMIT) return false;
  const seen = new Set();
  return data.history.every(entry => {
    const activity = activityFor(entry?.type);
    if (!activity || !integer(entry.id) || entry.id < 1 || seen.has(entry.id) ||
        !integer(entry.day) || entry.day > state.d ||
        !integer(entry.endDay) || entry.endDay !== entry.day + activity.days ||
        ![0,1,2,3].includes(entry.phase) || !activity.phases.includes(entry.phase) ||
        !finite(entry.gain) || entry.gain < 0 || entry.gain > MAX_HYPE ||
        (entry.delivered !== undefined && (!finite(entry.delivered) ||
          entry.delivered < 0 || entry.delivered > entry.gain + .01)) ||
        entry.cost !== activity.cost || entry.id > data.nextId ||
        (entry.planId !== undefined && (!Number.isSafeInteger(entry.planId) || entry.planId < 1))) return false;
    seen.add(entry.id);
    return true;
  });
}
function migrateMarketingActivities(state) {
  state.marketingActivities ??= initialMarketingActivities();
  // Older saves already received their publicity on campaign creation.
  // Missing 'delivered' therefore means its original gain was fully applied;
  // never pay an old campaign twice after an upgrade.
  return state.marketingActivities;
}
function marketingHype(state) {
  return clamp(finite(state?.socialPublicity?.hype) ? state.socialPublicity.hype : 0, 0, MAX_HYPE);
}
function hypeDemandMultiplier(state) {
  // Even a full 100-point campaign cannot replace compelling game content.
  return round(1 + .18 * marketingHype(state) / MAX_HYPE);
}
// A rolling twelve-week window discourages permanent hype from endless paid
// campaigns. This is derived from saved campaign history, not a new penalty
// that gets applied each time the screen renders.
const FATIGUE_WINDOW_DAYS = 84;
function marketingFatigue(state) {
  const day = integer(state?.d) ? state.d : 0;
  const recent = (state?.marketingActivities?.history || []).filter(entry =>
    integer(entry?.day) && entry.day <= day && entry.day > day - FATIGUE_WINDOW_DAYS);
  const counts = new Map();
  for (const entry of recent) counts.set(entry.type, (counts.get(entry.type) || 0) + 1);
  const repeats = [...counts.values()].reduce((sum, count) => sum + Math.max(0, count - 2), 0);
  return round(clamp(Math.max(0, recent.length - 3) * .06 + repeats * .035, 0, .42));
}
// A heavily promoted game with poor player satisfaction raises expectations
// it cannot meet. High-quality games retain the upside of effective marketing.
function marketingExpectationRisk(state) {
  if (state?.ph !== 3) return { risk: 0, churnMultiplier: 1, paidDemandMultiplier: 1, satisfactionPenalty: 0 };
  const hype = clamp(marketingHype(state), 0, MAX_HYPE);
  const satisfaction = clamp(finite(state?.sat) ? state.sat : 60, 0, 100);
  const mismatch = clamp((hype - 55) / 45, 0, 1) * clamp((60 - satisfaction) / 35, 0, 1);
  const risk = round(clamp(mismatch, 0, 1));
  return { risk, churnMultiplier: round(1 + .18 * risk),
    paidDemandMultiplier: round(1 - .17 * risk), satisfactionPenalty: round(3 * risk) };
}
function marketingActivitiesStatus(state) {
  const data = state?.marketingActivities || initialMarketingActivities();
  const day = integer(state?.d) ? state.d : 0;
  const active = data.history.filter(entry => entry.endDay > day).map(entry => ({
    ...entry, progress: clamp(Math.round(100 * (day - entry.day) /
      Math.max(1, entry.endDay - entry.day)), 0, 100),
    remainingDays: Math.max(0, entry.endDay - day),
    delivered: entry.delivered ?? entry.gain
  }));
  const mostRecent = data.history.at(0);
  return { score: round(marketingHype(state)), fatigue: marketingFatigue(state),
    expectations: marketingExpectationRisk(state), active, history: data.history,
    lastActivityDay: Math.max(state?.socialPublicity?.lastPostDay ?? -1, mostRecent?.day ?? -1),
    freeSlots: Math.max(0, MAX_SIMULTANEOUS - active.length),
    upcomingEndDay: active.length ? Math.min(...active.map(entry => entry.endDay)) : null,
    noCampaigns: !active.length };
}
// A new release has its own marketing work; older saved release plans keep
// their original workflow and unrelated global hype does not satisfy this.
function releaseMarketingStatus(state, plan) {
  // New feature releases require a campaign, and every active x.0 major
  // release must satisfy the same gate, including plans from older saves.
  // Historical hotfix plans may still be played, but they never require marketing.
  const required = plan?.updateKind !== 'hotfix' && (plan?.marketingRequired === true ||
    plan?.updateKind === 'major' && plan?.versionBump === 'major' &&
    ['draft','qa','ready'].includes(plan?.status));
  const history = (state?.marketingActivities?.history || []).filter(entry =>
    Number.isSafeInteger(plan?.id) && entry.phase === 3 && entry.planId === plan.id);
  const day = Number.isSafeInteger(state?.d) ? state.d : 0;
  const active = history.filter(entry => day < entry.endDay);
  const completed = history.filter(entry => day >= entry.endDay);
  const percent = completed.length ? 100 : active.length ?
    Math.max(0, Math.min(99, Math.round(Math.max(...active.map(entry =>
      100 * (day - entry.day) / Math.max(1, entry.endDay - entry.day)))))) : 0;
  return { required, ready: !required || completed.length > 0, percent,
    count: history.length, active, completed,
    status: !required ? 'No marketing requirement' :
      completed.length ? completed.length + ' campaign' + (completed.length === 1 ? '' : 's') + ' completed' :
      active.length ? 'Campaign in progress · ' + percent + '%' :
      'Start a campaign for this update' };
}
function quoteMarketingActivity(state, id) {
  const activity = activityFor(id);
  if (!activity) return { ok: false, error: 'Choose a marketing activity.' };
  if (!state?.g || state.over || !activity.phases.includes(state.ph))
    return { ok: false, error: 'This activity is not available at this stage.' };
  const data = state.marketingActivities || initialMarketingActivities(), day = state.d || 0;
  const active = data.history.filter(entry => entry.endDay > day);
  if (active.length >= MAX_SIMULTANEOUS)
    return { ok: false, error: 'Finish an active campaign before starting another.' };
  const recent = data.history.find(entry => entry.type === id);
  if (recent && day - recent.day < COOLDOWN_DAYS)
    return { ok: false, error: 'You can repeat this activity in ' +
      (COOLDOWN_DAYS - day + recent.day) + ' days.' };
  if (!finite(state.cash) || state.cash < activity.cost)
    return { ok: false, error: 'Not enough funds for this campaign.' };
  const score = marketingHype(state);
  // Diminishing publicity above 60; high spend cannot guarantee a win.
  const fatigue = marketingFatigue(state);
  const gain = round(Math.min(MAX_HYPE - score,
    activity.gain * (1 - .5 * score / MAX_HYPE) * (1 - .7 * fatigue)));
  return { ok: true, activity, cost: activity.cost, gain, fatigue, days: activity.days,
    endDay: day + activity.days };
}
function startMarketingActivity(state, id) {
  const quote = quoteMarketingActivity(state, id);
  if (!quote.ok) return quote;
  const data = migrateMarketingActivities(state), publicity = migrateSocialPublicity(state);
  // Decay must begin even when there has never been a Social post.
  publicity.lastDecayDay ??= state.d;
  state.cash -= quote.cost;
  recordFinance(state, -quote.cost, 'expense', state.ph === 3 ? 'Live marketing' : 'Launch marketing', quote.activity.name);
  // Charging for the production slot does not create instant publicity.
  // Hype arrives gradually over the campaign's actual duration.
  const plan = state.ph === 3 ? (state.releasePlans || []).find(plan =>
    ['draft', 'qa', 'ready'].includes(plan?.status)) : null;
  const entry = { id: ++data.nextId, type: id, day: state.d,
    endDay: quote.endDay, phase: state.ph, ...(plan ? { planId: plan.id } : {}), cost: quote.cost,
    gain: quote.gain, delivered: 0 };
  data.history.unshift(entry);
  data.history = data.history.slice(0, HISTORY_LIMIT);
  data.lastDay = state.d;
  return { ok: true, activity: quote.activity, entry,
    hype: marketingHype(state), gain: quote.gain, days: quote.days };
}
function advanceMarketingActivities(state) {
  const data = migrateMarketingActivities(state);
  if (!integer(state.d) || data.lastDay != null && data.lastDay >= state.d) return marketingHype(state);
  const publicity = migrateSocialPublicity(state);
  const from = data.lastDay == null ? state.d : data.lastDay + 1;
  for (let day = from; day <= state.d; day++) {
    for (const entry of data.history) {
      if (entry.day >= day || entry.endDay < day) continue;
      // Legacy campaigns applied their complete gain at activation. They
      // cannot receive that same publicity again.
      if (entry.delivered === undefined) continue;
      const activity = activityFor(entry.type);
      if (!activity) continue;
      const elapsed = Math.min(activity.days, day - entry.day);
      const due = round(entry.gain * elapsed / activity.days);
      const added = Math.max(0, round(due - entry.delivered));
      publicity.hype = round(clamp(marketingHype(state) + added, 0, MAX_HYPE));
      entry.delivered = due;
    }
  }
  data.lastDay = state.d;
  return marketingHype(state);
}
export { MARKETING_TYPES, MARKETING_ACTIVITIES, initialMarketingActivities,
  validMarketingActivities, migrateMarketingActivities, marketingHype, hypeDemandMultiplier,
  marketingActivitiesStatus, marketingFatigue, marketingExpectationRisk,
  quoteMarketingActivity, startMarketingActivity, advanceMarketingActivities, releaseMarketingStatus };
