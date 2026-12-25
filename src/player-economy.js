import { bannerSynergy } from './character-synergy.js';
import { activeBanners, availableBannerPool } from './banners.js';
import { releaseSalesMomentum } from './sales-variation.js';
import { rerunForecast } from './banner-reruns.js';
import { rosterImpact } from './roster-production.js';
import { PACK_TIERS, MAX_PACKS, validId, economyPacksOf, migrateEconomyPacks, chooseEconomyPack } from './economy-packs.js';
import { validShopInventory, grantShopPackRewards } from './live-shop-packs.js';

const DEFAULT_PLAYER_ECONOMY = Object.freeze({ policy: 'balanced', currencyPerDollar: 80,
  welcomeCurrency: 800, welcomeTickets: 5, samplesPerProfile: 16 });
const PLAYER_ECONOMY_POLICIES = [
  { id: 'lean', name: 'Lean rewards', dailyCurrency: 40, dailyTickets: .5, satisfaction: -3,
    description: '40 currency per login, or one ticket every two logins. Lower rewards reduce player satisfaction.' },
  { id: 'balanced', name: 'Balanced rewards', dailyCurrency: 80, dailyTickets: 1, satisfaction: 0,
    description: '80 currency or one ticket per login, with a neutral reward satisfaction effect.' },
  { id: 'generous', name: 'Generous rewards', dailyCurrency: 120, dailyTickets: 2, satisfaction: 3,
    description: '120 currency or two tickets per login. More free pulls improve player satisfaction.' }
];
// These are transparent simulation assumptions, not measurements of real players.
const SPENDING_PROFILES = [
  { id: 'free', name: 'Free players', share: .80, dailyBudget: 0, weeklyBudgetCap: 0, dailyActive: .65, dailyPulls: 1 },
  { id: 'light', name: 'Light spenders', share: .15, dailyBudget: .5, weeklyBudgetCap: 3.5, dailyActive: .75, dailyPulls: 2 },
  { id: 'regular', name: 'Regular spenders', share: .04, dailyBudget: 2, weeklyBudgetCap: 14, dailyActive: .85, dailyPulls: 4 },
  { id: 'collector', name: 'Collectors', share: .01, dailyBudget: 10, weeklyBudgetCap: 70, dailyActive: .95, dailyPulls: 10 }
];
const MAX_DAILY_PULLS = 20;
const MAX_WALLET_VALUE = 1e12;
const HISTORY_LIMIT = 90;
const KINDS = ['standard', 'limited', 'weapon', 'beginner'];
const ACCESSES = ['Earned and purchased', 'Earned only', 'Tickets only'];
const COUNTERS = ['revenue', 'pulls', 'samplePulls', 'earnedCurrency', 'purchasedCurrency', 'earnedTickets', 'purchasedTickets'];
const FUNDING = ['earnedSpent', 'paidSpent', 'earnedTicketsSpent', 'paidTicketsSpent'];
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const positiveInteger = value => integer(value) && value > 0;
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const amount = (value, maximum = MAX_WALLET_VALUE) => nonnegative(value) ? Math.min(maximum, value) : 0;
const whole = (value, maximum = MAX_WALLET_VALUE) => Math.floor(amount(value, maximum));
const rounded = value => Math.round(value * 100) / 100;
const dayOf = state => integer(state?.d) ? state.d : 0;
// Feature-specific opening demand; smoothly settles to regular banner appeal.
function bannerOpeningDemand(kind, daysLive) {
  const age=Math.max(0,finite(daysLive)?daysLive:0);
  return kind==='limited' ? 1+.62*Math.exp(-age/5.5) :
    kind==='weapon' ? 1+.42*Math.exp(-age/6.5) : 1;
}
const populationOf = state => amount(state?.mau, 1e9);
const profileById = id => SPENDING_PROFILES.find(profile => profile.id === id);
const policyById = id => PLAYER_ECONOMY_POLICIES.find(policy => policy.id === id);
const emptyCounters = () => Object.fromEntries(COUNTERS.map(key => [key, 0]));
const emptyFunding = () => Object.fromEntries(FUNDING.map(key => [key, 0]));
const finiteCounters = value => record(value) && COUNTERS.every(key => nonnegative(value[key]));
const sampleSize = SPENDING_PROFILES.length * DEFAULT_PLAYER_ECONOMY.samplesPerProfile;

function walletDefaults(profile, index) {
  return { id: profile.id + '-' + (index + 1), profileId: profile.id, earned: 0, paid: 0,
    earnedTickets: 0, paidTickets: 0, ticketProgress: 0, budgetCents: 0, spentCents: 0,
    pulls: 0, welcomeGranted: false };
}

function initialEconomy(state) {
  return { version: 1, policy: DEFAULT_PLAYER_ECONOMY.policy,
    seed: ((finite(state?.rs) ? state.rs : 1) ^ 0x42f0e1eb) >>> 0,
    lastDay: null, startedDay: null,
    wallets: SPENDING_PROFILES.flatMap(profile => Array.from({ length: DEFAULT_PLAYER_ECONOMY.samplesPerProfile },
      (_, index) => walletDefaults(profile, index))),
    totals: emptyCounters(), lastReport: null, history: [] };
}

function validRules(rules) {
  return record(rules) && positiveInteger(rules.cost) && rules.cost <= 10000 &&
    nonnegative(rules.rate) && rules.rate <= 100 && nonnegative(rules.mid) && rules.rate + rules.mid <= 100 &&
    integer(rules.pity) && rules.pity <= 10000 && nonnegative(rules.featured) && rules.featured <= 100 &&
    typeof rules.carry === 'boolean' && typeof rules.featuredGuarantee === 'boolean' && ACCESSES.includes(rules.access);
}

function validSnapshotItem(item) {
  return record(item) && positiveInteger(item.id) && [4, 5].includes(item.r) &&
    ['4c', '5c', '4w', '5w'].includes(item.t) && typeof item.n === 'string';
}

function validBannerSnapshot(banner) {
  return record(banner) && positiveInteger(banner.id) && typeof banner.name === 'string' &&
    KINDS.includes(banner.kind) && validRules(banner.rules) &&
    ['pool', 'offPool'].every(key => Array.isArray(banner[key]) && banner[key].every(validSnapshotItem));
}

function validOrder(order, day) {
  return record(order) && typeof order.id === 'string' && order.day === day &&
    typeof order.walletId === 'string' && !!profileById(order.profileId) && positiveInteger(order.bannerId) &&
    positiveInteger(order.count) && order.count <= MAX_DAILY_PULLS && nonnegative(order.weight) && order.weight <= 1e9 &&
    nonnegative(order.purchaseRevenue) && FUNDING.every(key => nonnegative(order[key]));
}

function validDayReport(report) {
  return record(report) && report.processed === true && integer(report.day) &&
    nonnegative(report.population) && report.population <= 1e9 && report.sampleSize === sampleSize &&
    finiteCounters(report) && Array.isArray(report.orders) && report.orders.length <= sampleSize * 16 &&
    report.orders.every(order => validOrder(order, report.day)) &&
    Array.isArray(report.banners) && report.banners.length <= 16 && report.banners.every(validBannerSnapshot) &&
    Array.isArray(report.byBanner) && report.byBanner.every(row => record(row) && positiveInteger(row.id) && finiteCounters(row)) &&
    Array.isArray(report.profiles) && report.profiles.length === SPENDING_PROFILES.length &&
    report.profiles.every(row => record(row) && !!profileById(row.id) && finiteCounters(row)) &&
    !!policyById(report.policy) && finite(report.satisfactionDelta) &&
    (report.packSales == null || (Array.isArray(report.packSales) && report.packSales.length >= 1 &&
      report.packSales.length <= MAX_PACKS && new Set(report.packSales.map(row => row?.id)).size === report.packSales.length &&
      report.packSales.every(row => record(row) && validId(row.id) &&
        (row.name == null || typeof row.name === 'string' && row.name.length <= 40) &&
        ['purchases', 'revenue', 'units', 'tickets'].every(key => nonnegative(row[key])))));
}

function validatePlayerEconomyState(state) {
  const economy = state?.playerEconomy;
  if (economy == null) return true;
  if (!record(economy) || economy.version !== 1 || !policyById(economy.policy) || !integer(economy.seed) || economy.seed > 0xffffffff ||
      ![economy.lastDay, economy.startedDay].every(day => day === null || integer(day)) ||
      !Array.isArray(economy.wallets) || economy.wallets.length !== sampleSize || !finiteCounters(economy.totals)) return false;
  const ids = new Set();
  for (const wallet of economy.wallets) {
    const profile = profileById(wallet?.profileId);
    if (!record(wallet) || !profile || typeof wallet.id !== 'string' || ids.has(wallet.id) ||
        !Array.from({ length: DEFAULT_PLAYER_ECONOMY.samplesPerProfile }, (_, index) => profile.id + '-' + (index + 1)).includes(wallet.id) ||
        !['earned', 'paid', 'earnedTickets', 'paidTickets', 'spentCents', 'pulls'].every(key => integer(wallet[key]) && wallet[key] <= MAX_WALLET_VALUE) ||
        !nonnegative(wallet.ticketProgress) || wallet.ticketProgress >= 1 || !integer(wallet.budgetCents) ||
        wallet.budgetCents > profile.weeklyBudgetCap * 100 || typeof wallet.welcomeGranted !== 'boolean' ||
        (wallet.shopInventory !== undefined && !validShopInventory(wallet.shopInventory))) return false;
    ids.add(wallet.id);
  }
  return (economy.lastReport === null || (validDayReport(economy.lastReport) && economy.lastReport.day === economy.lastDay)) &&
    Array.isArray(economy.history) && economy.history.length <= HISTORY_LIMIT &&
    economy.history.every(day => record(day) && integer(day.day) && finiteCounters(day));
}

function migratePlayerEconomy(state) {
  const fresh = initialEconomy(state);
  const saved = record(state.playerEconomy) && state.playerEconomy.version === 1 ? state.playerEconomy : fresh;
  const byId = new Map((Array.isArray(saved.wallets) ? saved.wallets : []).filter(record).map(wallet => [wallet.id, wallet]));
  saved.version = 1;
  saved.policy = policyById(saved.policy)?.id || DEFAULT_PLAYER_ECONOMY.policy;
  saved.seed = integer(saved.seed) && saved.seed <= 0xffffffff ? saved.seed : fresh.seed;
  saved.lastDay = integer(saved.lastDay) ? saved.lastDay : null;
  saved.startedDay = integer(saved.startedDay) ? saved.startedDay : null;
  saved.wallets = fresh.wallets.map(wallet => {
    const previous = byId.get(wallet.id);
    if (!previous) return wallet;
    const profile = profileById(wallet.profileId);
    for (const key of ['earned', 'paid', 'earnedTickets', 'paidTickets', 'spentCents', 'pulls']) wallet[key] = whole(previous[key]);
    wallet.ticketProgress = nonnegative(previous.ticketProgress) && previous.ticketProgress < 1 ? previous.ticketProgress : 0;
    wallet.budgetCents = whole(previous.budgetCents, profile.weeklyBudgetCap * 100);
    wallet.welcomeGranted = previous.welcomeGranted === true;
    if (validShopInventory(previous.shopInventory)) {
      wallet.shopInventory = { ...previous.shopInventory,
        weapons: { ...(previous.shopInventory.weapons || {}) },
        characters: { ...(previous.shopInventory.characters || {}) } };
    }
    return wallet;
  });
  saved.totals = Object.fromEntries(COUNTERS.map(key => [key, amount(saved.totals?.[key], Number.MAX_SAFE_INTEGER)]));
  saved.lastReport = validDayReport(saved.lastReport) && saved.lastReport.day === saved.lastDay ? saved.lastReport : null;
  saved.history = (Array.isArray(saved.history) ? saved.history : []).filter(day => record(day) && integer(day.day) && finiteCounters(day)).slice(-HISTORY_LIMIT);
  state.playerEconomy = saved;
  return saved;
}

function setPlayerEconomyPolicy(state, id) {
  const policy = policyById(id);
  if (!state?.g) return { ok: false, error: 'Create a game before setting player rewards.' };
  if (!policy) return { ok: false, error: 'Choose a predefined player reward policy.' };
  migratePlayerEconomy(state).policy = policy.id;
  return { ok: true, policy: { ...policy } };
}

function nextRandom(economy) {
  economy.seed = (economy.seed + 0x6d2b79f5) >>> 0;
  let value = economy.seed;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
}

function randomSource(economy, supplied) {
  return () => {
    const value = typeof supplied === 'function' ? supplied() : nextRandom(economy);
    return finite(value) ? clamp(value, 0, 1 - Number.EPSILON) : .5;
  };
}

function snapshotBanners(state) {
  const gacha = state.gacha;
  if (!record(gacha)) return [];
  const running = activeBanners(state).slice(0, 16);
  const featuredAvailable = running.some(banner => ['limited', 'weapon'].includes(banner.kind) &&
    (!banner.releasePlanId || state.releasePlans?.some(plan =>
      plan.id === banner.releasePlanId && plan.status === 'published')));
  const lineups = running.flatMap(banner => {
    const rules = { cost: gacha.cost, rate: finite(banner.rate) ? banner.rate : gacha.rate, mid: gacha.mid,
      pity: gacha.pity, featured: gacha.featured, carry: gacha.carry !== false,
      featuredGuarantee: gacha.featuredGuarantee === true, access: gacha.access };
    if (!validRules(rules)) return [];
    if (banner.releasePlanId && !state.releasePlans?.some(plan => plan.id === banner.releasePlanId && plan.status === 'published')) return [];
    const pool = availableBannerPool(state, banner);
    if (!pool.length) return [];
    const kind = KINDS.includes(banner.kind) ? banner.kind : pool[0].t[1] === 'w' ? 'weapon' : 'limited';
    return [{banner,kind,pool,rules}];
  });
  const leads = lineups.filter(({kind}) => kind === 'limited')
    .map(({pool}) => pool.find(item => item.t === '5c')).filter(Boolean);
  return lineups.map(({banner,kind,pool,rules}) => {
    const selected = new Set(pool.map(item => item.id));
    const offPool = ['limited', 'weapon'].includes(kind) ? (Array.isArray(state.items) ? state.items : []).filter(item =>
      item && (item.done === true || item.done === 1) && item.releasePending !== true &&
      ['4c', '5c', '4w', '5w'].includes(item.t) && !selected.has(item.id) &&
      (kind === 'weapon' ? item.t[1] === 'w' : item.t[1] === 'c')) : [];
    const entry = item => ({ id: item.id, n: String(item.n ?? ''), r: item.r, t: item.t });
    // Fresh limited characters carry much stronger demand than the permanent
    // launch pool. Actual simulated purchases stay attributed to their banner.
    // Standard recovers when no limited or weapon banner is available.
    const daysLive = Math.max(0, dayOf(state) - (Math.max(1, Number(banner.s) || 1) - 1) * 7);
    const standardDecay = 1 - .55 * Math.min(1, daysLive / 42);
    const kindWeight = kind === 'standard' ? (featuredAvailable ? .14 : .85) * standardDecay :
      kind === 'limited' ? 2.6 : kind === 'weapon' ? 1.8 : .55;
    // Paid pull interest is strongest at banner launch, then fades smoothly
    // instead of staying flat for 14 days and dropping on a single boundary.
    // A rerun still has an opening weekend, tempered by rerunForecast.
    const novelty = bannerOpeningDemand(kind, daysLive);
    const rerun = rerunForecast(state, banner);
    const bonus = kind === 'limited' ? bannerSynergy(pool,leads)?.bonus || 0 : 0;
    return { id: banner.id, name: String(banner.name || pool[0].n || 'Banner'), kind, rules,
      rerunMultiplier: rerun?.salesMultiplier ?? 1,
      pool: pool.map(entry), offPool: offPool.map(entry),
      attraction: kindWeight * novelty * (1 + bonus/100) * (rerun?.salesMultiplier ?? 1) *
        (.5 + pool.reduce((sum, item) => sum + clamp(finite(item.pw) ? item.pw : 50, 0, 100), 0) / pool.length / 100) *
        pool.reduce((sum, item) => sum + rosterImpact(item).multiplier, 0) / pool.length };
  });
}

function selectBanner(banners, random) {
  const total = banners.reduce((sum, banner) => sum + banner.attraction, 0);
  let selection = random() * total;
  for (const banner of banners) {
    selection -= banner.attraction;
    if (selection < 0) return banner;
  }
  return banners.at(-1);
}

function fundPull(state, wallet, rules, profileId) {
  const funding = { ...emptyFunding(), purchaseCents: 0, purchasedCurrency: 0,
    purchasedTickets: 0, packId: null };
  if (rules.access === 'Tickets only') {
    if (wallet.earnedTickets + wallet.paidTickets < 1) {
      const pack = chooseEconomyPack(state, { budgetCents: wallet.budgetCents,
        shortage: 1, pullCost: rules.cost, access: rules.access, profileId });
      if (!pack) return null;
      wallet.budgetCents -= pack.priceCents;
      wallet.spentCents += pack.priceCents;
      wallet.paidTickets += pack.tickets;
      const extras = grantShopPackRewards(wallet,pack);
      funding.purchaseCents = pack.priceCents;
      funding.purchasedTickets = pack.tickets + extras;
      funding.packId = pack.id;
    }
    if (wallet.earnedTickets > 0) { wallet.earnedTickets--; funding.earnedTicketsSpent = 1; }
    else { wallet.paidTickets--; funding.paidTicketsSpent = 1; }
    return funding;
  }
  const paidAllowed = rules.access === 'Earned and purchased';
  // Shop bundles can grant standalone bonus pull tickets alongside currency.
  // Honor those entitlements on any paid-enabled banner before buying again.
  if (paidAllowed && wallet.paidTickets > 0) {
    wallet.paidTickets--;
    funding.paidTicketsSpent = 1;
    return funding;
  }
  const available = wallet.earned + (paidAllowed ? wallet.paid : 0);
  if (available < rules.cost) {
    if (!paidAllowed) return null;
    const pack = chooseEconomyPack(state, { budgetCents: wallet.budgetCents,
      shortage: rules.cost - available, pullCost: rules.cost, access: rules.access, profileId });
    if (!pack) return null;
    wallet.budgetCents -= pack.priceCents;
    wallet.spentCents += pack.priceCents;
    wallet.paid += pack.units;
    const extras = grantShopPackRewards(wallet,pack);
    funding.purchaseCents = pack.priceCents;
    funding.purchasedCurrency = pack.units;
    funding.purchasedTickets = extras;
    funding.packId = pack.id;
  }
  funding.earnedSpent = Math.min(wallet.earned, rules.cost);
  funding.paidSpent = rules.cost - funding.earnedSpent;
  wallet.earned -= funding.earnedSpent;
  wallet.paid -= funding.paidSpent;
  return funding;
}

function increment(target, values) {
  for (const key of COUNTERS) target[key] = Math.min(Number.MAX_SAFE_INTEGER, target[key] + (values[key] || 0));
}

function daySummary(report) {
  return { day: report.day, policy: report.policy, population: report.population, sampleSize: report.sampleSize,
    ...Object.fromEntries(COUNTERS.map(key => [key, report[key]])),
    byBanner: report.byBanner.map(banner => ({ ...banner })), profiles: report.profiles.map(profile => ({ ...profile })),
    ...(report.packSales ? { packSales: report.packSales.map(pack => ({ ...pack })) } : {}) };
}

function skipped(day, reason) {
  return { processed: false, day, reason, ...emptyCounters(), orders: [], banners: [], byBanner: [], profiles: [] };
}

function runPlayerEconomyDay(state, { random, interest = 1 } = {}) {
  const day = dayOf(state);
  if (state?.ph !== 3 || !state.g) return skipped(day, 'Player spending starts after launch.');
  const economy = migratePlayerEconomy(state);
  migrateEconomyPacks(state);
  if (economy.lastDay !== null && day <= economy.lastDay) return skipped(day, 'This day has already been simulated.');
  const population = populationOf(state), policy = policyById(economy.policy), draw = randomSource(economy, random);
  const banners = snapshotBanners(state);
  const access = ACCESSES.includes(state.gacha?.access) ? state.gacha.access : 'Earned and purchased';
  // Timing changes actual player spending, not a display-only sales estimate.
  // Average featured demand prevents running several reruns from stacking buffs.
  const featured = banners.filter(banner => ['limited', 'weapon'].includes(banner.kind));
  const rerunDemand = featured.length ?
    featured.reduce((sum, banner) => sum + banner.rerunMultiplier, 0) / featured.length : 1;
  const demand = clamp((finite(interest) ? interest : 1) * rerunDemand, .25, 2);
  // Release excitement drives extra *funded* pull sessions. The general
  // interest multiplier is capped at 2, so its old launch boost often vanished
  // entirely for healthy studios. This separate, bounded urgency survives
  // that cap; it never credits phantom revenue or bypasses wallet budgets.
  const releaseUrgency = Math.min(.85, releaseSalesMomentum(state));
  const satisfaction = finite(state.sat) ? clamp(state.sat, 0, 100) : 60;
  const report = { processed: true, day, population, sampleSize, policy: policy.id, satisfactionDelta: policy.satisfaction,
    ...emptyCounters(), orders: [], banners, byBanner: banners.map(banner => ({ id: banner.id, name: banner.name, kind: banner.kind,
      ...emptyCounters(), ...emptyFunding() })),
    packSales: economyPacksOf(state).packs.map(pack => ({ id: pack.id, name: pack.name,
      purchases: 0, revenue: 0, units: 0, tickets: 0 })),
    profiles: SPENDING_PROFILES.map(profile => ({ id: profile.id, name: profile.name,
      representedPlayers: population * profile.share, sampleWallets: DEFAULT_PLAYER_ECONOMY.samplesPerProfile,
      activeWallets: 0, dailyBudgetAccrual: profile.dailyBudget, weeklyBudgetCap: profile.weeklyBudgetCap,
      ...emptyCounters(), ...emptyFunding() })) };
  const profileRows = new Map(report.profiles.map(profile => [profile.id, profile]));
  const bannerRows = new Map(report.byBanner.map(banner => [banner.id, banner]));
  const orders = new Map();
  if (population > 0) for (const wallet of economy.wallets) {
    const profile = profileById(wallet.profileId), row = profileRows.get(profile.id);
    const weight = population * profile.share / DEFAULT_PLAYER_ECONOMY.samplesPerProfile;
    wallet.budgetCents = Math.min(profile.weeklyBudgetCap * 100, wallet.budgetCents + profile.dailyBudget * 100);
    const activeChance = clamp(profile.dailyActive * (.5 + satisfaction / 100) * Math.sqrt(demand), .05, 1);
    if (draw() >= activeChance) continue;
    row.activeWallets++;
    let earnedCurrency = 0, earnedTickets = 0;
    if (!wallet.welcomeGranted) {
      if (access === 'Tickets only') earnedTickets += DEFAULT_PLAYER_ECONOMY.welcomeTickets;
      else earnedCurrency += DEFAULT_PLAYER_ECONOMY.welcomeCurrency;
      wallet.welcomeGranted = true;
    }
    if (access === 'Tickets only') {
      wallet.ticketProgress += policy.dailyTickets;
      const tickets = Math.floor(wallet.ticketProgress);
      wallet.ticketProgress -= tickets;
      earnedTickets += tickets;
    } else earnedCurrency += policy.dailyCurrency;
    wallet.earned = Math.min(MAX_WALLET_VALUE, wallet.earned + earnedCurrency);
    wallet.earnedTickets = Math.min(MAX_WALLET_VALUE, wallet.earnedTickets + earnedTickets);
    const rewards = { earnedCurrency: earnedCurrency * weight, earnedTickets: earnedTickets * weight };
    increment(report, rewards);
    increment(row, rewards);
    if (!banners.length) continue;
    // Previously every active sample wallet immediately pulled as soon as
    // it received the same fixed login reward. That synchronized purchases
    // around the 160-currency / 80-per-day threshold and caused an artificial
    // high/low/high/low sales chart. Players now have independent spending
    // sessions: many save their currency for later and some spend immediately.
    // Earned rewards, real pack purchases, profile budgets and gacha outcomes
    // remain fully accounted for; no synthetic purchase revenue is added.
    const intent={free:.68,light:.76,regular:.86,collector:.94}[profile.id];
    const weekend=(day%7===5 || day%7===6) ? .045 : 0;
    const featuredDemand=featured.length>0 ? .035 : 0;
    const pullChance=clamp(intent+(demand-1)*.075+weekend+featuredDemand+
      releaseUrgency*.15,.35,.99);
    if(draw()>=pullChance)continue;
    const target = clamp(Math.round(profile.dailyPulls * demand *
      (1+releaseUrgency*.32) * (.75 + draw() * .5)), 1, MAX_DAILY_PULLS);
    for (let pull = 0; pull < target; pull++) {
      const banner = selectBanner(banners, draw), funding = fundPull(state, wallet, banner.rules, profile.id);
      if (!funding) break;
      const revenue = rounded(funding.purchaseCents / 100 * weight);
      const values = { revenue, pulls: weight, samplePulls: 1,
        purchasedCurrency: funding.purchasedCurrency * weight, purchasedTickets: funding.purchasedTickets * weight };
      increment(report, values);
      increment(row, values);
      if (funding.packId) {
        const packRow = report.packSales.find(pack => pack.id === funding.packId);
        if (packRow) {
          packRow.purchases += weight;
          packRow.revenue += revenue;
          packRow.units += funding.purchasedCurrency * weight;
          packRow.tickets += funding.purchasedTickets * weight;
        }
      }
      const bannerRow = bannerRows.get(banner.id);
      increment(bannerRow, values);
      const key = day + ':' + wallet.id + ':' + banner.id;
      if (!orders.has(key)) orders.set(key, { id: key, day, walletId: wallet.id, profileId: profile.id,
        bannerId: banner.id, count: 0, weight, purchaseRevenue: 0, ...emptyFunding() });
      const order = orders.get(key);
      order.count++;
      order.purchaseRevenue = rounded(order.purchaseRevenue + revenue);
      for (const field of FUNDING) {
        order[field] += funding[field];
        bannerRow[field] += funding[field] * weight;
        row[field] += funding[field] * weight;
      }
      wallet.pulls = Math.min(MAX_WALLET_VALUE, wallet.pulls + 1);
    }
  }
  report.orders = [...orders.values()];
  report.revenue = rounded(report.revenue);
  for (const row of [...report.byBanner, ...report.profiles, ...report.packSales]) row.revenue = rounded(row.revenue);
  increment(economy.totals, report);
  economy.totals.revenue = rounded(economy.totals.revenue);
  economy.lastDay = day;
  economy.startedDay ??= day;
  economy.lastReport = report;
  economy.history.push(daySummary(report));
  economy.history = economy.history.slice(-HISTORY_LIMIT);
  return report;
}

function playerEconomySummary(state) {
  const economy = record(state?.playerEconomy) ? state.playerEconomy : initialEconomy(state);
  const policy = policyById(economy.policy) || policyById(DEFAULT_PLAYER_ECONOMY.policy);
  const population = populationOf(state);
  const wallets = Array.isArray(economy.wallets) ? economy.wallets : [];
  const balance = { earned: 0, paid: 0, earnedTickets: 0, paidTickets: 0 };
  const profiles = SPENDING_PROFILES.map(profile => {
    const selected = wallets.filter(wallet => wallet.profileId === profile.id);
    const weight = population * profile.share / DEFAULT_PLAYER_ECONOMY.samplesPerProfile;
    const totals = selected.reduce((sum, wallet) => {
      for (const key of Object.keys(balance)) sum[key] += amount(wallet[key]) * weight;
      sum.budget += amount(wallet.budgetCents) / 100 * weight;
      return sum;
    }, { earned: 0, paid: 0, earnedTickets: 0, paidTickets: 0, budget: 0 });
    for (const key of Object.keys(balance)) balance[key] += totals[key];
    return { ...profile, dailyBudgetAccrual: profile.dailyBudget, representedPlayers: population * profile.share,
      sampleWallets: selected.length, balances: totals,
      today: economy.lastReport?.profiles?.find(row => row.id === profile.id) || { ...emptyCounters() } };
  });
  return { policy: { ...policy }, policies: PLAYER_ECONOMY_POLICIES.map(entry => ({ ...entry })),
    packs: economyPacksOf(state).packs.map(pack => ({ ...pack })),
    currencyPerDollar: DEFAULT_PLAYER_ECONOMY.currencyPerDollar, sampleSize, population, profiles, balance,
    today: economy.lastReport || null, totals: { ...emptyCounters(), ...(economy.totals || {}) },
    history: Array.isArray(economy.history) ? economy.history.map(day => ({ ...day })) : [],
    satisfactionDelta: policy.satisfaction, method: sampleSize + ' representative player wallets weighted to active players' };
}

export { DEFAULT_PLAYER_ECONOMY, PLAYER_ECONOMY_POLICIES, SPENDING_PROFILES, MAX_DAILY_PULLS,
  migratePlayerEconomy, validatePlayerEconomyState, setPlayerEconomyPolicy,
  runPlayerEconomyDay, playerEconomySummary, bannerOpeningDemand };
