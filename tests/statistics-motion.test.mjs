import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStatistic, formatStatistic, countEase, startStatisticAnimations, statisticPageKey, clearPageStatisticHistory } from '../src/statistics-motion.js';

const file = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8');

test('Count-up parses compact currency, signed financial values, percentages and RP', () => {
  assert.deepEqual(parseStatistic('$2.50M'), {
    value:2.5,prefix:'$',suffix:'M',decimals:2,formatted:'$2.50M'
  });
  assert.equal(formatStatistic(parseStatistic('−$1.25K'), 0.5),'−$0.50K');
  assert.equal(formatStatistic(parseStatistic('+ $1,234'), 1234),'+ $1,234');
  assert.equal(formatStatistic(parseStatistic('87%'), 34),'34%');
  assert.equal(formatStatistic(parseStatistic('125 RP'), 12),'12 RP');
  assert.equal(parseStatistic('Week 125, day 2'),null);
  assert.equal(parseStatistic('v1.2.0'),null);
  assert.equal(parseStatistic('Level 5'),null);
});

test('Easing is increasing, bounded and completes exactly at 1', () => {
  assert.equal(countEase(-1),0);
  assert.equal(countEase(0),0);
  assert.ok(countEase(.5)> .5);
  assert.equal(countEase(1),1);
  assert.equal(countEase(9),1);
});

test('Statistic overlays leave real text unchanged and respect accessibility settings', () => {
  const css=file('src/statistics-motion.css');
  const js=file('src/statistics-motion.js');
  const html=file('index.html');
  const main=file('src/main.js');
  assert.match(css,/data-stat-display/);
  assert.match(css,/tabular-nums/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/data-reduced-motion/);
  assert.match(js,/MutationObserver/);
  assert.doesNotMatch(js,/element\.textContent\s*=/);
  assert.match(main,/startStatisticAnimations\(\)/);
  assert.ok(html.indexOf('src/statistics-motion.css')>html.indexOf('src/scrollbars.css'));
  assert.equal(typeof startStatisticAnimations(), 'function');
});

test('Returning to a workspace or subtab counts as a new animation visit', () => {
  const state = { tab:'finance', S:{ui:{financeTab:'overview',liveTab:'features'}} };
  assert.equal(statisticPageKey(state), 'finance:overview');
  state.S.ui.financeTab = 'analytics';
  assert.equal(statisticPageKey(state), 'finance:analytics');
  state.S.ui.financeTab = 'overview';
  assert.equal(statisticPageKey(state), 'finance:overview');
  state.tab = 'live';
  assert.equal(statisticPageKey(state), 'live:features');
  const source = file('src/statistics-motion.js');
  assert.match(source, /activeRoute !== lastPageKey/);
  assert.match(source, /clearPageStatisticHistory\(previous\)/);
  assert.match(source, /lastPageKey = activeRoute/);
});

test('Page changes reset only workspace stats; the top HUD keeps its last value', () => {
  const history = new Map([
    ['hud:B:1:Cash', {formatted:'$1.34M'}],
    ['hud:B:2:Players', {formatted:'53.9K'}],
    ['finance:overview:STRONG:3:Revenue', {formatted:'$4.00M'}],
    ['finance:live:STRONG:4:Sales', {formatted:'$2.00M'}]
  ]);
  clearPageStatisticHistory(history);
  assert.deepEqual([...history.keys()], ['hud:B:1:Cash','hud:B:2:Players']);
  const source = file('src/statistics-motion.js');
  assert.match(source, /if \(!element\.closest\('#top'\)\) finish\(element\)/);
  assert.match(source, /key\.startsWith\('hud:'\) && !existing/);
});
