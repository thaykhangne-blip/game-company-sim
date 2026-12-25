import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { C } from '../src/config.js';
import { selectDevelopmentTab } from '../src/navigation.js';
import { R, setup, mc } from '../src/ui.js';
import { confirmResetGame } from '../src/settings.js';

function app(t) {
  const previous = { ...runtime };
  const restore = ['document', 'matchMedia', 'localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const elements = new Map(['#main', '#top', '#nav', '#side', '#wrap', '#feed', '#hint', '#md']
    .map(key => [key, { innerHTML: '', hidden: false, style: {}, scrollTop: 0 }]));
  const inputs = new Map([
    ['#gn', { value: 'Fresh Studio RPG' }],
    ['#studio-name', { value: 'Fresh Studio Ltd' }],
    ['#ceo-name', { value: 'Morgan Lee' }],
    ['input[name=lg]:checked', { value: '⭐' }],
    ['input[name=cl]:checked', { value: '#7c5cff' }]
  ]);
  globalThis.document = {
    activeElement: null, hidden: false, documentElement: { style: { setProperty() {} }, setAttribute() {} },
    querySelector: key => elements.get(key) ?? inputs.get(key) ?? null,
    querySelectorAll: () => []
  };
  const stored = new Map();
  globalThis.localStorage = { setItem: (key, value) => stored.set(key, value),
    getItem: key => stored.get(key) ?? null, removeItem: key => stored.delete(key) };
  globalThis.matchMedia = () => ({ matches: false });
  init();
  runtime.tab = 'dev';
  runtime.speed = 0;
  runtime.modalOpen = false;
  runtime.MB = [];
  t.after(() => {
    clearInterval(runtime.timer);
    Object.assign(runtime, previous);
    for (const [key, descriptor] of restore) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { elements };
}

test('fresh starting screen contains only the splash, no workspace buttons', t => {
  const { elements } = app(t);
  assert.equal(C.cash, 10_000_000, 'all new studios start with $10 million');
  assert.equal(runtime.S.cash, 10_000_000);
  R();
  assert.match(elements.get('#main').innerHTML, /\$10\.00M/);
  assert.equal(elements.get('#nav').hidden, true);
  assert.equal(elements.get('#nav').innerHTML, '');
  assert.match(elements.get('#main').innerHTML, /CREATE YOUR STUDIO/);
  assert.doesNotMatch(elements.get('#main').innerHTML, /Development|Live Operations|Finance|Market|Social/);
  runtime.tab = 'finance';
  runtime.S.ui.tab = 'finance';
  R();
  assert.equal(elements.get('#nav').hidden, true, 'a stale tab destination never exposes workspace controls');
  assert.match(elements.get('#main').innerHTML, /CREATE YOUR STUDIO/);
  assert.doesNotMatch(elements.get('#main').innerHTML, /finance-screen/);
});

test('creating a game reveals workspace tabs and selects Development', t => {
  const { elements } = app(t);
  runtime.tab = 'market'; runtime.S.ui.tab = 'market';
  R();
  setup();
  assert.doesNotMatch(elements.get('#md').innerHTML, /Pitch meeting|Game title|Department pitches/);
  mc(0);
  assert.equal(runtime.tab,'ceo');
  assert.equal(runtime.S.g,null);
  assert.equal(runtime.modalOpen,false);
  assert.match(elements.get('#main').innerHTML,/Create a game.*Recruit staff/);
  assert.match(elements.get('#nav').innerHTML,/CEO Office.*Human Resources.*Settings/);
  assert.doesNotMatch(elements.get('#nav').innerHTML,/Launch-a-Game|Live Operations/);
  setup();
  assert.match(elements.get('#md').innerHTML,/Pitch meeting · Create a game/);
  mc(0);
  assert.equal(runtime.S.g,null);
  mc(0);
  assert.equal(runtime.S.g.n, 'Fresh Studio RPG');
  assert.deepEqual(runtime.S.studio, { name: 'Fresh Studio Ltd', ceo: 'Morgan Lee' });
  assert.equal(runtime.tab, 'dev');
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.equal(elements.get('#nav').hidden, false);
  assert.match(elements.get('#nav').innerHTML, /Launch-a-Game/);
  assert.match(elements.get('#nav').innerHTML, /Live Operations/);
  assert.doesNotMatch(elements.get('#nav').innerHTML, /🏠 Home|selectTab\('home'\)/,
    'Home no longer appears when entering a new studio');
  assert.equal(runtime.S.ui.devTab,'brief');
  assert.match(elements.get('#main').innerHTML, /CEO Brief/);
  selectDevelopmentTab('releases');
  assert.match(elements.get('#main').innerHTML, /Production readiness/);
  assert.doesNotMatch(elements.get('#main').innerHTML, /CREATE YOUR STUDIO/);
});

test('resetting a game returns to splash and hides every workspace tab', t => {
  const { elements } = app(t);
  R();setup();mc(0);setup();mc(0);mc(0);
  confirmResetGame();
  assert.match(elements.get('#md').innerHTML, /Reset this game/);
  mc(1);
  assert.equal(runtime.S.g, null);
  assert.equal(elements.get('#nav').hidden, true);
  assert.equal(elements.get('#nav').innerHTML, '');
  assert.match(elements.get('#main').innerHTML, /CREATE YOUR STUDIO/);
});
