import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState, refreshCandidates, hireBaselineEmployee, recruitEmployee,
  staffSummary, staffPayroll, trainEmployee, upgradeFacility } from '../src/studio-staff.js';
import { recordFinance } from '../src/finance-model.js';
import { weeklyPlatformFees, financeTeamSupport } from '../src/platform-fees.js';
import { appointManager, hireManagerCandidate, removeManager, trainManager } from '../src/department-managers.js';
import { startSecondGame, moveEmployee } from '../src/game-portfolio.js';
import { swapTitles, otherTitle } from '../src/portfolio-state.js';
import { departmentMetrics } from '../src/department-dashboard.js';
import { selectManagerDepartment } from '../src/manager-ui.js';
import { staffScreen, recruitmentScreen } from '../src/staff-ui.js';
import { parseGameSave } from '../src/storage.js';
import { splitSave, assembleSave } from '../src/cloud-sections.js';

function studio(t) {
  const {state,fields}=gameFixture(t);
  migrateStaffState(state);
  assert.equal(refreshCandidates(state).ok,true);
  return {state,fields};
}
const reload = state => parseGameSave(JSON.stringify(state));
const candidates = state => state.staff.candidates.filter(c=>c.role==='finance');

test('old offices get their expanded capacity and existing boards gain Finance exactly once',t=>{
  const {state}=studio(t);
  state.staff.facilities.office=3;
  state.staff.candidates=state.staff.candidates.filter(c=>c.role!=='finance');
  delete state.staff.candidatePoolVersion;
  const before=structuredClone(state.staff.candidates);
  const next=reload(state);
  assert.equal(staffSummary(next).headcountLimit,100);
  assert.equal(staffSummary(next).roleLimit,25);
  assert.equal(next.cash,state.cash);
  assert.deepEqual(next.staff.candidates.slice(0,before.length),before);
  assert.deepEqual(candidates(next).map(c=>c.skill),[1,2,3]);
  for(const applicant of candidates(next)) assert.equal(recruitEmployee(next,applicant.id).ok,true);
  assert.equal(candidates(reload(next)).length,0);
  assert.equal(refreshCandidates(next).ok,false);
  next.d+=7;
  assert.equal(refreshCandidates(next).ok,true);
  assert.equal(candidates(next).length,3);
});

test('Finance specialists pay salaries, reduce only processing costs and can be promoted',t=>{
  const {state:s}=studio(t);
  s.cash+=100000;
  recordFinance(s,100000,'revenue','Base game sales','Test sales');
  const payroll=staffPayroll(s), cash=s.cash;
  assert.equal(weeklyPlatformFees(s),22000);
  assert.match(recruitmentScreen(),/Finance specialist/);
  const hire=recruitEmployee(s,candidates(s)[2].id);
  assert.ok(hire.ok,hire.error);
  const id=hire.employee.id;
  assert.equal(s.cash,cash-hire.cost);
  assert.equal(s.organization.assignments[id],'finance');
  assert.equal(staffPayroll(s),payroll+1200);
  assert.equal(weeklyPlatformFees(s),21550);
  const revenue=s.finance.entries.find(e=>e.kind==='revenue').amount;
  assert.equal(revenue,100000);
  assert.ok(appointManager(s,'finance',id).ok);
  assert.ok(staffPayroll(s)>payroll+1200);
  assert.match(staffScreen(),/Finance manager/);
  assert.equal(financeTeamSupport(s).managerBps,30);
  assert.ok(weeklyPlatformFees(s)<21550);
  assert.ok(trainManager(s,'finance','expertise').ok);
  assert.equal(financeTeamSupport(s).managerBps,40);
  assert.equal(reload(s).organization.managerIds.finance,id);
  assert.ok(trainEmployee(s,id).ok);
  assert.equal(financeTeamSupport(s).managerBps,0);
  assert.ok(weeklyPlatformFees(s)>21550);
  assert.ok(removeManager(s,'finance').ok);
  assert.equal(staffPayroll(s),payroll+1200);
});

test('the Finance appointment dialog and hiring rules agree on candidates and the one-head limit',t=>{
  const {state:s,fields}=studio(t);
  const applicant=candidates(s)[2], engineer=s.staff.candidates.find(c=>c.role==='eng');
  assert.ok(selectManagerDepartment('finance'));
  const dialog=fields.get('#md').innerHTML;
  assert.match(dialog,/Hire Finance manager/);
  assert.ok(dialog.includes(applicant.name));
  assert.ok(!dialog.includes(engineer.name));
  const before=structuredClone(s);
  assert.equal(hireManagerCandidate(s,'finance',engineer.id).ok,false);
  assert.deepEqual(s,before);
  const hire=hireManagerCandidate(s,'finance',applicant.id);
  assert.ok(hire.ok,hire.error);
  assert.equal(hire.employee.role,'finance');
  assert.equal(s.cash,before.cash-applicant.fee);
  assert.equal(hireManagerCandidate(s,'finance',candidates(s)[0].id).ok,false);
  assert.equal(s.cash,before.cash-applicant.fee);
  const head=s.organization.managerProfiles[hire.employee.id];
  assert.equal(head.source,'hire');
  assert.equal(departmentMetrics(s,'finance').manager,hire.employee.name);
  assert.equal(departmentMetrics(s,'finance').details.find(([k])=>k==='Platform fee rate')[1],
    financeTeamSupport(s).rateLabel+' of game sales');
});

test('office upgrades and Finance discounts stay with the selected game through transfers and cloud saves',t=>{
  const {state:s}=studio(t);
  assert.equal(startSecondGame(s,{n:'Moonrise',logo:'🌊',col:'#147af0'}),'');
  s.ph=3;
  assert.ok(upgradeFacility(s,'office').ok);
  assert.equal(staffSummary(s).headcountLimit,60);
  assert.equal(staffSummary(otherTitle(s)).headcountLimit,40);
  const person=hireBaselineEmployee(s,'finance').employee;
  for(let i=0;i<2;i++) {
    s.cash+=100000;
    recordFinance(s,100000,'revenue','Gacha purchases','Game sales');
    swapTitles(s);
  }
  assert.equal(weeklyPlatformFees(s),21850);
  assert.equal(weeklyPlatformFees(otherTitle(s)),22000);
  assert.equal(moveEmployee(s,2,person.id),'');
  const saved=reload(assembleSave(splitSave(JSON.parse(JSON.stringify(s)))));
  assert.equal(weeklyPlatformFees(saved),22000);
  assert.equal(weeklyPlatformFees(otherTitle(saved)),21850);
  assert.equal(saved.otherGame.organization.assignments[person.id],'finance');
});

test('a 240-person office survives saving, enforces maximums and caps platform savings at two points',t=>{
  const {state:s}=gameFixture(t);
  s.st={des:60,eng:60,art:60,cm:0};
  migrateStaffState(s);
  for(let i=1;i<=10;i++) assert.equal(upgradeFacility(s,'office').level,i);
  const first=hireBaselineEmployee(s,'finance');
  assert.ok(first.ok,first.error);
  assert.ok(appointManager(s,'finance',first.employee.id).ok);
  for(let i=2;i<=5;i++){
    s.d+=56;
    assert.ok(trainManager(s,'finance','expertise').ok);
  }
  for(let i=1;i<60;i++) assert.ok(hireBaselineEmployee(s,'finance').ok);
  assert.equal(financeTeamSupport(s).rate,.20);
  const before=s.cash;
  assert.match(hireBaselineEmployee(s,'cm').error,/maximum level/);
  assert.equal(upgradeFacility(s,'office').ok,false);
  assert.equal(s.cash,before);
  const restored=reload(s);
  const team=staffSummary(restored);
  assert.equal(team.headcount,240);
  assert.equal(team.headcountLimit,240);
  assert.equal(team.roleLimit,60);
  assert.equal(team.counts.finance,60);
  assert.equal(financeTeamSupport(restored).rate,.20);
});
