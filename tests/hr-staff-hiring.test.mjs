import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { STAFF_ROLES, migrateStaffState, validStaffState, refreshCandidates,
  hireBaselineEmployee, recruitEmployee, staffPayroll } from '../src/studio-staff.js';
import { departmentRoster, managerHeadFor, migrateOrganizationState,
  validOrganizationState } from '../src/organization-model.js';
import { managerCandidateQuote, appointManager, hireManagerCandidate,
  removeManager } from '../src/department-managers.js';
import { hrTeamSupport, migrateEmployeeWellbeing, advanceEmployeeWellbeingWeek,
  validEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { staffScreen, recruitmentScreen } from '../src/staff-ui.js';
import { selectManagerDepartment } from '../src/manager-ui.js';
import { load } from '../src/storage.js';

function studio(t) {
  const {state,fields}=gameFixture(t,1);
  migrateStaffState(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  return {state,fields};
}

test('HR specialist is recruitable, paid and assigned to Human Resources',t=>{
  const {state}=studio(t);
  assert.ok(STAFF_ROLES.some(role=>role.id==='hr'&&!role.production));
  const before=staffPayroll(state),cash=state.cash;
  assert.equal(refreshCandidates(state).ok,true);
  const applicants=state.staff.candidates.filter(c=>c.role==='hr');
  assert.deepEqual(applicants.map(c=>c.skill),[1,2,3]);
  assert.match(recruitmentScreen(),/HR specialist/);
  const recruited=recruitEmployee(state,applicants[2].id);
  assert.equal(recruited.ok,true,recruited.error);
  assert.equal(recruited.employee.role,'hr');
  assert.equal(state.organization.assignments[recruited.employee.id],'hr');
  assert.equal(departmentRoster(state).find(d=>d.id==='hr').employees.length,1);
  assert.equal(staffPayroll(state),before+recruited.employee.salary);
  assert.equal(state.cash,cash-recruited.cost);
  assert.match(staffScreen(),/HR specialist/);
  assert.equal(validStaffState(state),true);
  assert.equal(validOrganizationState(state),true);
  assert.equal(validEmployeeWellbeing(state),true);
});

test('HR manager can be promoted or recruited only from the HR talent pool',t=>{
  const {state,fields}=studio(t);
  assert.equal(refreshCandidates(state).ok,true);
  const designer=state.staff.candidates.find(c=>c.role==='des');
  const hrCandidate=state.staff.candidates.find(c=>c.role==='hr'&&c.skill===3);
  const cash=state.cash;
  assert.equal(hireManagerCandidate(state,'hr',designer.id).ok,false);
  assert.equal(state.cash,cash,'invalid manager candidate cannot charge cash');
  assert.equal(hireManagerCandidate(state,'hr',hrCandidate.id).ok,true);
  const manager=managerHeadFor(state,'hr');
  assert.equal(manager.employee.role,'hr');
  assert.equal(manager.employee.id,state.organization.managerIds.hr);
  assert.ok(manager.profile.management>=1);
  assert.equal(validStaffState(state),true);
  assert.equal(validOrganizationState(state),true);
  assert.equal(hireManagerCandidate(state,'hr',designer.id).ok,false);
  assert.equal(removeManager(state,'hr').ok,true);
  assert.equal(managerHeadFor(state,'hr'),null);
  assert.equal(appointManager(state,'hr',manager.employee.id).ok,true);
  assert.equal(managerHeadFor(state,'hr').employee.id,manager.employee.id);
  assert.equal(validOrganizationState(state),true);
  // Appointment dialog offers only candidates with an HR specialization.
  assert.equal(removeManager(state,'hr').ok,true);
  assert.equal(selectManagerDepartment('hr'),true);
  const dialog=fields.get('#md').innerHTML;
  assert.match(dialog,/manager-hire-hr/);
  assert.doesNotMatch(dialog,/ · des · /);
});

test('HR staff mildly improve wellbeing, and an HR manager boosts support',t=>{
  const {state}=studio(t);
  const baseline=structuredClone(state);
  const hr=hireBaselineEmployee(state,'hr');
  assert.equal(hr.ok,true);
  const support=hrTeamSupport(state);
  assert.ok(support.fatigueRecovery>0);
  assert.equal(hrTeamSupport(baseline).fatigueRecovery,0);
  const lead=appointManager(state,'hr',hr.employee.id);
  assert.equal(lead.ok,true,lead.error);
  assert.ok(hrTeamSupport(state).capacity>0);
  baseline.d+=7;state.d+=7;
  const comparisonId=baseline.staff.employees[0].id;
  const first=advanceEmployeeWellbeingWeek(baseline);
  const second=advanceEmployeeWellbeingWeek(state);
  assert.equal(first.ok,true);
  assert.equal(second.ok,true);
  const a=baseline.employeeWellbeing.employees[comparisonId];
  const b=state.employeeWellbeing.employees[comparisonId];
  assert.ok(b.fatigue<=a.fatigue);
  assert.ok(b.happiness>=a.happiness);
  assert.equal(validEmployeeWellbeing(state),true);
});

test('older candidate boards gain HR applicants once without rerolling incumbents',t=>{
  const {state}=studio(t);
  assert.equal(refreshCandidates(state).ok,true);
  const original=state.staff.candidates.filter(c=>c.role!=='hr');
  state.staff.candidates=original.slice();
  delete state.staff.candidatePoolVersion;
  const existingIds=original.map(c=>c.id);
  const beforeCash=state.cash;
  migrateStaffState(state);
  assert.deepEqual(state.staff.candidates.slice(0,original.length),original);
  assert.deepEqual(state.staff.candidates.slice(0,original.length).map(c=>c.id),existingIds);
  assert.deepEqual(state.staff.candidates.filter(c=>c.role==='hr').map(c=>c.skill),[1,2,3]);
  assert.equal(validStaffState(state),true);
  const result=JSON.stringify(state.staff.candidates);
  migrateStaffState(state);
  assert.equal(JSON.stringify(state.staff.candidates),result);
  assert.equal(state.cash,beforeCash);
  assert.equal(load(JSON.stringify(state)),true,'recruitment migration survives save import');
  assert.equal(runtime.S.staff.candidates.filter(c=>c.role==='hr').length,3);
  assert.equal(validOrganizationState(runtime.S),true);
});
