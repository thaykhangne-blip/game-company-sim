import test from 'node:test';
import assert from 'node:assert/strict';
import { init, runtime } from '../src/state.js';
import { runPlayerEconomyDay } from '../src/player-economy.js';
import { resolvePlayerPulls, gachaPullSummary, gachaPlayerResponse } from '../src/gacha-pulls.js';
import { gachaResultsScreen } from '../src/gacha-results-ui.js';

function fixture(t, { phase = 3, game = true, kind = 'standard', pity = 90 } = {}) {
  const previous = runtime.S;
  init();
  const state = runtime.S;
  Object.assign(state, { ph: phase, rs: 1234, mau: 1000,
    g: game ? { n: 'Results test', mon: 1 } : null,
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5, pity, featured: 50, carry: true, featuredGuarantee: true },
    items: [
      { id: 1, t: '5c', r: 5, n: 'Featured hero', done: 1, pw: 90 },
      { id: 2, t: '5c', r: 5, n: 'Permanent hero', done: 1, pw: 70 },
      { id: 3, t: '4c', r: 4, n: 'Four-star hero', done: 1, pw: 60 }
    ],
    bans: [{ id: 1, kind, name: 'Original lineup', pool: kind === 'standard' ? [1, 3] : [1],
      item: 1, s: 1, w: kind === 'standard' ? null : 12, rate: .8 }]
  });
  t.after(() => { runtime.S = previous; });
  return state;
}

function resolveDay(state, random = () => 0) {
  const funded = runPlayerEconomyDay(state, { random: () => 0 });
  const report = resolvePlayerPulls(state, funded, { random });
  assert.equal(report.processed, true);
  return report;
}

function outcomeRow(html, label) {
  const start = html.indexOf('<th scope="row">' + label + '</th>');
  assert.ok(start >= 0, label + ' is present');
  return html.slice(start, html.indexOf('</tr>', start));
}

test('missing-game and prelaunch reports explain availability without creating economy or roll state', t => {
  const state = fixture(t, { game: false, phase: 0 });
  let before = structuredClone(state);
  assert.match(gachaResultsScreen(), /Gacha results appear after game creation/);
  assert.deepEqual(state, before);
  state.g = { n: 'Prelaunch game', mon: 1 };
  state.ph = 1;
  state.gacha = null;
  before = structuredClone(state);
  const html = gachaResultsScreen();
  assert.match(html, /Outcome generation begins after launch/);
  assert.match(html, /does not perform pulls or spend player currency/);
  assert.match(html, /Configure the gacha system during production/);
  assert.match(html, /No resolved pulls yet/);
  assert.match(html, /No sample receipts are available yet/);
  assert.equal(state.playerEconomy, undefined);
  assert.equal(state.gachaPulls, undefined);
  assert.deepEqual(state, before);
});

test('real funded outcomes render actual sample counts separately from weighted population estimates', t => {
  const state = fixture(t), report = resolveDay(state);
  assert.notEqual(report.sample.pulls, report.estimated.pulls);
  const html = gachaResultsScreen();
  assert.match(html, /Actual rolls in 64 representative wallets/);
  assert.match(html, /Actual sample count/);
  assert.match(html, /Weighted population estimate/);
  const row = outcomeRow(html, 'All pulls');
  assert.ok(row.includes('>' + report.sample.pulls.toLocaleString('en-US') + '</td>'));
  assert.ok(row.includes('>' + report.estimated.pulls.toLocaleString('en-US') + '</td>'));
  assert.match(html, /Associated purchase revenue/);
  assert.ok(html.includes('$' + report.revenue.toFixed(2)));
  assert.doesNotMatch(html, /<button\b|onclick=|resolvePlayerPulls\(/);
});

test('saved rarity, featured, pity, guarantee, duplicate and material outcomes are exposed together', t => {
  const state = fixture(t, { kind: 'limited', pity: 2 });
  const report = resolveDay(state, () => .99);
  for (const key of ['rarity3', 'rarity5', 'featured', 'pityHits', 'guaranteeHits', 'duplicates', 'materials']) {
    assert.ok(report.sample[key] > 0, key + ' is exercised by real funded pulls');
  }
  const html = gachaResultsScreen();
  for (const [key, label] of [
    ['rarity5', '5★ outcomes'], ['rarity4', '4★ outcomes'], ['rarity3', '3★ outcomes'],
    ['featured', 'Featured rewards'], ['pityHits', 'Hard-pity outcomes'],
    ['guaranteeHits', 'Featured-guarantee outcomes'], ['duplicates', 'Duplicate roster rewards'],
    ['materials', 'Universal material awards']
  ]) assert.ok(outcomeRow(html, label).includes('>' + report.sample[key].toLocaleString('en-US') + '</td>'));
  assert.match(html, /Rarity rows partition the pulls/);
  assert.match(html, /flags can overlap on the same outcome/);
  assert.match(html, /<span class="design-effect">Featured guarantee<\/span>/);
  assert.match(html, /<span class="design-effect">Duplicate<\/span>/);
  assert.match(html, /<span class="design-effect">Hard pity<\/span>/);
  assert.match(html, /3★ universal materials/);
  assert.match(html, /The configured odds are unchanged/);
});

test('banner totals and receipts retain recorded names when live banner metadata changes', t => {
  const state = fixture(t);
  const first = resolveDay(state);
  state.bans[0].name = 'Renamed after the report';
  const html = gachaResultsScreen();
  assert.match(html, /Per-banner outcome totals/);
  assert.match(html, /Recorded outcomes for Original lineup/);
  assert.doesNotMatch(html, /Renamed after the report/);
  assert.match(html, /Purchase revenue associated with these funded orders/);
  assert.match(html, /data-detail-key="gacha-results:banner:1"/);
  assert.match(html, /data-detail-key="gacha-results:latest"/);
  state.d++;
  resolveDay(state);
  const later = gachaResultsScreen();
  assert.match(later, /Recorded outcomes for Renamed after the report/);
  assert.match(later, /Daily reports retained<\/span><b>2<\/b>/);
  assert.ok(gachaPullSummary(state).totals.sample.pulls > first.sample.pulls);
});

test('pity progress shows sampled wallet counts and keeps disabled thresholds explicit', t => {
  const state = fixture(t, { kind: 'limited', pity: 2 });
  resolveDay(state, () => .99);
  const summary = gachaPullSummary(state), limited = summary.pity.find(row => row.kind === 'limited');
  const html = gachaResultsScreen(), progress = html.slice(html.indexOf('Sample pity progress'));
  assert.match(progress, /Wallet counts and guarantee flags are actual sample counts/);
  for (const [label, number] of [['Sample wallets with counters', limited.wallets],
    ['Average counter', limited.average], ['Highest counter', limited.maximum],
    ['Wallets with saved guarantee', limited.guaranteedWallets]]) {
    assert.ok(progress.includes(label + '</span><b>' + number.toLocaleString('en-US', { maximumFractionDigits: 2 }) + '</b>'));
  }
  assert.match(progress, /current 2-pull hard pity/);
  assert.match(progress, /data-progress="sample-pity:limited" role="progressbar"/);
  state.gacha.pity = 0;
  state.gacha.carry = false;
  state.gacha.featuredGuarantee = false;
  const disabled = gachaResultsScreen();
  assert.match(disabled, /Hard pity is currently disabled/);
  assert.doesNotMatch(disabled, /data-progress="sample-pity:/);
  assert.match(disabled, /Pity carryover<\/span><b>Off<\/b>/);
  assert.match(disabled, /Featured guarantee<\/span><b>Off<\/b>/);
});

test('the bounded latest-day receipts show the newest sample first and preserve fractional weights', t => {
  const state = fixture(t, { kind: 'limited', pity: 2 });
  const report = resolveDay(state, () => .99);
  assert.equal(report.recent.length, 40);
  const html = gachaResultsScreen(), receipts = html.slice(html.indexOf('<section class="c"><h3>Representative pull receipts'));
  assert.match(receipts, /up to 40 receipts, shown newest first/);
  assert.equal([...receipts.matchAll(/<tr><th scope="row">/g)].length, 40);
  const firstRow = receipts.match(/<tbody><tr><th scope="row">([^<]+)/);
  assert.equal(firstRow[1], report.recent.at(-1).walletId);
  assert.match(receipts, /<td>0\.625<\/td>/);
  assert.match(receipts, /Pity before → after/);
  assert.match(receipts, /<td>1 → 0<\/td>/);
  assert.match(receipts, /Each receipt is one simulated sample roll/);
});

test('user-authored banner and roster names cannot become markup in outcomes or receipts', t => {
  const state = fixture(t);
  state.bans[0].name = 'Banner <script> & "five"';
  state.items[0].n = '<img src=x onerror="bad()"> & hero';
  resolveDay(state);
  const html = gachaResultsScreen();
  assert.doesNotMatch(html, /<script\b|<img\b/);
  assert.match(html, /Banner &lt;script&gt; &amp; &quot;five&quot;/);
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt; &amp; hero/);
});

test('repeated reporting preserves saved RNG, funded wallets, cash, ownership, pity and history', t => {
  const state = fixture(t, { kind: 'limited', pity: 2 });
  for (const day of [0, 1, 2]) {
    state.d = day;
    const funded = runPlayerEconomyDay(state);
    assert.equal(resolvePlayerPulls(state, funded).processed, true);
  }
  const before = structuredClone(state);
  const first = gachaResultsScreen(), second = gachaResultsScreen();
  assert.equal(second, first);
  assert.deepEqual(state, before);
});

test('a resolved day without eligible banners is reported as zero activity with no invented receipts', t => {
  const state = fixture(t);
  state.bans = [];
  const report = resolveDay(state);
  assert.equal(report.sample.pulls, 0);
  const html = gachaResultsScreen();
  assert.match(html, /Latest resolved day · Week 1, day 1 · 0 sample pulls/);
  assert.match(html, /No resolved banner outcomes have been recorded/);
  assert.match(html, /No sample receipts are available yet/);
  assert.match(html, /Pity counters appear after representative wallets make funded pulls/);
});

test('seven-day response exposes its fictional bounded formula, evidence and neutral expiry without changing state', t => {
  const state = fixture(t, { kind: 'limited', pity: 2 });
  resolveDay(state, () => .99);
  const response = gachaPlayerResponse(state), before = structuredClone(state);
  const html = gachaResultsScreen();
  assert.match(html, /Player response to recent outcomes/);
  assert.match(html, /fictional simulation rule based on the last 7 game days/);
  assert.ok(html.includes('>' + (response.satisfactionDelta >= 0 ? '+' : '') + response.satisfactionDelta.toFixed(2) + ' pts</b>'));
  assert.ok(html.includes('>' + response.demandMultiplier.toFixed(3) + '×</b>'));
  assert.match(html, /Evidence reaches full weight at 100 actual sample pulls/);
  assert.match(html, /Cap at ±4 satisfaction/);
  assert.match(html, /Pull odds never change/);
  assert.deepEqual(state, before);
  state.d += 7;
  const expired = gachaResultsScreen();
  assert.match(expired, /No measured recent outcomes are available/);
  assert.match(expired, /Satisfaction modifier<\/span><b>\+0\.00 pts<\/b>/);
  assert.match(expired, /Future purchase interest<\/span><b>1\.000×<\/b>/);
});
