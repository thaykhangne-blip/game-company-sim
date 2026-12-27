import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { save, load } from '../src/storage.js';
import { tick } from '../src/simulation.js';
import { R, mc } from '../src/ui.js';
import { initialLaunchRelease } from '../src/releases.js';
import { socialScreen } from '../src/social-ui.js';
import { trainingScreen, researchScreen, researchTopic } from '../src/training-ui.js';
import { selectTab } from '../src/navigation.js';
import { DEFAULT_SETTINGS, normalizeSettings, settingsScreen, changeSetting, manualSave,
  importSave, confirmResetGame } from '../src/settings.js';

function fresh(phase = 0) {
  init();
  runtime.S.ph = phase;
  runtime.S.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  if (phase) runtime.S.g = { n: 'Panel test', logo: '⭐', genre: 'Fantasy RPG', col: '#7c5cff', mon: 1 };
  return runtime.S;
}

function surfaces(t) {
  const originals = ['document', 'localStorage', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const runtimeBefore = { S: runtime.S, tab: runtime.tab, speed: runtime.speed, timer: runtime.timer,
    modalOpen: runtime.modalOpen, MB: runtime.MB, mem: runtime.mem, saveProtection: runtime.saveProtection };
  const fields = new Map(['#md', '#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#settings-status']
    .map(key => [key, { innerHTML: '', textContent: '', hidden: false, style: {}, className: '' }]));
  const stored = new Map(), writes = [], attributes = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [], documentElement: {
      style: { setProperty() {} }, setAttribute: (name, value) => attributes.set(name, value)
    }
  } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => { stored.set(key, value); writes.push({ key, value }); },
    removeItem: key => stored.delete(key)
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
  runtime.tab = 'settings';
  runtime.speed = 0;
  runtime.timer = null;
  runtime.modalOpen = false;
  t.after(() => {
    clearInterval(runtime.timer);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, runtimeBefore);
  });
  return { fields, stored, writes, attributes };
}

test('settings normalization validates only the supported preferences', () => {
  const state = { settings: { autoSave: 'false', pauseOnHidden: false, reducedMotion: true, unknown: true }, cash: 12, ui: {} };
  const ui = state.ui;
  assert.deepEqual(normalizeSettings(state), { ...DEFAULT_SETTINGS, autoSave: true, pauseOnHidden: false, reducedMotion: true });
  assert.equal(state.cash, 12);
  assert.equal(state.ui, ui);
  state.settings = [];
  assert.deepEqual(normalizeSettings(state), DEFAULT_SETTINGS);
});

test('panel renderers do not create feedback, award research or mutate saved records', () => {
  const state = fresh(3);
  initialLaunchRelease(state);
  state.posts = [{ t: 'Ready for launch', s: 1 }];
  for (const tab of ['media', 'reviews', 'history']) {
    state.ui.socialTab = tab;
    const before = structuredClone(state);
    assert.ok(socialScreen().length > 100);
    assert.deepEqual(state, before, 'Social ' + tab + ' is read-only');
  }
  const before = structuredClone(state);
  assert.match(researchScreen(), /40 RP/);
  settingsScreen();
  assert.deepEqual(state, before);
});

test('social feed safely displays both raw and already escaped player names', () => {
  const state = fresh(3);
  state.ui.socialTab = 'media';
  state.posts = [
    { t: '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Hero&quot; &#39;name&#39;', s: 1 },
    { t: '<script>alert(1)</script>', sys: 1 },
    { t: '&amp;lt;still text&amp;gt;', s: -1 }
  ];
  const html = socialScreen();
  assert.doesNotMatch(html, /<img|<script/);
  assert.doesNotMatch(html, /&lt;img src=x onerror=alert\(1\)&gt;|&quot;Hero&quot;|still text/);
  assert.match(html, /Showing 0 of the 30 most recent posts/);
});

test('reviews calculate ratings from saved feedback and escape all display fields', () => {
  const state = fresh(3);
  state.g.n = '<img src=x>';
  state.g.logo = '<svg onload=alert(1)>';
  state.g.genre = '<script>genre</script>';
  state.ui.socialTab = 'reviews';
  state.reviews = [
    { author: '<img author>', rating: 4, text: '<b>Review</b>', version: '<b>1.0.0</b>', week: 2 },
    { author: 'second', rating: 2, text: 'Needs work', version: '1.0.0', week: 1 }
  ];
  const before = structuredClone(state);
  const html = socialScreen();
  assert.match(html, /review-rating">3\.0</);
  assert.match(html, /2 saved reviews/);
  assert.match(html, /&lt;b&gt;Review&lt;\/b&gt;/);
  assert.match(html, /Version &lt;b&gt;1\.0\.0&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<img|<svg|<script/);
  assert.deepEqual(state, before);
});

test('App Store version history uses saved release names and notes after roster changes', () => {
  const state = fresh(3);
  state.ui.socialTab = 'reviews';
  state.items = [];
  state.releases = [{ id: 1, key: 'roster:7', version: '1.1.0', type: 'character', name: '<img old hero>',
    notes: ['<script>Original release notes</script>'], week: 4, researchPoints: 12, satisfaction: 80, players: 3000 }];
  const before = structuredClone(state);
  const html = socialScreen();
  assert.match(html, /Version 1\.1\.0/);
  assert.match(html, /&lt;img old hero&gt;/);
  assert.match(html, /&lt;script&gt;Original release notes&lt;\/script&gt;/);
  assert.match(html, /\+12 RP/);
  assert.doesNotMatch(html, /<img|<script/);
  assert.deepEqual(state, before);
});

test('Save now downloads the validated snapshot once, automatic saves never download',async t=>{
  const {stored}=surfaces(t);
  const state=fresh();
  state.ui={tab:'settings'};
  const downloads=[];
  document.body={appendChild(){}};
  document.createElement=tag=>{
    assert.equal(tag,'a');
    return {click(){downloads.push({name:this.download,blob:fetch(this.href).then(res=>res.blob())});},remove(){}};
  };
  assert.equal(manualSave({}),true);
  const snapshot=stored.get('gachaTycoon080');
  assert.equal(save(),true);
  assert.equal(downloads.length,1);
  assert.match(downloads[0].name,/^gacha-tycoon-.*\.txt$/);
  const blob=await downloads[0].blob;
  assert.match(blob.type,/text\/plain/);
  assert.equal(await blob.text(),snapshot);
  assert.equal(JSON.parse(snapshot).cash,state.cash);
  assert.doesNotMatch(settingsScreen(),/<textarea|Export backup|Backup text/);
});

test('an invalid import preserves the current game, running speed and timer', async t => {
  const { fields, writes } = surfaces(t);
  const state = fresh(1), before = structuredClone(state);
  const timer = setInterval(() => {}, 60000);
  timer.unref();
  runtime.timer = timer;
  runtime.speed = 2;
  const invalid = '{"cash":100,"invalid":true}';
  assert.equal(await importSave(new File([invalid],'invalid.txt')), false);
  assert.equal(runtime.S, state);
  assert.equal(state.cash, before.cash);
  assert.deepEqual(state.jobs, before.jobs);
  assert.equal(runtime.speed, 2);
  assert.equal(runtime.timer, timer);
  assert.equal(timer._destroyed, false);
  assert.match(fields.get('#settings-status').textContent, /not a compatible game save/);
  assert.equal(writes.length, 0);
});

test('a validated import pauses, restores preferences and saves even with autosave disabled', async t => {
  const { fields, writes } = surfaces(t);
  const previous = fresh();
  const imported = structuredClone(previous);
  imported.cash = 123456;
  imported.settings = { autoSave: false, pauseOnHidden: false, reducedMotion: true };
  imported.ui = { tab: 'social', socialTab: 'history' };
  const text = JSON.stringify(imported);
  runtime.speed = 3;
  assert.equal(await importSave(new File([text],'test.TXT')), true);
  assert.notEqual(runtime.S, previous);
  assert.equal(runtime.S.cash, 123456);
  assert.equal(runtime.speed, 0);
  assert.equal(runtime.tab, 'settings');
  assert.equal(runtime.S.ui.tab, 'settings');
  assert.deepEqual(runtime.S.settings, {...DEFAULT_SETTINGS,...imported.settings});
  assert.equal(JSON.parse(writes.at(-1).value).cash, 123456);
});

test('manual save bypasses disabled autosave and preference changes apply reduced motion', t => {
  const { writes, attributes } = surfaces(t);
  const state = fresh();
  state.ui.tab = 'settings';
  state.settings = { ...DEFAULT_SETTINGS, autoSave: false };
  save();
  assert.equal(writes.length, 0);
  assert.equal(manualSave(), true);
  assert.equal(writes.length, 1);
  assert.equal(changeSetting('reducedMotion', true), true);
  assert.equal(state.settings.reducedMotion, true);
  assert.equal(attributes.get('data-reduced-motion'), 'true');
  const before = structuredClone(state.settings);
  assert.equal(changeSetting('autoSave', 'false'), false);
  assert.equal(changeSetting('__proto__', false), false);
  assert.deepEqual(state.settings, before);
});

test('reset requires confirmation, clears game history and research, and keeps preferences', t => {
  const { fields, writes } = surfaces(t);
  const state = fresh(3);
  initialLaunchRelease(state);
  state.settings = { autoSave: false, pauseOnHidden: false, reducedMotion: true };
  state.items = [{ id: 1, n: 'Planned hero' }];
  state.research.unlocked.events = true;
  const before = structuredClone(state);
  confirmResetGame();
  assert.match(fields.get('#md').innerHTML, /release history/);
  assert.deepEqual(state, before);
  mc(0);
  assert.equal(runtime.S, state);
  assert.deepEqual(runtime.S, before);
  runtime.speed = 2;
  confirmResetGame();
  mc(1);
  assert.notEqual(runtime.S, state);
  assert.equal(runtime.S.g, null);
  assert.deepEqual(runtime.S.items, []);
  assert.deepEqual(runtime.S.releases, []);
  assert.deepEqual(runtime.S.reviews, []);
  assert.equal(runtime.S.research.points, 0);
  assert.deepEqual(runtime.S.research.unlocked, {});
  assert.deepEqual(runtime.S.settings, {...DEFAULT_SETTINGS,...before.settings});
  assert.equal(runtime.speed, 0);
  assert.equal(runtime.tab, 'dev');
  assert.equal(runtime.S.ui.devTab, 'overview');
  assert.equal(JSON.parse(writes.at(-1).value).g, null);
});

test('Training gates prelaunch research and reports purchases and insufficient points', t => {
  const { fields } = surfaces(t);
  // A laboratory requires a created game; phase 2 exercises its prelaunch gate.
  const state = fresh(2);
  state.ui.tab = 'research';
  state.research = { points: 40, earned: 40, unlocked: {} };
  selectTab('research');
  assert.match(researchScreen(), /Available after launch/);
  assert.equal(researchTopic('events'), false);
  assert.equal(state.research.points, 40);
  assert.match(state.ui.researchError, /after the game goes live/);
  assert.equal(state.ui.departmentTab, 'metrics');
  state.ph = 3;
  state.ui.researchFocus='studio';
  selectTab('research');
  assert.equal(state.ui.departmentTab, 'research');
  assert.equal(researchTopic('events'), true);
  mc(0);
  assert.equal(state.research.points, 35);
  assert.equal(state.research.earned, 40);
  assert.equal(state.research.unlocked.events, true);
  assert.match(fields.get('#main').innerHTML, /Live event development unlocked/);
  assert.match(fields.get('#main').innerHTML, /research-done" data-research-topic="events"/);
  assert.equal(researchTopic('feature-lab'), false);
  assert.equal(state.research.points, 35);
  assert.match(state.ui.researchError, /More research points/);
  state.ui.researchError = '<img src=x onerror=alert(1)>';
  assert.doesNotMatch(researchScreen(), /<img/);
});

test('partial saves and malformed pipelines cannot replace the game or change its running navigation', async t => {
  const { fields, writes } = surfaces(t);
  const state = fresh(3);
  state.ui = { tab: 'social', socialTab: 'reviews' };
  runtime.tab = 'social';
  runtime.speed = 2;
  const timer = setInterval(() => {}, 60000);
  timer.unref();
  runtime.timer = timer;
  const cases = [
    ['partial core', () => ({ ph: 0, st: {}, jobs: {}, items: [] })],
    ['nonfinite cash', draft => { draft.cash = null; return draft; }],
    ['negative date', draft => { draft.d = -1; return draft; }],
    ['staff array', draft => { draft.st = []; return draft; }],
    ['missing posts', draft => { delete draft.posts; return draft; }],
    ['invalid stages', draft => { draft.jobs['a:story'] = { need: 20, prog: 0, roles: ['des'], stages: 'invalid' }; return draft; }],
    ['zero workload outside legacy roster', draft => { draft.jobs['a:story'] = { need: 0, prog: 0, roles: ['des'] }; return draft; }],
    ['null stage', draft => { draft.jobs['a:story'] = { need: 20, prog: 0, roles: ['des'], stages: [null] }; return draft; }],
    ['null roster entry', draft => { draft.items = [null]; return draft; }],
    ['updates object', draft => { draft.updates = {}; return draft; }],
    ['invalid update entry', draft => { draft.updates = [null]; return draft; }]
  ];
  const cash = state.cash;
  for (const [label, mutate] of cases) {
    const draft = mutate(structuredClone(state));
    draft.ui = { tab: 'training' };
    const text = JSON.stringify(draft);
    assert.equal(await importSave(new File([text],'candidate.txt')), false, label);
    assert.equal(runtime.S, state, label);
    assert.equal(runtime.S.cash, cash, label);
    assert.equal(runtime.tab, 'social', label);
    assert.equal(runtime.S.ui.tab, 'social', label);
    assert.equal(runtime.S.ui.socialTab, 'reviews', label);
    assert.equal(runtime.speed, 2, label);
    assert.equal(runtime.timer, timer, label);
    assert.equal(timer._destroyed, false, label);
  }
  assert.equal(writes.length, 0);
});

test('core validation preserves older unstaged jobs and optional workspace migrations', t => {
  surfaces(t);
  for (const roles of [[], ['des', 'art']]) {
    const empty = fresh(1);
    empty.jobs.roster = { need: 0, prog: 0, roles };
    assert.equal(load(JSON.stringify(empty)), true);
    assert.equal(runtime.S.jobs.roster, undefined, 'the empty legacy shared queue is safely removed');
  }
  const legacy = fresh(3);
  legacy.jobs['a:story'] = { need: 20, prog: 1, lb: 'Story', roles: ['des'] };
  legacy.items = [{ id: 1, t: '4c', r: 4, n: 'Legacy hero', done: 0, pw: 0, need: 8 }];
  legacy.jobs.roster = { need: 8, prog: 2, roles: ['des', 'art'] };
  for (const key of ['settings', 'research', 'releases', 'reviews', 'releaseVersion', 'releaseId', 'reviewId',
    'reviewKeys', 'designVersion', 'designDelivered', 'designChoices', 'rosterVersion', 'ui', 'updates']) delete legacy[key];
  assert.equal(load(JSON.stringify(legacy)), true);
  assert.equal(runtime.S.jobs['a:story'].prog, 1);
  assert.ok(runtime.S.jobs['a:story'].stages.length > 0);
  assert.equal(runtime.S.jobs['r:1'].prog, 2);
  assert.ok(runtime.S.jobs['r:1'].stages.length > 0);
  assert.deepEqual(runtime.S.settings, DEFAULT_SETTINGS);
  assert.equal(runtime.S.research.points, 40);
  assert.equal(load(JSON.stringify(runtime.S)), true);
  assert.equal(runtime.S.research.points, 40);
});

test('failed browser writes report failure and keep the latest memory backup ahead of stale storage', t => {
  const { fields, stored } = surfaces(t);
  const state = fresh();
  assert.equal(manualSave(), true);
  const originalWrite = localStorage.setItem;
  state.cash = 420000;
  localStorage.setItem = () => { throw new Error('Storage quota reached'); };
  assert.equal(manualSave(), false);
  assert.match(fields.get('#settings-status').textContent, /Browser storage is unavailable/);
  assert.equal(JSON.parse(runtime.mem).cash, 420000);
  assert.equal(JSON.parse(stored.get('gachaTycoon080')).cash, C.cash);
  assert.equal(load(), true);
  assert.equal(runtime.S.cash, 420000);
  localStorage.setItem = originalWrite;
  assert.equal(manualSave(), true);
  assert.equal(runtime.mem, null);
  assert.equal(JSON.parse(stored.get('gachaTycoon080')).cash, 420000);
});

test('pause when hidden controls real day advancement while open dialogs still block simulation', t => {
  surfaces(t);
  const state = fresh(1);
  document.hidden = true;
  tick();
  assert.equal(state.d, 0);
  assert.equal(changeSetting('pauseOnHidden', false), true);
  tick();
  assert.equal(state.d, 1);
  runtime.modalOpen = true;
  tick();
  assert.equal(state.d, 1);
  runtime.modalOpen = false;
  assert.equal(changeSetting('pauseOnHidden', true), true);
  document.hidden = false;
  tick();
  assert.equal(state.d, 2);
});
