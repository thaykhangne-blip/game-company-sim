import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState, salaryFor, staffPayroll, refreshCandidates, recruitEmployee, hireBaselineEmployee, dismissEmployee } from '../src/studio-staff.js';
import { pay } from '../src/development.js';
import { week } from '../src/simulation.js';
import { weeklyBenefitsCost, CAREER_LEVELS } from '../src/hr-careers.js';
import { validEmployeeWellbeing, migrateEmployeeWellbeing, currentProfile, advanceEmployeeWellbeingWeek,
  promoteEmployeeCareer, coachEmployeeCareer, offerEmployeeRetention, setStudioBenefits,
  employeeProgress, scheduleEmployeeLeave, leaveCoverageForecast, resolveEmployeeCase } from '../src/employee-wellbeing.js';
import { load } from '../src/storage.js';
import { selectTrainingTab } from '../src/navigation.js';

function studio(t) {
  const f = gameFixture(t, 1);
  f.state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(f.state);
  migrateEmployeeWellbeing(f.state);
  const engineer = f.state.staff.employees.find(e => e.role === 'eng');
  return { ...f, engineer };
}

test('promotion changes real salary and cash without modifying the old skill salary schema', t => {
  const { state, engineer } = studio(t);
  engineer.skill = 2;
  engineer.salary = salaryFor(2);
  engineer.hiredWeek = 1;
  state.d = 140; // Week 21: enough tenure for Specialist.
  const prevPay = staffPayroll(state), before = state.cash;
  const quote = employeeProgress(state, engineer.id);
  assert.equal(quote.ok, true);
  assert.equal(quote.next.id, 'specialist');
  const promoted = promoteEmployeeCareer(state, engineer.id);
  assert.equal(promoted.ok, true, promoted.error);
  assert.equal(state.cash, before - 1500);
  assert.ok(state.finance.entries.some(entry => entry.category === 'Staff promotion' && entry.amount === -1500),
    'promotion must create a recognized finance expense');
  assert.equal(engineer.salary, salaryFor(2), 'skill-based salary is not overwritten by grade');
  assert.equal(staffPayroll(state), prevPay + CAREER_LEVELS[1].allowance);
  assert.equal(currentProfile(state, engineer).careerLevel, 1);
  assert.equal(promoteEmployeeCareer(state, engineer.id).ok, false);
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(dismissEmployee(state, engineer.id).ok, true);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('direct hires receive a bounded onboarding period without artificial production penalties', t => {
  const { state } = studio(t);
  const direct = hireBaselineEmployee(state, 'ops');
  assert.equal(direct.ok, true, direct.error);
  const profile = currentProfile(state, direct.employee);
  const week = Math.floor(state.d / 7) + 1;
  assert.equal(profile.onboardingUntilWeek, week + 3);
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(dismissEmployee(state, direct.employee.id).ok, true);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('mentorship has a cooldown, improves retention and finishes new-hire onboarding', t => {
  const { state } = studio(t);
  assert.equal(refreshCandidates(state, () => .33).ok, true);
  const candidate = state.staff.candidates.find(c => c.role === 'marketing');
  const hired = recruitEmployee(state, candidate.id);
  assert.equal(hired.ok, true, hired.error);
  const profile = currentProfile(state, hired.employee);
  const week = Math.floor(state.d/7) + 1;
  assert.equal(profile.onboardingUntilWeek, week + 3);
  const cash = state.cash;
  const taught = coachEmployeeCareer(state, hired.employee.id);
  assert.equal(taught.ok, true, taught.error);
  assert.equal(state.cash, cash - 650);
  assert.ok(state.finance.entries.some(entry => entry.category === 'Staff development' && entry.amount === -650),
    'mentorship must be tracked separately from payroll');
  assert.equal(profile.onboardingUntilWeek, week);
  assert.ok(profile.happiness > 70);
  assert.equal(coachEmployeeCareer(state, hired.employee.id).ok, false);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('benefits have a real expense, cooldown and improve leave accrual and recovery', t => {
  const { state, engineer } = studio(t);
  const baseCost = pay(), salary = staffPayroll(state);
  assert.equal(weeklyBenefitsCost(state), 0);
  assert.equal(setStudioBenefits(state, 'standard').ok, true);
  assert.equal(weeklyBenefitsCost(state), Math.round(salary * .04));
  assert.equal(pay(), baseCost + weeklyBenefitsCost(state));
  assert.equal(setStudioBenefits(state, 'generous').ok, false);
  const profile = currentProfile(state, engineer);
  profile.leaveBalance = 0;
  state.d = 7 * 48; // First annual accrual: start of week 49.
  const result = advanceEmployeeWellbeingWeek(state, 49, new Set(['eng']));
  assert.equal(result.ok, true);
  assert.equal(profile.leaveBalance, 5);
  assert.ok(profile.happiness >= 70);
  assert.ok(profile.fatigue <= 10);
  assert.equal(validEmployeeWellbeing(state), true);
  assert.equal(setStudioBenefits(state, 'generous').ok, true);
  assert.equal(weeklyBenefitsCost(state), Math.round(salary * .08));
  assert.equal(validEmployeeWellbeing(state), true);
});

test('family leave is paid without using vacation balance and appears in read-only forecasts', t => {
  const { state, engineer } = studio(t);
  const initial = JSON.stringify(state);
  const forecast = leaveCoverageForecast(state, 4);
  assert.equal(JSON.stringify(state), initial, 'forecast has no side effects');
  assert.equal(forecast.length, 4);
  const originalPay = staffPayroll(state);
  assert.equal(scheduleEmployeeLeave(state, engineer.id, 'family', 12, 2).ok, true);
  assert.equal(currentProfile(state, engineer).leaveBalance, 4);
  assert.equal(staffPayroll(state), originalPay, 'planned future leave does not cost money early');
  const future = leaveCoverageForecast(state, 4).find(entry => entry.week === 12);
  assert.equal(future.teams.find(team => team.departmentId === 'development').available, 2,
    'one of three development workers is absent in the forecast');
  state.d += 7;
  assert.equal(staffPayroll(state), originalPay, 'family leave is paid');
  assert.equal(validEmployeeWellbeing(state), true);
});

test('retention risks produce meaningful cases and a real resignation after notice', t => {
  const { state, engineer } = studio(t);
  const profile = currentProfile(state, engineer);
  profile.happiness = 12;
  profile.loyalty = 8;
  profile.riskWeeks = 3;
  state.d += 7;
  const first = advanceEmployeeWellbeingWeek(state, 12, new Set(['eng']));
  assert.equal(first.ok, true);
  const concern = state.employeeWellbeing.cases.find(c =>
    c.employeeId === engineer.id && c.type === 'retention' && c.status === 'open');
  assert.ok(concern, 'employee raises a retention concern');
  const before = state.cash;
  assert.equal(resolveEmployeeCase(state, concern.id, 'retention').ok, true);
  assert.equal(state.cash, before - 2400);
  assert.ok(state.finance.entries.some(entry => entry.category === 'Staff retention' && entry.amount === -2400),
    'retention package is visible in the real ledger');
  assert.equal(profile.noticeUntilWeek, null);
  assert.equal(profile.riskWeeks, 0);
  assert.ok(profile.loyalty >= 30);

  // A second employee with an unresolved retention problem can decide to leave.
  const artist = state.staff.employees.find(e => e.role === 'art');
  const artistProfile = currentProfile(state, artist);
  artistProfile.happiness = 10;
  artistProfile.loyalty = 9;
  artistProfile.riskWeeks = 3;
  state.d += 7;
  advanceEmployeeWellbeingWeek(state, 13, new Set(['art']));
  const caseToExit = state.employeeWellbeing.cases.find(c => c.employeeId === artist.id &&
    c.status === 'open');
  assert.equal(resolveEmployeeCase(state, caseToExit.id, 'accept-departure').ok, true);
  assert.equal(artistProfile.noticeUntilWeek, 16);
  let leaving = [];
  for (const week of [14, 15, 16]) {
    state.d = 7 * (week - 1);
    leaving = advanceEmployeeWellbeingWeek(state, week, new Set(['art'])).departures || [];
  }
  assert.deepEqual(leaving, [artist.id]);
  assert.equal(dismissEmployee(state, artist.id).ok, true);
  assert.equal(validEmployeeWellbeing(state), true);
});

test('balanced studio remains viable for multiple in-game years without involuntary churn', t => {
  const { state, engineer } = studio(t);
  for (let week = 12; week <= 160; week++) {
    state.d = 7 * (week - 1);
    const advanced = advanceEmployeeWellbeingWeek(state, week, new Set(['eng']));
    assert.equal(advanced.ok, true, 'week ' + week);
    assert.deepEqual(advanced.departures, [], 'no spontaneous departures under balanced work');
    assert.equal(validEmployeeWellbeing(state), true, 'save remains valid in week ' + week);
  }
  assert.equal(currentProfile(state, engineer).fatigue, 0);
  assert.ok(currentProfile(state, engineer).happiness >= 65);
  assert.equal(state.employeeWellbeing.cases.filter(c => c.status === 'open').length, 0);
});

test('benefits are charged exactly once in a real weekly simulation and classified in Finance', t => {
  const { state } = studio(t);
  assert.equal(setStudioBenefits(state, 'standard').ok, true);
  const cost = weeklyBenefitsCost(state);
  assert.ok(cost > 0);
  const before = state.cash;
  const payroll = staffPayroll(state);
  state.d = 77; // Begin week 12; one elapsed payroll boundary.
  state.lastProcessedWeek = 11;
  assert.equal(week(), true);
  assert.equal(state.cash, before - payroll - cost);
  const charges = state.finance.entries.filter(entry =>
    entry.category === 'Staff benefits' && entry.day === 77);
  assert.equal(charges.length, 1);
  assert.equal(charges[0].amount, -cost);
  assert.equal(week(), false, 'the same week cannot run payroll twice');
  assert.equal(state.finance.entries.filter(entry => entry.category === 'Staff benefits').length, 1);
});

test('existing v0.14.1 wellbeing snapshots migrate in place without fabricating decisions', t => {
  const { state, engineer } = studio(t);
  const profile = state.employeeWellbeing.employees[engineer.id];
  delete state.employeeWellbeing.benefitPlan;
  delete state.employeeWellbeing.benefitChangedWeek;
  for (const key of ['careerLevel','careerStartedWeek','lastPromotionWeek','lastCoachingWeek',
    'lastRetentionWeek','onboardingUntilWeek','riskWeeks','noticeUntilWeek']) delete profile[key];
  const old = JSON.stringify(state);
  assert.equal(validEmployeeWellbeing(state), true, 'old HR snapshot remains accepted');
  assert.equal(load(old), true);
  const restored = runtime.S, migratedProfile = restored.employeeWellbeing.employees[engineer.id];
  assert.equal(restored.employeeWellbeing.benefitPlan, 'basic');
  assert.equal(migratedProfile.careerLevel, 0);
  assert.equal(migratedProfile.riskWeeks, 0);
  const cloned = JSON.stringify(restored.employeeWellbeing);
  migrateEmployeeWellbeing(restored);
  assert.equal(JSON.stringify(restored.employeeWellbeing), cloned);
  assert.equal(validEmployeeWellbeing(restored), true);
});

test('invalid career fields and unknown benefit plans cannot be stored', t => {
  const { state, engineer } = studio(t);
  const profile = currentProfile(state, engineer);
  profile.careerLevel = 99;
  assert.equal(validEmployeeWellbeing(state), false);
  profile.careerLevel = 0;
  state.employeeWellbeing.benefitPlan = 'free-infinite-benefits';
  assert.equal(validEmployeeWellbeing(state), false);
  state.employeeWellbeing.benefitPlan = 'basic';
  profile.noticeUntilWeek = -1;
  assert.equal(validEmployeeWellbeing(state), false);
  profile.noticeUntilWeek = null;
  assert.equal(validEmployeeWellbeing(state), true);
});

test('Staff & Careers and Benefits are available without a hired manager', t => {
  const { state,fields } = studio(t);
  selectTrainingTab('career');
  assert.equal(state.ui.trainingTab,'staff','old Careers route redirects to combined Staff');
  assert.match(fields.get('#main').innerHTML, /Staff &amp; Careers/);
  assert.match(fields.get('#main').innerHTML, /data-staff-career-id/);
  assert.match(fields.get('#main').innerHTML, /Promote/);
  selectTrainingTab('policies');
  assert.match(fields.get('#main').innerHTML, /Benefits policy/);
  assert.match(fields.get('#main').innerHTML, /Balanced benefits/);
  selectTrainingTab('leave');
  assert.match(fields.get('#main').innerHTML, /Four-week team coverage/);
});
