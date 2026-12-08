import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { economyScreen, setEconomyPolicy } from '../src/economy-ui.js';
import { runPlayerEconomyDay, setPlayerEconomyPolicy, playerEconomySummary } from '../src/player-economy.js';
import { resetCashFeedback } from '../src/cash-feedback.js';

function fixture(t, { phase = 3, game = true, access = 'Earned and purchased' } = {}) {
  const before = { ...runtime };
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const fields = new Map(['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {} }]));
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, querySelector: selector => fields.get(selector) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem() {}, getItem: () => null } });
  init();
  const state = runtime.S;
  Object.assign(state, { ph: game ? phase : 0, rs: 1234, mau: game ? 1000 : 0,
    g: game ? { n: 'Economy test', logo: '⭐', genre: 'RPG', col: '#7c5cff', mon: 1 } : null,
    st: { des: 1, art: 1, eng: 1, cm: 1 }, q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    gacha: { currency: 'Crystals', access, cost: 160, rate: .8, mid: 5, pity: 90, featured: 50, carry: true },
    items: [{ id: 1, t: '5c', r: 5, n: 'Test hero', done: 1, pw: 90 }], iid: 1,
    bans: [{ id: 1, kind: 'standard', name: 'Permanent lineup', pool: [1], item: 1, s: 1, w: null, rate: .8 }], bid: 1,
    ui: { tab: 'dev', devTab: 'overview' }
  });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0;
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback(); Object.assign(runtime, before);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return state;
}

test('economy requires a created game and rejects a policy action before creation', t => {
  const state = fixture(t, { game: false });
  const cash = state.cash;
  assert.match(economyScreen(), /Create a game to plan its economy/);
  assert.equal(setEconomyPolicy('generous'), false);
  assert.match(state.ui.economyError, /Create a game/);
  assert.equal(state.playerEconomy, undefined);
  assert.equal(state.cash, cash);
});

test('prelaunch Economy offers only packs and shared Gacha configuration; wallet reports are read-only', t => {
  const state = fixture(t, { phase: 1 });
  const before = structuredClone(state);
  const html = economyScreen();
  assert.match(html, /1\. Microtransaction packs/);
  assert.match(html, /2\. Gacha pull cost, rates and development/);
  assert.match(html, /openEconomyPacks\(\)/);
  assert.match(html, /Automatic player simulation and reports/);
  assert.match(html, /No spending report yet/);
  assert.match(html, /simulation assumptions, not player-configurable settings/);
  assert.doesNotMatch(html, /setEconomyPolicy\(/);
  assert.deepEqual(state, before, 'read-only rendering does not create wallets or charge the studio');
});

test('policy selection preserves wallets, reports, game finances and research until future simulation days', t => {
  const state = fixture(t);
  runPlayerEconomyDay(state, { random: () => 0 });
  const ledger = structuredClone({ cash: state.cash, wallets: state.playerEconomy.wallets,
    totals: state.playerEconomy.totals, history: state.playerEconomy.history, lastReport: state.playerEconomy.lastReport,
    research: state.research, jobs: state.jobs });
  assert.equal(setEconomyPolicy('generous'), true);
  assert.equal(state.playerEconomy.policy, 'generous');
  assert.match(state.ui.economyMessage, /Future player logins/);
  assert.deepEqual({ cash: state.cash, wallets: state.playerEconomy.wallets,
    totals: state.playerEconomy.totals, history: state.playerEconomy.history, lastReport: state.playerEconomy.lastReport,
    research: state.research, jobs: state.jobs }, ledger);
  assert.equal(setEconomyPolicy('constructor'), false);
  assert.equal(state.playerEconomy.policy, 'generous');
  assert.match(state.ui.economyError, /predefined/);
});

test('current reports distinguish sample actions from weighted estimates and show separate balances', t => {
  const state = fixture(t);
  const report = runPlayerEconomyDay(state, { random: () => 0 });
  assert.ok(report.samplePulls > 0);
  assert.notEqual(report.pulls, report.samplePulls);
  const before = structuredClone(state), html = economyScreen();
  assert.match(html, /64 representative player wallets/);
  assert.match(html, /Estimated population pulls/);
  assert.match(html, /Simulated sample pulls/);
  assert.match(html, /Sample pulls count actions performed by the representative wallets/);
  assert.match(html, /Earned Crystals/);
  assert.match(html, /Purchased Crystals/);
  assert.match(html, /Earned tickets/);
  assert.match(html, /Purchased tickets/);
  assert.match(html, /Permanent lineup/);
  assert.match(html, /Purchase revenue \(simulation\)/);
  assert.deepEqual(state, before);
});

test('profile budgets keep sub-dollar precision and explain daily accrual with seven-day caps', t => {
  fixture(t);
  const html = economyScreen();
  for (const profile of ['Free players', 'Light spenders', 'Regular spenders', 'Collectors']) assert.ok(html.includes(profile));
  assert.match(html, /\$0\.50/);
  assert.match(html, /\$3\.50/);
  assert.match(html, /\$14\.00/);
  assert.match(html, /\$70\.00/);
  assert.match(html, /accrues daily, carries forward when unused/);
  assert.match(html, /7-day allowance cap \/ wallet/);
  assert.match(html, /16 sample wallets/);
  assert.match(html, /80% of the simulated population/);
});

test('ticket-only and earned-only access describe actual pack purchasing rather than implied exchange rates', t => {
  const state = fixture(t, { access: 'Tickets only' });
  setPlayerEconomyPolicy(state, 'lean');
  runPlayerEconomyDay(state, { random: () => 0 });
  let html = economyScreen();
  assert.match(html, /Starter pack/);
  assert.match(html, /1 ticket\(s\)/);
  assert.match(html, /Ticket[s]? only/);
  assert.match(html, /Legacy saves retain their previously selected reward policy/);
  assert.doesNotMatch(html, /setEconomyPolicy\(/);
  state.gacha.access = 'Earned only';
  state.d++;
  const report = runPlayerEconomyDay(state, { random: () => 0 });
  assert.equal(report.revenue, 0);
  html = economyScreen();
  assert.match(html, /Earned only/);
  assert.match(html, /Development pack designs lock at launch/);
});

test('history shows saved days newest first while totals and renderers remain read-only', t => {
  const state = fixture(t);
  for (const day of [0, 1, 2]) { state.d = day; runPlayerEconomyDay(state, { random: () => 0 }); }
  const summary = playerEconomySummary(state), before = structuredClone(state);
  const html = economyScreen(), history = html.slice(html.indexOf('Saved daily economy reports'));
  assert.ok(history.indexOf('Week 1, day 3') < history.indexOf('Week 1, day 2'));
  assert.ok(history.indexOf('Week 1, day 2') < history.indexOf('Week 1, day 1'));
  assert.match(html, /3 recorded days shown/);
  assert.match(html, /totals cover all recorded days/);
  assert.ok(summary.totals.samplePulls >= summary.today.samplePulls);
  assert.deepEqual(state, before);
});

test('currency names, saved banner names and report policy values are escaped', t => {
  const state = fixture(t);
  state.gacha.currency = '<img src=x onerror="bad()"> & crystals';
  state.bans[0].name = 'Banner <script> & "stars"';
  runPlayerEconomyDay(state, { random: () => 0 });
  state.playerEconomy.history[0].policy = '<svg onload="bad()">';
  const html = economyScreen();
  assert.doesNotMatch(html, /<img\b|<script\b|<svg\b/);
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt; &amp; crystals/);
  assert.match(html, /Banner &lt;script&gt; &amp; &quot;stars&quot;/);
  assert.match(html, /&lt;svg onload=&quot;bad\(\)&quot;&gt;/);
});

test('a live day without eligible banners keeps its report and rewards visible', t => {
  const state = fixture(t);
  state.bans = [];
  const report = runPlayerEconomyDay(state, { random: () => 0 });
  assert.equal(report.byBanner.length, 0);
  assert.ok(report.earnedCurrency > 0);
  const html = economyScreen();
  assert.match(html, /Latest spending report/);
  assert.match(html, /No banner spending was recorded for this day/);
  assert.match(html, /Estimated currency rewards/);
});
