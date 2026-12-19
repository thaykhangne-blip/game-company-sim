import { YEAR_DAYS, MONTH_DAYS, dayYear, dayMonth, gameDate, annualGameSales } from './finance-model.js';

// All competitors and releases are fictional. Their daily revenue is stable
// across reloads and does not consume the player's gameplay random number seed.
const MARKET_STUDIOS = Object.freeze([
  { id: 'solstice', name: 'Solstice Interactive', game: 'Skybound Oath', theme: 'fantasy', mechanics: 'action-rpg', base: 34000, cadence: 42, offset: 14 },
  { id: 'orbit', name: 'Orbit Works', game: 'Astral Terminal', theme: 'space', mechanics: 'turn-based-rpg', base: 42000, cadence: 56, offset: 20 },
  { id: 'neon', name: 'Neon Alley Games', game: 'Midnight Circuit', theme: 'urban', mechanics: 'action-rpg', base: 31000, cadence: 42, offset: 29 },
  { id: 'ashen', name: 'Ashen Lantern', game: 'Eclipse Aria', theme: 'dark-fantasy', mechanics: 'adventure-rpg', base: 27500, cadence: 49, offset: 35 },
  { id: 'cloud', name: 'Cloudspire Studio', game: 'Celestial Roads', theme: 'fantasy', mechanics: 'adventure-rpg', base: 36500, cadence: 56, offset: 11 },
  { id: 'horizon', name: 'Horizon Mint', game: 'Solar Expedition', theme: 'space', mechanics: 'action-rpg', base: 24500, cadence: 49, offset: 5 },
  { id: 'pixel', name: 'Pixel Harbor', game: 'Metro Mythos', theme: 'urban', mechanics: 'turn-based-rpg', base: 21800, cadence: 42, offset: 8 }
]);

// Rivals reinvest revenue in seasonal advertising, aggressive shop offers and
// exclusive content. Every offensive is derived from the studio and game day:
// previews, save reloads and yearly ledger backfills produce the same results.
const RIVAL_OFFENSIVE_TYPES = Object.freeze([
  Object.freeze({ id:'advertising', title:'Advertising blitz', duration:12,
    weight:1.05, revenueLift:.30 }),
  Object.freeze({ id:'price-war', title:'Discount offensive', duration:14,
    weight:1.16, revenueLift:.26 }),
  Object.freeze({ id:'exclusive', title:'Exclusive character event', duration:18,
    weight:1.2, revenueLift:.33 }),
  Object.freeze({ id:'expansion', title:'Expansion showcase', duration:10,
    weight:1.38, revenueLift:.42 })
]);
function rivalGrowthFactor(studio, day) {
  const index = Math.max(0, MARKET_STUDIOS.findIndex(row => row.id === studio?.id));
  const years = Math.max(0, Number.isFinite(day) ? day : 0) / YEAR_DAYS;
  // Rivals increase their acquisition budgets and monetization over years;
  // growth eventually levels off rather than becoming an unbounded exponent.
  return 1 + Math.min(2.15, years * (.115 + (index % 4) * .012));
}
function rivalOffensiveAt(studio, day) {
  if (!studio || !Number.isSafeInteger(day) || day < 0) return null;
  const index = MARKET_STUDIOS.findIndex(row => row.id === studio.id);
  if (index < 0) return null;
  const cadence = 63 + (index % 3) * 14;
  const first = studio.offset + 10;
  if (day < first) return null;
  const sequence = Math.floor((day - first) / cadence);
  const startDay = first + sequence * cadence;
  const tactic = RIVAL_OFFENSIVE_TYPES[(index + sequence) % RIVAL_OFFENSIVE_TYPES.length];
  const age = day - startDay;
  if (age >= tactic.duration) return null;
  return {
    id: studio.id + ':offensive:' + startDay, studioId:studio.id,
    studio:studio.name, game:studio.game, theme:studio.theme,
    mechanics:studio.mechanics, kind:tactic.id, title:tactic.title,
    startDay, endDay:startDay + tactic.duration - 1, age,
    duration:tactic.duration, weight:tactic.weight,
    revenueLift:tactic.revenueLift,
    intensity:1 - .35 * age / Math.max(1, tactic.duration - 1)
  };
}
function rivalOffensives(fromDay, throughDay, currentDay = throughDay) {
  const from = Math.max(0, Math.floor(Number.isFinite(fromDay) ? fromDay : 0));
  const to = Math.max(from, Math.floor(Number.isFinite(throughDay) ? throughDay : from));
  const today = Math.max(0, Math.floor(Number.isFinite(currentDay) ? currentDay : to));
  const results = [];
  MARKET_STUDIOS.forEach((studio, index) => {
    const cadence = 63 + (index % 3) * 14, first = studio.offset + 10;
    const firstSequence = Math.max(0, Math.floor((from - first - 18) / cadence));
    for (let start = first + firstSequence * cadence; start <= to; start += cadence) {
      const tactic = rivalOffensiveAt(studio, start);
      if (!tactic || tactic.endDay < from) continue;
      results.push({ ...tactic, status:today < start ? 'upcoming' :
        today > tactic.endDay ? 'ended' : 'active' });
    }
  });
  return results.sort((a, b) => a.startDay - b.startDay || a.studio.localeCompare(b.studio));
}
const THEMES = [
  ['fantasy', 'Fantasy worlds', 'Exploration, elemental teams and familiar heroes'],
  ['space', 'Space adventures', 'Sci-fi mysteries, interplanetary stories and new worlds'],
  ['urban', 'Urban worlds', 'Modern cities, stylish heroes and supernatural mysteries'],
  ['dark-fantasy', 'Dark fantasy', 'Difficult battles, dramatic stakes and mysterious characters']
];
const MECHANICS = [
  ['action-rpg', 'Action RPG', 'Responsive combat and satisfying ability combos'],
  ['turn-based-rpg', 'Turn-based RPG', 'Planning teams and carefully choosing each move'],
  ['adventure-rpg', 'Adventure RPG', 'Exploring, solving quests and getting attached to the cast']
];
const UPDATE_WANTS = [
  { id: 'patch', label: 'Smoother, more reliable play',
    reason: 'Players want fewer crashes, clearer menus and a comfortable experience.' },
  { id: 'event', label: 'Fresh limited-time events',
    reason: 'Players are excited by short events, rewards and reasons to log in.' },
  { id: 'chapter', label: 'More story and character time',
    reason: 'Players want new chapters and time with favorite characters.' },
  { id: 'feature', label: 'New ways to play',
    reason: 'Players want quality-of-life features and fresh game activities.' }
];
const EVENT_NAMES = [
  ['major', 'New game expansion'],
  ['story', 'Story chapter'],
  ['event', 'Seasonal event'],
  ['feature', 'Gameplay feature update'],
  ['patch', 'Balance and bug fixes']
];
const MONTH_NAMES = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth',
  'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const RECORD = value => !!value && typeof value === 'object' && !Array.isArray(value);
const INTEGER = n => Number.isSafeInteger(n) && n >= 0;
const MONEY = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const round = n => Math.round(n * 100) / 100;
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function marketTrend(day) {
  const d = INTEGER(day) ? day : 0, season = Math.floor(d / MONTH_DAYS), year = dayYear(d);
  const theme = THEMES[(Math.floor(season / 2) + year - 1) % THEMES.length];
  const mechanics = MECHANICS[(Math.floor(season / 3) + year - 1) % MECHANICS.length];
  const wanted = UPDATE_WANTS[season % UPDATE_WANTS.length];
  const next = UPDATE_WANTS[(season + 1) % UPDATE_WANTS.length];
  return { day: d, year, month: dayMonth(d), theme: theme[0],
    themeLabel: theme[1], themeReason: theme[2], mechanics: mechanics[0],
    mechanicsLabel: mechanics[1], mechanicsReason: mechanics[2],
    content: wanted.id, contentLabel: wanted.label, contentReason: wanted.reason,
    nextContent: next.id, nextContentLabel: next.label,
    confidence: 'Fictional simulated market preference, not a real-world prediction' };
}
function initialMarket() {
  return { version: 1, lastDay: -1, startDay: 0, years: {}, shareHistory: [] };
}
function validMarketState(state) {
  const market = state?.market;
  if (market == null) return true;
  if (!RECORD(market) || market.version !== 1 ||
      !Number.isSafeInteger(market.lastDay) || market.lastDay < -1 ||
      !INTEGER(market.startDay) || market.startDay > state.d ||
      market.lastDay > state.d || !RECORD(market.years) ||
      Object.keys(market.years).length > 250) return false;
  // Optional for saves made before competitor market-share tracking existed.
  if (market.shareHistory != null) {
    if (!Array.isArray(market.shareHistory) || market.shareHistory.length > 120) return false;
    let previous = -1;
    for (const point of market.shareHistory) {
      if (!RECORD(point) || !INTEGER(point.day) || point.day > state.d || point.day <= previous ||
          !MONEY(point.player) || !MONEY(point.rivalTotal) ||
          !MONEY(point.share) || point.share > 100) return false;
      previous = point.day;
    }
  }
  return Object.entries(market.years).every(([year, studios]) =>
    /^[1-9]\d{0,7}$/.test(year) && RECORD(studios) &&
    Object.keys(studios).every(id => MARKET_STUDIOS.some(studio => studio.id === id)) &&
    Object.values(studios).every(MONEY));
}
function rivalDailyRevenue(studio, day) {
  const safe = Number.isSafeInteger(day) && day >= 0 ? day : 0;
  const trend = marketTrend(safe);
  const index = Math.max(0, MARKET_STUDIOS.findIndex(row => row.id === studio.id));
  const wave = .82 + (hash(studio.id + ':' + Math.floor(safe / 7)) % 40) / 100;
  const fit = studio.theme === trend.theme ? 1.16 : .95;
  const mechanic = studio.mechanics === trend.mechanics ? 1.1 : 1;
  const phase = safe - studio.offset;
  const age = phase >= 0 ? phase % studio.cadence : -1;
  const sequence = age >= 0 ? Math.floor(phase / studio.cadence) : -1;
  const kind = sequence >= 0 ? EVENT_NAMES[(sequence + index) % EVENT_NAMES.length][0] : null;
  const releaseLift = { major:.76, story:.32, event:.28, feature:.25, patch:.12 };
  // Major rival patches can cause sharp release-day spikes; they cool off
  // over the next two weeks rather than producing the old identical 5-day bump.
  const releaseBoost = age >= 0 && age < 14 ?
    1 + (releaseLift[kind] || 0) * Math.exp(-age / 5) : 1;
  const bannerCadence = 28 + (index % 3) * 7;
  const bannerPhase = safe - studio.offset - 6;
  const bannerAge = bannerPhase >= 0 ? bannerPhase % bannerCadence : -1;
  const bannerDuration = 14 + (index % 2) * 7;
  const bannerBoost = bannerAge >= 0 && bannerAge < bannerDuration ?
    1 + .22 * Math.exp(-bannerAge / 12) : 1;
  const offensive = rivalOffensiveAt(studio, safe);
  const offensiveBoost = offensive ? 1 + offensive.revenueLift * offensive.intensity : 1;
  return Math.round(studio.base * wave * fit * mechanic * releaseBoost *
    bannerBoost * offensiveBoost * rivalGrowthFactor(studio, safe));
}
function migrateMarket(state) {
  if (!RECORD(state.market)) {
    state.market = initialMarket();
    // Legacy saves receive a bounded five-year fictional backfill. The
    // studio's own historical finance data is never invented.
    state.market.startDay = Math.max(0, state.d - 5 * YEAR_DAYS);
    state.market.lastDay = state.market.startDay - 1;
  }
  if (!Array.isArray(state.market.shareHistory)) state.market.shareHistory = [];
  advanceMarket(state);
  return state.market;
}
function advanceMarket(state) {
  if (!RECORD(state?.market)) state.market = initialMarket();
  const market = state.market;
  const stop = INTEGER(state.d) ? state.d : 0;
  // Never reprocess a saved day or go backwards.
  for (let day = Math.max(market.startDay, market.lastDay + 1); day <= stop; day++) {
    const year = String(dayYear(day));
    const values = market.years[year] ||= {};
    for (const studio of MARKET_STUDIOS) {
      values[studio.id] = round((values[studio.id] || 0) + rivalDailyRevenue(studio, day));
    }
    market.lastDay = day;
  }
  return market;
}
function rankingRows(state, year, games) {
  const y = Math.max(1, Math.floor(year));
  // The second project only has rival data since it began. The original
  // project's market is the consistent studio-wide timeline.
  const market = (state?.gameId === 2 ? state.otherGame : state)?.market;
  const rows = MARKET_STUDIOS.map(studio => ({ id: studio.id,
    name: games ? studio.game : studio.name, game: studio.game, studio: studio.name,
    theme: studio.theme, revenue: market?.years?.[y]?.[studio.id] || 0, player: false }));
  if (state?.g) {
    const name = state.studio?.name || state.g.studioName || 'Your Studio';
    const {revenue, byGame} = annualGameSales(state,y);
    const titles = [state,state.otherGame].filter(game => {
      if (game?.ph !== 3) return false;
      const launch = game.releases?.find(release => release.type === 'launch')?.day ??
        (game.launchPublishedWeek ? (game.launchPublishedWeek-1)*7 : game.market?.startDay || 0);
      return launch < y * YEAR_DAYS;
    }).sort((a,b) => a.gameId - b.gameId);
    if (games) {
      const partial = revenue - byGame[1] - byGame[2] > .005;
      for (const game of titles) {
        const id = game.gameId || 1;
        rows.push({id:'player-'+id, gameId:id, name:game.g.n, game:game.g.n, studio:name,
          theme:game.g.theme, revenue:byGame[id], player:true, partial});
      }
    } else {
      rows.push({id:'player', name, studio:name, game:titles.map(g=>g.g.n).join(' · '),
        revenue, player:true});
    }
  }
  return rows.sort((a,b) => b.revenue - a.revenue || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((row,index) => ({...row,rank:index+1}));
}
function studioRankings(state, year = dayYear(state?.d || 0)) {
  return rankingRows(state,year,false);
}
export function gameRankings(state, year = dayYear(state?.d || 0)) {
  return rankingRows(state,year,true);
}
function competitorCalendar(fromDay, throughDay, currentDay) {
  const start = Math.max(0, Math.floor(fromDay));
  const end = Math.max(start, Math.floor(throughDay));
  const list = [];
  for (const studio of MARKET_STUDIOS) {
    let day = studio.offset;
    if (day < start) day += Math.ceil((start - day) / studio.cadence) * studio.cadence;
    for (; day <= end; day += studio.cadence) {
      const sequence = Math.round((day - studio.offset) / studio.cadence);
      const [kind, title] = EVENT_NAMES[(sequence + MARKET_STUDIOS.indexOf(studio)) % EVENT_NAMES.length];
      list.push({ id: studio.id + ':' + day, studioId: studio.id,
        studio: studio.name, game: studio.game, kind,
        title: title + ' — ' + studio.game, day, date: gameDate(day),
        status: day < currentDay ? 'past' : day === currentDay ? 'today' : 'upcoming' });
    }
  }
  return list.sort((a, b) => a.day - b.day || a.studio.localeCompare(b.studio));
}
function marketPeriod(view, focusDay) {
  const day = Math.max(0, Math.floor(focusDay));
  if (view === 'day') return { from: day, to: day, label: gameDate(day), step: 1 };
  if (view === 'year') {
    const from = (dayYear(day) - 1) * YEAR_DAYS;
    return { from, to: from + YEAR_DAYS - 1, label: 'Year ' + dayYear(day), step: YEAR_DAYS };
  }
  const from = Math.floor(day / MONTH_DAYS) * MONTH_DAYS;
  return { from, to: from + MONTH_DAYS - 1,
    label: MONTH_NAMES[dayMonth(day) - 1] + ' month · Year ' + dayYear(day),
    step: MONTH_DAYS };
}
export { MARKET_STUDIOS, THEMES, MECHANICS, UPDATE_WANTS, MONTH_NAMES,
  RIVAL_OFFENSIVE_TYPES, rivalGrowthFactor, rivalOffensiveAt, rivalOffensives,
  marketTrend, initialMarket, migrateMarket, advanceMarket, validMarketState,
  rivalDailyRevenue, studioRankings, competitorCalendar, marketPeriod };
