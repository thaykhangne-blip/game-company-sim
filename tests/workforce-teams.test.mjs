import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateStaffState, hireBaselineEmployee, roleCapacity, staffSummary } from '../src/studio-staff.js';
import { migrateEmployeeWellbeing, currentProfile, setDepartmentWorkMode,
  advanceEmployeeWellbeingWeek } from '../src/employee-wellbeing.js';
import { migrateWorkforce, validWorkforce, teamOf, teamWorkFraction,
  hireIntern, endInternship, setOutsourcing, internCapacity, outsourcedCapacity,
  prepareWorkforceWeek, workforceSummary } from '../src/workforce-teams.js';

function studio(workers=4) {
  const state={d:0,ph:3,g:{n:'Team simulator'},cash:1000000,
    st:{des:0,art:0,eng:0,cm:0},jobs:{},q:{}};
  migrateStaffState(state);
  for(let i=0;i<workers;i++)assert.equal(hireBaselineEmployee(state,'eng').ok,true);
  migrateEmployeeWellbeing(state);migrateWorkforce(state);
  return state;
}
test('legacy saves accept teams as optional and migrate without changing employees',()=>{
  const state={d:42,ph:3,cash:900000,st:{des:2,art:1,eng:3,cm:2},g:{n:'Legacy'}};
  migrateStaffState(state);
  assert.equal(validWorkforce(state),true);
  const original=structuredClone(state.staff.employees);
  migrateWorkforce(state);
  assert.deepEqual(state.staff.employees,original);
  assert.equal(validWorkforce(state),true);
  const snapshot=JSON.stringify(state.workforce);
  migrateWorkforce(state);
  assert.equal(JSON.stringify(state.workforce),snapshot);
});
test('teams split by function and take turns without removing the other team contribution',()=>{
  const state=studio(4),members=state.staff.employees;
  assert.deepEqual(members.map(e=>teamOf(state,e)),['A','B','A','B']);
  assert.equal(roleCapacity(state,'eng'),11.6);
  assert.deepEqual(members.map(e=>teamWorkFraction(state,e)),[.45,1,.45,1]);
  state.d=7;
  assert.deepEqual(members.map(e=>teamWorkFraction(state,e)),[1,.45,1,.45]);
  assert.equal(roleCapacity(state,'eng'),11.6);
  assert.equal(workforceSummary(state).roles.find(r=>r.role==='eng').active,'A');
  assert.equal(staffSummary(state).headcountLimit,40);
  assert.equal(staffSummary(state).roleLimit,10);
});
test('reserve squads recover during crunch while the duty team remains productive',()=>{
  const state=studio(4);
  state.jobs.build={need:100,prog:0,roles:['eng']};
  assert.equal(setDepartmentWorkMode(state,'development','crunch').ok,true);
  const before=state.staff.employees.map(e=>currentProfile(state,e).fatigue);
  state.d=7;
  assert.equal(advanceEmployeeWellbeingWeek(state,2,new Set(['eng'])).ok,true);
  const after=state.staff.employees.map(e=>currentProfile(state,e).fatigue);
  assert.ok(after[0]>before[0]);
  assert.ok(after[1]<before[1]);
  assert.ok(after[2]>before[2]);
  assert.ok(after[3]<before[3]);
});
test('interns supply bounded team capacity and are paid once per week, then graduate',()=>{
  const state=studio(2);
  assert.equal(setOutsourcing(state,'off').ok,true);
  const amount=state.cash,base=roleCapacity(state,'eng');
  const hired=hireIntern(state,'eng');
  assert.equal(hired.ok,true);
  assert.equal(hired.intern.endWeek,12);
  assert.ok(roleCapacity(state,'eng')>base);
  assert.equal(validWorkforce(state),true);
  const spent=prepareWorkforceWeek(state,{});
  assert.equal(spent.stipends,400);
  assert.equal(spent.outsourcingCost,0);
  assert.equal(prepareWorkforceWeek(state,{}).changed,false);
  assert.equal(state.cash,amount-600-400);
  assert.ok(internCapacity(state,'eng')>0);
  for(let week=2;week<=13;week++){
    state.d=(week-1)*7;
    assert.equal(prepareWorkforceWeek(state,{}).ok,true);
  }
  assert.equal(state.workforce.interns.length,0);
  assert.equal(state.workforce.completedInternships,1);
  assert.equal(validWorkforce(state),true);
});
test('contractors cover urgent backlogs without repeating expense or adding employees',()=>{
  const state=studio(3),staffCount=state.staff.employees.length;
  state.jobs.work={need:800,prog:0,roles:['eng'],releaseManaged:true};
  state.releasePlans=[{status:'draft',targetWeek:3}];
  const amount=state.cash;
  const capacity={eng:{base:10,live:26}};
  const result=prepareWorkforceWeek(state,capacity);
  assert.equal(result.ok,true);
  assert.equal(result.outsourced,1);
  assert.ok(result.outsourcingCost>0);
  assert.ok(outsourcedCapacity(state,'eng')>0);
  assert.equal(state.staff.employees.length,staffCount);
  assert.equal(state.cash,amount-result.outsourcingCost);
  assert.equal(prepareWorkforceWeek(state,capacity).changed,false);
  assert.equal(validWorkforce(state),true);
  state.d=7;
  assert.equal(outsourcedCapacity(state,'eng'),0,'contracts cannot bleed into next week');
});
test('unaffordable contracting is skipped and an ended internship stops contributing',()=>{
  const state=studio(2);
  const hired=hireIntern(state,'eng');
  assert.equal(hired.ok,true);
  assert.equal(endInternship(state,hired.intern.id).ok,true);
  assert.equal(internCapacity(state,'eng'),0);
  assert.equal(validWorkforce(state),true);
  state.cash=1000;
  state.jobs.work={need:1000,prog:0,roles:['eng']};
  const result=prepareWorkforceWeek(state,{eng:{base:5,live:12}});
  assert.equal(result.outsourcingCost,0);
  assert.equal(outsourcedCapacity(state,'eng'),0);
});
