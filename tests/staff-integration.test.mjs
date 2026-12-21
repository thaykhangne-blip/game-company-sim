import { baseSalesFactor } from './helpers/sales-expectations.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, MON } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { hire, pay, missing, stagedJob } from '../src/development.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { quoteStageEdit } from '../src/stage-edit.js';
import { work, week, tick, live } from '../src/simulation.js';
import { save, load } from '../src/storage.js';
import { mc } from '../src/ui.js';
import { resetCashFeedback } from '../src/cash-feedback.js';
import { setTeamRotation } from '../src/workforce-teams.js';
import { liveOperationsPressure,weeklyLiveOperationsCost } from '../src/live-operations-balance.js';
import { migrateStaffState, validStaffState, refreshCandidates, recruitEmployee, hireBaselineEmployee,
  dismissEmployee, trainEmployee, upgradeFacility, roleCapacity, liveUpdateRoleCapacity, staffPayroll, staffEffects, staffSummary } from '../src/studio-staff.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} should equal ${expected}`);

function fixture(t, { phase = 1, counts = { des: 0, art: 0, eng: 0, cm: 0 } } = {}) {
  const originalRuntime = { ...runtime };
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const fields = new Map(['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {} }]));
  const stored = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, activeElement: null, querySelector: selector => fields.get(selector) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key) ?? null
  } });
  init();
  const state = runtime.S;
  Object.assign(state, { ph: phase, rs: 1234,
    g: { n: 'Staff integration', logo: '⭐', col: '#7c5cff', genre: 'RPG', mon: 1 },
    st: { ...counts }, inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    mau: phase === 3 ? 10000 : 0, sat: 60, ui: { tab: 'dev', devTab: 'overview' },
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true }
  });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0; runtime.timer = null;
  resetCashFeedback();
  t.after(() => {
    clearInterval(runtime.timer); resetCashFeedback(); Object.assign(runtime, originalRuntime);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { state, fields, stored };
}

function baseline(state, role) {
  const result = hireBaselineEmployee(state, role);
  assert.equal(result.ok, true, result.error);
  return result.employee;
}

function skilled(state, role) {
  if (!state.staff?.candidates.length) assert.equal(refreshCandidates(state).ok, true);
  const candidate = state.staff.candidates.find(candidate => candidate.role === role && candidate.skill === 3);
  assert.ok(candidate);
  const result = recruitEmployee(state, candidate.id);
  assert.equal(result.ok, true, result.error);
  return result.employee;
}

function approvedJob(state, aspect = 'gameplay') {
  const key = 'a:' + aspect, job = state.jobs[key] = stagedJob(aspect, 1000, aspect);
  const option = stageCatalog(key, job, 0).options.find(option => option.cost === 0);
  assert.equal(approveDesign(state, key, 0, option.id, 'balanced').ok, true);
  return job;
}

test('legacy save migration preserves exact payroll, work capacity and money before and after named employees exist', t => {
  const { state } = fixture(t, { counts: { des: 2, art: 3, eng: 4, cm: 1 } });
  state.d = 21;
  const job = approvedJob(state), cash = state.cash;
  state.ph = 3; state.mau = 10000;
  const saved = JSON.stringify(state);
  assert.equal(state.staff, undefined);
  assert.equal(pay(), 10 * C.sal + state.mau * C.server + weeklyLiveOperationsCost(state));
  work();
  assert.equal(job.prog, 2 * C.pts);
  assert.equal(load(saved), true);
  const restored = runtime.S;
  assert.equal(restored.cash, cash);
  assert.deepEqual(restored.st, state.st);
  assert.equal(staffPayroll(restored), 8000);
  assert.equal(pay(), 10000 + weeklyLiveOperationsCost(restored));
  assert.ok(restored.staff.employees.every(employee => employee.skill === 1 && employee.salary === 800));
  assert.deepEqual(restored.staff.candidates, []);
  assert.equal(restored.staff.lastWeek, 4);
  // The legacy throughput assertion describes the explicit all-hands option.
  assert.equal(setTeamRotation(restored,'all-hands').ok,true);
  work();
  assert.equal(restored.jobs['a:gameplay'].prog, job.prog);
  const profiles = structuredClone(restored.staff);
  assert.equal(load(JSON.stringify(restored)), true);
  assert.deepEqual(runtime.S.staff, profiles);
  assert.equal(runtime.S.cash, cash);
  runtime.S = JSON.parse(saved);
  const serviceCost = weeklyLiveOperationsCost(runtime.S);
  assert.equal(week(), true);
  assert.equal(runtime.S.staff.employees.length, 10, 'a real weekly advance also establishes the individual legacy roster');
  assert.equal(runtime.S.cash, cash - 10000 - serviceCost);
  assert.deepEqual(runtime.S.staff.candidates, []);
});

test('legacy hire controls create paid individual employees and confirm named dismissal without bypassing limits', t => {
  const { state, fields } = fixture(t);
  const cash = state.cash;
  assert.equal(hire('des', 1), true);
  assert.equal(state.cash, cash - C.fee);
  assert.equal(state.staff.employees.length, 1);
  assert.equal(state.st.des, 1);
  assert.equal(pay(), C.sal);
  assert.deepEqual(missing(), ['art', 'eng', 'cm']);
  const employee = state.staff.employees[0], beforeDismiss = state.cash;
  assert.equal(hire('des', -1), true);
  assert.match(fields.get('#md').innerHTML, new RegExp(employee.name));
  assert.equal(state.st.des, 1);
  mc(0);
  assert.equal(state.st.des, 1);
  hire('des', -1); mc(1);
  assert.equal(state.st.des, 0);
  assert.equal(pay(), 0);
  assert.equal(state.cash, beforeDismiss);
  for (let index = 0; index < 10; index++) assert.equal(hire('des', 1), true);
  const capped = state.cash;
  assert.equal(hire('des', 1), false);
  assert.equal(state.cash, capped);
  assert.equal(upgradeFacility(state, 'office').ok, true);
  assert.equal(hire('des', 1), true);
  assert.equal(state.st.des, 11);
  assert.equal(pay(), 11 * C.sal + 750);
});

test('real staged work shares skill-adjusted weekly capacity once and halves only the training employee', t => {
  const { state } = fixture(t);
  const expert = skilled(state, 'des');
  baseline(state, 'des');
  // Validate original skill/training math independently of rotating work shifts.
  assert.equal(setTeamRotation(state,'all-hands').ok,true);
  const first = approvedJob(state), second = approvedJob(state, 'story');
  close(roleCapacity(state, 'des'), 9.2);
  work();
  close(first.prog, 4.6); close(second.prog, 4.6);
  assert.equal(trainEmployee(state, expert.id).ok, true);
  close(roleCapacity(state, 'des'), 6.6);
  const beforeFirst = first.prog, beforeSecond = second.prog;
  work();
  close(first.prog - beforeFirst, 3.3); close(second.prog - beforeSecond, 3.3);
  close(first.prog + second.prog, 15.8);
  assert.equal(expert.skill, 3);
  assert.equal(expert.salary, 1200);
  assert.equal(state.st.des, 2);
  assert.equal(state.cash, C.cash - 4400 - 2000 - 6000);
});

test('reconfiguration work and remaining weeks use actual skill and training capacity, with a missing-role fallback', t => {
  const { state } = fixture(t);
  const employee = baseline(state, 'des');
  const job = { need: 20, prog: 2, stages: [{ name: 'Concept', role: 'des', need: 20, approved: true }] };
  let quote = quoteStageEdit(state, job, 0, 18, true);
  assert.equal(quote.reworkWork, 4);
  assert.equal(quote.estimatedWeeks, 6);
  assert.equal(trainEmployee(state, employee.id).ok, true);
  quote = quoteStageEdit(state, job, 0, 18, true);
  assert.equal(quote.reworkWork, 2, 'a team in training contributes its actual weekly capacity, not an extra full employee');
  assert.equal(quote.estimatedWeeks, 10);
  assert.equal(missing().includes('des'), false);
  assert.equal(dismissEmployee(state, employee.id).ok, true);
  quote = quoteStageEdit(state, job, 0, 18, true);
  assert.equal(quote.reworkWork, C.pts);
  assert.equal(quote.estimatedWeeks, null);
  assert.equal(missing().includes('des'), true);
});

test('training started late in a week finishes after two weekly work cycles and charges old then new salaries exactly once', t => {
  const { state } = fixture(t);
  const employee = baseline(state, 'des');
  const job = approvedJob(state);
  assert.equal(upgradeFacility(state, 'training').ok, true);
  state.d = 6;
  const startedDay = state.d;
  assert.equal(trainEmployee(state, employee.id).ok, true);
  const balance = state.cash;
  tick();
  assert.equal(state.d, 7);
  assert.equal(state.d - startedDay, 1);
  assert.equal(employee.skill, 1);
  assert.equal(employee.salary, 800);
  assert.equal(job.prog, 2);
  assert.equal(state.cash, balance - 1200);
  assert.equal(state.lc, 1200);
  const afterFirst = structuredClone(state);
  assert.equal(week(), false);
  assert.deepEqual(state, afterFirst);
  const trainingCapacity=roleCapacity(state,'des');
  assert.ok(trainingCapacity>0 && trainingCapacity<3);
  state.d = 13; tick();
  assert.equal(state.d - startedDay, 8, 'two weekly work cycles are not a fixed fourteen-day duration');
  close(job.prog, 2+trainingCapacity);
  assert.equal(employee.skill, 2);
  assert.equal(employee.salary, 1000);
  assert.equal(employee.training, null);
  assert.equal(employee.trainingHistory.length, 1);
  assert.equal(state.cash, balance - 2400);
  assert.equal(state.lc, 1200, 'salary increases for the next work week');
  assert.deepEqual(state.staff.candidates, [], 'elapsed weeks do not generate a new recruitment list implicitly');
  const trainedCapacity=roleCapacity(state,'des');
  assert.ok(trainedCapacity>trainingCapacity*2);
  state.d = 20; tick();
  close(job.prog, 2+trainingCapacity+trainedCapacity);
  assert.equal(state.cash, balance - 3800);
  assert.equal(state.lc, 1400);
  assert.equal(employee.trainingHistory.length, 1);
});

test('operations affect only server costs and marketing affects acquisition without multiplying current-day sales', t => {
  const { state } = fixture(t, { phase: 3 });
  const base = structuredClone(state);
  const ops = skilled(state, 'ops'), marketer = skilled(state, 'marketing');
  close(pay(), 2400 + (10000 * C.server + weeklyLiveOperationsCost(state)) * .94);
  assert.equal(trainEmployee(state, ops.id).ok, true);
  close(pay(), 2400 + (10000 * C.server + weeklyLiveOperationsCost(state)) * .97);
  assert.equal(staffEffects(state).marketingMultiplier, 1.045);
  const withStaff = structuredClone(state);
  const simulate = source => {
    runtime.S = structuredClone(source);
    const before = runtime.S.cash;
    live();
    return { players: runtime.S.mau, revenue: runtime.S.drev, cashChange: runtime.S.cash - before,
      bannerRevenue: runtime.S.bannerRevenue };
  };
  const ordinary = simulate(base), promoted = simulate(withStaff);
  const organic = (10000 * .003 * (60 / 50) + 15) *
    liveOperationsPressure(base).acquisitionMultiplier;
  close(promoted.players - ordinary.players, organic * .045);
  close(promoted.revenue, ordinary.revenue);
  close(promoted.cashChange, ordinary.cashChange);
  assert.equal(promoted.bannerRevenue, 0);
  close(promoted.revenue, 10000 * .15 * MON[base.g.mon][1] * (.6 + 60 / 125) *
    baseSalesFactor(base));
  runtime.S = withStaff;
  assert.equal(upgradeFacility(withStaff, 'training').ok, true);
  assert.equal(trainEmployee(withStaff, marketer.id).ok, true);
  const training = simulate(withStaff);
  close(training.players - ordinary.players, organic * .0225);
});

test('staff saves preserve recruitment, active training and processed payroll, while malformed imports are atomic', t => {
  const { state, stored } = fixture(t);
  const employee = baseline(state, 'des');
  approvedJob(state);
  refreshCandidates(state);
  trainEmployee(state, employee.id);
  state.d = 6; tick();
  assert.equal(save({ force: true }), true);
  const source = stored.get('gachaTycoon080'), expected = JSON.parse(source);
  assert.equal(load(source), true);
  const loaded = runtime.S;
  assert.equal(validStaffState(loaded), true);
  assert.deepEqual(loaded.staff, expected.staff);
  assert.equal(loaded.cash, expected.cash);
  assert.equal(loaded.staff.employees[0].skill, 1);
  assert.equal(week(), false, 'loading a paid week does not repeat payroll or training');
  assert.equal(loaded.cash, expected.cash);
  for (const corrupt of [
    value => { value.staff.employees = {}; },
    value => { value.staff.employees[0].salary = 0; },
    value => { value.st.des = 4; },
    value => { value.staff.employees[0].training.finishWeek = 2; },
    value => { value.lastProcessedWeek = 20; }
  ]) {
    const invalid = structuredClone(loaded); corrupt(invalid);
    const before = JSON.stringify(loaded), tab = runtime.tab, speed = runtime.speed;
    assert.equal(load(JSON.stringify(invalid)), false);
    assert.equal(runtime.S, loaded);
    assert.equal(JSON.stringify(loaded), before);
    assert.equal(runtime.tab, tab);
    assert.equal(runtime.speed, speed);
  }
  loaded.d = 13; tick();
  assert.equal(loaded.staff.employees[0].skill, 2);
  assert.equal(loaded.staff.employees[0].trainingHistory.length, 1);
  assert.equal(loaded.cash, expected.cash - 800);
  assert.equal(staffSummary(loaded).canRefreshCandidates, true);
  assert.deepEqual(loaded.staff.candidates, expected.staff.candidates);
  assert.equal(load(JSON.stringify(loaded)), true);
  assert.equal(week(), false);
  assert.equal(runtime.S.staff.employees[0].trainingHistory.length, 1);
});


test('imports reject courses left active after their processed completion week but preserve due unprocessed training', t => {
  const { state } = fixture(t);
  const employee = baseline(state, 'des');
  assert.equal(trainEmployee(state, employee.id).ok, true);
  state.d = 7; week();
  state.d = 14;
  assert.equal(employee.training.finishWeek, 3);
  assert.equal(state.staff.lastWeek, 2);
  assert.equal(validStaffState(state), true, 'a course may be due before this week has been processed');
  const dueSave = JSON.stringify(state), invalid = structuredClone(state);
  invalid.staff.lastWeek = invalid.lastProcessedWeek = 3;
  assert.equal(validStaffState(invalid), false);
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.equal(runtime.S, state);
  assert.equal(JSON.stringify(state), dueSave, 'invalid chronology does not replace or alter the current studio');
  assert.equal(load(dueSave), true);
  const before = runtime.S.cash;
  assert.equal(week(), true);
  assert.equal(runtime.S.staff.employees[0].training, null);
  assert.equal(runtime.S.staff.employees[0].skill, 2);
  assert.equal(runtime.S.cash, before - 800, 'due training finishes after the elapsed week is charged at its old salary');
});


test('live update capacity scales strongly with headcount and each employee skill', t => {
  const { state } = fixture(t, { phase: 3 });
  assert.equal(liveUpdateRoleCapacity(state, 'des'), 0);
  const novice = baseline(state, 'des');
  close(roleCapacity(state, 'des'), 4);
  close(liveUpdateRoleCapacity(state, 'des'), 11.2);
  const first = liveUpdateRoleCapacity(state, 'des');
  const second = baseline(state, 'des');
  // Collaboration synergy is measured with both specialists on full duty.
  assert.equal(setTeamRotation(state,'all-hands').ok,true);
  assert.ok(liveUpdateRoleCapacity(state, 'des') > first * 2,
    'a second team member contributes capacity and collaboration synergy');
  second.skill = 5; second.salary = 1600;
  const experienced = liveUpdateRoleCapacity(state, 'des');
  assert.ok(experienced > 35, 'senior expertise strongly accelerates live work');
  assert.equal(trainEmployee(state, novice.id).ok, true);
  assert.ok(liveUpdateRoleCapacity(state, 'des') < experienced,
    'training still reduces the available specialist contribution');
  assert.equal(liveUpdateRoleCapacity({ ...state, ph: 1 }, 'des'), roleCapacity(state, 'des'),
    'launch development retains its original throughput');
});

test('only active Live release jobs receive the speed boost during shared weekly production', t => {
  const { state } = fixture(t, { phase: 3 });
  baseline(state, 'des');
  const liveJob = state.jobs['u:11'] = { need: 40, prog: 0, releaseManaged: true,
    roles: [], stages: [{ name: 'Live feature design', role: 'des', need: 40, approved: true }] };
  const legacyJob = state.jobs['u:12'] = { need: 40, prog: 0, roles: [],
    stages: [{ name: 'Legacy design', role: 'des', need: 40, approved: true }] };
  // Both jobs share the role's schedule, but only the managed update gets the
  // live sprint multiplier; no duplicate output is applied to legacy work.
  work();
  close(liveJob.prog, liveUpdateRoleCapacity(state, 'des') / 2);
  close(legacyJob.prog, roleCapacity(state, 'des') / 2);
  assert.ok(liveJob.prog > legacyJob.prog * 2.5);
});
