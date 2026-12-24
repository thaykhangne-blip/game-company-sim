import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { DEPARTMENTS } from '../src/organization-model.js';
import { selectTab, selectCEOTab, selectDepartment, selectDepartmentTab, selectDevelopmentTab, selectLiveTab,
  selectTrainingTab, selectFinanceTab, selectMarketTab, selectSocialTab, normalizeNavigation } from '../src/navigation.js';
import { currentDestination, projectTab, departmentNavigationBar } from '../src/department-navigation.js';
import { projectWorkspaceNav } from '../src/project-workspace-nav.js';
import { departmentMetrics, departmentDashboard } from '../src/department-dashboard.js';
import { migrateExecutivePlanning } from '../src/executive-planning.js';
import { createUpdatePlan, pendingReleasePlan } from '../src/release-planning.js';
import { openNewLiveUpdate, submitNewLiveUpdate } from '../src/live-update-creation.js';
import { load } from '../src/storage.js';
import { mclose } from '../src/ui.js';

const weekOf = state => Math.floor(state.d / 7) + 1;

test('project menu labels announce the number of areas needing attention', () => {
  for (const mode of ['launch', 'live']) {
    const menu = attention => projectWorkspaceNav(mode, 'features', attention);
    assert.match(menu({}), /aria-label="Production, Features"/);
    assert.match(menu({ features: ['Design', 'Scope'] }), /aria-label="Production, Features, 1 area needs attention"/);
    assert.match(menu({ events: 'Schedule', marketing: 'Campaign' }), /aria-label="Engagement, 2 areas need attention"/);
  }
});

test('CEO Office contains the selected game snapshot, project and decisions but no Company Tools', t => {
  const { state, fields } = gameFixture(t, 0);
  for (const phase of [0,3]) {
    state.ph=phase; selectTab('ceo'); selectCEOTab('overview');
    const html=fields.get('#main').innerHTML;
    const overview=html.indexOf('ceo-game-overview');
    const project=html.indexOf('data-ceo-project-launcher');
    assert.ok(overview>=0 && project>overview);
    assert.match(html,/<h2>CEO Office - Roadmap studio<\/h2>/);
    assert.match(html,/<h3>Roadmap studio at a glance<\/h3>/);
    assert.doesNotMatch(html,/Create new game|setup\(true\)|Company at a glance|Available cash/);
    assert.doesNotMatch(html,/ceo-company-tools|>Company tools</);
    assert.match(html,/aria-label="Active project"/);
    assert.match(html,/aria-label="CEO Office sections"/);
    assert.doesNotMatch(html,/Recent CEO decisions/);
    assert.equal(selectCEOTab('decisions'),true);
    assert.match(fields.get('#main').innerHTML,/Recent CEO decisions/);
    assert.doesNotMatch(fields.get('#main').innerHTML,/ceo-project-launcher/);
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
    assert.doesNotMatch(departmentDashboard(state,true), /<button|<form|<input|onclick=/,
      'the metrics content is read-only, even though the department subtab bar has buttons');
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
  assert.equal(submitNewLiveUpdate(),false);
  assert.equal(state.releasePlans.length,0);
  const result = submitNewLiveUpdate();
  assert.equal(result,true);
  const plan = pendingReleasePlan(state);
  assert.ok(plan);
  assert.equal(plan.name,'The Frostbound Cycle');
  assert.equal(state.ui.tab,'live');
  assert.equal(state.ui.liveTab,'brief');
  assert.match(fields.get('#nav').innerHTML,/data-project-tab="update"/);
  assert.match(fields.get('#nav').innerHTML,new RegExp('data-project-plan-id="' + plan.id + '"'));
  assert.match(fields.get('#nav').innerHTML,/Update 1\.1\.0/);
  assert.doesNotMatch(fields.get('#nav').innerHTML,/📦 The Frostbound Cycle/);
  assert.match(fields.get('#main').innerHTML,/Direction &amp; budget/);
  assert.match(fields.get('#main').innerHTML,/Plan summary/);
  assert.match(fields.get('#main').innerHTML,/<h2>Update 1\.1\.0<\/h2>/);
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
  assert.equal(runtime.S.ui.tab,'department');
  assert.equal(runtime.S.ui.departmentId,'hr');
  assert.equal(runtime.S.ui.departmentTab,'cases');
  assert.equal(runtime.S.ui.trainingTab,'cases');
  assert.match(departmentNavigationBar(runtime.S),/Human Resources/,
    'HR is accessible through the Departments menu');
  selectTab('ceo');
  assert.equal(runtime.S.ui.tab,'ceo');
});

test('department subtabs reuse HR, Finance, Research, Market and Social tools', t => {
  const {state,fields}=gameFixture(t,3);
  selectDepartment('development');
  assert.equal(selectDepartmentTab('research'),true);
  assert.equal(state.ui.tab,'department');
  assert.equal(state.ui.departmentId,'development');
  assert.equal(state.ui.departmentTab,'research');
  assert.match(fields.get('#main').innerHTML,/Technology portfolio/);
  assert.equal((fields.get('#main').innerHTML.match(/department-workspace-subnav/g)||[]).length,1);
  selectDepartment('hr');
  assert.match(fields.get('#main').innerHTML,/Studio employees/);
  assert.equal(selectDepartmentTab('managers'),true);
  assert.match(fields.get('#main').innerHTML,/data-manager-workspace/);
  assert.match(fields.get('#main').innerHTML,/data-manager-table/);
  assert.equal((fields.get('#main').innerHTML.match(/data-manager-department=/g)||[]).length,6);
  assert.equal((fields.get('#main').innerHTML.match(/data-manager-editor=/g)||[]).length,0,
    'editor lives in a modal and not under the department table');
  assert.doesNotMatch(fields.get('#main').innerHTML,/Request a specific action/);
  selectDepartment('finance');
  assert.match(fields.get('#main').innerHTML,/Revenue this year/);
  assert.equal(selectDepartmentTab('overview'),true);
  assert.match(fields.get('#main').innerHTML,/Savings &amp; interest/);
  assert.match(fields.get('#main').innerHTML,/Finance Reports/);
  selectFinanceTab('analytics');
  assert.equal(state.ui.departmentTab,'analytics');
  assert.match(fields.get('#main').innerHTML,/Analytics/);
  selectDepartment('market-research');
  assert.equal(state.ui.departmentTab,'ranking');
  assert.match(fields.get('#main').innerHTML,/Ranking/);
  selectMarketTab('trends');
  assert.equal(state.ui.departmentTab,'trends');
  assert.match(fields.get('#main').innerHTML,/market-screen/);
  selectDepartment('social-community');
  assert.equal(state.ui.departmentTab,'media');
  assert.match(fields.get('#main').innerHTML,/social-panel/);
  selectSocialTab('watch');
  assert.equal(state.ui.departmentTab,'watch');
  assert.match(fields.get('#main').innerHTML,/social-panel/);
  assert.equal(DEPARTMENTS.length,6,'navigation-only workspaces do not add simulated departments');
  const nav=fields.get('#nav').innerHTML;
  assert.match(nav,/Market Research/);
  assert.match(nav,/Social &amp; Community/);
  assert.equal((nav.match(/department-metrics-link/g)||[]).length,6);
  assert.equal((nav.match(/department-tool-link/g)||[]).length,2);
  assert.doesNotMatch(nav,/company-tool-tab/);
});

test('legacy standalone tool destinations migrate to the same department screens', t => {
  const {state,fields}=gameFixture(t,3);
  const expected=[
    ['training','hr','staff','trainingTab'],
    ['finance','finance','analytics','financeTab'],
    ['research','development','research',null],
    ['market','market-research','trends','marketTab'],
    ['social','social-community','watch','socialTab']
  ];
  for (const [tab,department,subtab,field] of expected) {
    const draft=structuredClone(state);
    draft.ui={...draft.ui,tab,...(field?{[field]:subtab}:{})};
    assert.equal(load(JSON.stringify(draft)),true,tab+' old save must load');
    assert.equal(runtime.S.ui.tab,'department');
    assert.equal(runtime.S.ui.departmentId,department);
    assert.equal(runtime.S.ui.departmentTab,subtab);
    // A raw storage load restores state but renders only upon navigation.
    selectTab(tab);
    assert.match(fields.get('#main').innerHTML,/department-workspace-content/);
    assert.equal(runtime.S.ui.departmentId,department);
    assert.equal(runtime.S.ui.departmentTab,subtab);
  }
});
