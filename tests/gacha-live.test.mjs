import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/state.js';
import { live } from '../src/simulation.js';
import { resolvePlayerPulls, gachaPlayerResponse } from '../src/gacha-pulls.js';
import { load } from '../src/storage.js';
import { gachaConfig, saveGacha, gachaCard } from '../src/gacha.js';
import { R } from '../src/ui.js';
import { gameFixture } from './helpers/game-fixture.mjs';

function lineup(state, count = 1) {
  state.items = Array.from({ length: count }, (_, index) => ({ id: index + 1, t: '5c', r: 5,
    n: 'Hero ' + (index + 1), done: 1, pw: 70 }));
  state.iid = count;
  state.bans = [{ id: 1, kind: 'standard', name: 'Standard', pool: state.items.map(item => item.id),
    item: 1, s: 1, w: null, rate: .8 }];
}

test('daily live simulation resolves exactly the funded sample pulls without charging again', t => {
  const { state } = gameFixture(t); lineup(state);
  const before = state.cash;
  live();
  const funding = state.playerEconomy.lastReport, outcomes = state.gachaPulls.lastReport;
  assert.equal(outcomes.sample.pulls, funding.samplePulls);
  assert.ok(outcomes.sample.pulls > 0);
  assert.equal(outcomes.sample.rarity3 + outcomes.sample.rarity4 + outcomes.sample.rarity5, outcomes.sample.pulls);
  assert.ok(Math.abs(outcomes.estimated.pulls - funding.pulls) < 1e-7);
  assert.equal(outcomes.revenue, funding.revenue);
  assert.ok(Math.abs(state.cash - before - state.drev) < 1e-7);
  const finished = JSON.stringify(state);
  assert.equal(resolvePlayerPulls(state, funding).processed, false);
  live();
  assert.equal(JSON.stringify(state), finished);
});

test('resolved acquisitions and duplicates influence the next daily satisfaction target', t => {
  const { state } = gameFixture(t);
  state.gacha.pity = 1;
  const baseline = structuredClone(state);
  const simulate = count => {
    runtime.S = structuredClone(baseline); lineup(runtime.S, count);
    live();
    const firstSatisfaction = runtime.S.sat;
    // Several logins expose repeat ownership; the first welcome pulls can
    // saturate the response cap for both a small and a broad roster.
    for (let day = 0; day < 6; day++) { runtime.S.d++; live(); }
    const response = gachaPlayerResponse(runtime.S);
    runtime.S.d++;
    live();
    return { response, sat: runtime.S.sat, firstSatisfaction };
  };
  const narrow = simulate(1), diverse = simulate(40);
  assert.equal(diverse.firstSatisfaction, narrow.firstSatisfaction, 'new outcome feedback affects the next day');
  assert.ok(diverse.response.satisfactionDelta > narrow.response.satisfactionDelta);
  assert.ok(diverse.response.demandMultiplier > narrow.response.demandMultiplier);
  assert.ok(diverse.sat > narrow.sat);
  for (const { response } of [narrow, diverse]) {
    assert.ok(Math.abs(response.satisfactionDelta) <= 4);
    assert.ok(response.demandMultiplier >= .9 && response.demandMultiplier <= 1.1);
  }
});

test('saved outcomes, pity and ownership continue deterministically after import', t => {
  const { state } = gameFixture(t); lineup(state, 3);
  live();
  const save = JSON.stringify(state);
  state.d++; live();
  const uninterrupted = structuredClone(state.gachaPulls);
  assert.equal(load(save), true);
  runtime.S.d++; live();
  assert.deepEqual(runtime.S.gachaPulls, uninterrupted);
  const current = runtime.S, invalid = structuredClone(current);
  const wallet = Object.values(invalid.gachaPulls.wallets)[0];
  Object.values(wallet.pity)[0].count = -1;
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.equal(runtime.S, current);
});

test('the original gacha design dialog saves an explicit featured guarantee rule', t => {
  const { state, fields } = gameFixture(t, 1);
  state.gacha = null;
  for (const [id, value] of Object.entries({ gc: 'Crystals', ga: 'Earned and purchased', gp: '160', gr: '.8',
    gm: '5.1', gh: '90', gf: '50' })) fields.set('#' + id, { value });
  fields.set('#gy', { checked: true }); fields.set('#gg', { checked: true });
  gachaConfig();
  assert.match(fields.get('#md').innerHTML, /Guarantee featured after a miss/);
  assert.match(fields.get('#md').innerHTML, /banners of the same type/);
  const cash = state.cash;
  saveGacha();
  assert.equal(state.gacha.featuredGuarantee, true);
  assert.equal(state.cash, cash - 15000);
  assert.match(gachaCard(), /Featured after miss Guaranteed/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.gacha.featuredGuarantee, true);
});

test('keyed report disclosures retain open and closed choices across workspace refreshes', t => {
  const { state, fields } = gameFixture(t);
  state.ui.devTab = 'economy';
  let details = [
    { dataset: { detailKey: 'gacha-results:latest' }, open: true },
    { dataset: { detailKey: 'gacha-results:banner:1' }, open: false }
  ];
  document.querySelectorAll = selector => selector === '#main details[data-detail-key]' ? details : [];
  let html = '';
  Object.defineProperty(fields.get('#main'), 'innerHTML', {
    get: () => html,
    set: value => { html = value; details = details.map(detail => ({ dataset: { ...detail.dataset }, open: !detail.open })); }
  });
  R();
  assert.deepEqual(details.map(detail => detail.open), [true, false]);
  R();
  assert.deepEqual(details.map(detail => detail.open), [true, false]);
});
