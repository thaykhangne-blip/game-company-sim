import test from 'node:test';
import assert from 'node:assert/strict';
import { SPENDING_PROFILES, migratePlayerEconomy, runPlayerEconomyDay, validatePlayerEconomyState } from '../src/player-economy.js';
import { migrateGachaPulls, validateGachaPullsState, resolvePlayerPulls, gachaPullSummary, gachaPlayerResponse } from '../src/gacha-pulls.js';

const emptyEconomyCounters = () => ({ revenue: 0, pulls: 0, samplePulls: 0, earnedCurrency: 0,
  purchasedCurrency: 0, earnedTickets: 0, purchasedTickets: 0 });
const emptyFunding = () => ({ earnedSpent: 0, paidSpent: 0, earnedTicketsSpent: 0, paidTicketsSpent: 0 });

function fixture() {
  return { rs: 74621, ph: 3, d: 0, mau: 20, sat: 60, g: { n: 'Pull test', mon: 1 },
    cash: 10000000, wr: 200, drev: 100, bannerRevenue: 50,
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8, mid: 5.1,
      pity: 90, featured: 50, carry: true, featuredGuarantee: false },
    items: [
      { id: 1, n: 'Featured five', r: 5, t: '5c', done: 1, pw: 70 },
      { id: 2, n: 'Permanent five', r: 5, t: '5c', done: 1, pw: 60 },
      { id: 3, n: 'Permanent four', r: 4, t: '4c', done: 1, pw: 45 },
      { id: 4, n: 'Featured weapon', r: 5, t: '5w', done: 1, pw: 65 }
    ],
    bans: [{ id: 1, name: 'Limited banner', kind: 'limited', item: 1, pool: [1], s: 1, w: 12, rate: .8 }],
    jobs: {}, releasePlans: [] };
}

// A small, explicit paid-order fixture isolates probability boundaries. The
// integration tests below separately exercise real wallet debits and purchases.
function fundedDay(state, { day = state.d, count = 1, kind = 'limited', bannerId = 1, rules = {},
  pool = [state.items[0]], offPool = [state.items[1], state.items[2]] } = {}) {
  state.d = day;
  const economy = migratePlayerEconomy(state);
  const snapshot = { id: bannerId, name: kind + ' ' + bannerId, kind,
    rules: { cost: 160, rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true,
      featuredGuarantee: false, access: 'Earned and purchased', ...rules },
    pool: pool.map(({ id, n, r, t }) => ({ id, n, r, t })),
    offPool: offPool.map(({ id, n, r, t }) => ({ id, n, r, t })) };
  const weight = state.mau * .8 / 16;
  const funding = { ...emptyFunding(), earnedSpent: count * snapshot.rules.cost };
  if (snapshot.rules.access === 'Tickets only') { funding.earnedSpent = 0; funding.earnedTicketsSpent = count; }
  const counters = { ...emptyEconomyCounters(), pulls: count * weight, samplePulls: count };
  const order = { id: day + ':free-1:' + bannerId, day, walletId: 'free-1', profileId: 'free', bannerId,
    count, weight, purchaseRevenue: 0, ...funding };
  const report = { processed: true, day, population: state.mau, sampleSize: 64, policy: 'balanced', satisfactionDelta: 0,
    ...counters, orders: [order], banners: [snapshot], byBanner: [{ id: bannerId, name: snapshot.name, kind, ...counters, ...funding }],
    profiles: SPENDING_PROFILES.map(profile => ({ id: profile.id, name: profile.name,
      ...(profile.id === 'free' ? counters : emptyEconomyCounters()) })) };
  economy.lastDay = day;
  economy.lastReport = report;
  assert.equal(validatePlayerEconomyState(state), true, 'the fixture is a valid bounded funded-order save');
  return report;
}

const sequence = (...values) => {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
};

test('migration and result summaries are deterministic and never grant historical outcomes or revenue', () => {
  const state = fixture(), before = structuredClone(state);
  assert.equal(gachaPullSummary(state).today, null);
  assert.deepEqual(state, before);
  migrateGachaPulls(state);
  assert.equal(state.gachaPulls.lastDay, null);
  assert.equal(state.gachaPulls.totals.sample.pulls, 0);
  assert.equal(state.gachaPulls.totals.revenue, 0);
  for (const key of Object.keys(before)) assert.deepEqual(state[key], before[key]);
  const once = structuredClone(state);
  migrateGachaPulls(state);
  assert.deepEqual(state, once);
  assert.equal(validateGachaPullsState(state), true);
});

test('rarity thresholds use the configured five-star and four-star probabilities exactly', () => {
  for (const [roll, rarity] of [[0, 5], [.007999, 5], [.008, 4], [.058999, 4], [.059, 3], [.999, 3]]) {
    const state = fixture();
    const paid = fundedDay(state, { rules: { pity: 0 } });
    const report = resolvePlayerPulls(state, paid, { random: sequence(roll, .99) });
    assert.equal(report.processed, true);
    assert.equal(report.recent[0].rarity, rarity, 'random value ' + roll);
    assert.equal(report.sample['rarity' + rarity], 1);
    assert.equal(report.sample.pulls, 1);
  }
});

test('hard pity guarantees the exact configured pull, resets on five stars and can be disabled', () => {
  const state = fixture();
  const paid = fundedDay(state, { count: 8, rules: { rate: 0, mid: 0, pity: 3, featured: 100 } });
  const report = resolvePlayerPulls(state, paid, { random: () => .99 });
  assert.deepEqual(report.recent.map(outcome => outcome.rarity), [3, 3, 5, 3, 3, 5, 3, 3]);
  assert.equal(report.sample.pityHits, 2);
  assert.equal(state.gachaPulls.wallets['free-1'].pity['kind:limited'].count, 2);
  assert.equal(state.gachaPulls.wallets['free-1'].owned[1], 2);
  const none = fixture();
  const noPity = fundedDay(none, { count: 20, rules: { rate: 0, mid: 0, pity: 0 } });
  const disabled = resolvePlayerPulls(none, noPity, { random: () => .99 });
  assert.equal(disabled.sample.rarity5, 0);
  assert.equal(disabled.sample.pityHits, 0);
});

test('featured share applies to the configured boundary instead of forcing every high-rarity outcome into the promoted pool', () => {
  for (const [shareRoll, expected] of [[.499999, 1], [.5, 2], [.999, 2]]) {
    const state = fixture();
    const paid = fundedDay(state, { rules: { rate: 100, mid: 0, pity: 0, featured: 50 } });
    const report = resolvePlayerPulls(state, paid, { random: sequence(0, shareRoll, 0) });
    assert.equal(report.recent[0].itemId, expected);
    assert.equal(report.recent[0].featured, expected === 1);
  }
});

test('an enabled featured-loss guarantee applies to the next five-star outcome and tracks duplicates per wallet', () => {
  const state = fixture();
  const paid = fundedDay(state, { count: 4, rules: { rate: 100, mid: 0, pity: 0, featured: 50, featuredGuarantee: true } });
  const report = resolvePlayerPulls(state, paid, { random: () => .99 });
  assert.deepEqual(report.recent.map(outcome => outcome.itemId), [2, 1, 2, 1]);
  assert.deepEqual(report.recent.map(outcome => outcome.guaranteeHit), [false, true, false, true]);
  assert.equal(report.sample.featured, 2);
  assert.equal(report.sample.duplicates, 2);
  assert.equal(state.gachaPulls.wallets['free-1'].owned[1], 2);
  assert.equal(state.gachaPulls.wallets['free-1'].owned[2], 2);
  const legacy = fixture();
  const noGuarantee = fundedDay(legacy, { count: 4, rules: { rate: 100, mid: 0, pity: 0, featuredGuarantee: false } });
  const old = resolvePlayerPulls(legacy, noGuarantee, { random: () => .99 });
  assert.ok(old.recent.every(outcome => outcome.itemId === 2 && !outcome.guaranteeHit));
});

test('carryover transfers pity and an earned guarantee only within the same banner kind', () => {
  const state = fixture();
  resolvePlayerPulls(state, fundedDay(state, { count: 2, rules: { rate: 0, mid: 0, pity: 3, featuredGuarantee: true } }), { random: () => .99 });
  const second = resolvePlayerPulls(state, fundedDay(state, { day: 1, bannerId: 2,
    rules: { rate: 0, mid: 0, pity: 3, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(second.recent[0].pityHit, true);
  assert.equal(second.recent[0].itemId, 2);
  assert.equal(state.gachaPulls.wallets['free-1'].pity['kind:limited'].guaranteed, true);
  const weapon = resolvePlayerPulls(state, fundedDay(state, { day: 2, bannerId: 3, kind: 'weapon', pool: [state.items[3]], offPool: [],
    rules: { rate: 0, mid: 0, pity: 3, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(weapon.recent[0].pityBefore, 0);
  assert.equal(weapon.recent[0].rarity, 3);
  assert.equal(weapon.recent[0].guaranteeHit, false);
  const third = resolvePlayerPulls(state, fundedDay(state, { day: 3, bannerId: 4,
    rules: { rate: 100, mid: 0, pity: 3, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(third.recent[0].itemId, 1);
  assert.equal(third.recent[0].guaranteeHit, true);
});

test('disabled carryover starts a new banner with neither the previous pity count nor its guarantee', () => {
  const state = fixture();
  resolvePlayerPulls(state, fundedDay(state, { count: 2,
    rules: { rate: 0, mid: 0, pity: 3, carry: false, featuredGuarantee: true } }), { random: () => .99 });
  const first = resolvePlayerPulls(state, fundedDay(state, { day: 1, bannerId: 2,
    rules: { rate: 0, mid: 0, pity: 3, carry: false, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(first.recent[0].rarity, 3);
  assert.equal(first.recent[0].pityBefore, 0);
  resolvePlayerPulls(state, fundedDay(state, { day: 2, bannerId: 2,
    rules: { rate: 100, mid: 0, pity: 3, carry: false, featuredGuarantee: true } }), { random: () => .99 });
  const next = resolvePlayerPulls(state, fundedDay(state, { day: 3, bannerId: 3,
    rules: { rate: 100, mid: 0, pity: 3, carry: false, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(next.recent[0].itemId, 2);
  assert.equal(next.recent[0].guaranteeHit, false);
});

test('standard pools choose their actual rarity members and cannot inherit a promotional guarantee', () => {
  const state = fixture();
  resolvePlayerPulls(state, fundedDay(state, { rules: { rate: 100, mid: 0, pity: 0, featuredGuarantee: true } }), { random: () => .99 });
  const report = resolvePlayerPulls(state, fundedDay(state, { day: 1, kind: 'standard', bannerId: 2,
    pool: [state.items[0], state.items[1], state.items[2]], offPool: [],
    rules: { rate: 100, mid: 0, pity: 0, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(report.recent[0].itemId, 2);
  assert.equal(report.recent[0].featured, false);
  assert.equal(report.recent[0].guaranteeHit, false);
});

test('missing authored rarities and missing off-banner pools produce named materials without changing the rolled rarity', () => {
  const state = fixture();
  const report = resolvePlayerPulls(state, fundedDay(state, { count: 2, pool: [state.items[2]], offPool: [],
    rules: { rate: 100, mid: 0, pity: 0, featured: 100 } }), { random: () => 0 });
  assert.ok(report.recent.every(outcome => outcome.rarity === 5 && outcome.itemId === null && outcome.material && !outcome.duplicate));
  assert.equal(report.sample.rarity5, 2);
  assert.equal(report.sample.materials, 2);
  assert.equal(report.sample.duplicates, 0);
  assert.match(report.recent[0].itemName, /5★ universal materials/);
  assert.deepEqual(state.gachaPulls.wallets['free-1'].owned, {});
  const missed = fixture();
  const lost = resolvePlayerPulls(missed, fundedDay(missed, { offPool: [],
    rules: { rate: 100, mid: 0, pity: 0, featured: 50 } }), { random: () => .99 });
  assert.equal(lost.recent[0].material, true);
  assert.equal(lost.recent[0].featured, false, 'an empty off-banner pool cannot turn the configured featured share into 100%');
});

test('only funded current-day orders resolve and invalid or repeated submissions are atomic', () => {
  const state = fixture();
  const paid = fundedDay(state);
  const before = structuredClone(state);
  assert.equal(resolvePlayerPulls(state, structuredClone(paid)).processed, false, 'an arbitrary detached report is not the saved funding ledger');
  assert.deepEqual(state, before);
  paid.orders[0].earnedSpent = 0;
  const invalid = structuredClone(state);
  assert.equal(resolvePlayerPulls(state, paid).processed, false);
  assert.deepEqual(state, invalid);
  paid.orders[0].earnedSpent = 160;
  assert.equal(resolvePlayerPulls(state, paid, { random: () => 0 }).processed, true);
  const resolved = structuredClone(state);
  assert.equal(resolvePlayerPulls(state, paid).processed, false);
  assert.deepEqual(state, resolved);
});

test('real wallet-funded orders produce outcomes without deducting currency or crediting studio revenue again', () => {
  const state = fixture();
  state.mau = 10000;
  const paid = runPlayerEconomyDay(state, { random: () => 0 });
  assert.ok(paid.revenue > 0);
  const beforeEconomy = JSON.stringify(state.playerEconomy);
  const beforeStudio = { cash: state.cash, wr: state.wr, drev: state.drev, bannerRevenue: state.bannerRevenue };
  const report = resolvePlayerPulls(state, paid, { random: () => 0 });
  assert.equal(report.processed, true);
  assert.equal(report.sample.pulls, paid.samplePulls);
  assert.ok(Math.abs(report.estimated.pulls - paid.pulls) < 1e-6);
  assert.equal(report.revenue, paid.revenue);
  assert.equal(JSON.stringify(state.playerEconomy), beforeEconomy);
  for (const [key, value] of Object.entries(beforeStudio)) assert.equal(state[key], value);
  assert.ok(report.recent.length <= 40);
  assert.equal(validateGachaPullsState(state), true);
});

test('saved pity, ownership and RNG continue deterministically after reload without replaying the last day', () => {
  const state = fixture();
  state.mau = 5000;
  for (let day = 0; day < 8; day++) {
    state.d = day;
    resolvePlayerPulls(state, runPlayerEconomyDay(state));
  }
  const restored = JSON.parse(JSON.stringify(state));
  migratePlayerEconomy(restored);
  migrateGachaPulls(restored);
  const before = structuredClone(restored);
  assert.equal(resolvePlayerPulls(restored, restored.playerEconomy.lastReport).processed, false);
  assert.deepEqual(restored, before);
  state.d = restored.d = 8;
  const originalDay = resolvePlayerPulls(state, runPlayerEconomyDay(state));
  const loadedDay = resolvePlayerPulls(restored, runPlayerEconomyDay(restored));
  assert.deepEqual(loadedDay, originalDay);
  assert.deepEqual(restored.gachaPulls.wallets, state.gachaPulls.wallets);
  assert.equal(validateGachaPullsState(restored), true);
});

test('history and expired banner-specific pity records stay bounded while aggregate reporting remains read-only', () => {
  const state = fixture();
  for (let day = 0; day < 95; day++) resolvePlayerPulls(state,
    fundedDay(state, { day, bannerId: day + 1, rules: { rate: 0, mid: 0, pity: 0, carry: false } }), { random: () => .99 });
  assert.equal(state.gachaPulls.history.length, 90);
  assert.ok(Object.keys(state.gachaPulls.wallets['free-1'].pity).length <= 64);
  assert.equal(state.gachaPulls.totals.sample.pulls, 95);
  const before = structuredClone(state);
  const summary = gachaPullSummary(state);
  assert.equal(summary.sampleSize, 64);
  assert.equal(summary.byBanner.length, 95);
  assert.match(summary.method, /weighted estimates/);
  assert.match(summary.materialRule, /odds are unchanged/);
  assert.deepEqual(state, before);
  assert.equal(validateGachaPullsState(state), true);
});

test('pull-state validation rejects malformed counters, pity and receipts while legacy absence is valid', () => {
  const state = fixture();
  assert.equal(validateGachaPullsState(state), true);
  resolvePlayerPulls(state, fundedDay(state), { random: () => 0 });
  for (const mutate of [
    saved => { saved.gachaPulls.totals.sample.pulls = -1; },
    saved => { saved.gachaPulls.wallets['free-1'].pity['kind:limited'].count = '90'; },
    saved => { saved.gachaPulls.wallets['free-1'].owned[1] = -1; },
    saved => { saved.gachaPulls.lastReport.recent[0].rarity = 6; }
  ]) {
    const saved = structuredClone(state);
    mutate(saved);
    assert.equal(validateGachaPullsState(saved), false);
  }
});

test('actual acquisitions and duplicates feed bounded future reception without changing odds or wallets', () => {
  const acquisitions = fixture();
  const first = resolvePlayerPulls(acquisitions, fundedDay(acquisitions, {
    rules: { rate: 100, mid: 0, pity: 1, featured: 100 } }), { random: () => 0 });
  assert.equal(first.sample.acquisitions, 1);
  assert.equal(first.sample.fiveStarAcquisitions, 1);
  assert.equal(first.sample.featuredAcquisitions, 1);
  const before = structuredClone(acquisitions);
  const good = gachaPlayerResponse(acquisitions);
  assert.ok(good.satisfactionDelta > 0 && good.satisfactionDelta <= .04, 'one sample has deliberately limited influence');
  assert.ok(good.demandMultiplier > 1 && good.demandMultiplier <= 1.1);
  assert.equal(good.confidence, .01);
  assert.equal(good.rates.pityHits, 1);
  assert.deepEqual(acquisitions, before);
  for (let day = 1; day <= 6; day++) resolvePlayerPulls(acquisitions, fundedDay(acquisitions, { day, count: 20,
    rules: { rate: 100, mid: 0, pity: 0, featured: 100 } }), { random: () => 0 });
  const worn = gachaPlayerResponse(acquisitions);
  assert.ok(worn.satisfactionDelta < 0);
  assert.ok(worn.demandMultiplier >= .9 && worn.demandMultiplier < 1);
  assert.equal(worn.confidence, 1);
  assert.ok(worn.rates.duplicates > .9);
  assert.match(worn.formula, /Fictional seven-day response/);
  assert.match(worn.formula, /odds never change/);
});

test('featured guarantees and high-rarity material fallbacks have explicit measurable response terms', () => {
  const guaranteed = fixture();
  const report = resolvePlayerPulls(guaranteed, fundedDay(guaranteed, { count: 4,
    rules: { rate: 100, mid: 0, pity: 0, featured: 50, featuredGuarantee: true } }), { random: () => .99 });
  assert.equal(report.sample.guaranteeHits, 2);
  assert.equal(gachaPlayerResponse(guaranteed).rates.guaranteeHits, .5);
  const materials = fixture();
  resolvePlayerPulls(materials, fundedDay(materials, { count: 20, pool: [materials.items[2]], offPool: [],
    rules: { rate: 100, mid: 0, pity: 0 } }), { random: () => 0 });
  assert.equal(materials.gachaPulls.lastReport.sample.highRarityMaterials, 20);
  const response = gachaPlayerResponse(materials);
  assert.equal(response.rates.highRarityMaterials, 1);
  assert.ok(response.satisfactionDelta >= -4 && response.satisfactionDelta < 0);
  assert.ok(response.demandMultiplier >= .9 && response.demandMultiplier < 1);
});

test('response is neutral without recent measured outcomes and migration does not invent acquisition evidence', () => {
  const state = fixture();
  assert.equal(gachaPlayerResponse(state).satisfactionDelta, 0);
  assert.equal(gachaPlayerResponse(state).demandMultiplier, 1);
  resolvePlayerPulls(state, fundedDay(state), { random: () => 0 });
  state.d = 7;
  assert.equal(gachaPlayerResponse(state).samplePulls, 0);
  assert.equal(gachaPlayerResponse(state).satisfactionDelta, 0);
  state.d = 0;
  for (const row of [...state.gachaPulls.history, state.gachaPulls.lastReport]) {
    delete row.responseMeasured;
    for (const category of ['sample', 'estimated']) for (const key of [
      'acquisitions', 'fiveStarAcquisitions', 'featuredAcquisitions', 'highRarityMaterials'
    ]) delete row[category][key];
  }
  migrateGachaPulls(state);
  assert.equal(state.gachaPulls.history[0].responseMeasured, false);
  assert.equal(gachaPlayerResponse(state).samplePulls, 0);
  assert.equal(gachaPlayerResponse(state).demandMultiplier, 1);
  assert.equal(validateGachaPullsState(state), true);
});
