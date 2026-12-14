import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, hireBaselineEmployee, dismissEmployee } from '../src/studio-staff.js';
import { departmentRoster, migrateOrganizationState, validOrganizationState } from '../src/organization-model.js';
import { manualPlanningReport } from '../src/executive-planning.js';
import { recordManagementDecision, managementHistory, validManagementLegacy } from '../src/management-legacy.js';
import { selectTab, selectTrainingTab, selectSocialTab } from '../src/navigation.js';
import { load } from '../src/storage.js';

test('legacy staff migrate to departments without changing production roles or contributions', t => {
  const { state } = gameFixture(t);
  state.st = { des: 1, art: 1, eng: 1, cm: 1 }; // Keep hiring headroom in this fixture.
  migrateStaffState(state);
  migrateOrganizationState(state);
  assert.equal(validOrganizationState(state), true);
  assert.equal(departmentRoster(state).reduce((n, dept) => n + dept.employees.length, 0),
    state.staff.employees.length);
  assert.ok(departmentRoster(state).find(dept => dept.id === 'development').employees.length > 0);
  const hired = hireBaselineEmployee(state, 'tester');
  assert.equal(hired.ok, true);
  assert.equal(state.organization.assignments[hired.employee.id], 'qa');
  assert.equal(validOrganizationState(state), true);
  assert.equal(dismissEmployee(state, hired.employee.id).ok, true);
  assert.equal(Object.hasOwn(state.organization.assignments, hired.employee.id), false);
  assert.equal(validOrganizationState(state), true);
});

test('planning report is read-only and history records only explicit decisions', t => {
  const { state } = gameFixture(t);
  const before = JSON.stringify(state);
  const report = manualPlanningReport(state, { id: 7, name: 'Version 2',
    contentKeys: ['u:25'], bugFixIds: [4], targetWeek: 40 });
  assert.equal(report.planId, 7);
  assert.equal(report.sections.development[0].key, 'u:25');
  assert.equal(JSON.stringify(state), before);
  const entry = recordManagementDecision(state,
    { kind: 'release-scope', summary: 'Planned Version 2', planId: 7,
      details: { contentKeys: ['u:25'], targetWeek: 40 } });
  assert.equal(entry.actor, 'ceo');
  assert.equal(validManagementLegacy(state), true);
  assert.equal(managementHistory(state)[0].kind, 'release-scope');
});

test('CEO Office and department menu preserve existing destinations and saved navigation', t => {
  const { state, fields, stored } = gameFixture(t, 2);
  selectTab('ceo');
  assert.match(fields.get('#main').innerHTML, /CEO Office/);
  assert.match(fields.get('#nav').innerHTML, /department-nav-dropdown/);
  assert.match(fields.get('#nav').innerHTML, /R&amp;D Lab/);
  assert.match(fields.get('#nav').innerHTML, /Market Research/);
  assert.match(fields.get('#nav').innerHTML, /Social &amp; Community/);
  assert.match(fields.get('#nav').innerHTML, /Quality Assurance/);
  assert.match(fields.get('#nav').innerHTML, /Marketing &amp; Community/);
  assert.match(fields.get('#nav').innerHTML, /Human Resources/);
  selectTrainingTab('staff');
  assert.match(fields.get('#main').innerHTML, /Staff &amp; Careers/);
  assert.equal((fields.get('#main').innerHTML.match(/data-staff-department=/g)||[]).length,6);
  selectSocialTab('watch');
  assert.equal(state.ui.socialTab, 'watch');
  selectTab('ceo');
  assert.equal(JSON.parse(stored.get('gachaTycoon080')).ui.tab, 'ceo');
  assert.equal(load(stored.get('gachaTycoon080')), true);
});

test('migrated organization and management history reject malformed saved state', t => {
  const { state } = gameFixture(t);
  migrateStaffState(state);
  migrateOrganizationState(state);
  recordManagementDecision(state, { kind: 'launch-production',
    summary: 'Started a new game', details: { investment: 50000 } });
  assert.equal(validOrganizationState(state), true);
  assert.equal(validManagementLegacy(state), true);
  state.organization.assignments['999999'] = 'qa';
  assert.equal(validOrganizationState(state), false);
  delete state.organization.assignments['999999'];
  state.managementLegacy.entries[0].day = state.d + 1000;
  assert.equal(validManagementLegacy(state), false);
});
