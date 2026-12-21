import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { CASH_FEEDBACK_LIFETIME, CASH_FEEDBACK_LIMIT, createCashFeedback,
  observeCash, resetCashFeedback } from '../src/cash-feedback.js';
import { runtime, init } from '../src/state.js';
import { swapTitles } from '../src/portfolio-state.js';
import { hud } from '../src/ui.js';

function fixture() {
  let time = 1000, sequence = 0, deviceMotion = false;
  const timers = new Map();
  const controller = createCashFeedback({
    clock: () => time,
    schedule: (callback, delay) => {
      const id = ++sequence;
      timers.set(id, { callback, at: time + delay });
      return id;
    },
    cancel: id => timers.delete(id),
    prefersReducedMotion: () => deviceMotion
  });
  const state = { cash: 1000, g: { n: 'Cash feedback test' }, settings: { reducedMotion: false }, d: 0 };
  const overlay = () => ({ innerHTML: '', isConnected: true });
  return {
    controller, state, timers, overlay,
    now: () => time,
    setDeviceMotion: value => { deviceMotion = value; },
    advance: elapsed => {
      time += elapsed;
      for (let attempts = 0; attempts < 100; attempts++) {
        const due = [...timers].filter(([, timer]) => timer.at <= time).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) return;
        timers.delete(due[0]);
        due[1].callback();
      }
      throw new Error('Cash feedback scheduled an unbounded timer loop.');
    }
  };
}

test('observed cash changes create signed feedback without changing saved state or repeating on refresh', () => {
  const { controller, state } = fixture();
  assert.deepEqual(controller.observeCash(state), []);
  state.cash += 250;
  const before = structuredClone(state);
  const income = controller.observeCash(state);
  assert.equal(income.length, 1);
  assert.equal(income[0].amount, 250);
  assert.equal(income[0].reason, 'Income');
  assert.deepEqual(state, before);
  assert.deepEqual(controller.observeCash(state), income);
  income[0].amount = 999999;
  assert.equal(controller.observeCash(state)[0].amount, 250, 'returned records cannot alter the controller');
  state.cash -= 80;
  assert.deepEqual(controller.observeCash(state).map(event => event.amount), [250, -80]);
  assert.deepEqual(Object.keys(state).sort(), ['cash', 'd', 'g', 'settings']);
});

test('explicit income and spending remain separate when their combined balance change is small', () => {
  const { controller, state, advance } = fixture();
  controller.observeCash(state);
  advance(10);
  state.cash += 120;
  controller.recordCashChange(state, 120, 'Sales');
  advance(10);
  state.cash -= 115;
  controller.recordCashChange(state, -115, 'Payroll and servers');
  const events = controller.observeCash(state);
  assert.deepEqual(events.map(event => [event.amount, event.reason]), [[120, 'Sales'], [-115, 'Payroll and servers']]);
  assert.equal(state.cash, 1005);
  controller.recordCashChange(state, -115, 'Payroll and servers');
  assert.deepEqual(controller.observeCash(state), events, 'a repeated hook cannot create offsetting fake payments');
});

test('explicit transaction hooks reconcile an earlier unreported purchase instead of losing it', () => {
  const { controller, state } = fixture();
  controller.observeCash(state);
  state.cash -= 400;
  state.cash += 75;
  controller.recordCashChange(state, 75, 'Sales');
  assert.deepEqual(controller.observeCash(state).map(event => [event.amount, event.reason]), [[-400, 'Spending'], [75, 'Sales']]);
  assert.equal(state.cash, 675);
});

test('rendered amounts keep their original age across replacement HUD elements and expire while paused', () => {
  const { controller, state, overlay, advance, timers, now } = fixture();
  const original = overlay();
  controller.updateCashFeedback(state, original);
  advance(100);
  state.cash += 50;
  const created = controller.updateCashFeedback(state, original)[0];
  assert.match(original.innerHTML, /\+\$50/);
  assert.match(original.innerHTML, /is-income/);
  advance(400);
  original.isConnected = false;
  const replacement = overlay();
  const refreshed = controller.updateCashFeedback(state, replacement)[0];
  assert.equal(refreshed.id, created.id);
  assert.equal(refreshed.createdAt, created.createdAt);
  assert.equal(refreshed.expiresAt, created.createdAt + CASH_FEEDBACK_LIFETIME);
  assert.match(replacement.innerHTML, /animation-delay:-400ms/);
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].at, created.expiresAt);
  advance(CASH_FEEDBACK_LIFETIME - 401);
  assert.ok(replacement.innerHTML, 'the effect is still visible just before its original expiry');
  const day = state.d;
  advance(1);
  assert.equal(now(), created.expiresAt);
  assert.equal(replacement.innerHTML, '', 'the expiry timer removes the effect without another HUD update');
  assert.equal(timers.size, 0);
  assert.equal(state.d, day, 'notification expiry does not advance the simulation');
});

test('imports, resets and creating a game from an older empty save establish a new baseline', () => {
  const { controller, state, overlay } = fixture();
  const first = overlay();
  controller.updateCashFeedback(state, first);
  state.cash -= 20;
  controller.updateCashFeedback(state, first);
  assert.match(first.innerHTML, /-\$20/);
  const imported = { ...state, cash: 2500000, g: { n: 'Imported game' } };
  const second = overlay();
  assert.deepEqual(controller.updateCashFeedback(imported, second), []);
  assert.equal(first.innerHTML, '');
  assert.equal(second.innerHTML, '');
  const empty = { cash: 500000, g: null, settings: {} };
  controller.updateCashFeedback(empty, null);
  empty.cash = 10000000;
  empty.g = { n: 'New game' };
  assert.deepEqual(controller.updateCashFeedback(empty, second), []);
  assert.equal(second.innerHTML, '', 'the initial studio fund is not misreported as sales');
});

test('bursts are bounded and retain the newest income and spending records', () => {
  const { controller, state, overlay, advance, timers } = fixture();
  controller.observeCash(state);
  for (let index = 1; index <= 30; index++) {
    advance(1);
    const amount = index % 2 ? index : -index;
    state.cash += amount;
    controller.recordCashChange(state, amount, 'Transaction ' + index);
  }
  const element = overlay();
  const records = controller.updateCashFeedback(state, element);
  assert.equal(records.length, CASH_FEEDBACK_LIMIT);
  assert.equal(records[0].reason, 'Transaction ' + (31 - CASH_FEEDBACK_LIMIT));
  assert.equal(records.at(-1).reason, 'Transaction 30');
  assert.equal(new Set(records.map(record => record.id)).size, CASH_FEEDBACK_LIMIT);
  assert.equal((element.innerHTML.match(/data-cash-event=/g) || []).length, CASH_FEEDBACK_LIMIT);
  assert.equal(timers.size, 1);
  advance(CASH_FEEDBACK_LIFETIME);
  assert.equal(element.innerHTML, '');
  assert.equal(timers.size, 0);
});

test('both game and device reduced motion keep static colored feedback until normal expiry', () => {
  for (const source of ['game', 'device']) {
    const { controller, state, overlay, advance, setDeviceMotion } = fixture();
    state.settings.reducedMotion = source === 'game';
    setDeviceMotion(source === 'device');
    const element = overlay();
    controller.updateCashFeedback(state, element);
    state.cash -= 12.5;
    controller.updateCashFeedback(state, element);
    assert.match(element.innerHTML, /is-spending is-reduced-motion/);
    assert.match(element.innerHTML, /-\$12\.5/);
    assert.doesNotMatch(element.innerHTML, /animation-delay/);
    advance(CASH_FEEDBACK_LIFETIME);
    assert.equal(element.innerHTML, '');
  }
});

test('invalid numbers never render NaN or infinity and transaction descriptions remain plain text', () => {
  const { controller, state, overlay } = fixture();
  const element = overlay();
  controller.updateCashFeedback(state, element);
  state.cash += 10;
  controller.recordCashChange(state, 10, '<img src=x onerror=alert(1)>');
  controller.updateCashFeedback(state, element);
  assert.doesNotMatch(element.innerHTML, /<img/);
  assert.match(element.innerHTML, /&lt;img/);
  state.cash = 1e300;
  const records = controller.updateCashFeedback(state, element);
  assert.equal(records.at(-1).amount, Number.MAX_SAFE_INTEGER);
  state.cash = Number.NaN;
  controller.updateCashFeedback(state, element);
  controller.recordCashChange(state, Number.POSITIVE_INFINITY, 'Invalid');
  assert.doesNotMatch(element.innerHTML, /NaN|Infinity/);
  state.cash = 100;
  assert.equal(controller.observeCash(state).length, records.length, 'recovery from invalid data rebaselines instead of inventing a gain');
});

test('reset removes the attached notification and cancels its pending expiry', () => {
  const { controller, state, overlay, timers } = fixture();
  const element = overlay();
  controller.updateCashFeedback(state, element);
  state.cash += 5;
  controller.updateCashFeedback(state, element);
  assert.ok(element.innerHTML);
  assert.equal(timers.size, 1);
  controller.resetCashFeedback();
  assert.equal(element.innerHTML, '');
  assert.equal(timers.size, 0);
  assert.deepEqual(controller.observeCash(state), []);
});

test('the real HUD updates the cash total immediately and attaches feedback to the replacement cash element', t => {
  const previous = { S: runtime.S, tab: runtime.tab, speed: runtime.speed, timer: runtime.timer };
  const originals = ['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const fields = new Map([['#hint', { innerHTML: '' }]]);
  let html = '';
  const top = {};
  Object.defineProperty(top, 'innerHTML', {
    get: () => html,
    set: value => {
      html = value;
      const previous = fields.get('#cash-feedback');
      if (previous) previous.isConnected = false;
      fields.delete('#cash-feedback');
      fields.delete('#cash-amount');
      if (value.includes('id="cash-feedback"')) fields.set('#cash-feedback', { innerHTML: '', isConnected: true });
      const amount = /id="cash-amount">([^<]+)<\/b>/.exec(value);
      if (amount) fields.set('#cash-amount', { textContent: amount[1] });
    }
  });
  fields.set('#top', top);
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector: selector => fields.get(selector) ?? null, querySelectorAll: () => []
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, previous);
  });
  init();
  runtime.S.g = { n: 'HUD test', logo: '⭐', mon: 1 };
  runtime.S.cash = 1000;
  hud();
  assert.equal(fields.get('#cash-amount').textContent, '$1.0K');
  assert.equal(fields.get('#cash-feedback').innerHTML, '');
  runtime.S.cash -= 100;
  const before = structuredClone(runtime.S);
  hud();
  assert.equal(fields.get('#cash-amount').textContent, '$900');
  assert.match(fields.get('#cash-feedback').innerHTML, /-\$100/);
  assert.match(top.innerHTML, /id="cash-feedback"[^>]+aria-hidden="true"/);
  const id = observeCash(runtime.S)[0].id;
  hud();
  assert.equal(observeCash(runtime.S).length, 1);
  assert.equal(observeCash(runtime.S)[0].id, id);
  assert.deepEqual(runtime.S, before);
  init();
  hud();
  assert.equal(top.innerHTML, '');
  assert.deepEqual(observeCash(runtime.S), []);
});

test('cash change floats above the nav without covering modal dialogs', () => {
  const cashCss = readFileSync(new URL('../src/cash-feedback.css', import.meta.url), 'utf8');
  const navigationCss = readFileSync(new URL('../src/rnd-lab.css', import.meta.url), 'utf8');
  const hudLayer = Number(/#top\s*\{[^}]*z-index:\s*(\d+)/.exec(cashCss)?.[1]);
  const navLayer = Number(/#nav\s*\{[^}]*z-index:\s*(\d+)/.exec(navigationCss)?.[1]);
  const modalLayer = Number(/#md\s*\{[^}]*z-index:\s*(\d+)/.exec(cashCss)?.[1]);
  assert.ok(Number.isInteger(hudLayer) && hudLayer > navLayer,
    'the header HUD must paint cash feedback in front of navigation');
  assert.ok(modalLayer > hudLayer, 'game modal dialogs must stay above the HUD');
  assert.match(cashCss, /#cash-stat\s*\{[^}]*z-index:\s*1/);
  assert.match(cashCss, /#cash-stat\s+\.cash-feedback-stack\s*\{[^}]*z-index:\s*8/);
});

test('studio cash feedback survives simulation and UI swaps without dropping another title’s transactions', () => {
  const {controller,state,overlay}=fixture();
  state.gameId=1;
  state.otherGame={gameId:2,g:{n:'Second title'}};
  const panel=overlay();
  controller.updateCashFeedback(state,panel);
  state.cash+=120;
  controller.recordCashChange(state,120,'Sales');
  state.cash-=50;
  controller.recordCashChange(state,-50,'Payroll');
  swapTitles(state);
  state.cash+=90;
  controller.recordCashChange(state,90,'Sales');
  state.cash-=40;
  controller.recordCashChange(state,-40,'Payroll');
  swapTitles(state);
  const records=controller.updateCashFeedback(state,panel);
  assert.deepEqual(records.map(r=>[r.amount,r.reason]),[[120,'Sales'],[-50,'Payroll'],[90,'Sales'],[-40,'Payroll']]);
  assert.equal(records.reduce((sum,r)=>sum+r.amount,0),state.cash-1000);
  swapTitles(state);
  assert.deepEqual(controller.observeCash(state),records,'changing the workspace is not a cash transaction');
  assert.deepEqual(controller.observeCash(structuredClone(state)),[],'loading another save resets the baseline');
});
