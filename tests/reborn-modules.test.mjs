import { developmentCost } from '../src/development-costs.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/config.js';
import {runtime,init} from '../src/state.js';
import {stagedJob,currentStage,prodDone} from '../src/development.js';
import {work} from '../src/simulation.js';
import {save,load} from '../src/storage.js';
import {commission} from '../src/roster.js';
test('module graph initializes and save round trips',()=>{init();assert.equal(runtime.S.cash,10_000_000);save();runtime.S.cash=0;assert.equal(load(),true);assert.equal(runtime.S.cash,10_000_000);});
test('stage approval gates production',()=>{init();runtime.S.ph=1;runtime.S.st.des=1;const j=stagedJob('gameplay',20,'Gameplay');runtime.S.jobs['a:gameplay']=j;work();assert.equal(j.prog,0);currentStage(j).stage.approved=true;work();assert.ok(j.prog>0);assert.equal(prodDone(),false);});

function rosterForm(t, element) {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const originalTab = runtime.tab;
  const fields = new Map(Object.entries({
    '#rn': 'Test design', '#rc': '0', '#rr': 'Damage',
    '#rt': 'Sword', '#rs': 'Heroic', '#rl': 'A commissioned design.'
  }).map(([key, value]) => [key, { value }]));
  if (element !== undefined) fields.set('#re', { value: element });
  for (const key of ['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint']) {
    fields.set(key, { innerHTML: '', hidden: false, style: {} });
  }
  // Supply the form and rendering surfaces; exercise the real commission and render functions.
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true, value: () => ({ matches: true })
  });
  t.after(() => {
    for (const [key, descriptor] of [['document', originalDocument], ['matchMedia', originalMatchMedia]]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    runtime.tab = originalTab;
  });
  init();
  runtime.S.g = { n: 'Test game', logo: '⭐', col: '#7c5cff', mon: 1 };
  runtime.S.ph = 1;
  runtime.tab = 'ros';
  runtime.S.framework = {
    elements: ['Flame', 'Stardust'], roles: ['Damage'],
    types: ['Sword'], functions: ['Damage']
  };
}

for (const [label, type, element, icon, cost, points] of [
  ['character with a known element', '4c', 'Flame', '🔥', 6000, 8],
  ['character with a custom element', '5c', 'Stardust', '✦', 14000, 16],
  ['weapon without an element', '4w', undefined, '⚔️', 3000, 5]
]) {
  test(`commission ${label} through the extracted modules`, t => {
    rosterForm(t, element);
    commission(type);
    assert.equal(runtime.S.items.length, 1);
    assert.equal(runtime.S.cash, C.cash - developmentCost(runtime.S, cost));
    assert.equal(runtime.S.items[0].e, icon);
    assert.equal(runtime.S.items[0].element, element);
    const job = runtime.S.jobs['r:' + runtime.S.items[0].id];
    assert.equal(job.need, points);
    assert.equal(job.prog, 0);
    assert.equal(job.stages.length, type[1] === 'w' ? 6 : 8);
    assert.equal(runtime.S.jobs.roster, undefined);
    assert.equal(runtime.S.items[0].productionCost, developmentCost(runtime.S, cost));
    assert.equal(runtime.S.items[0].done, 0);
  });
}
