import { DEFAULT_PLAYER_ECONOMY, SPENDING_PROFILES, MAX_DAILY_PULLS, validatePlayerEconomyState } from './player-economy.js';

const RESPONSE_KEYS = ['acquisitions', 'fiveStarAcquisitions', 'featuredAcquisitions', 'highRarityMaterials'];
const COUNT_KEYS = ['pulls', 'rarity3', 'rarity4', 'rarity5', 'featured', 'pityHits', 'guaranteeHits', 'duplicates', 'materials', ...RESPONSE_KEYS];
const KINDS = ['standard', 'limited', 'weapon', 'beginner'];
const MAX_RECENT = 40;
const MAX_HISTORY = 90;
const MAX_PITY_TRACKS = 64;
const SAMPLE_SIZE = SPENDING_PROFILES.length * DEFAULT_PLAYER_ECONOMY.samplesPerProfile;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const positiveInteger = value => integer(value) && value > 0;
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const amount = value => nonnegative(value) ? Math.min(Number.MAX_SAFE_INTEGER, value) : 0;
const count = value => Math.floor(amount(value));
const emptyCounts = () => Object.fromEntries(COUNT_KEYS.map(key => [key, 0]));
const emptyMetrics = () => ({ estimated: emptyCounts(), sample: emptyCounts(), revenue: 0 });
const walletProfile = id => typeof id === 'string' ? SPENDING_PROFILES.find(profile =>
  Array.from({ length: DEFAULT_PLAYER_ECONOMY.samplesPerProfile }, (_, index) => profile.id + '-' + (index + 1)).includes(id)) : null;
const close = (actual, expected) => Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-12);

function validCounts(value, whole = false) {
  return record(value) && COUNT_KEYS.every(key =>
    RESPONSE_KEYS.includes(key) && value[key] === undefined || (whole ? integer : nonnegative)(value[key]));
}

function validMetrics(value) {
  return record(value) && validCounts(value.estimated) && validCounts(value.sample, true) && nonnegative(value.revenue);
}

function validPity(value) {
  return record(value) && integer(value.count) && value.count <= 1e9 && typeof value.guaranteed === 'boolean' &&
    KINDS.includes(value.kind) && positiveInteger(value.bannerId) && integer(value.day);
}

function validWallet(value) {
  return record(value) && record(value.owned) && Object.entries(value.owned).every(([id, copies]) =>
    /^[1-9]\d*$/.test(id) && positiveInteger(Number(id)) && positiveInteger(copies)) &&
    record(value.pity) && Object.keys(value.pity).length <= MAX_PITY_TRACKS &&
    Object.entries(value.pity).every(([key, entry]) => /^(kind:(standard|limited|weapon|beginner)|banner:[1-9]\d*)$/.test(key) && validPity(entry));
}

function validOutcome(outcome) {
  return record(outcome) && integer(outcome.day) && !!walletProfile(outcome.walletId) &&
    SPENDING_PROFILES.some(profile => profile.id === outcome.profileId) && positiveInteger(outcome.bannerId) &&
    typeof outcome.bannerName === 'string' && KINDS.includes(outcome.kind) && [3, 4, 5].includes(outcome.rarity) &&
    (outcome.itemId === null || positiveInteger(outcome.itemId)) && typeof outcome.itemName === 'string' &&
    ['featured', 'duplicate', 'pityHit', 'guaranteeHit', 'material'].every(key => typeof outcome[key] === 'boolean') &&
    nonnegative(outcome.weight) && integer(outcome.pityBefore) && integer(outcome.pityAfter);
}

function validReport(report) {
  return validMetrics(report) && report.processed === true && integer(report.day) &&
    Array.isArray(report.byBanner) && report.byBanner.every(row => validMetrics(row) && positiveInteger(row.id) &&
      typeof row.name === 'string' && KINDS.includes(row.kind)) &&
    Array.isArray(report.profiles) && report.profiles.every(row => validMetrics(row) && SPENDING_PROFILES.some(profile => profile.id === row.id)) &&
    Array.isArray(report.recent) && report.recent.length <= MAX_RECENT && report.recent.every(validOutcome);
}

function initialPulls(state) {
  return { version: 1, seed: ((finite(state?.rs) ? state.rs : 1) ^ 0xb53c6fa9) >>> 0,
    startedDay: null, lastDay: null, wallets: {}, totals: emptyMetrics(), byBanner: {}, history: [], lastReport: null };
}

function validateGachaPullsState(state) {
  const pulls = state?.gachaPulls;
  if (pulls == null) return true;
  return record(pulls) && pulls.version === 1 && integer(pulls.seed) && pulls.seed <= 0xffffffff &&
    [pulls.startedDay, pulls.lastDay].every(day => day === null || integer(day)) &&
    record(pulls.wallets) && Object.keys(pulls.wallets).length <= SAMPLE_SIZE &&
    Object.entries(pulls.wallets).every(([id, wallet]) => !!walletProfile(id) && validWallet(wallet)) &&
    validMetrics(pulls.totals) && record(pulls.byBanner) && Object.values(pulls.byBanner).every(row =>
      validMetrics(row) && positiveInteger(row.id) && typeof row.name === 'string' && KINDS.includes(row.kind)) &&
    Array.isArray(pulls.history) && pulls.history.length <= MAX_HISTORY &&
    pulls.history.every(day => validMetrics(day) && integer(day.day)) &&
    (pulls.lastReport === null || (validReport(pulls.lastReport) && pulls.lastReport.day === pulls.lastDay));
}

function normalizedMetrics(value) {
  const result = emptyMetrics();
  for (const key of COUNT_KEYS) {
    result.estimated[key] = amount(value?.estimated?.[key]);
    result.sample[key] = count(value?.sample?.[key]);
  }
  result.revenue = amount(value?.revenue);
  return result;
}

function responseMeasured(row) {
  return row?.responseMeasured !== false && RESPONSE_KEYS.every(key =>
    nonnegative(row?.estimated?.[key]) && integer(row?.sample?.[key]));
}

function normalizeReport(report) {
  return { ...report, ...normalizedMetrics(report), responseMeasured: responseMeasured(report),
    byBanner: report.byBanner.map(row => ({ ...row, ...normalizedMetrics(row) })),
    profiles: report.profiles.map(row => ({ ...row, ...normalizedMetrics(row) })) };
}

function prunePity(wallet) {
  const entries = Object.entries(wallet.pity);
  if (entries.length <= MAX_PITY_TRACKS) return;
  const kinds = entries.filter(([key]) => key.startsWith('kind:'));
  const banners = entries.filter(([key]) => key.startsWith('banner:')).sort((a, b) => b[1].day - a[1].day || b[1].bannerId - a[1].bannerId);
  wallet.pity = Object.fromEntries([...kinds, ...banners.slice(0, MAX_PITY_TRACKS - kinds.length)]);
}

function migrateGachaPulls(state) {
  const fresh = initialPulls(state);
  const saved = record(state.gachaPulls) && state.gachaPulls.version === 1 ? state.gachaPulls : fresh;
  saved.version = 1;
  saved.seed = integer(saved.seed) && saved.seed <= 0xffffffff ? saved.seed : fresh.seed;
  saved.startedDay = integer(saved.startedDay) ? saved.startedDay : null;
  saved.lastDay = integer(saved.lastDay) ? saved.lastDay : null;
  saved.wallets = Object.fromEntries(Object.entries(record(saved.wallets) ? saved.wallets : {}).flatMap(([id, old]) => {
    if (!walletProfile(id) || !record(old)) return [];
    const wallet = {
      owned: Object.fromEntries(Object.entries(record(old.owned) ? old.owned : {}).filter(([item, copies]) =>
        /^[1-9]\d*$/.test(item) && positiveInteger(Number(item)) && positiveInteger(copies))),
      pity: Object.fromEntries(Object.entries(record(old.pity) ? old.pity : {}).filter(([key, entry]) =>
        /^(kind:(standard|limited|weapon|beginner)|banner:[1-9]\d*)$/.test(key) && validPity(entry)))
    };
    prunePity(wallet);
    return [[id, wallet]];
  }));
  saved.totals = normalizedMetrics(saved.totals);
  saved.byBanner = Object.fromEntries(Object.entries(record(saved.byBanner) ? saved.byBanner : {}).filter(([, row]) =>
    validMetrics(row) && positiveInteger(row.id) && typeof row.name === 'string' && KINDS.includes(row.kind))
    .map(([key, row]) => [key, { ...row, ...normalizedMetrics(row) }]));
  saved.history = (Array.isArray(saved.history) ? saved.history : []).filter(day => validMetrics(day) && integer(day.day)).slice(-MAX_HISTORY)
    .map(day => ({ ...day, ...normalizedMetrics(day), responseMeasured: responseMeasured(day),
      byBanner: (Array.isArray(day.byBanner) ? day.byBanner : []).map(row => ({ ...row, ...normalizedMetrics(row) })) }));
  saved.lastReport = validReport(saved.lastReport) && saved.lastReport.day === saved.lastDay ? normalizeReport(saved.lastReport) : null;
  state.gachaPulls = saved;
  return saved;
}

function randomSource(pulls, supplied) {
  return () => {
    let result;
    if (typeof supplied === 'function') result = supplied();
    else {
      pulls.seed = (pulls.seed + 0x6d2b79f5) >>> 0;
      let value = pulls.seed;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      result = ((value ^ value >>> 14) >>> 0) / 4294967296;
    }
    return finite(result) ? clamp(result, 0, 1 - Number.EPSILON) : .5;
  };
}

function validateFundedDay(state, report) {
  if (!record(report) || report.processed !== true || !integer(report.day) || report.day !== state.d ||
      state.playerEconomy?.lastReport !== report || state.playerEconomy.lastDay !== report.day ||
      !validatePlayerEconomyState(state)) return false;
  const banners = new Map(report.banners.map(banner => [banner.id, banner]));
  const ids = new Set(), perWallet = new Map();
  let sample = 0, estimated = 0, revenue = 0;
  for (const order of report.orders) {
    const profile = walletProfile(order.walletId), banner = banners.get(order.bannerId);
    if (!profile || profile.id !== order.profileId || !banner || ids.has(order.id)) return false;
    const expectedWeight = report.population * profile.share / DEFAULT_PLAYER_ECONOMY.samplesPerProfile;
    if (!close(order.weight, expectedWeight)) return false;
    ids.add(order.id);
    perWallet.set(order.walletId, (perWallet.get(order.walletId) || 0) + order.count);
    if (perWallet.get(order.walletId) > MAX_DAILY_PULLS) return false;
    if (banner.rules.access === 'Tickets only') {
      if (order.earnedTicketsSpent + order.paidTicketsSpent !== order.count || order.earnedSpent || order.paidSpent) return false;
    } else if (order.earnedSpent + order.paidSpent !== banner.rules.cost * order.count ||
        order.earnedTicketsSpent || order.paidTicketsSpent || (banner.rules.access === 'Earned only' && order.paidSpent)) return false;
    sample += order.count;
    estimated += order.count * order.weight;
    revenue += order.purchaseRevenue;
  }
  return sample <= SAMPLE_SIZE * MAX_DAILY_PULLS && sample === report.samplePulls &&
    close(estimated, report.pulls) && close(revenue, report.revenue);
}

function choose(pool, random) {
  return pool.length ? pool[Math.floor(random() * pool.length)] : null;
}

function outcomeFor(wallet, order, banner, day, random) {
  const rules = banner.rules;
  const key = rules.carry ? 'kind:' + banner.kind : 'banner:' + banner.id;
  const entry = wallet.pity[key] || { count: 0, guaranteed: false, kind: banner.kind, bannerId: banner.id, day };
  const before = entry.count;
  const pityHit = rules.pity > 0 && before + 1 >= rules.pity;
  const roll = pityHit ? 0 : random();
  const rarity = pityHit || roll < rules.rate / 100 ? 5 : roll < (rules.rate + rules.mid) / 100 ? 4 : 3;
  const promotional = banner.kind === 'limited' || banner.kind === 'weapon';
  const selected = banner.pool.filter(item => item.r === rarity);
  const off = banner.offPool.filter(item => item.r === rarity);
  let item = null, featured = false, guaranteeHit = false;
  if (promotional && selected.length) {
    guaranteeHit = rarity === 5 && rules.featuredGuarantee && entry.guaranteed;
    featured = guaranteeHit || random() < rules.featured / 100;
    item = choose(featured ? selected : off, random);
  } else item = choose(promotional ? off : selected, random);
  if (rarity === 5) {
    entry.count = 0;
    if (promotional && selected.length) {
      if (featured) entry.guaranteed = false;
      else if (rules.featuredGuarantee) entry.guaranteed = true;
    }
  } else entry.count = Math.min(1e9, entry.count + 1);
  entry.kind = banner.kind;
  entry.bannerId = banner.id;
  entry.day = day;
  // Record both the current banner and its family. Disabling carry uses a new
  // banner's own zero counter; enabling it uses only the matching kind's record.
  wallet.pity['banner:' + banner.id] = { ...entry };
  wallet.pity['kind:' + banner.kind] = { ...entry };
  const duplicate = !!item && (wallet.owned[item.id] || 0) > 0;
  if (item) wallet.owned[item.id] = Math.min(Number.MAX_SAFE_INTEGER, (wallet.owned[item.id] || 0) + 1);
  return { day, walletId: order.walletId, profileId: order.profileId,
    bannerId: banner.id, bannerName: banner.name, kind: banner.kind, rarity,
    itemId: item?.id ?? null, itemName: item?.n || rarity + '★ universal materials',
    featured: !!item && featured, duplicate, pityHit, guaranteeHit: !!item && guaranteeHit,
    material: !item, weight: order.weight, pityBefore: before, pityAfter: entry.count };
}

function addOutcome(metrics, outcome) {
  const acquisition = !outcome.material && !outcome.duplicate;
  const values = { pulls: 1, ['rarity' + outcome.rarity]: 1, featured: Number(outcome.featured),
    pityHits: Number(outcome.pityHit), guaranteeHits: Number(outcome.guaranteeHit),
    duplicates: Number(outcome.duplicate), materials: Number(outcome.material),
    acquisitions: Number(acquisition), fiveStarAcquisitions: Number(acquisition && outcome.rarity === 5),
    featuredAcquisitions: Number(acquisition && outcome.featured),
    highRarityMaterials: Number(outcome.material && outcome.rarity >= 4) };
  for (const key of COUNT_KEYS) {
    metrics.sample[key] = Math.min(Number.MAX_SAFE_INTEGER, metrics.sample[key] + (values[key] || 0));
    metrics.estimated[key] = Math.min(Number.MAX_SAFE_INTEGER, metrics.estimated[key] + (values[key] || 0) * outcome.weight);
  }
}

function addMetrics(target, source) {
  for (const kind of ['sample', 'estimated']) for (const key of COUNT_KEYS) {
    target[kind][key] = Math.min(Number.MAX_SAFE_INTEGER, target[kind][key] + source[kind][key]);
  }
  target.revenue = Math.min(Number.MAX_SAFE_INTEGER, Math.round((target.revenue + source.revenue) * 100) / 100);
}

function skipped(state, reason) {
  return { processed: false, day: integer(state?.d) ? state.d : 0, reason,
    ...emptyMetrics(), byBanner: [], profiles: [], recent: [] };
}

function resolvePlayerPulls(state, economyDay, { random } = {}) {
  if (state?.ph !== 3 || !state.g) return skipped(state, 'Pull outcomes start after launch.');
  if (!validateFundedDay(state, economyDay)) return skipped(state, 'No valid newly funded pull orders are available for this day.');
  if (integer(state.gachaPulls?.lastDay) && economyDay.day <= state.gachaPulls.lastDay) {
    return skipped(state, 'These pull orders have already been resolved.');
  }
  const pulls = migrateGachaPulls(state), draw = randomSource(pulls, random);
  const report = { processed: true, responseMeasured: true, day: economyDay.day, ...emptyMetrics(),
    byBanner: economyDay.banners.map(banner => ({ id: banner.id, name: banner.name, kind: banner.kind, ...emptyMetrics() })),
    profiles: SPENDING_PROFILES.map(profile => ({ id: profile.id, name: profile.name, ...emptyMetrics() })), recent: [] };
  const snapshots = new Map(economyDay.banners.map(banner => [banner.id, banner]));
  const byBanner = new Map(report.byBanner.map(banner => [banner.id, banner]));
  const profiles = new Map(report.profiles.map(profile => [profile.id, profile]));
  for (const order of economyDay.orders) {
    const wallet = pulls.wallets[order.walletId] ??= { owned: {}, pity: {} };
    const banner = snapshots.get(order.bannerId), bannerRow = byBanner.get(banner.id), profileRow = profiles.get(order.profileId);
    for (let index = 0; index < order.count; index++) {
      const outcome = outcomeFor(wallet, order, banner, report.day, draw);
      addOutcome(report, outcome);
      addOutcome(bannerRow, outcome);
      addOutcome(profileRow, outcome);
      report.recent.push(outcome);
      if (report.recent.length > MAX_RECENT) report.recent.shift();
    }
    prunePity(wallet);
    bannerRow.revenue += order.purchaseRevenue;
    profileRow.revenue += order.purchaseRevenue;
  }
  report.revenue = economyDay.revenue;
  for (const row of [...report.byBanner, ...report.profiles]) row.revenue = Math.round(row.revenue * 100) / 100;
  addMetrics(pulls.totals, report);
  for (const row of report.byBanner) {
    const total = pulls.byBanner[row.id] ??= { id: row.id, name: row.name, kind: row.kind, ...emptyMetrics() };
    total.name = row.name;
    total.kind = row.kind;
    addMetrics(total, row);
  }
  pulls.startedDay ??= report.day;
  pulls.lastDay = report.day;
  pulls.lastReport = report;
  pulls.history.push({ day: report.day, responseMeasured: true, estimated: { ...report.estimated }, sample: { ...report.sample }, revenue: report.revenue,
    byBanner: report.byBanner.map(row => ({ ...row, estimated: { ...row.estimated }, sample: { ...row.sample } })) });
  pulls.history = pulls.history.slice(-MAX_HISTORY);
  return report;
}

function gachaPullSummary(state) {
  const pulls = record(state?.gachaPulls) ? state.gachaPulls : initialPulls(state);
  const wallets = Object.values(record(pulls.wallets) ? pulls.wallets : {});
  const pity = KINDS.map(kind => {
    const tracks = wallets.map(wallet => wallet.pity?.['kind:' + kind]).filter(record);
    return { kind, wallets: tracks.length,
      average: tracks.length ? tracks.reduce((sum, track) => sum + count(track.count), 0) / tracks.length : 0,
      maximum: tracks.length ? Math.max(...tracks.map(track => count(track.count))) : 0,
      guaranteedWallets: tracks.filter(track => track.guaranteed === true).length };
  });
  return { method: 'Actual rolls in 64 representative wallets; population totals are weighted estimates.', sampleSize: SAMPLE_SIZE,
    today: pulls.lastReport || null, totals: normalizedMetrics(pulls.totals),
    byBanner: Object.values(record(pulls.byBanner) ? pulls.byBanner : {}).map(row => ({ ...row,
      estimated: { ...row.estimated }, sample: { ...row.sample } })),
    history: Array.isArray(pulls.history) ? pulls.history.map(day => ({ ...day, estimated: { ...day.estimated }, sample: { ...day.sample } })) : [],
    pity, materialRule: 'If a rolled rarity has no eligible authored reward, it grants explicitly labeled universal materials at that rarity. The configured odds are unchanged.' };
}

function gachaPlayerResponse(state) {
  const windowDays = 7;
  const today = integer(state?.d) ? state.d : 0;
  const pulls = state?.gachaPulls;
  const candidates = Array.isArray(pulls?.history) && pulls.history.length ? pulls.history : [pulls?.lastReport];
  const uniqueDays = new Map(candidates.filter(day => day && integer(day.day) &&
    day.day <= today && day.day > today - windowDays && responseMeasured(day)).map(day => [day.day, day]));
  const totals = [...uniqueDays.values()].reduce((sum, day) => {
    sum.samplePulls += count(day.sample?.pulls);
    sum.estimatedPulls += amount(day.estimated?.pulls);
    for (const key of [...RESPONSE_KEYS, 'pityHits', 'guaranteeHits', 'duplicates']) sum[key] += amount(day.estimated?.[key]);
    return sum;
  }, { samplePulls: 0, estimatedPulls: 0, ...Object.fromEntries([...RESPONSE_KEYS, 'pityHits', 'guaranteeHits', 'duplicates'].map(key => [key, 0])) });
  const rates = Object.fromEntries([...RESPONSE_KEYS, 'pityHits', 'guaranteeHits', 'duplicates'].map(key =>
    [key, totals.estimatedPulls ? clamp(totals[key] / totals.estimatedPulls, 0, 1) : 0]));
  const confidence = totals.estimatedPulls > 0 ? Math.min(1, totals.samplePulls / 100) : 0;
  // This is an explicit fictional response rule, not a claim about real spending
  // behavior. Actual receipts feed it; it never changes the configured odds.
  const score = 12 * rates.acquisitions + 24 * rates.fiveStarAcquisitions + 8 * rates.featuredAcquisitions +
    6 * rates.pityHits + 4 * rates.guaranteeHits - 12 * rates.duplicates - 12 * rates.highRarityMaterials;
  const satisfactionDelta = Math.round(clamp(score, -4, 4) * confidence * 100) / 100;
  const demandMultiplier = Math.round(clamp(1 + satisfactionDelta / 40, .9, 1.1) * 1000) / 1000;
  return { satisfactionDelta, demandMultiplier, samplePulls: totals.samplePulls, estimatedPulls: totals.estimatedPulls,
    windowDays, confidence, rates,
    formula: 'Fictional seven-day response, using rates per pull: +12 × new roster rewards, +24 × new 5★ rewards, +8 × new featured rewards, +6 × hard-pity hits, +4 × featured guarantees, −12 × duplicates, and −12 × high-rarity material fallbacks. Cap at ±4 satisfaction, then scale by up to 100 resolved sample pulls. Future purchase interest is 1 + satisfaction / 40, bounded from 0.90× to 1.10×. Pull odds never change.' };
}

export { migrateGachaPulls, validateGachaPullsState, resolvePlayerPulls, gachaPullSummary, gachaPlayerResponse };
