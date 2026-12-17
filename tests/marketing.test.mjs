import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, MK } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { MARKETING_CAMPAIGNS, quoteMarketingCampaign, commitMarketingCampaign, marketingLaunchPlayers,
  marketingSummary, validateMarketingState, migrateMarketingState } from '../src/marketing.js';
import { launchMarketingScreen, selectMarketingCampaign } from '../src/marketing-ui.js';
import { resetCashFeedback } from '../src/cash-feedback.js';

function fixture() {
  return { g: { n: 'Marketing test', genre: 'Fantasy RPG', mon: 1 }, ph: 2, d: 20, cash: 1000000, mk: null,
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    framework: { roles: ['Damage'], elements: ['Fire'], types: ['Sword'], functions: ['Damage'] },
    items: [{ id: 1, t: '5c', done: 1, role: 'Damage', element: 'Fire', type: 'Sword' },
      { id: 2, t: '4w', done: 1, role: 'Damage', type: 'Sword' }] };
}

test('predefined packages preserve original prices and base reach while quoting transparent audience fit', () => {
  const state = fixture(), before = structuredClone(state);
  assert.deepEqual(MARKETING_CAMPAIGNS.map(campaign => campaign.cost), MK.map(tier => tier[1]));
  assert.deepEqual(MARKETING_CAMPAIGNS.map(campaign => campaign.baseReach), MK.map(tier => tier[2]));
  for (const campaign of MARKETING_CAMPAIGNS) {
    const quote = quoteMarketingCampaign(state, campaign.id);
    assert.equal(quote.ok, true);
    assert.equal(quote.reach, Math.round(quote.baseReach * quote.fit));
    assert.ok(quote.fit >= .75 && quote.fit <= 1.25);
    assert.ok(campaign.audience && campaign.creative && campaign.channel);
    assert.match(quote.formula, /Fictional fit/);
  }
  assert.deepEqual(state, before);
});

test('completed relevant quality, genre and available roster affect reach without counting pending work', () => {
  const state = fixture();
  const full = quoteMarketingCampaign(state, 'community');
  state.items[1].releasePending = true;
  const held = quoteMarketingCampaign(state, 'community');
  assert.ok(held.fit < full.fit);
  state.q.gameplay = 0; state.q.comm = 0; state.q.tech = 0;
  const weak = quoteMarketingCampaign(state, 'community');
  assert.ok(weak.reach < held.reach);
  state.g.genre = 'Idol';
  assert.ok(quoteMarketingCampaign(state, 'community').fit < weak.fit);
  delete state.framework;
  assert.equal(quoteMarketingCampaign(state, 'community').composition, null);
});

test('campaign commitment charges once, snapshots its quote and locks repeat or alternative submissions', () => {
  const state = fixture(), quote = quoteMarketingCampaign(state, 'creators'), beforeCash = state.cash;
  const result = commitMarketingCampaign(state, 'creators');
  assert.equal(result.ok, true);
  assert.equal(state.cash, beforeCash - quote.cost);
  assert.equal(state.mk, 2);
  assert.equal(marketingLaunchPlayers(state), quote.reach);
  const saved = structuredClone(state);
  assert.equal(commitMarketingCampaign(state, 'creators').ok, false);
  assert.equal(commitMarketingCampaign(state, 'none').ok, false);
  assert.deepEqual(state, saved);
  state.q = {}; state.items = []; state.g.genre = 'Cyberpunk';
  assert.equal(marketingLaunchPlayers(state), quote.reach, 'later changes cannot silently replace the committed quote');
  assert.equal(validateMarketingState(state), true);
});

test('invalid IDs, wrong phases and unaffordable paid packages fail atomically; the free campaign works in a deficit', () => {
  for (const mutate of [state => { state.ph = 1; }, state => { state.ph = 3; }, state => { state.g = null; },
    state => { state.cash = 1; }]) {
    const state = fixture(); mutate(state); const before = structuredClone(state);
    assert.equal(commitMarketingCampaign(state, 'showcase').ok, false);
    assert.deepEqual(state, before);
  }
  const state = fixture(), before = structuredClone(state);
  for (const id of ['constructor', '__proto__', '', 1, null]) assert.equal(commitMarketingCampaign(state, id).ok, false);
  assert.deepEqual(state, before);
  state.cash = -1000;
  assert.equal(commitMarketingCampaign(state, 'none').ok, true);
  assert.equal(state.cash, -1000);
  assert.equal(state.mk, 0);
  assert.equal(marketingLaunchPlayers(state), 0);
});

test('earlier MK campaigns keep their original reach and never receive another bill during migration', () => {
  for (const [tier, preset] of MK.entries()) {
    const state = fixture(); state.mk = tier;
    const before = structuredClone(state);
    const summary = migrateMarketingState(state);
    assert.equal(summary.legacy, true);
    assert.equal(marketingLaunchPlayers(state), preset[2]);
    assert.equal(commitMarketingCampaign(state, 'community').ok, false);
    assert.deepEqual(state, before);
    assert.equal(validateMarketingState(state), true);
  }
});

test('saved campaigns validate and reload without changing their snapshot, charge or reach', () => {
  const state = fixture();
  commitMarketingCampaign(state, 'showcase');
  const restored = JSON.parse(JSON.stringify(state));
  migrateMarketingState(restored);
  migrateMarketingState(restored);
  assert.deepEqual(restored, state);
  assert.equal(validateMarketingState(restored), true);
  restored.marketingCampaign.reach++;
  assert.equal(validateMarketingState(restored), false);
  restored.marketingCampaign.reach--;
  restored.mk = 1;
  assert.equal(validateMarketingState(restored), false);
});

test('marketing panels align audience, creative, channel, affordability and committed launch results', t => {
  const previous = runtime.S; t.after(() => { runtime.S = previous; });
  const state = runtime.S = fixture();
  const before = structuredClone(state), html = launchMarketingScreen();
  for (const campaign of MARKETING_CAMPAIGNS) assert.ok(html.includes("selectMarketingCampaign('" + campaign.id + "')"));
  assert.match(html, /Audience:<\/b>/);
  assert.match(html, /Creative:<\/b>/);
  assert.match(html, /Channel:<\/b>/);
  assert.match(html, /<h3>Choose a launch campaign<\/h3>/);
  assert.doesNotMatch(html, /Choose a campaign to attract players at launch/);
  assert.deepEqual(state, before);
  state.cash = 0;
  const buttons = [...launchMarketingScreen().matchAll(/<button[^>]+>/g)].map(match => match[0]);
  assert.equal(buttons.filter(button => button.includes('disabled')).length, 3);
  assert.ok(!buttons.find(button => button.includes("'none'")).includes('disabled'));
  state.cash = 1000000;
  commitMarketingCampaign(state, 'community');
  state.ph = 3;
  const selected = launchMarketingScreen();
  assert.match(selected, /Committed · locked/);
  assert.match(selected, /Launch audience contribution/);
  assert.doesNotMatch(selected, /onclick="selectMarketingCampaign/);
});

test('marketing action stores its result and blocks duplicate clicks while feedback is safely escaped', t => {
  const previous = { ...runtime };
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const fields = new Map(['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {} }]));
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, querySelector: selector => fields.get(selector) || null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem() {} } });
  init(); Object.assign(runtime.S, fixture());
  runtime.S.st = { des: 1, art: 1, eng: 1, cm: 1 };
  runtime.tab = 'dev'; runtime.modalOpen = false;
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback(); Object.assign(runtime, previous);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const cash = runtime.S.cash;
  assert.equal(selectMarketingCampaign('community'), true);
  assert.equal(runtime.S.cash, cash - 15000);
  assert.equal(selectMarketingCampaign('community'), false);
  assert.equal(runtime.S.cash, cash - 15000);
  assert.match(runtime.S.ui.marketingError, /already committed/);
  runtime.S.mk = null; delete runtime.S.marketingCampaign;
  runtime.S.ui.marketingError = '<img src=x onerror="bad()">';
  const html = launchMarketingScreen();
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt;/);
});
