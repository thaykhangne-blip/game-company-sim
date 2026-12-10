import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { developmentNav } from '../src/ui.js';
import { liveScreen } from '../src/live-ui.js';
import { financeScreen } from '../src/finance-ui.js';
import { marketScreen } from '../src/market-ui.js';
import { socialScreen } from '../src/social-ui.js';
import { trainingScreen } from '../src/training-ui.js';

test('all workspace subtabs use Development button styling and active-page semantics', t => {
  const { state } = gameFixture(t, 3);
  Object.assign(state.ui, {
    devTab: 'story', liveTab: 'banners', financeTab: 'annual',
    marketTab: 'trends', socialTab: 'reviews', trainingTab: 'staff'
  });
  state.ph = 2;
  const prelaunchNav = developmentNav();
  state.ph = 3;
  const workspaces = [
    ['Development before launch', prelaunchNav, 'Story', 14],
    ['Live Operations', liveScreen(), 'Banners', 12],
    ['Finance', financeScreen(), 'Annual reports', 5],
    ['Market', marketScreen(), 'Consumer trends', 4],
    ['Social', socialScreen(), 'App Store', 3],
    ['Training', trainingScreen(), 'Staff', 4]
  ];
  for (const [name, html, selectedLabel, count] of workspaces) {
    const nav = html.match(/<nav class="subnav[^"]*" aria-label="[^"]+">([\s\S]*?)<\/nav>/);
    assert.ok(nav, name + ' renders a semantic subtab navigation bar');
    const buttons = [...nav[1].matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)]
      .map(match => match[0]);
    assert.equal(buttons.length, count, name + ' has the expected number of subtabs');
    for (const button of buttons) {
      const classes = button.match(/class="([^"]+)"/)?.[1].trim().split(/\s+/) || [];
      assert.ok(classes.includes('bt'), name + ' shares Development button base styling');
      assert.ok(classes.includes('subnav-button'), name + ' shares Development subtab sizing');
      assert.ok(button.includes('onclick="select'), name + ' keeps functional navigation');
    }
    const active = buttons.filter(button => button.includes('aria-current="page"'));
    assert.equal(active.length, 1, name + ' identifies exactly one active page');
    assert.ok(active[0].match(/class="[^"]*\bon\b/), name + ' highlights the active button');
    assert.ok(active[0].includes('>' + selectedLabel + '</button>'),
      name + ' highlights the selected tab, not an unrelated one');
  }
});

test('Development and Live Operations use matching group labels with lifecycle-specific tabs', t => {
  const { state } = gameFixture(t, 2);
  state.ui.devTab = 'story';
  const development = developmentNav();
  state.ph = 3;
  state.ui.liveTab = 'roster';
  const live = liveScreen();
  const groupNames = ['Overview', 'Production', 'Content', 'Engagement', 'Release'];
  const expectedDevelopment = [
    ['overview'], ['gameplay', 'story', 'art', 'audio', 'tech', 'economy'],
    ['roster', 'events', 'banners'], ['comm', 'marketing'], ['qa', 'updates']
  ];
  const expectedLive = [
    ['overview'], ['bugfix', 'features', 'improvements', 'endgame'],
    ['roster', 'cosmetics'], ['events', 'banners', 'promotions', 'marketing'], ['releases']
  ];
  const getGroups = (html, action) => {
    const sections = [];
    for (const name of groupNames) {
      const entry = name === 'Overview' ? html.indexOf('>' + name + '</button>') :
        name === 'Release' && action === 'selectLiveTab'
          ? html.indexOf('>Release Planner</button>')
          : html.indexOf('>' + name + (name === 'Production' && action === 'selectDevelopmentTab' ? '<small>' : ''));
      // Group summaries may contain the selected subtab, so find their
      // explicit semantic menu labels instead of matching displayed text.
      const group = name === 'Overview' || name === 'Release' && action === 'selectLiveTab'
        ? entry : html.indexOf('aria-label="' + name + ' sections"');
      assert.ok(group >= 0, action + ' contains group ' + name);
      sections.push(group);
    }
    for (let index = 1; index < sections.length; index++)
      assert.ok(sections[index] > sections[index - 1], action + ' uses shared group order');
  };
  getGroups(development, 'selectDevelopmentTab');
  getGroups(live, 'selectLiveTab');
  for (const [html, handler, expected] of [
    [development, 'selectDevelopmentTab', expectedDevelopment],
    [live, 'selectLiveTab', expectedLive]
  ]) {
    for (const [index, destinations] of expected.entries()) {
      const start = index === 0 ? html.indexOf('class="subnav grouped-subnav') :
        index === 4 && handler === 'selectLiveTab'
          ? html.indexOf('onclick="selectLiveTab(\'releases\')"')
          : html.indexOf('aria-label="' + groupNames[index] + ' sections"');
      assert.ok(start >= 0);
      for (const id of destinations) {
        assert.match(html, new RegExp('onclick="' + handler + '\\(\'' + id + '\'\\)"'),
          handler + ' keeps ' + id + ' accessible');
      }
    }
  }
  assert.match(development, /aria-label="Engagement sections"/);
  assert.match(live, /aria-label="Content sections"/);
  assert.doesNotMatch(development, /aria-label="Game Design sections"|aria-label="Audience sections"/);
  assert.doesNotMatch(live, /aria-label="Release Planner sections"/);
});
