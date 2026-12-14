import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, roleCapacity, staffPayroll, trainingQuote, dismissEmployee } from '../src/studio-staff.js';
import { validEmployeeWellbeing, migrateEmployeeWellbeing, currentProfile,
  setDepartmentWorkMode, scheduleEmployeeLeave, cancelEmployeeLeave, grantEmployeeBonus,
  advanceEmployeeWellbeingWeek, resolveEmployeeCase, activeWorkRoles } from '../src/employee-wellbeing.js';
import { pendingDecision } from '../src/pending-decision.js';
import { load } from '../src/storage.js';
import { selectTrainingTab } from '../src/navigation.js';

function studio(t, phase = 1) {
  const f = gameFixture(t,phase);
  f.state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(f.state);
  migrateEmployeeWellbeing(f.state);
  const employee = f.state.staff.employees.find(e => e.role === 'eng');
  return { ...f, employee };
}

test('wellbeing migration initializes neutral profiles without affecting previous capacity or wages', t => {
  const { state, employee } = studio(t);
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(roleCapacity(state, 'eng'), 4);
  assert.equal(staffPayroll(state), 3200);
  assert.equal(currentProfile(state, employee).happiness, 70);
  assert.equal(currentProfile(state, employee).fatigue, 10);
  const snapshot = JSON.stringify(state.employeeWellbeing);
  migrateEmployeeWellbeing(state);
  assert.equal(JSON.stringify(state.employeeWellbeing), snapshot, 'migration is idempotent');
});

test('work mode, fatigue and effectiveness affect real production and payroll once', t => {
  const { state, employee } = studio(t);
  state.jobs.work = { need: 100, prog: 0, roles: ['eng'], stages: [{ name: 'Build', need: 100, role: 'eng' }] };
  const baseline = roleCapacity(state, 'eng'), pay = staffPayroll(state);
  assert.equal(setDepartmentWorkMode(state, 'development', 'overtime').ok, true);
  assert.ok(roleCapacity(state, 'eng') > baseline);
  assert.ok(staffPayroll(state) > pay);
  const roles = activeWorkRoles(state);
  assert.equal(roles.has('eng'), true);
  state.d += 7;
  const first = advanceEmployeeWellbeingWeek(state, Math.floor(state.d/7)+1, roles);
  assert.equal(first.ok, true);
  assert.equal(currentProfile(state, employee).fatigue, 19);
  assert.equal(currentProfile(state, employee).happiness, 68);
  const after = JSON.stringify(state.employeeWellbeing);
  assert.equal(advanceEmployeeWellbeingWeek(state, Math.floor(state.d/7)+1, roles).changed, false);
  assert.equal(JSON.stringify(state.employeeWellbeing), after);
  assert.equal(setDepartmentWorkMode(state, 'development', 'recovery').ok, true);
  state.d += 7;
  advanceEmployeeWellbeingWeek(state, Math.floor(state.d/7)+1, roles);
  assert.ok(currentProfile(state, employee).fatigue < 19);
});

test('paid and unpaid leave remove capacity and charge the correct weekly payroll', t => {
  const { state, employee } = studio(t);
  const base = staffPayroll(state);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'annual', 11, 1).ok, true);
  assert.equal(roleCapacity(state, 'eng'), 0);
  assert.equal(staffPayroll(state), base);
  assert.equal(currentProfile(state, employee).leaveBalance, 3);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'annual', 12, 1).ok, false);
  assert.equal(trainingQuote(state, employee.id).ok, false);
  state.d += 7;
  assert.equal(advanceEmployeeWellbeingWeek(state).ok, true);
  assert.equal(currentProfile(state, employee).leave, null);
  assert.ok(roleCapacity(state, 'eng') >= 4, 'paid rest improves morale and never reduces capacity');
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'unpaid', 12, 1).ok, true);
  assert.equal(staffPayroll(state), base - employee.salary);
  assert.equal(roleCapacity(state, 'eng'), 0);
});

test('future leave can be cancelled, but started leave cannot', t => {
  const { state, employee } = studio(t);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'personal', 12, 2).ok, true);
  assert.equal(currentProfile(state, employee).leaveBalance, 2);
  assert.equal(cancelEmployeeLeave(state, employee.id).ok, true);
  assert.equal(currentProfile(state, employee).leaveBalance, 4);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'personal', 11, 1).ok, true);
  assert.equal(cancelEmployeeLeave(state, employee.id).ok, false);
});

test('employee bonus charges real company money and cannot repeat within cooldown', t => {
  const { state, employee } = studio(t);
  const cash = state.cash;
  assert.equal(grantEmployeeBonus(state, employee.id, 1000).ok, true);
  assert.equal(state.cash, cash - 1000);
  assert.ok(currentProfile(state,employee).happiness > 70);
  assert.equal(grantEmployeeBonus(state, employee.id, 1000).ok, false);
  assert.equal(state.cash, cash - 1000);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('critical fatigue generates a bounded, resolvable case and no duplicate weekly decisions', t => {
  const { state, employee } = studio(t);
  currentProfile(state, employee).fatigue = 95;
  state.jobs = { work: { need:100,prog:0,roles:['eng'] } };
  state.d += 7;
  assert.equal(advanceEmployeeWellbeingWeek(state).ok, true);
  const hr = state.employeeWellbeing;
  assert.ok(hr.cases.some(item => item.employeeId === employee.id && item.type === 'burnout'));
  assert.equal(pendingDecision(state)?.kind, 'hr-case');
  const id = hr.cases.find(item=>item.employeeId===employee.id&&item.type==='burnout').id;
  const result = resolveEmployeeCase(state, id, 'rebalance');
  assert.equal(result.ok, true);
  assert.equal(hr.cases.find(item=>item.id===id).status,'resolved');
  assert.equal(resolveEmployeeCase(state, id, 'rebalance').ok, false);
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(dismissEmployee(state, employee.id).ok, true);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('HR workspace routes and save reload preserve new wellbeing state', t => {
  const { state, employee, fields } = studio(t);
  selectTrainingTab('wellbeing');
  const wellbeingHTML = fields.get('#main').innerHTML;
  assert.match(wellbeingHTML, /Employee wellbeing/);
  assert.equal((wellbeingHTML.match(/class="config-frame hr-workmode-card"/g) || []).length, 6);
  assert.equal((wellbeingHTML.match(/class="hr-workmode-heading"/g) || []).length, 6);
  assert.equal((wellbeingHTML.match(/class="hr-workmode-meta"/g) || []).length, 6);
  assert.match(wellbeingHTML, /<label for="hr-mode-development"><b>Game Development &amp; R&amp;D<\/b><\/label><select id="hr-mode-development"/);
  selectTrainingTab('leave');
  assert.match(fields.get('#main').innerHTML, /Leave planner/);
  selectTrainingTab('cases');
  assert.match(fields.get('#main').innerHTML, /HR cases/);
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'annual', 12, 1).ok, true);
  const snapshot = JSON.stringify(state);
  assert.equal(load(snapshot), true);
  assert.equal(state.employeeWellbeing?.version, 1);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('invalid fatigue and malformed leave are rejected by save guard', t => {
  const { state, employee } = studio(t);
  currentProfile(state, employee).fatigue = 250;
  assert.equal(validEmployeeWellbeing(state), false);
  currentProfile(state, employee).fatigue = 10;
  assert.equal(scheduleEmployeeLeave(state, employee.id, 'annual', 12, 1).ok, true);
  currentProfile(state, employee).leave.endWeek = 8;
  assert.equal(validEmployeeWellbeing(state), false);
});
