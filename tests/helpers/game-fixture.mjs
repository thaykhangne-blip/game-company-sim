import { runtime, init } from '../../src/state.js';
import { ASP } from '../../src/config.js';

function gameFixture(t, phase = 3) {
  const originals = Object.fromEntries(['document', 'matchMedia', 'localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const previous = { ...runtime };
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md']
    .map(key => [key, { innerHTML: '', hidden: false, style: {} }]));
  const stored = new Map();
  globalThis.document = { hidden: false, activeElement: null,
    querySelector: key => fields.get(key) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} } };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.localStorage = { setItem: (key, value) => stored.set(key, value),
    getItem: key => stored.get(key) ?? null, removeItem: key => stored.delete(key) };
  init();
  const state = runtime.S;
  Object.assign(state, { ph: phase, rs: 1234, d: 70,
    g: { n: 'Roadmap studio', logo: '⭐', col: '#7c5cff', mon: 1 },
    st: { des: 5, art: 5, eng: 5, cm: 5 },
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    framework: { elements: ['Flame'], roles: ['Damage', 'Support'], types: ['Sword'], functions: ['Damage'] },
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8,
      mid: 5.1, pity: 90, featured: 50, carry: true },
    ui: { tab: 'dev', devTab: 'updates', socialTab: 'media' },
    mau: 10000, sat: 65
  });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.MB = []; runtime.speed = 0;
  t.after(() => {
    clearInterval(runtime.timer);
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
    Object.assign(runtime, previous);
  });
  return { state, fields, stored };
}

export { gameFixture };
