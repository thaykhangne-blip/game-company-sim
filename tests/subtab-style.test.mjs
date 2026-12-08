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
    ['Development before launch', prelaunchNav, 'Story', 13],
    ['Live Operations', liveScreen(), 'Banners', 11],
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
