import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { R } from '../src/ui.js';
import { liveOverview } from '../src/live-ui.js';
import { marketRanking, marketTrends } from '../src/market-ui.js';
import { motionViewKey, chartPercent, captureChartMotion,
  animateChartMotion, markViewTransition } from '../src/motion.js';

const bar = (id, axis, percent) => {
  const classes = new Set();
  return { dataset: { motionChart: id, motionAxis: axis },
    style: { [axis]: percent + '%' }, isConnected: true,
    classList: { add: name => classes.add(name), contains: name => classes.has(name) } };
};
const root = (...nodes) => ({ querySelectorAll: selector => {
  assert.equal(selector, '[data-motion-chart]');
  return nodes;
} });

test('view identity includes the selected workspace subtab but ignores nonvisual simulation state', () => {
  const ui = { devTab: 'story', liveTab: 'features', marketTab: 'ranking', financeTab: 'overview' };
  assert.equal(motionViewKey('dev', ui), 'dev:story');
  assert.equal(motionViewKey('live', ui), 'live:features');
  assert.equal(motionViewKey('market', ui), 'market:ranking');
  assert.equal(motionViewKey('finance', ui), 'finance:overview');
  ui.liveTab = 'releases';
  assert.equal(motionViewKey('live', ui), 'live:releases');
  assert.equal(motionViewKey('settings', ui), 'settings:');
  assert.equal(motionViewKey('live', ui), motionViewKey('live', structuredClone(ui)));
});

test('chart percentages clamp bad endpoints and reject values that are not a percent', () => {
  assert.equal(chartPercent(' 52.5% '), 52.5);
  assert.equal(chartPercent('1000%'), 100);
  assert.equal(chartPercent('-200%'), 0);
  for (const value of ['calc(100%)', '12px', 'NaN%', '-Infinity%', null, 30])
    assert.equal(chartPercent(value), null);
});

test('chart bars animate from their previous width/height and do not retrigger unchanged data', () => {
  const previous = captureChartMotion(root(bar('finance:revenue','width',40),
    bar('live:players','height',67)));
  assert.equal(previous.get('width:finance:revenue'), 40);
  assert.equal(previous.get('height:live:players'), 67);
  const revenue = bar('finance:revenue','width',75);
  const players = bar('live:players','height',20);
  const newCategory = bar('market:new-studio','width',50);
  const stable = bar('stable','width',80);
  const frames = [];
  const count = animateChartMotion(root(revenue,players,newCategory,stable),
    new Map([...previous, ['width:stable',80]]), false, callback => frames.push(callback));
  assert.equal(count, 3);
  assert.equal(revenue.style.width, '40%');
  assert.equal(players.style.height, '67%');
  assert.equal(newCategory.style.width, '0%');
  assert.equal(stable.style.width, '80%');
  assert.equal(frames.length, 1);
  frames[0]();
  assert.equal(revenue.style.width, '75%');
  assert.equal(players.style.height, '20%');
  assert.equal(newCategory.style.width, '50%');
  assert.equal(revenue.classList.contains('motion-chart-fill'), true);
  const skipped = animateChartMotion(root(revenue, players), captureChartMotion(root(revenue,players)),
    false, callback => { throw new Error('unchanged charts must not reschedule animation'); });
  assert.equal(skipped, 0);
});

test('reduced motion bypasses chart interpolation and all route enter effects', () => {
  const node = bar('key','height',85);
  assert.equal(animateChartMotion(root(node), new Map([['height:key',25]]),
    true, () => { throw Error('disabled animation should not schedule a frame'); }), 0);
  assert.equal(node.style.height,'85%');
  const classes = new Set();
  const container = { classList: {
    add: name => classes.add(name), remove: name => classes.delete(name),
    contains: name => classes.has(name) } };
  assert.equal(markViewTransition(container,'live:overview','dev:story',false),true);
  assert.equal(classes.has('motion-view-enter'),true);
  assert.equal(markViewTransition(container,'live:overview','live:overview',false),false);
  assert.equal(classes.has('motion-view-enter'),false);
  assert.equal(markViewTransition(container,'market:ranking','live:overview',true),false);
  assert.equal(classes.has('motion-view-enter'),false);
});

test('live, market and audience charts expose stable per-series identifiers for animation', t => {
  const { state } = gameFixture(t,3);
  state.hist = Array.from({ length: 4 }, (_,i) => ({
    mau: 10000 + i * 200, rev: 3000 + i * 150
  }));
  assert.match(liveOverview(state), /data-motion-chart="live:mau:week:/);
  assert.match(liveOverview(state), /data-motion-chart="live:rev:week:/);
  state.d = 0;
  const keys = [...liveOverview(state).matchAll(/data-motion-chart="(live:[^"]+)"/g)]
    .map(match => match[1]);
  assert.equal(keys.length, 8);
  assert.equal(new Set(keys).size, keys.length,
    'each column has a unique animation ID even before week one');
  assert.match(marketRanking(state), /data-motion-chart="market:rank:/);
  assert.match(marketTrends(state), /data-motion-chart="market:audience-fit"/);
  const prior = JSON.stringify(state);
  liveOverview(state); marketRanking(state); marketTrends(state);
  assert.equal(JSON.stringify(state),prior, 'motion metadata never writes to game state');
});

test('screen navigation animates once; regular rerenders and reduced-motion setting do not', t => {
  const { state, fields } = gameFixture(t,3);
  // The shared game fixture defaults to OS-reduced motion for older tests.
  globalThis.matchMedia = () => ({ matches: false });
  state.ui = { tab: 'live', liveTab: 'overview' };
  runtime.tab = 'live';
  const classes = new Set(), main = fields.get('#main');
  main.classList = { add: name => classes.add(name), remove: name => classes.delete(name),
    contains: name => classes.has(name) };
  main.querySelectorAll = () => [];
  R();
  R();
  assert.equal(classes.has('motion-view-enter'),false, 'same-screen rerender must not flicker');
  state.ui.liveTab = 'features';
  R();
  assert.equal(classes.has('motion-view-enter'),true, 'tab navigation gets an entrance');
  state.settings.reducedMotion = true;
  state.ui.liveTab = 'releases';
  R();
  assert.equal(classes.has('motion-view-enter'),false, 'user setting disables navigation movement');
  assert.equal(fields.get('#main').innerHTML.includes('Release Planner'),true);
  assert.equal(state.ui.liveTab,'releases');
});
