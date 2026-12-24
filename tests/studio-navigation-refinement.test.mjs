import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { departmentMatches } from '../src/department-workspace.js';
import { departmentNavigationBar } from '../src/department-navigation.js';
import { selectDepartment, selectDevelopmentTab, selectLiveTab, selectSocialTab, selectTab, tabBeforeSettings } from '../src/navigation.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { openReleaseResearch } from '../src/training-ui.js';
import { runtime } from '../src/state.js';

test('tool search respects phase, title count and section availability', t=>{
  const {state}=gameFixture(t,0);
  const destinations=query=>departmentMatches(state,query).map(row=>[row.id,row.tab]);
  const before=structuredClone(state);
  assert.deepEqual(destinations('  '),[]);
  assert.deepEqual(destinations('  ANALYtics  finance  '),[['finance','analytics']]);
  assert.deepEqual(destinations('hr case'),[['hr','cases']]);
  assert.deepEqual(destinations('hire'),[['hr','recruitment']]);
  assert.deepEqual(destinations('r&d research'),[]);
  assert.deepEqual(destinations('finance resources'),[]);
  assert.deepEqual(destinations('watch'),[['social-community','watch']]);
  assert.deepEqual(destinations('"><img>'),[]);
  assert.deepEqual(state,before);
  state.ph=3;
  assert.deepEqual(destinations('r&d research'),[['development','research']]);
  state.otherGame={};
  assert.deepEqual(destinations('finance resources'),[['finance','resources']]);
});

test('opening a tool directly remembers it without changing the previous department or starting time',t=>{
  const {state,fields}=gameFixture(t);
  selectSocialTab('watch');
  const [tool]=departmentMatches(state,'managers');
  const before=[state.d,state.cash,state.research.points];
  assert.equal(selectDepartment(tool.id,tool.tab),true);
  assert.equal(state.ui.trainingTab,'managers');
  assert.match(fields.get('#main').innerHTML,/data-department-subtab="managers"/);
  const navigation=structuredClone(state.ui);
  assert.equal(selectDepartment('finance','resources'),false);
  assert.equal(selectDepartment('hr','watch'),false);
  assert.deepEqual(state.ui,navigation);
  selectDepartment('social-community');
  assert.equal(state.ui.departmentTab,'watch');
  const page=fields.get('#main').innerHTML;
  assert.match(page,/id="social-tab-watch"/);
  assert.doesNotMatch(page,/watch-social-dropdown/);
  selectDepartment('hr');
  assert.equal(state.ui.departmentTab,'managers');
  assert.deepEqual([state.d,state.cash,state.research.points],before);
  assert.equal(runtime.speed,0);
});

test('Settings returns to the remembered screen and does not repeat routine coaching',t=>{
  const {state,fields}=gameFixture(t,0);
  selectDepartment('hr','staff');
  selectTab('settings');
  assert.match(fields.get('#main').innerHTML,/selectTab\('department'\)">Back to game/);
  assert.equal(fields.get('#hint').innerHTML,'');
  selectTab(tabBeforeSettings(state));
  assert.equal(state.ui.departmentTab,'staff');
  selectDevelopmentTab('overview');
  assert.equal(fields.get('#hint').innerHTML,'');
  assert.match(fields.get('#main').innerHTML,/data-release-next=/);
});

test('Office and game switch stay separate while a release is active',t=>{
  const {state}=gameFixture(t);
  assert.ok(createUpdatePlan(state,'Moonrise','major','minor',20).ok);
  const nav=departmentNavigationBar(state);
  assert.match(nav,/office-home[^>]+selectTab\('ceo'\)/);
  assert.match(nav,/data-ceo-nav[\s\S]*data-office-game="1"/);
  assert.match(nav,/department-search/);
  assert.doesNotMatch(nav,/Overview & tools|>Views</);
});

test('Roster, Events and End-game open the specific study and show a path through prerequisites',t=>{
  const {state,fields}=gameFixture(t);
  assert.ok(createUpdatePlan(state,'Moonrise','major','minor',20).ok);
  const before=structuredClone(state.research);
  for(const [tab,id] of [['roster','roster-expansion'],['events','events'],['endgame','endgame-operations']]){
    selectLiveTab(tab);
    assert.ok(fields.get('#main').innerHTML.includes("openReleaseResearch('"+id+"')"),tab);
    assert.equal(openReleaseResearch(id),true);
    assert.ok(fields.get('#main').innerHTML.includes('data-research-topic="'+id+'"'));
    assert.deepEqual(state.research,before);
  }
  openReleaseResearch('feature-lab');
  assert.match(fields.get('#main').innerHTML,/data-research-topic="feature-lab"[\s\S]*openReleaseResearch\('events'\)/);
});

test('a required decision stays visible on Settings and duplicate navigation disappears at the destination',t=>{
  const {state,fields}=gameFixture(t,2);
  state.qa=true;
  state.mk=null;
  selectTab('settings');
  assert.ok(fields.get('#hint').innerHTML.includes("selectDevelopmentTab('marketing')"));
  selectDevelopmentTab('marketing');
  assert.match(fields.get('#hint').innerHTML,/data-time-pause-kind="launch"/);
  assert.doesNotMatch(fields.get('#hint').innerHTML,/<button/);
});

test('Market Research has one planning action for each project stage',async t=>{
  const {state}=gameFixture(t,0);
  const {marketTrends}=await import('../src/market-ui.js');
  assert.ok(marketTrends(state).includes("selectDevelopmentTab('overview')"));
  state.ph=3;
  assert.equal(marketTrends(state).split('openNewLiveUpdate()').length-1,1);
  const {plan}=createUpdatePlan(state,'Equinox','major','minor',21);
  assert.match(marketTrends(state),/selectLiveTab\('(events|features)'\)/);
  plan.status='qa';
  assert.ok(marketTrends(state).includes("selectLiveTab('releases')"));
  assert.ok(!marketTrends(state).includes('openNewLiveUpdate()'));
});
