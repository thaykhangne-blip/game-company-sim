import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK_TIERS, MAX_PACKS, defaultEconomyPacks, economyPacksOf, validEconomyPacksState,
  migrateEconomyPacks, configureEconomyPacks, availablePacks, chooseEconomyPack } from '../src/economy-packs.js';
import { runPlayerEconomyDay, validatePlayerEconomyState } from '../src/player-economy.js';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { economyScreen, openEconomyPacks, addEconomyPack, removeEconomyPack, saveEconomyPacks, refreshEconomyPacksQuote } from '../src/economy-ui.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { gachaConfig, saveGacha } from '../src/gacha.js';
import { R } from '../src/ui.js';
import { pendingDesignTabs } from '../src/navigation.js';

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
  state.ph=1; // Prelaunch Development pack editor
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
  unavailable.ph=1;
  const inaccessible = defaultEconomyPacks().packs.map(pack => ({ ...pack, priceCents: 9999 }));
  assert.equal(configureEconomyPacks(unavailable, inaccessible).ok, true);
  unavailable.ph=3;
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
  assert.equal(configureEconomyPacks(state, changed).ok, false,
    'Development shop packs cannot be edited once the game is live');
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
  assert.match(fields.get('#md').innerHTML, /Shop preview/);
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

test('v0.8.23 four-pack saves migrate without changing prices, wallets or income', () => {
  const state = shopGame(), old = { version: 1, packs: PACK_TIERS.map(pack => ({
    id: pack.id, priceCents: pack.priceCents, units: pack.units, enabled: true
  })) };
  state.economyPacks = old;
  const before = structuredClone({ cash: state.cash, items: state.items, bans: state.bans });
  assert.equal(validEconomyPacksState(state), true);
  assert.equal(economyPacksOf(state).packs[0].name, 'Starter pack', 'read-only preview supplies names');
  const after = migrateEconomyPacks(state);
  assert.equal(after.version, 2);
  assert.equal(after.nextId, 1);
  assert.deepEqual(after.packs.map(({ id, priceCents, units, enabled }) =>
    ({ id, priceCents, units, enabled })), old.packs);
  assert.deepEqual({ cash: state.cash, items: state.items, bans: state.bans }, before);
  assert.strictEqual(migrateEconomyPacks(state), after);
});

test('prelaunch custom packs become immutable after launch and old sales history stays intact', () => {
  const state = shopGame();
  state.ph=1;
  const custom = { id: 'custom-1', name: 'Moonlight supply', priceCents: 99, units: 960, enabled: true };
  assert.equal(configureEconomyPacks(state, [custom]).ok, true);
  assert.equal(state.economyPacks.nextId, 2);
  state.ph=3;
  assert.equal(chooseEconomyPack(state, { budgetCents: 100, shortage: 500, pullCost: 160,
    access: 'Earned and purchased', profileId: 'regular' }).id, custom.id);
  const report = runPlayerEconomyDay(state, { random: () => 0 });
  assert.equal(report.packSales.length, 1);
  assert.equal(report.packSales[0].name, custom.name);
  assert.ok(report.packSales[0].purchases > 0);
  assert.ok(Math.abs(report.packSales[0].revenue - report.revenue) < .01);
  assert.equal(validatePlayerEconomyState(state), true);
  const cash = state.cash, historical = structuredClone(state.playerEconomy.lastReport);
  assert.equal(configureEconomyPacks(state, defaultEconomyPacks().packs).ok, false,
    'prelaunch packs remain immutable after launch');
  assert.equal(state.economyPacks.nextId, 2, 'old IDs remain stable');
  assert.deepEqual(state.playerEconomy.lastReport, historical);
  assert.equal(state.cash, cash);
  state.d = 1;
  const next = runPlayerEconomyDay(state, { random: () => 0 });
  assert.ok(next.packSales.some(pack => pack.id === custom.id),
    'the locked original offer remains in the player shop');
  assert.equal(state.playerEconomy.history[0].packSales[0].name, custom.name);
  assert.equal(validatePlayerEconomyState(state), true);
});

test('custom pack validation rejects duplicate names, IDs, over-limit lists and corrupted imports', t => {
  const { state } = gameFixture(t,1);
  const original = structuredClone(state.economyPacks), cash = state.cash;
  const first = { id: 'custom-1', name: 'Premium treats', priceCents: 199, units: 320, enabled: true };
  const second = { ...first, id: 'custom-2' };
  assert.equal(configureEconomyPacks(state, [first, second]).ok, false, 'duplicate display names');
  assert.equal(configureEconomyPacks(state, [first, { ...first }]).ok, false, 'duplicate identifiers');
  assert.equal(configureEconomyPacks(state, [{ ...first, name: ' ' }]).ok, false);
  assert.deepEqual(state.economyPacks, original);
  assert.equal(state.cash, cash);
  const many = Array.from({ length: MAX_PACKS + 1 }, (_, i) =>
    ({ id: 'custom-' + (i + 1), name: 'Pack ' + (i + 1), priceCents: 199,
      units: 400, enabled: true }));
  assert.equal(configureEconomyPacks(state, many).ok, false);
  const broken = structuredClone(state);
  broken.economyPacks = { version: 2, nextId: 3, packs: [first, second] };
  assert.equal(validEconomyPacksState(broken), false);
  const runtimeBefore = runtime.S;
  assert.equal(load(JSON.stringify(broken)), false);
  assert.strictEqual(runtime.S, runtimeBefore, 'import rejection is atomic');
  const legitimate = structuredClone(state);
  legitimate.economyPacks = { version: 1, packs: PACK_TIERS.map(tier =>
    ({ id: tier.id, priceCents: tier.priceCents, units: tier.units, enabled: true })) };
  assert.equal(load(JSON.stringify(legitimate)), true);
  assert.equal(runtime.S.economyPacks.version, 2);
  assert.equal(runtime.S.cash, cash);
});

test('pack editor can add and remove named offers without saving intermediate changes', t => {
  const { state, fields } = gameFixture(t, 1);
  const initial = structuredClone(state.economyPacks), cash = state.cash;
  assert.equal(openEconomyPacks(), true);
  assert.match(fields.get('#md').innerHTML, /Add microtransaction pack/);
  assert.equal(addEconomyPack(), true);
  assert.deepEqual(state.economyPacks, initial, 'adding only affects modal draft');
  assert.match(fields.get('#md').innerHTML, /pack-custom-1-name/);
  fields.set('#pack-custom-1-name', { value: 'Festival savings' });
  fields.set('#pack-custom-1-price', { value: '2.49' });
  fields.set('#pack-custom-1-units', { value: '640' });
  fields.set('#pack-custom-1-enabled', { checked: true });
  for (const tier of PACK_TIERS) {
    fields.set('#pack-' + tier.id + '-name', { value: tier.name });
    fields.set('#pack-' + tier.id + '-price', { value: (tier.priceCents / 100).toFixed(2) });
    fields.set('#pack-' + tier.id + '-units', { value: String(tier.units) });
    fields.set('#pack-' + tier.id + '-enabled', { checked: true });
  }
  fields.set('#economy-pack-preview', { textContent: '', className: '' });
  fields.set('#economy-pack-error', { hidden: true, textContent: '' });
  assert.equal(saveEconomyPacks(), true);
  assert.equal(state.economyPacks.packs.length, 5);
  assert.equal(state.economyPacks.packs[4].name, 'Festival savings');
  assert.equal(state.economyPacks.packs[4].priceCents, 249);
  assert.equal(state.economyPacks.nextId, 2);
  assert.equal(state.cash, cash);
  assert.equal(openEconomyPacks(), true);
  assert.equal(removeEconomyPack('custom-1'), true);
  assert.equal(state.economyPacks.packs.length, 5, 'removal is unsaved');
  assert.equal(saveEconomyPacks(), true);
  assert.equal(state.economyPacks.packs.length, 4);
  assert.equal(state.economyPacks.nextId, 2);
  assert.equal(removeEconomyPack('starter'), false, 'closed editor cannot change saved packs');
});

test('Gacha rates, cost and production stages can be approved and managed inside Gacha & shop', t => {
  const { state, fields } = gameFixture(t, 1);
  state.ui.devTab = 'economy';
  state.gacha = null;
  fields.set('#ga', { value: '' });
  R();
  let html = fields.get('#main').innerHTML;
  assert.match(html, />Gacha &amp; shop</);
  assert.ok(html.indexOf('Gacha pull cost and rates') < html.indexOf('Microtransaction packs'));
  assert.match(html, /Configure Gacha pull cost and rates/);
  assert.equal(pendingDesignTabs(state).economy, 1);
  assert.equal(pendingDesignTabs(state).gacha, undefined);
  gachaConfig();
  assert.match(fields.get('#md').innerHTML, /Currency per pull/);
  assert.match(fields.get('#md').innerHTML, /5-star rate/);
  fields.set('#gc', { value: 'Orbs' });
  fields.set('#ga', { value: 'Earned and purchased' });
  fields.set('#gp', { value: '200' });
  fields.set('#gr', { value: '1.2' });
  fields.set('#gm', { value: '7' });
  fields.set('#gh', { value: '80' });
  fields.set('#gf', { value: '55' });
  fields.set('#gy', { checked: true });
  fields.set('#gg', { checked: true });
  const before = state.cash;
  saveGacha();
  assert.equal(state.cash, before - 15000);
  assert.equal(state.gacha.cost, 200);
  assert.equal(state.gacha.rate, 1.2);
  assert.equal(state.gacha.mid, 7);
  assert.equal(state.gacha.featured, 55);
  assert.equal(state.jobs.gacha.stages.length, 5);
  html = fields.get('#main').innerHTML;
  assert.match(html, /Orbs · Earned and purchased · 200 per pull/);
  assert.match(html, /configureStage\('gacha',0\)/);
  assert.equal(pendingDesignTabs(state).economy, 1, 'next design task is shown in Economy');
  state.jobs.gacha.stages[0].approved = true;
  assert.equal(pendingDesignTabs(state).economy, undefined);
  state.jobs.gacha.prog = state.jobs.gacha.need;
  delete state.jobs.gacha; // Completed Gacha jobs are archived by the production engine.
  R();
  assert.match(fields.get('#main').innerHTML, /System complete · rules locked/);
  assert.equal(pendingDesignTabs(state).economy, undefined);
});
