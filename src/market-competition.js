import { MARKET_STUDIOS, competitorCalendar, marketTrend, rivalDailyRevenue } from './market-model.js';
import { activeBanners } from './banners.js';

// Fictional, reproducible rival campaigns. No calls to gameplay RNG or APIs.
const CAMPAIGN_NAMES = [
  ['limited', 'Featured hero', 'New character spotlight'],
  ['weapon', 'Signature arsenal', 'Featured weapon collection'],
  ['special', 'Festival headliner', 'Limited-time marquee character'],
  ['rerun', 'Returning favorite', 'Returning character showcase']
];
const RIVAL_HEROES = {
  solstice: ['Aurelia', 'The Dawnkeeper', 'Vesper'],
  orbit: ['Nova-7', 'Lyra Protocol', 'Echo'],
  neon: ['Riot Star', 'Chrome Luna', 'Mika'],
  ashen: ['Noctis', 'Ember Warden', 'Seraph'],
  cloud: ['Cirrus', 'Aria', 'Skyglass'],
  horizon: ['Helio', 'Cassian', 'Vega'],
  pixel: ['Pixel Wisp', 'Marin', 'Atlas']
};
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const rounded = n => Math.round(n * 100) / 100;
const safeDay = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
// Resolve pre-v0.8.26 game concepts without modifying the save. An old game
// must face exactly the same rivals before and after its genre is migrated.
const LEGACY_THEMES = {
  'Fantasy RPG': 'fantasy', 'Sci-fi': 'space', Idol: 'urban',
  'School life': 'urban', Cyberpunk: 'urban', Mythology: 'dark-fantasy'
};
function gamePositioning(game) {
  const legacy = typeof game?.genre === 'string';
  return {
    theme: game?.theme ?? (legacy ? LEGACY_THEMES[game.genre] || 'fantasy' : null),
    mechanics: game?.mechanics ?? (legacy ? 'action-rpg' : null)
  };
}
function rivalBanners(fromDay, throughDay, currentDay = throughDay) {
  const from = safeDay(fromDay), to = Math.max(from, safeDay(throughDay)), today = safeDay(currentDay);
  const list = [];
  MARKET_STUDIOS.forEach((studio, studioIndex) => {
    const cadence = 28 + (studioIndex % 3) * 7, duration = 14 + (studioIndex % 2) * 7;
    const startFirst = studio.offset + 6;
    let sequence = Math.max(0, Math.floor((from - startFirst - duration) / cadence));
    for (let start = startFirst + sequence * cadence; start <= to; start += cadence, sequence++) {
      const end = start + duration - 1;
      if (end < from) continue;
      const [kind, label, purpose] = CAMPAIGN_NAMES[(studioIndex + sequence) % CAMPAIGN_NAMES.length];
      const hero = RIVAL_HEROES[studio.id][sequence % RIVAL_HEROES[studio.id].length];
      list.push({
        id: studio.id + ':banner:' + start, studioId: studio.id, studio: studio.name,
        game: studio.game, theme: studio.theme, mechanics: studio.mechanics,
        title: label + ' · ' + hero, hero, description: purpose,
        kind, startDay: start, endDay: end,
        status: today < start ? 'upcoming' : today > end ? 'ended' : 'active'
      });
    }
  });
  return list.sort((a, b) => a.startDay - b.startDay || a.studio.localeCompare(b.studio));
}
function rivalAudience(studio, day) {
  // Estimated concurrent active audience from the fictional competitor's
  // simulated daily sales, not the player's real economy or an external API.
  return Math.round(rivalDailyRevenue(studio, safeDay(day)) / .23);
}
function marketPosition(state) {
  const day = safeDay(state?.d), player = state?.ph === 3 && Number.isFinite(state?.mau) ?
    Math.max(0, state.mau) : 0;
  const rivals = MARKET_STUDIOS.map(studio => ({
    studioId: studio.id, name: studio.name, theme: studio.theme, mechanics: studio.mechanics,
    audience: rivalAudience(studio, day), player: false
  }));
  const rivalTotal = rivals.reduce((total, rival) => total + rival.audience, 0);
  const share = player + rivalTotal > 0 ? player / (player + rivalTotal) : 0;
  const ranking = [...rivals, { studioId: 'player', name: state?.g?.n || 'Your game',
    audience: player, player: true }].sort((a, b) => b.audience - a.audience || a.name.localeCompare(b.name));
  return { day, player, rivalTotal, totalAudience: player + rivalTotal, share,
    sharePercent: rounded(share * 100), rank: ranking.findIndex(row => row.player) + 1,
    rankTotal: ranking.length, rivals: rivals.sort((a, b) => b.audience - a.audience) };
}
// Competitive resilience is earned by an actually published package, not by
// opening a plan or scheduling unlimited discounts. All inputs are read-only.
function releaseCompetitiveQuality(state, release, day) {
  if (!release || release.legacy || release.type === 'launch' ||
      !Number.isSafeInteger(release.day) || release.day > day) return null;
  const age = Math.max(0, day - release.day);
  if (age > 84) return null;
  const keys = [...new Set(Array.isArray(release.contentKeys) ? release.contentKeys.filter(key => typeof key === 'string') : [])];
  const features = Math.max(Number.isSafeInteger(release.majorFeatureCount) ?
    release.majorFeatureCount : 0, keys.filter(key => key.startsWith('u:')).length);
  const polish = Number.isFinite(release.polishScore) ? clamp(release.polishScore, 0, 100) : 0;
  const discounts = Number.isSafeInteger(release.planId) ? (state?.livePromotions || [])
    .filter(promo => promo?.planId === release.planId &&
      ['discount', 'combo', 'bonus'].includes(promo.presetId)).length : 0;
  const breadth = new Set(keys.map(key => key.split(':')[0])).size;
  const impressive = polish >= 78 && (features >= 3 || keys.length >= 6) ||
    polish >= 88 && features >= 2 && discounts >= 1;
  // An enormous but poorly polished package is not impressive. A discount
  // by itself cannot mask a weak update; promotions have diminishing returns.
  const quality = clamp((polish - 55) / 40, 0, 1);
  const strength = impressive ?
    clamp(.27 + quality * .26 + clamp(features / 5, 0, 1) * .25 +
      clamp(keys.length / 9, 0, 1) * .12 +
      clamp(discounts / 2, 0, 1) * .08 + clamp((breadth - 1) / 3, 0, 1) * .02, 0, .95) :
    clamp(.035 + quality * .065 + clamp(features / 5, 0, 1) * .035 +
      clamp(discounts / 2, 0, 1) * .02, 0, .15);
  return { age, features, polish, discounts, scope:keys.length, impressive,
    strength:rounded(strength), protection: strength * Math.exp(-age / 37) };
}
function competitionAge(state, day) {
  const launch = (state?.releases || []).find(release =>
    release?.type === 'launch' && Number.isSafeInteger(release.day) && release.day <= day);
  const start = launch?.day ?? (Number.isSafeInteger(state?.launchPublishedWeek) &&
    state.launchPublishedWeek > 0 ? (state.launchPublishedWeek - 1) * 7 : day);
  return Math.max(0, day - start);
}
function marketCompetition(state) {
  const day = safeDay(state?.d), position = marketPosition(state);
  const trend = marketTrend(day);
  const { theme, mechanics } = gamePositioning(state?.g);
  const daysBack = 14;
  const launches = competitorCalendar(Math.max(0, day - daysBack), day, day);
  const campaigns = rivalBanners(Math.max(0, day - 20), day, day)
    .filter(campaign => campaign.startDay <= day && campaign.endDay >= day);
  const affinity = studio => {
    // Same-setting and same-mechanics competitors contest the same fans.
    const themeMatch = !!theme && studio.theme === theme;
    const playMatch = !!mechanics && studio.mechanics === mechanics;
    const inDemand = studio.theme === trend.theme;
    return clamp(.72 + (themeMatch ? .38 : 0) + (playMatch ? .24 : 0) +
      (inDemand ? .1 : 0), .65, 1.5);
  };
  const launchRows = launches.map(event => {
    const studio = MARKET_STUDIOS.find(row => row.id === event.studioId);
    const age = day - event.day;
    const kindWeight = event.kind === 'major' ? 1.4 : event.kind === 'story' ? 1.0 :
      event.kind === 'event' ? .9 : .75;
    // Rival releases outperforming their baseline sales draw more attention.
    const momentum = clamp(rivalDailyRevenue(studio, day) / studio.base, .7, 1.5);
    return { ...event, momentum: rounded(momentum),
      weight: kindWeight * (1 - age / (daysBack + 1)) * affinity(studio) * momentum,
      themeMatch: !!theme && studio.theme === theme,
      mechanicsMatch: !!mechanics && studio.mechanics === mechanics };
  });
  const bannerRows = campaigns.map(campaign => {
    const studio = MARKET_STUDIOS.find(row => row.id === campaign.studioId);
    const age = day - campaign.startDay;
    const momentum = clamp(rivalDailyRevenue(studio, day) / studio.base, .7, 1.5);
    return { ...campaign, momentum: rounded(momentum),
      weight: (campaign.kind === 'special' ? .9 : .63) *
      (1 - Math.min(age, 20) / 48) * affinity(studio) * momentum,
      themeMatch: !!theme && studio.theme === theme };
  });
  const releaseChoices = (state?.releases || [])
    .map(release => ({ release, quality:releaseCompetitiveQuality(state, release, day) }))
    .filter(entry => entry.quality);
  const bestRelease = releaseChoices.sort((a, b) =>
    b.quality.protection - a.quality.protection)[0] || null;
  const newestPlayerRelease = (state?.releases || []).filter(release =>
    Number.isSafeInteger(release?.day) && release.day <= day &&
    !release.legacy && release.day >= day - 21 &&
    release.type !== 'launch').sort((a, b) => b.day - a.day)[0];
  const ownBanners = state?.ph === 3 ? activeBanners(state).length : 0;
  const response = clamp((bestRelease?.quality.protection || 0) * .67 +
    (newestPlayerRelease && !bestRelease ? .025 : 0) +
    Math.min(.16, ownBanners * .085), 0, .70);
  const raw = launchRows.reduce((sum, item) => sum + item.weight, 0) +
    bannerRows.reduce((sum, item) => sum + item.weight, 0);
  const yearsLive = competitionAge(state, day) / 336;
  // A persistent rising baseline models a maturing market. New studios still
  // face campaign pressure; several years later the same update must do more.
  const structural = clamp(yearsLive * .64, 0, 4);
  const pressure = state?.ph === 3 ?
    clamp((raw + structural) * (1 - response) *
      (1 - Math.min(.12, position.share * .15)), 0, 8) : 0;
  const strongest = [...launchRows, ...bannerRows].sort((a, b) => b.weight - a.weight)[0] || null;
  const recommendation = state?.ph !== 3 ?
    'Launch your game before planning a competitive response.' :
    pressure < .7 ? 'Competitors are relatively quiet. Prepare your next update while demand is available.' :
    bestRelease?.quality.impressive && bestRelease.quality.age < 35 ?
      'Your polished, substantial update is defending sales. Keep delivering varied high-quality content as the market matures.' :
    newestPlayerRelease ? 'A small update offers limited protection. Rivals increasingly require new features, strong polish and worthwhile shop offers.' :
    ownBanners ? 'Your banner is helping retain collectors. Create your next update and add fresh features or events.' :
    strongest?.startDay == null && strongest?.momentum >= 1.12 ?
      'A rival release is outperforming its usual sales. Create a new update, prioritize the current player demand and test it before launch.' :
    strongest?.kind === 'limited' || strongest?.kind === 'special' || strongest?.kind === 'weapon' ||
      strongest?.kind === 'rerun' ?
      'A rival banner is competing for collectors. Plan an update, then feature a developed character after Release QA.' :
      'A rival update is attracting players. Create a new update with an event, feature or quality improvement.';
  return {
    ...position, day, level: rounded(pressure), rawLevel: rounded(raw),
    response: rounded(response), yearsLive: rounded(yearsLive),
    maturityPressure: rounded(structural),
    releaseQuality: bestRelease?.quality || null,
    recentPlayerRelease: newestPlayerRelease?.name || null,
    ownBanners, launches: launchRows, banners: bannerRows, strongest, recommendation,
    acquisitionMultiplier: clamp(1 - pressure * .055, .55, 1),
    churnMultiplier: clamp(1 + pressure * .09, 1, 1.75),
    demandMultiplier: clamp(1 - pressure * .041, .64, 1),
    satisfactionPenalty: clamp(pressure * .55, 0, 4.4)
  };
}
const MARKET_SHARE_HISTORY_LIMIT = 120;
function recordMarketShare(state) {
  if (!state?.market || state.ph !== 3 || !state.g) return false;
  state.market.shareHistory ||= [];
  const data = marketPosition(state);
  const point = { day: data.day, share: data.sharePercent,
    player: rounded(data.player), rivalTotal: rounded(data.rivalTotal) };
  const history = state.market.shareHistory;
  if (history.length && history.at(-1).day > point.day) return false;
  if (history.length && history.at(-1).day === point.day) history[history.length - 1] = point;
  else history.push(point);
  if (history.length > MARKET_SHARE_HISTORY_LIMIT)
    history.splice(0, history.length - MARKET_SHARE_HISTORY_LIMIT);
  return true;
}
export { CAMPAIGN_NAMES, MARKET_SHARE_HISTORY_LIMIT, rivalBanners, rivalAudience,
  marketPosition, marketCompetition, releaseCompetitiveQuality, recordMarketShare };
