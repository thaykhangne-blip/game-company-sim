import { configureEconomyPacks } from '../src/economy-packs.js';
import { openEconomyPacks } from '../src/economy-ui.js';
import { baseSalesFactor } from './helpers/sales-expectations.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/state.js';
import { MON } from '../src/config.js';
import { live } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { setPlayerEconomyPolicy } from '../src/player-economy.js';
import { selectDevelopmentTab } from '../src/navigation.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
function lineup(state) {
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Aster', done: 1, pw: 70 }];
  state.bans = [{ id: 1, kind: 'standard', name: 'Standard', pool: [1], item: 1, s: 1, w: null, rate: .8 }];
}

test('actual currency purchases enter studio cash once alongside one baseline payment', t => {
  const { state } = gameFixture(t); lineup(state);
  const before = state.cash;
  const base = state.mau * .15 * MON[state.g.mon][1] * (.6 + state.sat / 125) *
    baseSalesFactor(state);
  live();
  const report = state.playerEconomy.lastReport;
  assert.ok(report.revenue > 0);
  close(report.byBanner.reduce((total, row) => total + row.revenue, 0), report.revenue);
  close(state.bannerRevenue, report.revenue);
  close(state.bans[0].dailyRevenue, report.revenue);
  close(state.cash - before, base + report.revenue);
  close(state.wr, base + report.revenue);
  const finishedDay = JSON.stringify(state);
  live();
  assert.equal(JSON.stringify(state), finishedDay, 'repeat rendering/ticks cannot grant a second daily payment');
  assert.equal(load(finishedDay), true);
  const restored = JSON.stringify(runtime.S);
  live();
  assert.equal(JSON.stringify(runtime.S), restored, 'reload cannot replay the same day');
});

test('reward policies change future satisfaction and preserve already earned player balances', t => {
  const { state } = gameFixture(t); lineup(state);
  state.gacha.access = 'Earned only';
  const original = structuredClone(state);
  setPlayerEconomyPolicy(state, 'lean'); live();
  const lean = structuredClone(state);
  runtime.S = structuredClone(original);
  setPlayerEconomyPolicy(runtime.S, 'generous'); live();
  assert.ok(runtime.S.sat > lean.sat);
  assert.ok(runtime.S.playerEconomy.lastReport.earnedCurrency > lean.playerEconomy.lastReport.earnedCurrency);
  assert.equal(lean.bannerRevenue, 0);
  assert.equal(runtime.S.bannerRevenue, 0);
  const wallets = JSON.stringify(runtime.S.playerEconomy.wallets);
  setPlayerEconomyPolicy(runtime.S, 'balanced');
  assert.equal(JSON.stringify(runtime.S.playerEconomy.wallets), wallets);
});

test('unpublished developed members cannot receive player purchases', t => {
  const { state } = gameFixture(t); lineup(state);
  state.items[0].releasePending = true;
  live();
  assert.equal(state.bannerRevenue, 0);
  assert.equal(state.playerEconomy.lastReport.orders.length, 0);
  assert.ok(state.playerEconomy.lastReport.earnedCurrency > 0, 'players can accumulate rewards before the next banner');
});

test('malformed player wallets reject imports atomically while older games gain no replayed income', t => {
  const { state } = gameFixture(t); lineup(state);
  live();
  const current = runtime.S, bad = structuredClone(state);
  bad.playerEconomy.wallets[0].paid = -100;
  assert.equal(load(JSON.stringify(bad)), false);
  assert.equal(runtime.S, current);
  const duplicate = structuredClone(state);
  duplicate.playerEconomy.wallets[1].id = duplicate.playerEconomy.wallets[0].id;
  assert.equal(load(JSON.stringify(duplicate)), false);
  const old = structuredClone(state);
  delete old.playerEconomy;
  const balance = old.cash;
  assert.equal(load(JSON.stringify(old)), true);
  assert.equal(runtime.S.cash, balance);
  assert.equal(runtime.S.playerEconomy.lastDay, null);
  assert.equal(runtime.S.playerEconomy.totals.revenue, 0);
});

test('Gacha & shop preserves the prelaunch Economy destination and locks pack designs at QA', t => {
  const { state, fields } = gameFixture(t, 2);
  selectDevelopmentTab('economy');
  assert.equal(state.ui.devTab, 'economy');
  assert.match(fields.get('#main').innerHTML, />Gacha &amp; shop</);
  assert.doesNotMatch(fields.get('#main').innerHTML, /openEconomyPacks/);
  assert.match(fields.get('#main').innerHTML, /Packs locked/);
  assert.equal(openEconomyPacks(),false);
  assert.equal(configureEconomyPacks(state,state.economyPacks.packs).ok,false);
  assert.match(fields.get('#main').innerHTML, /Gacha pull cost and rates/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /setEconomyPolicy/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.ui.devTab, 'economy');
  runtime.S.ph = 3;
  selectDevelopmentTab('economy');
  assert.match(fields.get('#main').innerHTML, /Launch-a-Game archive/);
  assert.match(fields.get('#main').innerHTML, /Original gacha and roster framework/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /openEconomyPacks/);
});
