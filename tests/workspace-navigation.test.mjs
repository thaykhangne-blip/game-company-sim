import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { stagedJob } from '../src/development.js';
import { R, TABS } from '../src/ui.js';
import { DEVELOPMENT_TABS, normalizeNavigation, selectTab, selectDevelopmentTab, selectSocialTab } from '../src/navigation.js';

function workspace(t, { game = true, reducedMotion = false } = {}) {
  const originalRuntime = { ...runtime };
  const originals = new Map(['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const elements = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {}, scrollTop: 0 }]));
  const attributes = {};
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector: selector => elements.get(selector) ?? null,
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute(key, value) { attributes[key] = value; } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: reducedMotion }) });
  init();
  runtime.tab = 'dev';
  runtime.speed = 0;
  if (game) runtime.S.g = { n: 'Navigation test', genre: 'RPG', logo: '⭐', col: '#7c5cff', mon: 1 };
  t.after(() => {
    Object.assign(runtime, originalRuntime);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { elements, attributes, main: () => elements.get('#main').innerHTML };
}

test('Home studio hub displays real data and routes to the correct workspace', t => {
  const view = workspace(t);
  runtime.S.cash = 912345;
  runtime.S.studio = {name:'Orbit Workshop',ceo:'Morgan'};
  selectTab('home');
  assert.equal(runtime.S.ui.tab,'home');
  assert.match(view.main(),/data-studio-home="true"/);
  assert.match(view.main(),/Orbit Workshop/);
  assert.match(view.main(),/912\.3K|912,345|\$912/);
  assert.match(view.main(),/Continue development/);
  assert.match(view.main(),/Needs your attention/);
  assert.match(view.main(),/selectDevelopmentTab\('overview'\)/);
  assert.match(view.main(),/selectTab\('finance'\)/);
  assert.match(view.elements.get('#nav').innerHTML,/🏠 Home/);

  runtime.S.ph = 3;
  runtime.S.mau = 12345;
  runtime.S.sat = 81;
  selectTab('home');
  assert.match(view.main(),/Live Operations/);
  assert.match(view.main(),/12\.3K|12,345/);
  assert.match(view.main(),/81%/);
  assert.match(view.main(),/Plan your next update/);
  assert.match(view.main(),/openNewLiveUpdate\(\)/);
  assert.match(view.main(),/data-home-department="live"/);
  selectTab('finance');
  selectTab('home');
  assert.equal(runtime.S.ui.tab,'home');
});

test('visual Home uses actual readiness and never fabricates weekly history', t => {
  const view = workspace(t);
  runtime.S.ph = 1;
  selectTab('home');
  assert.match(view.main(),/Mission control/);
  assert.match(view.main(),/home-v2-stats/);
  assert.match(view.main(),/home-v2-milestones/);
  assert.match(view.main(),/home-v2-meter-ring/);
  assert.match(view.main(),/Studio departments/);
  assert.doesNotMatch(view.main(),/home-trend-fill/,
    'prelaunch KPIs should not invent revenue history');
  runtime.S.ph = 3;
  runtime.S.hist = [{mau:100,rev:200,sat:50},{mau:140,rev:260,sat:55}];
  selectTab('home');
  assert.match(view.main(),/home-v2-chart/);
  assert.match(view.main(),/home-trend-fill/,
    'live history creates real sparklines');
  assert.match(view.main(),/Last 2 recorded weeks/);
  assert.match(view.main(),/Live version/);
});

test('grouped Development and Live navigation menus are mutually exclusive', t => {
  const view = workspace(t);
  runtime.S.ph = 1;
  selectTab('dev');
  const developmentMenus = view.main().match(/<details class="subnav-dropdown" name="workspace-nav-menu">/g) || [];
  assert.ok(developmentMenus.length >= 2, 'Development dropdowns share one native accordion name');
  runtime.S.ph = 3;
  selectTab('live');
  const liveMenus = view.main().match(/<details class="subnav-dropdown" name="workspace-nav-menu">/g) || [];
  assert.ok(liveMenus.length >= 2, 'Live Operations dropdowns share the same exclusive group');
});

test('old saved navigation destinations migrate into the new workspace', () => {
  for (const [old, tab, subtab] of [['ros', 'dev', 'roster'], ['data', 'settings', 'overview'], ['feed', 'social', 'overview']]) {
    const state = { ui: { tab: old } }, target = { tab: 'dev' };
    const ui = normalizeNavigation(state, target);
    assert.equal(ui.tab, tab);
    assert.equal(target.tab, tab);
    assert.equal(ui.devTab, subtab);
    assert.equal(ui.socialTab, 'media');
  }
  assert.deepEqual(normalizeNavigation({ ui: { tab: 'unknown', devTab: 'unknown', socialTab: 'unknown' } }, { tab: 'dev' }),
    { tab: 'dev', devTab: 'overview', socialTab: 'media', trainingTab: 'research',
      liveTab: 'overview', financeTab: 'overview', marketTab: 'ranking',
      marketView: 'month', marketRankingYear: 1 });
});

test('loading another save restores its destination and direct old routes still work', () => {
  const target = { tab: 'dev' }, state = { ui: { tab: 'social', devTab: 'story', socialTab: 'history' } };
  normalizeNavigation(state, target);
  assert.equal(target.tab, 'social');
  target.tab = 'ros';
  normalizeNavigation(state, target);
  assert.equal(target.tab, 'dev');
  assert.equal(state.ui.devTab, 'roster');
  const loaded = { ui: { tab: 'settings', devTab: 'audio', socialTab: 'reviews' } };
  normalizeNavigation(loaded, target);
  assert.equal(target.tab, 'settings');
  assert.equal(loaded.ui.devTab, 'audio');
  assert.equal(loaded.ui.socialTab, 'reviews');
});

test('Gacha is merged into Economy, and saved Gacha destinations migrate without losing progress', t => {
  const view = workspace(t);
  const tabs = DEVELOPMENT_TABS.map(([id]) => id);
  assert.ok(tabs.includes('economy'));
  assert.ok(!tabs.includes('gacha'));
  assert.ok(tabs.includes('qa'), 'QA & Polish is its own Development subtab');
  runtime.S.ph = 1;
  selectDevelopmentTab('economy');
  assert.match(view.main(), /Gacha pull cost, rates and development/);
  assert.match(view.main(), /Configure Gacha pull cost and rates/);
  assert.doesNotMatch(view.main(), /subnav-button [^>]*>Gacha</);
  selectDevelopmentTab('gacha');
  assert.equal(runtime.S.ui.devTab, 'economy');
  assert.match(view.main(), /Microtransaction packs/);
  const migrated = { ui: { tab: 'dev', devTab: 'gacha' } };
  normalizeNavigation(migrated, { tab: 'dev' });
  assert.equal(migrated.ui.devTab, 'economy');
  const oldRoute = { ui: { tab: 'gacha' } }, target = { tab: 'dev' };
  normalizeNavigation(oldRoute, target);
  assert.equal(target.tab, 'dev');
  assert.equal(oldRoute.ui.devTab, 'economy');
});

test('Development shows the selected aspect and a circular readiness overview', t => {
  const view = workspace(t);
  selectDevelopmentTab('gameplay');
  assert.match(view.main(), /runtime\.S\.inv\['gameplay'\]/);
  assert.doesNotMatch(view.main(), /runtime\.S\.inv\['story'\]/);
  assert.match(view.main(), /Core mechanics/);
  assert.doesNotMatch(view.main(), /World and lore/);
  selectDevelopmentTab('overview');
  assert.match(view.main(), /Production readiness/);
  assert.match(view.main(), /readiness-circle-grid/);
  assert.match(view.main(), /Before production/);
  assert.doesNotMatch(view.main(), /Aspect summary|Pre-production checklist/);
  assert.doesNotMatch(view.main(), /runtime\.S\.inv\[/);
  assert.doesNotMatch(view.main(), /Core mechanics/);
});

test('each aspect sub-tab contains only its own active development stages', t => {
  const view = workspace(t);
  runtime.S.ph = 1;
  runtime.S.jobs['a:gameplay'] = stagedJob('gameplay', 40, 'Gameplay');
  runtime.S.jobs['a:story'] = stagedJob('story', 40, 'Story');
  selectDevelopmentTab('story');
  assert.match(view.main(), /World and lore/);
  assert.doesNotMatch(view.main(), /Core mechanics/);
  assert.match(view.main(), /configureStage\('a:story',0\)/);
  selectDevelopmentTab('gameplay');
  assert.match(view.main(), /Core mechanics/);
  assert.doesNotMatch(view.main(), /World and lore/);
});

test('Roster moves into Development, old shortcuts work and the workspace has no sidebar', t => {
  const view = workspace(t);
  runtime.S.ph = 1;
  R();
  runtime.tab = 'ros';
  R();
  assert.equal(runtime.tab, 'dev');
  assert.equal(runtime.S.ui.devTab, 'roster');
  assert.match(view.main(), /Combat framework/);
  assert.match(view.main(), /Create roster/);
  assert.match(view.main(), /development-roster-columns/);
  assert.deepEqual(Object.keys(TABS), ['home', 'dev', 'live', 'finance', 'market', 'social', 'training', 'settings']);
   assert.equal(TABS.training, '👥 HR');
  assert.doesNotMatch(view.elements.get('#nav').innerHTML, /Roster|Data/);
  assert.equal(view.elements.get('#side').hidden, true);
  assert.equal(view.elements.get('#feed').innerHTML, '');
  assert.equal(view.elements.get('#wrap').style.gridTemplateColumns, 'minmax(0,1fr)');
});

test('Settings remains available before a game is created', t => {
  const view = workspace(t, { game: false });
  selectTab('settings');
  assert.match(view.main(), /Preferences/);
  assert.match(view.main(), /Save now/);
  assert.match(view.main(), /Import backup/);
  assert.doesNotMatch(view.main(), /MAKE A GAME/);
  assert.equal(runtime.S.ui.tab, 'settings');
});

test('refreshing a running game preserves backup editor focus and selection', t => {
  const view = workspace(t);
  selectTab('settings');
  const oldEditor = { id: 'settings-save', selectionStart: 4, selectionEnd: 17,
    selectionDirection: 'backward', scrollTop: 80, scrollLeft: 12 };
  document.activeElement = oldEditor;
  let restoredSelection;
  const replacement = { id: 'settings-save', scrollTop: 0, scrollLeft: 0,
    focus() { document.activeElement = this; },
    setSelectionRange(...range) { restoredSelection = range; }
  };
  const main = view.elements.get('#main');
  let html = main.innerHTML;
  Object.defineProperty(main, 'innerHTML', { configurable: true,
    get: () => html,
    set(value) { html = value; view.elements.set('#settings-save', replacement); }
  });
  R();
  assert.equal(document.activeElement, replacement);
  assert.deepEqual(restoredSelection, [4, 17, 'backward']);
  assert.equal(replacement.scrollTop, 80);
  assert.equal(replacement.scrollLeft, 12);
});

test('Development and Social remember separate sub-tabs while moving between top tabs', t => {
  const view = workspace(t);
  selectDevelopmentTab('audio');
  selectSocialTab('history');
  assert.match(view.main(), /Version History/);
  assert.match(view.main(), /Your first launch and all later updates/);
  assert.equal(runtime.S.ui.socialTab, 'reviews');
  selectTab('dev');
  assert.equal(runtime.S.ui.devTab, 'audio');
  assert.match(view.main(), /Sound direction/);
  selectTab('social');
  assert.equal(runtime.S.ui.socialTab, 'reviews');
  assert.match(view.main(), /Your first launch and all later updates/);
  selectTab('not-a-real-tab');
  assert.equal(runtime.tab, 'dev');
});

test('live roster commissioning explains and respects the research unlock', t => {
  const view = workspace(t);
  runtime.S.ph = 3;
  runtime.S.research = { points: 40, earned: 40, unlocked: {} };
  selectDevelopmentTab('roster');
  assert.equal(runtime.S.ui.tab, 'live');
  assert.equal(runtime.S.ui.liveTab, 'roster');
  assert.match(view.main(), /Plan an update first/);
  assert.match(view.main(), /Open Overview/);
  assert.match(view.main(), /onclick="addItem\('5c'\)" disabled/);
  runtime.S.research.unlocked['roster-expansion'] = true;
  R();
  assert.match(view.main(), /Plan an update first/);
  assert.match(view.main(), /onclick="addItem\('5c'\)" disabled/);
});

test('the workspace honors both the game and device reduced motion settings', t => {
  const view = workspace(t);
  runtime.S.settings = { reducedMotion: true };
  R();
  assert.equal(view.attributes['data-reduced-motion'], 'true');
  runtime.S.settings.reducedMotion = false;
  R();
  assert.equal(view.attributes['data-reduced-motion'], 'false');
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  R();
  assert.equal(view.attributes['data-reduced-motion'], 'true');
});
