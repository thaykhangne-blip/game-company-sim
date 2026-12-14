import { liveScreen } from '../src/live-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { C } from '../src/config.js';
import { esc, $f } from '../src/utils.js';
import { normalizeNavigation, selectTab, selectDevelopmentTab, selectSocialTab, selectTrainingTab } from '../src/navigation.js';
import { trainingScreen } from '../src/training-ui.js';
import { team, developmentOverview, rosterCtl, mc } from '../src/ui.js';
import { load } from '../src/storage.js';
import { STAFF_ROLES, migrateStaffState, staffSummary, hireBaselineEmployee, refreshCandidates,
  recruitEmployee, trainEmployee, upgradeFacility } from '../src/studio-staff.js';
import { refreshRecruitment, recruitStaff, startStaffTraining, confirmCancelStaffTraining,
  confirmDismissStaff, upgradeStaffFacility } from '../src/staff-ui.js';

function emptyStudio(t) {
  const fixture = gameFixture(t);
  fixture.state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  migrateStaffState(fixture.state);
  return fixture;
}

function hire(state, role) {
  const result = hireBaselineEmployee(state, role);
  assert.equal(result.ok, true, result.error);
  return result.employee;
}

function hireButton(html, role) {
  const button = [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)]
    .map(match => match[0]).find(button => button.includes('onclick="hire(\'' + role + '\',1)"'));
  assert.ok(button, 'Baseline hire button exists for ' + role);
  return button;
}

test('HR navigation defaults unknown tabs while legacy HR Research saves redirect to R&D Lab', () => {
  for (const trainingTab of [undefined, 'unknown', ['staff']]) {
    const state = { ui: { tab: 'training', devTab: 'story', socialTab: 'reviews', trainingTab } };
    assert.deepEqual(normalizeNavigation(state, { tab: 'dev' }),
      { tab: 'department', departmentId: 'hr', departmentTab: 'recruitment', devTab: 'story',
        socialTab: 'reviews', trainingTab: 'recruitment',
        liveTab: 'overview', financeTab: 'overview', marketTab: 'ranking',
        marketView: 'month', marketRankingYear: 1 });
  }
  for (const trainingTab of ['recruitment', 'staff', 'facilities']) {
    const state = { ui: { tab: 'training', trainingTab } };
    assert.equal(normalizeNavigation(state, { tab: 'dev' }).trainingTab, trainingTab);
  }
  const legacy={ ui:{tab:'training',trainingTab:'research',devTab:'story'} };
  assert.equal(normalizeNavigation(legacy,{tab:'training'}).tab,'department');
  assert.equal(legacy.ui.departmentId,'development');
  assert.equal(legacy.ui.departmentTab,'research');
  assert.equal(legacy.ui.trainingTab,'recruitment');
});

test('HR remembers its sub-tab across workspaces and save reloads', t => {
  const { state, fields, stored } = gameFixture(t);
  state.ph = 2;
  selectDevelopmentTab('audio');
  selectSocialTab('history');
  selectTrainingTab('staff');
  assert.equal(state.ui.tab, 'department');
  assert.equal(state.ui.departmentId, 'hr');
  assert.equal(state.ui.departmentTab, 'staff');
  assert.equal(state.ui.trainingTab, 'staff');
  assert.match(fields.get('#main').innerHTML, /id="training-staff"/);
  assert.match(fields.get('#main').innerHTML, /Studio staff/);
  assert.match(fields.get('#main').innerHTML, /aria-current="page" onclick="selectDepartmentTab\('staff'\)"/);
  selectTab('dev');
  assert.equal(state.ui.devTab, 'audio');
  selectTab('social');
  assert.equal(state.ui.socialTab, 'reviews');
  selectTab('training');
  assert.equal(state.ui.trainingTab, 'staff');
  selectTrainingTab('facilities');
  const saved = stored.get('gachaTycoon080');
  assert.ok(saved);
  assert.equal(JSON.parse(saved).ui.trainingTab, 'facilities');
  selectTrainingTab('research');
  assert.equal(load(saved), true);
  assert.equal(runtime.tab, 'department');
  assert.equal(runtime.S.ui.departmentId,'hr');
  assert.equal(runtime.S.ui.departmentTab,'facilities');
  assert.equal(runtime.S.ui.trainingTab, 'facilities');
  assert.match(trainingScreen(), /Studio facilities/);
  selectTrainingTab('not-a-subtab');
  assert.equal(runtime.S.ui.trainingTab, 'recruitment');
  assert.match(fields.get('#main').innerHTML, /Weekly recruitment/);
});

test('HR renders only its selected panel without generating staff, candidates or purchases', t => {
  const { state } = gameFixture(t);
  for (const migrated of [false, true]) {
    if (migrated) migrateStaffState(state);
    for (const [tab, expected, absent] of [
      ['recruitment', /Weekly recruitment/, /Technology portfolio/],
      ['staff', /Studio staff/, /Weekly recruitment/],
      ['facilities', /Studio facilities/, /Weekly recruitment/]
    ]) {
      state.ui.trainingTab = tab;
      const before = JSON.stringify(state);
      const html = trainingScreen();
      assert.match(html, /class="subnav training-subnav" aria-label="HR areas"/);
      assert.match(html, expected);
      assert.doesNotMatch(html, absent);
      assert.equal(JSON.stringify(state), before);
      assert.equal(state.staff?.candidates.length || 0, 0);
    }
  }
  delete state.ui.trainingTab;
  const before = JSON.stringify(state);
  assert.match(trainingScreen(), /id="training-recruitment"/);
  assert.equal(JSON.stringify(state), before);
});

test('Staff and Facilities remain accessible before creating a game', t => {
  const { state, fields } = gameFixture(t, 0);
  state.g = null;
  state.st = { des: 0, art: 0, eng: 0, cm: 0 };
  for (const tab of ['recruitment', 'staff', 'facilities']) {
    selectTrainingTab(tab);
    assert.match(fields.get('#main').innerHTML, /Create a game to manage your studio/);
    assert.match(fields.get('#main').innerHTML, /onclick="setup\(\)"/);
    assert.doesNotMatch(fields.get('#main').innerHTML, /MAKE A GAME/);
    assert.equal(state.staff, undefined);
  }
});

test('Overview reports actual employee capacity, training reductions and facility costs', t => {
  const { state } = emptyStudio(t);
  assert.equal(refreshCandidates(state).ok, true);
  const candidate = state.staff.candidates.find(candidate => candidate.role === 'des' && candidate.skill === 3);
  const specialist = recruitEmployee(state, candidate.id).employee;
  assert.ok(specialist);
  const latest = hire(state, 'des');
  latest.name = 'Rin & <Kai>';
  hire(state, 'ops');
  hire(state, 'marketing');
  assert.equal(upgradeFacility(state, 'office').ok, true);
  let html = team();
  assert.match(html, /Designer: 2 \/ 7/);
  assert.match(html, /9\.2 work points \/ week/);
  assert.match(html, /Studio headcount<\/span><b>4 \/ 28/);
  assert.match(html, /Office level 1 · up to 7 employees in each role/);
  assert.match(html, /2% server-cost saving/);
  assert.match(html, /\+1\.5% player acquisition/);
  assert.equal(trainEmployee(state, specialist.id).ok, true);
  const before = JSON.stringify(state), summary = staffSummary(state);
  html = team();
  assert.match(html, /6\.6 work points \/ week/);
  assert.ok(html.includes('Weekly salaries</span><b>' + $f(summary.payroll)));
  assert.ok(html.includes('Weekly facility upkeep</span><b>' + $f(summary.facilityUpkeep)));
  assert.ok(html.includes('Weekly staff and facilities</span><b>' + $f(summary.weeklyCost)));
  assert.ok(html.includes('onclick="confirmDismissStaff(' + latest.id + ')"'));
  assert.ok(html.includes('Dismiss ' + esc(latest.name)));
  assert.doesNotMatch(html, /Rin & <Kai>|hire\('[^']+',-1\)/);
  assert.equal(JSON.stringify(state), before);
});

test('Overview quick hires follow upgraded role limits, total limits and available cash', t => {
  const { state } = emptyStudio(t);
  for (let i = 0; i < 5; i++) hire(state, 'des');
  assert.match(hireButton(team(), 'des'), / disabled/);
  assert.doesNotMatch(hireButton(team(), 'art'), / disabled/);
  assert.equal(upgradeFacility(state, 'office').ok, true);
  assert.doesNotMatch(hireButton(team(), 'des'), / disabled/);
  hire(state, 'des'); hire(state, 'des');
  assert.match(hireButton(team(), 'des'), / disabled/);
  for (const role of ['art', 'eng', 'cm']) for (let i = 0; i < 7; i++) hire(state, role);
  assert.equal(staffSummary(state).headcount, 28);
  for (const role of STAFF_ROLES) assert.match(hireButton(team(), role.id), / disabled/);
  assert.match(team(), /Studio is full\. Upgrade the office/);
  assert.equal(upgradeFacility(state, 'office').ok, true);
  for (const role of STAFF_ROLES) assert.doesNotMatch(hireButton(team(), role.id), / disabled/);
  state.cash = C.fee - 1;
  for (const role of STAFF_ROLES) assert.match(hireButton(team(), role.id), / disabled/);
  state.cash = C.fee;
  assert.doesNotMatch(hireButton(team(), 'ops'), / disabled/);
  assert.equal(hireBaselineEmployee(state, 'ops').ok, true);
  assert.equal(state.cash, 0);
  assert.match(hireButton(team(), 'marketing'), / disabled/);
});

test('Overview named dismissal confirms the selected employee and leaves other staff intact', t => {
  const { state, fields } = emptyStudio(t);
  const first = hire(state, 'des'), latest = hire(state, 'des');
  const cash = state.cash, employees = JSON.stringify(state.staff.employees);
  assert.ok(team().includes('onclick="confirmDismissStaff(' + latest.id + ')"'));
  assert.equal(confirmDismissStaff(latest.id), true);
  assert.ok(fields.get('#md').innerHTML.includes(esc(latest.name)));
  mc(0);
  assert.equal(JSON.stringify(state.staff.employees), employees);
  assert.equal(state.cash, cash);
  assert.equal(confirmDismissStaff(latest.id), true);
  mc(1);
  assert.deepEqual(state.staff.employees.map(employee => employee.id), [first.id]);
  assert.equal(state.st.des, 1);
  assert.equal(staffSummary(state).payroll, 800);
  assert.equal(state.cash, cash);
  assert.ok(team().includes('onclick="confirmDismissStaff(' + first.id + ')"'));
});

test('Research shortcuts explicitly select Research while generic Training keeps its remembered tab', t => {
  const { state, fields } = gameFixture(t);
  selectTrainingTab('staff');
  assert.match(liveScreen(), /onclick="selectTab\('research'\)"/);
  assert.match(rosterCtl(), /Open Overview/, 'a release plan is required before roster commissions');
  assert.doesNotMatch(developmentOverview(), /onclick="selectTab\('training'\)"/);
  assert.match(fields.get('#nav').innerHTML, /onclick="selectDepartment\('hr'\)"/);
  assert.equal(state.ui.trainingTab, 'staff');
  selectTrainingTab('research');
  assert.match(fields.get('#main').innerHTML, /Technology portfolio/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /Weekly recruitment/);
});

test('The application entry point exposes Training navigation and every staff UI action', async t => {
  gameFixture(t, 0);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const events = new Map();
  globalThis.window = { addEventListener: (name, callback) => events.set(name, callback) };
  runtime.mem = null;
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous); else delete globalThis.window;
  });
  await import('../src/main.js?staff-workspace');
  for (const [name, action] of Object.entries({ selectTrainingTab, refreshRecruitment, recruitStaff, startStaffTraining,
    confirmCancelStaffTraining, confirmDismissStaff, upgradeStaffFacility })) {
    assert.equal(window[name], action, name + ' is bound to the actual UI action');
  }
  assert.equal(typeof events.get('pagehide'), 'function');
  assert.equal(runtime.S.ui.trainingTab, 'recruitment');
});
