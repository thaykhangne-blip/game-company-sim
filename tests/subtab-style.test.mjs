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
    ['Development before launch', prelaunchNav, 'Features', 9],
    ['Live Operations', liveScreen(), 'Banners', 12],
    ['Finance', financeScreen(), 'Annual reports', 5],
    ['Market', marketScreen(), 'Consumer trends', 5],
    ['Social', socialScreen(), 'App Store', 4],
    ['Training', trainingScreen(), 'Staff & Careers', 9]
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
    const activeText = active[0].replace(/<[^>]+>/g, '').trim();
    assert.equal(activeText, selectedLabel,
      name + ' highlights the selected tab, not an unrelated one');
  }
});

test('Development and Live Operations use the same labels, groups and order', t => {
  const { state } = gameFixture(t, 2);
  state.ui.devTab = 'story';
  const development = developmentNav();
  state.ph = 3;
  state.ui.liveTab = 'roster';
  const live = liveScreen().match(/<nav class="subnav grouped-subnav[^>]*>[\s\S]*?<\/nav>/)[0];
  const labels = nav=>[...nav.matchAll(/<button\b[^>]*>([^<]+)/g)].map(([,label])=>label);
  const liveOnly=['Improvements','End-game','Cosmetics'];
  assert.deepEqual(labels(development),labels(live).filter(label=>!liveOnly.includes(label)).map(label=>
    ({'Bug Fixing':'Release QA',Promotion:'Gacha &amp; shop'})[label] || label));
  const expectedDevelopment = [
    ['brief'], ['overview'], ['features','qa'],
    ['roster'], ['events','banners','economy','marketing']
  ];
  const expectedLive = [
    ['brief'], ['releases'], ['features','improvements','bugfix','endgame'],
    ['roster','cosmetics'], ['events','banners','promotions','marketing']
  ];
  for (const [html,handler,expected] of [
    [development,'selectDevelopmentTab',expectedDevelopment],
    [live,'selectLiveTab',expectedLive]
  ]) {
    const first = html.indexOf('>CEO Brief');
    const planner = html.indexOf('>Release Planner');
    const groupNames = ['Production','Content','Engagement'];
    const positions = groupNames.map(name=>html.indexOf(name==='Content' && html===development ?
      "onclick=\"selectDevelopmentTab('roster')" : 'aria-label="'+name+' sections"'));
    assert.ok(first>=0 && planner>first && positions[0]>planner &&
      positions[1]>positions[0] && positions[2]>positions[1]);
    for (const [index, ids] of expected.entries()) {
      const section = index<2 ? html.slice(0,positions[0]) :
        html.slice(positions[index-2],positions[index-1]===undefined?html.length:positions[index-1]);
      for(const id of ids) assert.ok(section.includes(handler+"('"+id+"')"),handler+' keeps '+id+' accessible');
    }
    assert.doesNotMatch(html,/aria-label="Release sections"/);
  }
});
