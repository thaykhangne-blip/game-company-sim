import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { stagedJob } from '../src/development.js';
import { R, TABS } from '../src/ui.js';
import { homeScreen } from '../src/home-ui.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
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

test('Home is a spatial studio hub with working department links and real statistics', t => {
  const view=workspace(t);
  runtime.S.cash=912345;
  runtime.S.studio={name:'Orbit Workshop',ceo:'Morgan'};
  selectTab('home');
  const pre=view.main();
  assert.equal(runtime.S.ui.tab,'home');
  assert.match(pre,/data-studio-home="true"/);
  assert.match(pre,/data-home-layout="spatial"/);
  assert.match(pre,/studio-hub-stage/);
  const stageStart=pre.indexOf('<section class="studio-hub-stage"');
  const statsStart=pre.indexOf('<section class="studio-hub-overview"');
  const departmentStart=pre.indexOf('data-home-department="development"');
  const insightStart=pre.indexOf('<section class="studio-hub-insight-grid"');
  assert.ok(stageStart>=0 && statsStart>stageStart && departmentStart>statsStart &&
    insightStart>departmentStart,'KPIs, compact navigation and insights share one hub surface');
  assert.match(pre,/aria-label="Studio statistics at a glance"/);
  for(const metric of ['cash','staff','jobs','hype','readiness','roster'])
    assert.match(pre,new RegExp('data-home-stat="'+metric+'"'));
  assert.match(pre,/data-home-insight="milestones"/);
  assert.match(pre,/data-home-insight="next-step"/);
  assert.doesNotMatch(pre,/data-home-stat="players"/,'players are unavailable before launch');
  assert.match(pre,/studio-hub-core/);
  assert.match(pre,/Orbit Workshop/);
  assert.match(pre,/912\.3K|912,345|\$912/);
  assert.match(pre,/Continue development/);
  assert.match(pre,/selectDevelopmentTab\('overview'\)/);
  assert.match(pre,/data-home-department="development"/);
  assert.match(pre,/data-home-department="finance"/);
  assert.match(pre,/data-home-department="hr"/);
  assert.match(pre,/data-home-department="settings"/);
  assert.match(pre,/data-home-department="live"[^>]+disabled aria-disabled="true"/);
  assert.match(view.elements.get('#nav').innerHTML,/🏠 Home/);
  assert.doesNotMatch(pre,/home-v2-chart|home-v2-stats/,
    'central hub must replace the stacked dashboard layout');

  runtime.S.ph=3;
  runtime.S.mau=12345;
  runtime.S.sat=81;
  selectTab('home');
  const live=view.main();
  assert.match(live,/Live Operations/);
  assert.match(live,/12\.3K|12,345/);
  assert.match(live,/81%/);
  for(const metric of ['cash','staff','jobs','hype','players','satisfaction'])
    assert.match(live,new RegExp('data-home-stat="'+metric+'"'));
  assert.match(live,/data-home-insight="revenue"/);
  assert.doesNotMatch(live,/data-home-stat="readiness"/);
  assert.match(live,/Plan your next update/);
  assert.match(live,/openNewLiveUpdate\(\)/);
  assert.match(live,/data-home-department="live" onclick="selectTab\('live'\)"/);
  assert.doesNotMatch(live,/studio-hub-mini-stats|studio-hub-bottom/,
    'no duplicate statistics strip underneath the spatial hub');
  assert.doesNotMatch(live,/studio-hub-action-strip|studio-hub-utility/,
    'Home has no action or utility footer below the hub');
  selectTab('finance');
  selectTab('home');
  assert.equal(runtime.S.ui.tab,'home');
});

test('Home viewport layout uses compact overlay controls instead of stacked full-size cards',async()=>{
  const fs=await import('node:fs');
  const css=fs.readFileSync(new URL('../src/workspace.css',import.meta.url),'utf8');
  assert.match(css,/\.studio-hub-stage\{height:clamp\(/);
  assert.match(css,/\.studio-hub-stage \.studio-hub-overview\{position:absolute/);
  assert.match(css,/\.studio-hub-stage \.studio-hub-insight-grid\{position:absolute/);
  assert.match(css,/\.studio-hub-kpi\{min-height:0;height:62px/);
  assert.match(css,/\.studio-hub-node\{min-height:0;height:50px/);
  assert.match(css,/@media\(max-width:720px\)[^{]*\{[\s\S]*?\.studio-hub-stage \.studio-hub-insight-grid\{position:relative/,
    'mobile view flows cards under the center instead of overlaying them');
});

test('Home revenue sparkline reflects only recorded finance history', t=>{
  workspace(t);
  runtime.S.ph=3;
  runtime.S.d=70;
  runtime.S.finance.revenueHistorySinceDay=64;
  runtime.S.finance.revenueDays={'64':100,'66':220,'69':90,'70':300};
  let html=homeScreen();
  assert.match(html,/studio-hub-revenue-spark/);
  assert.match(html,/Recorded daily revenue, last seven in-game days/);
  assert.match(html,/data-home-insight="revenue"/);
  assert.match(html,/710/);
  runtime.S.finance.revenueHistorySinceDay=70;
  html=homeScreen();
  assert.doesNotMatch(html,/studio-hub-revenue-spark/,
    'truncated finance histories should not imply a full seven-day trend');
});

test('Home hub displays actual readiness and urgent save recovery alerts', t => {
  const view=workspace(t);
  runtime.S.ph=1;
  selectTab('home');
  const pre=view.main();
  assert.match(pre,/Development readiness/);
  assert.match(pre,/studio-hub-progress-track/);
  assert.match(pre,/studio-hub-node-northwest/);
  assert.match(pre,/studio-hub-node-southeast/);
  assert.match(pre,/YOUR STUDIO/);
  assert.doesNotMatch(pre,/home-trend-fill|home-v2-chart/,
    'hub must not fabricate historical data or show large analytics charts');
  runtime.saveProtection={kind:'storage'};
  selectTab('home');
  assert.match(view.main(),/Save recovery required/);
  assert.match(view.main(),/selectTab\('settings'\)/);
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
  const overview=markup.indexOf('onclick="selectLiveTab(\'overview\')"');
  const planner=markup.indexOf('onclick="selectLiveTab(\'releases\')"');
  const production=markup.indexOf('Production</summary>');
  assert.ok(overview >= 0 && planner > overview,'Release Planner follows Overview directly');
  assert.ok(production < 0 || planner < production,'Release Planner precedes grouped Production tabs');
  assert.doesNotMatch(markup, /aria-label="Release sections"/,
    'a single Release Planner destination must not render as a dropdown');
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


test('Home does not duplicate the global release-package pause banner',t=>{
  workspace(t);
  runtime.S.ph=3;
  const created=createUpdatePlan(runtime.S,'New feature season','major','minor',
    Math.floor(runtime.S.d/7)+9);
  assert.equal(created.ok,true,created.error);
  const decision=pendingDecision(runtime.S);
  assert.equal(decision?.kind,'release-package');
  const html=homeScreen();
  assert.doesNotMatch(html,/Time paused|needs content in Edit package/,
    'the persistent action-required banner already explains the handoff');
  assert.doesNotMatch(html,/Studio running smoothly/,
    'a paused game should not claim everything is running smoothly');
});
