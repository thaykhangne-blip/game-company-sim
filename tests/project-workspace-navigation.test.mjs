import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { DEPARTMENTS } from '../src/organization-model.js';
import { selectTab, selectDepartment, selectDevelopmentTab, selectLiveTab,
  selectTrainingTab, normalizeNavigation } from '../src/navigation.js';
import { currentDestination, projectTab, departmentNavigationBar } from '../src/department-navigation.js';
import { departmentMetrics, departmentDashboard } from '../src/department-dashboard.js';
import { migrateExecutivePlanning } from '../src/executive-planning.js';
import { createUpdatePlan, pendingReleasePlan } from '../src/release-planning.js';
import { openNewLiveUpdate, submitNewLiveUpdate } from '../src/live-update-creation.js';
import { load } from '../src/storage.js';
import { mclose } from '../src/ui.js';

const weekOf = state => Math.floor(state.d / 7) + 1;

test('CEO Office shows company tools directly before the active project in every phase', t => {
  const { state, fields } = gameFixture(t, 0);
  for (const phase of [0, 3]) {
    state.ph = phase;
    selectTab('ceo');
    const html = fields.get('#main').innerHTML;
    const overview = html.indexOf('ceo-company-overview');
    const tools = html.indexOf('ceo-company-tools');
    const project = html.indexOf('data-ceo-project-launcher');
    assert.ok(overview >= 0 && tools > overview && project > tools,
      'Company tools should appear between company overview and Active Project');
    assert.match(html, /HR Operations/);
    assert.match(html, /Finance Reports/);
    assert.match(html, /Department Metrics/);
    assert.match(html, /ACTIVE PROJECT/);
  }
});

test('six departments are read-only metrics dashboards, with distinct genuine KPIs', t => {
  const { state, fields } = gameFixture(t, 3);
  const saved = JSON.stringify(state);
  const expected = {
    development: ['Research points','Production jobs','Design capacity'],
    qa: ['Release QA','QA lab','Testing specialists'],
    operations: ['Active players','Running banners','Published updates'],
    marketing: ['Community hype','Active campaigns','Acquisition bonus'],
    hr: ['Studio employees','Open HR cases','In training'],
    finance: ['Available cash','Revenue this year','Net this year']
  };
  assert.deepEqual(DEPARTMENTS.map(row => row.id), Object.keys(expected));
  for (const [id, labels] of Object.entries(expected)) {
    assert.equal(selectDepartment(id), true);
    assert.equal(state.ui.departmentId, id);
    assert.equal(state.ui.tab, 'department');
    const html = fields.get('#main').innerHTML;
    assert.match(html, new RegExp('data-department-metrics="' + id + '"'));
    assert.match(html, /Read-only/);
    for (const label of labels) assert.ok(html.includes(label), id + ' missing ' + label);
    assert.doesNotMatch(html, /<button|<form|<input|onclick=/,
      'department stats cannot commission, recruit, or mutate game state');
    const before = JSON.stringify(state);
    assert.deepEqual(departmentMetrics(state, id), departmentMetrics(state, id));
    assert.equal(JSON.stringify(state), before, 'department summary is a pure view');
  }
  assert.equal(selectDepartment('../settings'),false,'unknown departments cannot be selected');
  assert.equal(state.ui.departmentId,'finance');
  assert.equal(currentDestination(state),'department:finance');
});

test('pre-launch has one named Launch-a-Game project tab alongside CEO Office', t => {
  const { state, fields } = gameFixture(t, 0);
  selectTab('ceo');
  const nav = fields.get('#nav').innerHTML;
  assert.match(nav,/CEO Office/);
  assert.match(nav,/data-project-tab="launch"/);
  assert.match(nav,/Launch-a-Game/);
  assert.match(fields.get('#main').innerHTML,/Open Launch-a-Game/);
  assert.doesNotMatch(fields.get('#main').innerHTML,/data-ceo-directives/);
  selectDevelopmentTab('brief');
  assert.equal(state.ui.tab, 'dev');
  assert.equal(state.ui.devTab,'brief');
  assert.match(fields.get('#main').innerHTML,/CEO Brief/);
  selectDevelopmentTab('roster');
  assert.match(fields.get('#main').innerHTML,/Roster/);
  selectTab('ceo');
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="launch"/);
});

test('CEO Office creates an update that immediately opens its own project tab and CEO Brief', t => {
  const { state, fields } = gameFixture(t, 3);
  migrateExecutivePlanning(state);
  selectTab('ceo');
  assert.match(fields.get('#main').innerHTML,/Create new update/);
  assert.doesNotMatch(fields.get('#nav').innerHTML,/data-project-tab="update"/);
  assert.equal(openNewLiveUpdate(),true);
  assert.match(fields.get('#md').innerHTML,/Create new update/);
  fields.set('#new-live-update-name',{value:'The Frostbound Cycle'});
  fields.set('input[name="new-live-version-bump"]:checked',{value:'minor'});
  fields.set('#new-live-release-week',{value:String(weekOf(state)+8)});
  const result = submitNewLiveUpdate();
  assert.equal(result,true);
  const plan = pendingReleasePlan(state);
  assert.ok(plan);
  assert.equal(plan.name,'The Frostbound Cycle');
  assert.equal(state.ui.tab,'live');
  assert.equal(state.ui.liveTab,'brief');
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="update"/);
  assert.match(fields.get('#nav').innerHTML,new RegExp('data-project-plan-id="' + plan.id + '"'));
  assert.match(fields.get('#nav').innerHTML,/The Frostbound Cycle/);
  assert.match(fields.get('#main').innerHTML,/CEO Directives/);
  assert.match(fields.get('#main').innerHTML,/Executive Planning Report/);
  mclose();
  selectLiveTab('releases');
  assert.match(fields.get('#main').innerHTML,/Release Planner/);
  selectLiveTab('features');
  assert.match(fields.get('#main').innerHTML,/Feature catalog/);
  selectTab('ceo');
  assert.match(fields.get('#main').innerHTML,/Open update workspace/);
  assert.doesNotMatch(fields.get('#main').innerHTML,/Create new update/);
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="update"/);
});

test('no active release leaves CEO Office uncluttered; published plans do not spawn stale project tabs', t => {
  const { state, fields } = gameFixture(t,3);
  selectTab('ceo');
  assert.match(fields.get('#main').innerHTML,/Create new update/);
  assert.doesNotMatch(fields.get('#nav').innerHTML,/data-project-tab=/);
  state.releasePlans = [{id:1, name:'Released version',status:'published'}];
  selectTab('ceo');
  assert.doesNotMatch(fields.get('#nav').innerHTML,/data-project-plan-id/);
  selectTab('live');
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="history"/);
  selectTab('ceo');
  assert.doesNotMatch(fields.get('#nav').innerHTML,/data-project-tab="history"/);
});

test('project and department routes survive saved navigation and old action links', t => {
  const { state } = gameFixture(t, 3);
  assert.equal(selectDepartment('qa'),true);
  const saved = JSON.stringify(state);
  assert.equal(load(saved),true);
  assert.equal(runtime.S.ui.tab,'department');
  assert.equal(runtime.S.ui.departmentId,'qa');
  assert.equal(currentDestination(runtime.S),'department:qa');
  runtime.S.ui.departmentId='unknown';
  normalizeNavigation();
  assert.equal(runtime.S.ui.departmentId,'development');
  selectLiveTab('events');
  assert.equal(runtime.S.ui.tab,'live');
  assert.equal(runtime.S.ui.liveTab,'events');
  selectDevelopmentTab('roster');
  assert.equal(runtime.S.ui.tab,'live');
  assert.equal(runtime.S.ui.liveTab,'roster');
  selectTrainingTab('cases');
  assert.equal(runtime.S.ui.tab,'training');
  assert.equal(runtime.S.ui.trainingTab,'cases');
  assert.match(departmentNavigationBar(runtime.S),/HR Operations/,
    'company tools keep their own context tab outside the metric dashboard');
  selectTab('ceo');
  assert.equal(runtime.S.ui.tab,'ceo');
});
