import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK_TIERS, defaultEconomyPacks, economyPacksOf, validEconomyPacksState,
  migrateEconomyPacks, configureEconomyPacks, availablePacks, chooseEconomyPack } from '../src/economy-packs.js';
import { runPlayerEconomyDay, validatePlayerEconomyState } from '../src/player-economy.js';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { economyScreen, openEconomyPacks, saveEconomyPacks, refreshEconomyPacksQuote } from '../src/economy-ui.js';
import { gameFixture } from './helpers/game-fixture.mjs';

function shopGame() {
  return { rs: 48121, d: 0, ph: 3, g: { n: 'Shop test', mon: 1 }, mau: 10000, sat: 70,
    cash: 10_000_000, wr: 0, drev: 0, bannerRevenue: 0,
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8,
      mid: 5.1, pity: 90, featured: 50, carry: true, featuredGuarantee: false },
    items: [{ id: 1, t: '5c', r: 5, n: 'Test hero', done: 1, pw: 90 }],
    bans: [{ id: 1, kind: 'standard', name: 'Permanent', pool: [1], item: 1, s: 1, w: null, rate: .8 }],
    jobs: {}, releasePlans: [] };
}

test('old games gain default enabled offers without changing finances, wallets or research', () => {
  const state = shopGame(), before = structuredClone(state);
  assert.equal(validEconomyPacksState(state), true);
  assert.equal(economyPacksOf(state).packs.length, 4);
  const migrated = migrateEconomyPacks(state);
  assert.equal(validEconomyPacksState(state), true);
  assert.deepEqual(migrated, defaultEconomyPacks());
  for (const key of Object.keys(before)) assert.deepEqual(state[key], before[key], key);
  migrateEconomyPacks(state);
  assert.strictEqual(state.economyPacks, migrated, 'repeated migrations do not overwrite edited packs');
});

test('shop configuration validates all offers atomically and does not charge the studio', () => {
  const state = shopGame(), fresh = defaultEconomyPacks();
  const before = structuredClone(state);
  let changed = fresh.packs.map(pack => ({ ...pack }));
  changed[0].units = 0;
  assert.equal(configureEconomyPacks(state, changed).ok, false);
  assert.deepEqual(state, before);
  changed = fresh.packs.map(pack => ({ ...pack, enabled: false }));
  assert.equal(configureEconomyPacks(state, changed).ok, false);
  changed = fresh.packs.map(pack => ({ ...pack }));
  changed[0].priceCents = 129;
  changed[0].units = 300;
  changed[3].enabled = false;
  assert.equal(configureEconomyPacks(state, changed).ok, true);
  changed[0].units = 9000;
  assert.equal(state.economyPacks.packs[0].units, 300, 'caller cannot mutate saved offers');
  assert.equal(state.cash, before.cash);
  assert.equal(validEconomyPacksState(state), true);
});

test('light, regular, collector and ticket customers choose only affordable, usable offers', () => {
  const state = shopGame(), request = { budgetCents: 6000, shortage: 160,
    pullCost: 160, access: 'Earned and purchased' };
  assert.equal(chooseEconomyPack(state, { ...request, profileId: 'light' }).id, 'starter');
  assert.equal(chooseEconomyPack(state, { ...request, profileId: 'regular' }).id, 'value');
  assert.equal(chooseEconomyPack(state, { ...request, profileId: 'collector' }).id, 'collector');
  assert.equal(chooseEconomyPack(state, { ...request, profileId: 'light', budgetCents: 50 }), null);
  assert.equal(chooseEconomyPack(state, { ...request, access: 'Earned only' }), null);
  const tickets = availablePacks(state, 160, 'Tickets only');
  assert.deepEqual(tickets.map(pack => pack.tickets), [1, 5, 17, 60]);
  assert.equal(chooseEconomyPack(state, { ...request, access: 'Tickets only', shortage: 1, profileId: 'light' }).id, 'starter');
  assert.equal(chooseEconomyPack(state, { ...request, access: 'Tickets only', shortage: 1, pullCost: 10000, profileId: 'collector' }), null);
});

test('paid purchases use actual pack costs; no enabled affordable pack means no paid sales', () => {
  const affordable = shopGame(), unavailable = shopGame();
  const inaccessible = defaultEconomyPacks().packs.map(pack => ({ ...pack, priceCents: 9999 }));
  assert.equal(configureEconomyPacks(unavailable, inaccessible).ok, true);
  const first = runPlayerEconomyDay(affordable, { random: () => 0 });
  const second = runPlayerEconomyDay(unavailable, { random: () => 0 });
  assert.ok(first.revenue > 0);
  assert.equal(second.revenue, 0);
  assert.equal(second.purchasedCurrency, 0);
  assert.equal(first.packSales.length, PACK_TIERS.length);
  assert.ok(first.packSales.some(row => row.purchases > 0));
  assert.ok(Math.abs(first.packSales.reduce((n, row) => n + row.revenue, 0) - first.revenue) < .01);
  assert.equal(validatePlayerEconomyState(affordable), true);
  assert.equal(validatePlayerEconomyState(unavailable), true);
  const firstWallets = JSON.stringify(affordable.playerEconomy.wallets);
  const repeated = runPlayerEconomyDay(affordable, { random: () => 0 });
  assert.equal(repeated.processed, false);
  assert.equal(JSON.stringify(affordable.playerEconomy.wallets), firstWallets);
});

test('ticket packs grant whole tickets and shop edits never reprice existing wallet balances', () => {
  const state = shopGame();
  state.gacha.access = 'Tickets only';
  for (let day = 0; day < 8; day++) {
    state.d = day;
    runPlayerEconomyDay(state, { random: () => 0 });
  }
  assert.ok(state.playerEconomy.totals.revenue > 0);
  assert.ok(state.playerEconomy.lastReport.purchasedCurrency === 0);
  assert.ok(state.playerEconomy.wallets.every(wallet => Number.isInteger(wallet.paidTickets)));
  const oldWallets = structuredClone(state.playerEconomy.wallets);
  const changed = defaultEconomyPacks().packs.map(pack => ({ ...pack, units: pack.units + 160 }));
  assert.equal(configureEconomyPacks(state, changed).ok, true);
  assert.deepEqual(state.playerEconomy.wallets, oldWallets);
});

test('corrupt pack saves are rejected, while legacy imports default packs without cash changes', t => {
  const { state } = gameFixture(t);
  const initial = runtime.S, pristine = JSON.stringify(state);
  const malformed = JSON.parse(pristine);
  malformed.economyPacks.packs[0].priceCents = -10;
  assert.equal(load(JSON.stringify(malformed)), false);
  assert.strictEqual(runtime.S, initial);
  const duplicate = JSON.parse(pristine);
  duplicate.economyPacks.packs[1].id = 'starter';
  assert.equal(load(JSON.stringify(duplicate)), false);
  const legacy = JSON.parse(pristine);
  delete legacy.economyPacks;
  assert.equal(load(JSON.stringify(legacy)), true);
  assert.equal(runtime.S.cash, state.cash);
  assert.deepEqual(runtime.S.economyPacks, defaultEconomyPacks());
});

test('economy editor frames are editable and reject bad inputs before replacing packs', t => {
  const { state, fields } = gameFixture(t, 1);
  assert.match(economyScreen(), /Microtransaction packs/);
  assert.doesNotMatch(economyScreen(), /setEconomyPolicy\(/);
  assert.equal(openEconomyPacks(), true);
  assert.match(fields.get('#md').innerHTML, /Shop offer preview/);
  for (const tier of PACK_TIERS) {
    fields.set('#pack-' + tier.id + '-price', { value: (tier.priceCents / 100).toFixed(2) });
    fields.set('#pack-' + tier.id + '-units', { value: String(tier.units) });
    fields.set('#pack-' + tier.id + '-enabled', { checked: true });
  }
  fields.set('#economy-pack-preview', { textContent: '', className: '' });
  fields.set('#economy-pack-error', { hidden: true, textContent: '' });
  refreshEconomyPacksQuote();
  assert.match(fields.get('#economy-pack-preview').textContent, /4 enabled offers/);
  fields.get('#pack-starter-price').value = '0';
  const balance = state.cash, original = structuredClone(state.economyPacks);
  assert.equal(saveEconomyPacks(), false);
  assert.equal(state.cash, balance);
  assert.deepEqual(state.economyPacks, original);
  assert.match(fields.get('#economy-pack-error').textContent, /Names must be 1–40 characters/);
  fields.get('#pack-starter-price').value = '1.29';
  fields.get('#pack-starter-units').value = '320';
  assert.equal(saveEconomyPacks(), true);
  assert.equal(state.economyPacks.packs[0].priceCents, 129);
  assert.equal(state.economyPacks.packs[0].units, 320);
  assert.equal(state.cash, balance);
});
