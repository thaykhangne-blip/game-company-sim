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

test('same-view actions preserve main and nested scroll positions after DOM replacement', t => {
  const view=workspace(t);
  const main=view.elements.get('#main');
  let html=main.innerHTML;
  const first={id:'test-scroll-panel',scrollTop:145,scrollLeft:25};
  let child=first;
  main.scrollLeft=0;
  main.querySelectorAll=()=>[child];
  main.querySelector=selector=>selector==='[id="test-scroll-panel"]'?child:null;
  Object.defineProperty(main,'innerHTML',{configurable:true,get(){return html},set(value){
    html=value;
    this.scrollTop=0;
    this.scrollLeft=0;
    child={id:'test-scroll-panel',scrollTop:0,scrollLeft:0};
  }});
  selectTab('dev');
  main.scrollTop=320;
  main.scrollLeft=12;
  child.scrollTop=145;
  child.scrollLeft=25;
  R();
  assert.equal(main.scrollTop,320,'a same-tab button rerender preserves the main scroll');
  assert.equal(main.scrollLeft,12,'horizontal workspace scroll also survives');
  assert.equal(child.scrollTop,145,'nested scrollable content preserves its offset');
  assert.equal(child.scrollLeft,25);
  selectTab('finance');
  assert.equal(main.scrollTop,0,'intentional tab navigation starts at the top');
});

test('Home is retired from navigation and legacy links open the active gameplay tab', t => {
  const view = workspace(t);
  selectTab('dev');
  assert.deepEqual(Object.keys(TABS), ['rnd','finance','market','social','training','settings']);
  assert.doesNotMatch(view.elements.get('#nav').innerHTML, /🏠 Home/);
  selectTab('home');
  assert.equal(runtime.tab, 'dev');
  assert.equal(runtime.S.ui.tab, 'dev');
  assert.match(view.main(), /Launch-a-Game/);
  runtime.S.ph = 3;
  selectTab('home');
  assert.equal(runtime.tab, 'live');
  assert.equal(runtime.S.ui.tab, 'live');
  assert.match(view.main(), /CEO Brief|Update/);
});

test('old saves opening Home migrate to the correct phase without losing tab settings', () => {
  const pre = { ph:1, ui:{tab:'home',devTab:'story'} };
  const preRuntime = { tab:'home' };
  const preUI = normalizeNavigation(pre, preRuntime);
  assert.equal(preUI.tab, 'dev');
  assert.equal(preRuntime.tab, 'dev');
  assert.equal(preUI.devTab, 'story');
  const live = { ph:3, ui:{tab:'home',liveTab:'roster',devTab:'gameplay'} };
  const liveRuntime = { tab:'home' };
  const liveUI = normalizeNavigation(live, liveRuntime);
  assert.equal(liveUI.tab, 'live');
  assert.equal(liveRuntime.tab, 'live');
  assert.equal(liveUI.liveTab, 'roster');
  assert.equal(liveUI.devTab, 'gameplay');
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
  assert.ok(liveMenus.length >= 2, 'Live Operations multi-item menus share the same exclusive group');
  const markup=view.main();
  const overview=markup.indexOf('onclick="selectLiveTab(\'brief\')"');
  const planner=markup.indexOf('onclick="selectLiveTab(\'releases\')"');
  const production=markup.indexOf('Production</summary>');
  assert.ok(overview >= 0 && planner > overview,'Release Planner follows CEO Brief directly');
  assert.ok(production < 0 || planner < production,'Release Planner precedes grouped Production tabs');
  assert.doesNotMatch(markup, /aria-label="Release sections"/,
    'a single Release Planner destination must not render as a dropdown');
});

test('old saved navigation destinations migrate into the new workspace', () => {
  for (const [old, tab, subtab] of [['ros', 'dev', 'roster'], ['data', 'settings', 'overview'], ['feed', 'department', 'overview']]) {
    const state = { ui: { tab: old } }, target = { tab: 'dev' };
    const ui = normalizeNavigation(state, target);
    assert.equal(ui.tab, tab);
    assert.equal(target.tab, tab);
    assert.equal(ui.devTab, subtab);
    assert.equal(ui.socialTab, 'media');
    if (old==='feed') {
      assert.equal(ui.departmentId,'social-community');
      assert.equal(ui.departmentTab,'media');
    }
  }
  assert.deepEqual(normalizeNavigation({ ui: { tab: 'unknown', devTab: 'unknown', socialTab: 'unknown' } }, { tab: 'dev' }),
    { tab: 'dev', departmentId: 'development', devTab: 'overview', socialTab: 'media', ceoTab:'overview', trainingTab: 'recruitment',
      liveTab: 'brief', financeTab: 'overview', marketTab: 'ranking',
      marketView: 'month', marketRankingYear: 1 });
});

test('loading another save restores its destination and direct old routes still work', () => {
  const target = { tab: 'dev' }, state = { ui: { tab: 'social', devTab: 'story', socialTab: 'history' } };
  normalizeNavigation(state, target);
  assert.equal(target.tab, 'department');
  assert.equal(state.ui.departmentId,'social-community');
  assert.equal(state.ui.departmentTab,'reviews');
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

test('Gacha & shop includes pull rates and preserves saved Gacha destinations', t => {
  const view = workspace(t);
  const tabs = DEVELOPMENT_TABS.map(([id]) => id);
  assert.ok(tabs.includes('economy'));
  assert.ok(!tabs.includes('gacha'));
  assert.ok(tabs.includes('qa'), 'Release QA retains the QA route');
  runtime.S.ph = 1;
  selectDevelopmentTab('economy');
  assert.match(view.main(), />Gacha &amp; shop</);
  assert.match(view.main(), /Gacha pull cost and rates/);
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

test('legacy pre-production links open CEO Brief with a link to the feature catalog', t => {
  const view = workspace(t);
  selectDevelopmentTab('gameplay');
  assert.equal(runtime.S.ui.devTab,'brief');
  assert.match(view.main(), /launch-brief-features/);
  assert.doesNotMatch(view.main(),/Investment plans|data-investment/);
  assert.match(view.main(), /Core RPG mechanics/);
  assert.match(view.main(), /World theme/);
  selectDevelopmentTab('overview');
  assert.match(view.main(), /Production readiness/);
  assert.match(view.main(), /readiness-circle-grid/);
  assert.match(view.main(), /Before production/);
  assert.doesNotMatch(view.main(), /Aspect summary|Pre-production checklist/);
  assert.doesNotMatch(view.main(), /data-investment=|setLaunchInvestment/);
  assert.doesNotMatch(view.main(), /Core mechanics/);
});

test('each feature detail contains only its own active development stages', t => {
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
  assert.deepEqual(Object.keys(TABS), ['rnd', 'finance', 'market', 'social', 'training', 'settings']);
   assert.equal(TABS.training, '👥 HR');
  assert.match(view.elements.get('#nav').innerHTML, /department-nav-list/);
  assert.match(view.elements.get('#nav').innerHTML, /data-project-tab="launch"/);
  assert.match(view.main(), /selectDevelopmentTab\('roster'\)/,
    'the project subtab retains roster actions; department menu is metrics-only');
  assert.doesNotMatch(view.elements.get('#nav').innerHTML, /class="bt [^"]*"[^>]*>Roster<\/button>/,
    'Roster belongs inside its department, not as a separate top-level tab');
  assert.equal(view.elements.get('#side').hidden, true);
  assert.equal(view.elements.get('#feed').innerHTML, '');
  assert.equal(view.elements.get('#wrap').style.gridTemplateColumns, 'minmax(0,1fr)');
});

test('Settings remains available before a game is created', t => {
  const view = workspace(t, { game: false });
  selectTab('settings');
  assert.match(view.main(), /Preferences/);
  assert.match(view.main(), /Save now/);
  assert.match(view.main(), />Import<\/button>/);
  assert.doesNotMatch(view.main(), /MAKE A GAME/);
  assert.equal(runtime.S.ui.tab, 'settings');
});

test('Settings keeps a .txt file picker and no inline backup editor across renders', t => {
  const view = workspace(t);
  selectTab('settings');
  for(let i=0;i<2;i++) {
    assert.match(view.main(),/type="file" accept="\.txt" hidden/);
    assert.doesNotMatch(view.main(),/Backup text|Export backup|<textarea/i);
    R();
  }
});

test('Development and Social remember separate sub-tabs while moving between top tabs', t => {
  const view = workspace(t);
  runtime.S.ph = 1;
  runtime.S.jobs['a:audio'] = stagedJob('audio',40,'Audio');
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
  assert.match(view.main(), /onclick="openNewLiveUpdate\(\)">Create new update/);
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


