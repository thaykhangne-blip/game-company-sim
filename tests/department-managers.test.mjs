import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, staffPayroll, roleCapacity, refreshCandidates,
  dismissEmployee } from '../src/studio-staff.js';
import { migrateOrganizationState, managerHeadFor, validOrganizationState,
  managerWeeklyAllowance } from '../src/organization-model.js';
import { appointManager, hireManagerCandidate, removeManager, trainManager,
  managementCoverage } from '../src/department-managers.js';
import { managerPlanningAdvice, managerTargetFeedback } from '../src/manager-proposals.js';
import { migrateExecutivePlanning, manualPlanningReport, approveExecutivePlan,
  saveExecutiveDirectives } from '../src/executive-planning.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { validManagementLegacy } from '../src/management-legacy.js';

function setup(t) {
  const { state }=gameFixture(t);
  state.st={des:2,art:1,eng:1,cm:1};
  migrateStaffState(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  return state;
}
test('six departments remain playable without a manager, with no retroactive salary change', t => {
  const state=setup(t);
  const before=staffPayroll(state);
  const report=manualPlanningReport(state);
  assert.equal(report.management.sections.length,6);
  assert.ok(report.management.sections.every(section => section.owner === 'ceo'));
  assert.equal(staffPayroll(state),before);
  assert.equal(validOrganizationState(state),true);
});
test('promoted department heads cost real money, retain roles and reduce specialist capacity', t => {
  const state=setup(t);
  const employee=state.staff.employees.find(e => e.role === 'des');
  const beforeCash=state.cash, beforePayroll=staffPayroll(state);
  const beforeCapacity=roleCapacity(state,'des');
  const promoted=appointManager(state,'development',employee.id);
  assert.equal(promoted.ok,true,promoted.error);
  assert.equal(state.cash,beforeCash-promoted.fee);
  assert.ok(staffPayroll(state)>beforePayroll);
  assert.ok(roleCapacity(state,'des')<beforeCapacity);
  assert.ok(managerWeeklyAllowance(state,employee)>0);
  assert.equal(appointManager(state,'development',employee.id).ok,false);
  assert.equal(appointManager(state,'qa',employee.id).ok,false);
  assert.equal(managerHeadFor(state,'development').employee.id,employee.id);
  assert.equal(validOrganizationState(state),true);
  const removed=removeManager(state,'development');
  assert.equal(removed.ok,true);
  assert.equal(state.staff.employees.find(e=>e.id===employee.id).role,'des');
  assert.equal(staffPayroll(state),beforePayroll);
  assert.ok(roleCapacity(state,'des') >= beforeCapacity,
    'specialist capacity returns; morale earned during appointment is retained');
  assert.equal(validOrganizationState(state),true);
});
test('head may be hired through canonical recruitment, cannot duplicate, and has succession', t => {
  const state=setup(t);
  assert.equal(refreshCandidates(state).ok,true);
  const candidate=state.staff.candidates.find(e=>e.role==='finance');
  const funds=state.cash;
  const result=hireManagerCandidate(state,'finance',candidate.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(state.cash,funds-result.fee);
  assert.equal(result.employee.role,'finance');
  assert.equal(state.organization.assignments[result.employee.id],'finance');
  assert.equal(result.employee.id,state.organization.managerIds.finance);
  assert.equal(hireManagerCandidate(state,'finance',candidate.id).ok,false);
  assert.equal(dismissEmployee(state,result.employee.id).ok,true);
  assert.equal(state.organization.managerIds.finance,null);
  assert.equal(Object.keys(state.organization.managerProfiles).length,0);
  assert.equal(validOrganizationState(state),true);
});
test('leave and coaching do not remove management records or create free capacity', t => {
  const state=setup(t);
  const employee=state.staff.employees[0];
  assert.equal(appointManager(state,'development',employee.id).ok,true);
  assert.equal(trainManager(state,'development','leadership').ok,true);
  assert.equal(trainManager(state,'development','leadership').ok,false,'coaching cooldown');
  state.employeeWellbeing.employees[employee.id].leave={
    type:'paid',startWeek:11,endWeek:11,weeks:1,approvedWeek:11
  };
  assert.equal(managementCoverage(state,'development').available,false);
  assert.equal(managerHeadFor(state,'development').employee.id,employee.id);
});
test('mixed reports keep CEO-owned sections and history cannot override directives', t => {
  const state=setup(t);
  migrateExecutivePlanning(state);
  const created=createUpdatePlan(state,'New live update','major','minor',20);
  assert.equal(created.ok,true,created.error);
  const plan=created.plan;
  const employee=state.staff.employees[0];
  assert.equal(appointManager(state,'development',employee.id).ok,true);
  const before=JSON.stringify(state);
  const report=manualPlanningReport(state,plan);
  assert.equal(JSON.stringify(state),before,'preview never alters state');
  assert.equal(report.management.sections.find(s=>s.id==='development').owner,'manager');
  assert.equal(report.management.sections.find(s=>s.id==='marketing').owner,'ceo');
  const proposal=plan.executive.managerPlan.entries.find(row=>row.key==='features');
  assert.equal(proposal.baseline,1);
  assert.equal(report.directives.targets.features,proposal.recommended);
  assert.notEqual(proposal.recommended,proposal.baseline);
  assert.equal(managerTargetFeedback(state,plan.id,'development','features','accept').ok,true);
  assert.equal(validManagementLegacy(state),true);
  const revision=saveExecutiveDirectives(state,{...plan.executive.directives,
    targets:{...plan.executive.directives.targets,features:proposal.baseline}},plan.id);
  assert.equal(revision.ok,true,revision.error);
  assert.equal(manualPlanningReport(state,plan).directives.targets.features,proposal.baseline);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(plan.executive.approvedReport.management.sections.find(s=>s.id==='development').owner,'manager');
  assert.equal(validOrganizationState(state),true);
});
