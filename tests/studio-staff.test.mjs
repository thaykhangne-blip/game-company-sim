import test from 'node:test';
import { setTeamRotation } from '../src/workforce-teams.js';
import assert from 'node:assert/strict';
import { STAFF_ROLES, FACILITIES, migrateStaffState, validStaffState, refreshCandidates, recruitEmployee,
  hireBaselineEmployee, dismissEmployee, trainingQuote, trainingOptions, trainEmployee, trainEmployees, cancelEmployeeTraining, advanceStaffWeek,
  facilityUpgradeQuote, upgradeFacility, roleCapacity, staffPayroll, staffEffects, staffSummary } from '../src/studio-staff.js';

function fixture(counts = {}) {
  const state = { d: 0, ph: 0, cash: 1000000, g: { n: 'Staff fixture' },
    st: { des: 0, art: 0, eng: 0, cm: 0, ...counts }, jobs: {}, q: { gameplay: 3 } };
  migrateStaffState(state);
  return state;
}

function baseline(state, role = 'eng') {
  const result = hireBaselineEmployee(state, role);
  assert.equal(result.ok, true, result.error);
  return result.employee;
}

function candidate(state, role, skill = 3) {
  if (!state.staff.candidates.length) assert.equal(refreshCandidates(state).ok, true);
  const offer = state.staff.candidates.find(candidate => candidate.role === role && candidate.skill === skill);
  assert.ok(offer);
  const result = recruitEmployee(state, offer.id);
  assert.equal(result.ok, true, result.error);
  return result.employee;
}

function freezeDeep(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freezeDeep); }
  return value;
}

test('legacy staff become individual skill-one employees without changing payroll, capacity, money or jobs', () => {
  const state = { d: 42, ph: 3, cash: -100, g: { n: 'Legacy team' },
    st: { des: 2, art: 3, eng: 5, cm: 1 }, jobs: { 'u:1': { need: 50, prog: 12 } },
    research: { points: 45 }, q: { art: 4 } };
  const old = structuredClone(state);
  assert.equal(validStaffState(state), true);
  migrateStaffState(state);
  assert.equal(state.staff.employees.length, 11);
  assert.equal(staffPayroll(state), 8800);
  for (const [role, count] of Object.entries(old.st)) assert.equal(roleCapacity(state, role), count * 4);
  assert.ok(state.staff.employees.every(employee => employee.skill === 1 && employee.salary === 800 &&
    employee.legacy === true && employee.hiredWeek === null && employee.training === null));
  assert.deepEqual(state.st, old.st); assert.equal(state.cash, old.cash);
  assert.deepEqual(state.jobs, old.jobs); assert.deepEqual(state.research, old.research); assert.deepEqual(state.q, old.q);
  assert.deepEqual(state.staff.facilities, { office: 0, training: 0, qa: 0 });
  assert.deepEqual(state.staff.candidates, []);
  assert.equal(new Set(state.staff.employees.map(employee => employee.name.toLowerCase())).size, 11);
  const migrated = JSON.stringify(state);
  migrateStaffState(state); migrateStaffState(state);
  assert.equal(JSON.stringify(state), migrated);
  assert.equal(validStaffState(state), true);
});

test('candidate refresh is explicit, stable for a week and reproducible with an injected random source', () => {
  const left = fixture(), right = fixture();
  let calls = 0;
  assert.equal(refreshCandidates(left, () => { calls++; return .5; }).ok, true);
  assert.equal(refreshCandidates(right, () => .5).ok, true);
  assert.deepEqual(left.staff.candidates, right.staff.candidates);
  assert.equal(left.staff.candidates.length, STAFF_ROLES.length * 3);
  assert.equal(new Set(left.staff.candidates.map(item => item.name.toLowerCase())).size, STAFF_ROLES.length * 3);
  for (const role of STAFF_ROLES) {
    assert.deepEqual(left.staff.candidates.filter(candidate => candidate.role === role.id).map(candidate => candidate.skill), [1, 2, 3]);
  }
  assert.ok(left.staff.candidates.every(candidate => candidate.fee === 2000 + 1200 * (candidate.skill - 1) &&
    candidate.salary === 800 + 200 * (candidate.skill - 1) && candidate.name.length <= 40));
  const before = JSON.stringify(left), consumed = calls;
  assert.equal(refreshCandidates(left, () => { calls++; return .1; }).ok, false);
  staffSummary(left); staffEffects(left); roleCapacity(left, 'eng');
  assert.equal(calls, consumed, 'no render or repeated action consumes fresh random values');
  assert.equal(JSON.stringify(left), before);
  const staleId = left.staff.candidates[0].id;
  left.d = 7;
  assert.equal(refreshCandidates(left, () => .5).ok, true);
  assert.ok(left.staff.candidates.every(candidate => candidate.week === 2 && candidate.id > STAFF_ROLES.length * 3));
  const refreshed = JSON.stringify(left);
  assert.equal(recruitEmployee(left, staleId).ok, false);
  assert.equal(JSON.stringify(left), refreshed);
  assert.equal(validStaffState(left), true);
});

test('recruitment retains the selected profile, charges once and changes only its relevant staff count', () => {
  const state = fixture(); refreshCandidates(state);
  const offer = state.staff.candidates.find(candidate => candidate.role === 'eng' && candidate.skill === 3);
  const before = state.cash;
  const result = recruitEmployee(state, offer.id);
  assert.equal(result.ok, true);
  assert.equal(result.employee.name, offer.name); assert.equal(result.employee.skill, 3);
  assert.equal(result.employee.salary, 1200); assert.equal(result.cost, 4400);
  assert.equal(state.cash, before - 4400); assert.equal(state.st.eng, 1);
  assert.equal(roleCapacity(state, 'eng'), 5.2); assert.equal(staffPayroll(state), 1200);
  assert.equal(state.staff.candidates.some(candidate => candidate.id === offer.id), false);
  const hired = JSON.stringify(state);
  assert.equal(recruitEmployee(state, offer.id).ok, false); assert.equal(recruitEmployee(state, String(offer.id)).ok, false);
  assert.equal(JSON.stringify(state), hired);
  const operations = candidate(state, 'ops', 2);
  assert.equal(operations.role, 'ops'); assert.deepEqual(state.st, { des: 0, art: 0, eng: 1, cm: 0 });
  assert.equal(staffSummary(state).headcount, 2); assert.equal(staffPayroll(state), 2200);
  assert.equal(validStaffState(state), true);
});

test('hiring validates fees and separate role/headcount limits atomically, with office expansion restoring room', () => {
  const state = fixture();
  for (let i = 0; i < 10; i++) baseline(state, 'des');
  const fullRole = JSON.stringify(state);
  for (const role of ['des', 'unknown', new String('eng'), null]) {
    assert.equal(hireBaselineEmployee(state, role).ok, false); assert.equal(JSON.stringify(state), fullRole);
  }
  const upgrade = upgradeFacility(state, 'office');
  assert.equal(upgrade.ok, true); assert.equal(upgrade.cost, 25000);
  assert.equal(staffSummary(state).headcountLimit, 60); assert.equal(staffSummary(state).roleLimit, 15);
  for (let i = 0; i < 5; i++) baseline(state, 'des');
  assert.equal(hireBaselineEmployee(state, 'des').ok, false);
  const full = fixture({ des: 10, art: 10, eng: 10, cm: 10 });
  const allFull = JSON.stringify(full);
  assert.equal(hireBaselineEmployee(full, 'ops').ok, false);
  assert.equal(JSON.stringify(full), allFull);
  const poor = { d: 0, cash: 1999, st: { des: 0, art: 0, eng: 0, cm: 0 } };
  const original = JSON.stringify(poor);
  assert.equal(hireBaselineEmployee(poor, 'eng').ok, false);
  assert.equal(JSON.stringify(poor), original, 'an unaffordable action does not silently initialize or charge anything');
});

test('training takes two weekly work cycles, halves output, retains salary and completes exactly once', () => {
  const state = fixture(), employee = baseline(state), before = state.cash;
  const quote = trainingQuote(state, employee.id);
  assert.equal(quote.ok, true); assert.equal(quote.cost, 2000); assert.equal(quote.weeks, 2);
  assert.equal(quote.salaryAfter, 1000); assert.equal(quote.finishWeek, 3);
  const started = trainEmployee(state, employee.id);
  assert.equal(started.ok, true); assert.equal(state.cash, before - 2000);
  assert.equal(employee.skill, 1); assert.equal(employee.salary, 800);
  assert.equal(roleCapacity(state, 'eng'), 2); assert.equal(staffPayroll(state), 800);
  const paid = JSON.stringify(state);
  assert.equal(trainEmployee(state, employee.id).ok, false);
  assert.equal(advanceStaffWeek(state, 3).ok, false, 'future completion is not allowed');
  assert.equal(JSON.stringify(state), paid);
  state.d = 7;
  assert.deepEqual(advanceStaffWeek(state).completed, []);
  assert.equal(employee.skill, 1); assert.equal(roleCapacity(state, 'eng'), 2);
  state.d = 14;
  const done = advanceStaffWeek(state);
  assert.equal(done.completed.length, 1); assert.equal(done.completed[0].employeeId, employee.id);
  assert.equal(employee.skill, 2); assert.equal(employee.salary, 1000); assert.equal(employee.training, null);
  assert.equal(roleCapacity(state, 'eng'), 4.6); assert.equal(staffPayroll(state), 1000);
  assert.equal(employee.trainingHistory[0].status, 'completed');
  assert.equal(state.cash, before - 2000, 'weekly integration pays salary separately; completion has no second tuition charge');
  const completed = JSON.stringify(state);
  assert.deepEqual(advanceStaffWeek(state).completed, []);
  assert.equal(JSON.stringify(state), completed);
  const restored = JSON.parse(completed); migrateStaffState(restored); advanceStaffWeek(restored);
  assert.equal(JSON.stringify(restored), completed);
  assert.equal(validStaffState(restored), true);
});

test('training slots, tuition and skill cap remain enforced across cancellation, restart and several courses', () => {
  const state = fixture(), engineer = baseline(state, 'eng'), artist = baseline(state, 'art');
  assert.equal(trainEmployee(state, engineer.id).ok, true);
  const others = ['des','cm','tester'].map(role => baseline(state,role).id);
  assert.equal(trainEmployees(state, others).ok, true);
  const busy = JSON.stringify(state);
  assert.equal(trainingQuote(state, artist.id).available, false);
  assert.equal(trainEmployee(state, artist.id).ok, false); assert.equal(JSON.stringify(state), busy);
  assert.equal(upgradeFacility(state, 'training').ok, true);
  assert.equal(staffSummary(state).trainingSlots, 6);
  assert.equal(trainEmployee(state, artist.id).ok, true);
  const cash = state.cash;
  assert.equal(cancelEmployeeTraining(state, engineer.id).ok, true);
  assert.equal(state.cash, cash); assert.equal(engineer.skill, 1); assert.equal(roleCapacity(state, 'eng'), 4);
  assert.equal(engineer.trainingHistory[0].status, 'cancelled');
  assert.equal(trainEmployee(state, engineer.id).ok, true);
  assert.equal(engineer.training.id, 2);
  for (let skill = 2; skill <= 5; skill++) {
    state.d += 14; advanceStaffWeek(state);
    assert.equal(engineer.skill, skill);
    if (skill < 5) {
      assert.equal(trainingQuote(state, engineer.id).cost, 2000 * skill);
      assert.equal(trainEmployee(state, engineer.id).ok, true);
    }
  }
  assert.equal(engineer.salary, 1600); assert.equal(roleCapacity(state, 'eng'), 6.4);
  const maximum = JSON.stringify(state);
  assert.equal(trainEmployee(state, engineer.id).ok, false); assert.equal(JSON.stringify(state), maximum);
  const poor = fixture(), person = baseline(poor); poor.cash = 1999;
  const insufficient = JSON.stringify(poor);
  assert.equal(trainEmployee(poor, person.id).ok, false); assert.equal(JSON.stringify(poor), insufficient);
});

test('dismissal releases a slot and payroll without refunding recruitment or tuition, even in debt', () => {
  const state = fixture(), engineer = baseline(state), artist = baseline(state, 'art');
  trainEmployee(state, engineer.id);
  state.cash = -100;
  const result = dismissEmployee(state, engineer.id);
  assert.equal(result.ok, true); assert.equal(result.cost, 0); assert.equal(state.cash, -100);
  assert.equal(state.st.eng, 0); assert.equal(staffPayroll(state), 800);
  assert.equal(staffSummary(state).trainingCount, 0);
  assert.equal(state.staff.employees[0], artist);
  const after = JSON.stringify(state);
  assert.equal(dismissEmployee(state, engineer.id).ok, false);
  assert.equal(cancelEmployeeTraining(state, engineer.id).ok, false);
  assert.equal(JSON.stringify(state), after);
  assert.equal(validStaffState(state), true);
});

test('facilities apply their exact price, upkeep and bounded effects while existing work remains unchanged', () => {
  const state = fixture(); state.cash=5000000; state.jobs = { qa: { need: 20, prog: 4 } };
  const jobs = structuredClone(state.jobs), opening = state.cash;
  let spent = 0;
  for (const facility of FACILITIES) {
    for (let level = 1; level <= facility.maxLevel; level++) {
      const quote = facilityUpgradeQuote(state, facility.id);
      assert.equal(quote.cost, facility.baseCost * level); assert.equal(quote.nextLevel, level);
      const result = upgradeFacility(state, facility.id);
      assert.equal(result.ok, true); spent += result.cost;
      assert.equal(result.upkeep, facility.upkeepPerLevel * level);
    }
    const max = JSON.stringify(state);
    assert.equal(upgradeFacility(state, facility.id).ok, false); assert.equal(JSON.stringify(state), max);
  }
  assert.equal(state.cash, opening - spent);
  const summary = staffSummary(state);
  assert.equal(summary.headcountLimit, 240); assert.equal(summary.roleLimit, 60); assert.equal(summary.trainingSlots, 24);
  assert.equal(summary.facilityUpkeep, 750 * 10 + (400 + 600) * 10);
  assert.equal(summary.weeklyCost, 17500); assert.equal(staffPayroll(state), 0);
  assert.equal(staffEffects(state).qualityBonus, 9);
  assert.deepEqual(state.jobs, jobs, 'facilities do not rewrite or complete existing production');
  assert.equal(validStaffState(state), true);
});

test('operating roles change server and acquisition factors within caps and share the training availability penalty', () => {
  const state = fixture();
  const operator = candidate(state, 'ops', 3), marketer = candidate(state, 'marketing', 2);
  assert.equal(staffEffects(state).serverCostMultiplier, .94);
  assert.equal(staffEffects(state).marketingMultiplier, 1.03);
  assert.equal(roleCapacity(state, 'ops'), 0); assert.equal(roleCapacity(state, 'marketing'), 0);
  assert.equal(trainEmployee(state, operator.id).ok, true);
  assert.equal(staffEffects(state).serverCostMultiplier, .97);
  assert.equal(cancelEmployeeTraining(state, operator.id).ok, true);
  assert.equal(trainEmployee(state, marketer.id).ok, true);
  assert.equal(staffEffects(state).marketingMultiplier, 1.015);
  cancelEmployeeTraining(state, marketer.id);
  for (const role of ['ops', 'marketing']) {
    for (let i = 0; i < 4; i++) baseline(state, role);
    for (const employee of state.staff.employees.filter(employee => employee.role === role)) {
      employee.skill = 5; employee.salary = 1600;
    }
  }
  // The 25% / 30% passive caps assume all specialists are on full duty.
  assert.equal(setTeamRotation(state,'all-hands').ok,true);
  assert.equal(staffEffects(state).serverCostMultiplier, .75);
  assert.equal(staffEffects(state).marketingMultiplier, 1.3);
  assert.deepEqual(state.st, { des: 0, art: 0, eng: 0, cm: 0 });
  assert.equal(validStaffState(state), true);
});

test('read helpers and quotes are pure, including an unmigrated frozen legacy team', () => {
  const legacy = freezeDeep({ d: 28, cash: 10000, st: { des: 1, art: 2, eng: 3, cm: 1 } });
  const original = JSON.stringify(legacy);
  assert.equal(roleCapacity(legacy, 'eng'), 12); assert.equal(staffPayroll(legacy), 5600);
  assert.equal(staffSummary(legacy).headcount, 7);
  assert.equal(trainingQuote(legacy, 1).ok, true);
  assert.equal(facilityUpgradeQuote(legacy, 'office').ok, false);
  assert.equal(JSON.stringify(legacy), original);
  const state = fixture(); baseline(state); refreshCandidates(state);
  const frozen = freezeDeep(state), before = JSON.stringify(frozen);
  staffSummary(frozen); staffEffects(frozen); trainingQuote(frozen, 1); facilityUpgradeQuote(frozen, 'qa'); validStaffState(frozen);
  assert.equal(JSON.stringify(frozen), before);
});

test('save validation rejects malformed profiles, duplicate IDs, mismatched counts and impossible training atomically', () => {
  assert.equal(validStaffState({}), true);
  assert.equal(validStaffState({ st: { des: 1000000, art: 0, eng: 0, cm: 0 } }), false);
  const state = fixture(); baseline(state); refreshCandidates(state); trainEmployee(state, 1);
  assert.equal(validStaffState(state), true);
  const badMutations = [
    saved => { saved.staff.version = 2; },
    saved => { saved.staff.employees = [null]; },
    saved => { saved.staff.employees.push({ ...saved.staff.employees[0] }); },
    saved => { saved.staff.nextEmployeeId = 1; },
    saved => { saved.staff.employees[0].salary = 0; },
    saved => { saved.staff.employees[0].skill = 6; },
    saved => { saved.staff.employees[0].role = 'ceo'; },
    saved => { saved.staff.employees[0].training.toSkill = 5; },
    saved => { saved.staff.employees[0].training.finishWeek = 2; },
    saved => { saved.staff.employees[0].trainingHistory = [null]; },
    saved => { saved.staff.candidates[0].fee = 0; },
    saved => { saved.staff.candidates[0].skill = 5; },
    saved => { saved.staff.candidates[1].id = saved.staff.candidates[0].id; },
    saved => { saved.staff.facilities.qa = 11; },
    saved => { saved.staff.facilities.training = 11; },
    saved => { saved.staff.facilities.training = -1; },
    saved => { saved.staff.lastWeek = 99; },
    saved => { saved.st.eng = 2; }
  ];
  for (const mutate of badMutations) {
    const corrupt = structuredClone(state); mutate(corrupt);
    const before = JSON.stringify(corrupt);
    assert.equal(validStaffState(corrupt), false);
    assert.equal(hireBaselineEmployee(corrupt, 'art').ok, false);
    assert.equal(trainEmployee(corrupt, 1).ok, false);
    assert.equal(JSON.stringify(corrupt), before);
  }
});

test('saved candidates and active training round-trip without rerolls, repeated fees or repeated completion', () => {
  const state = fixture({ art: 1 }); refreshCandidates(state, () => .8);
  const engineer = candidate(state, 'eng', 2); trainEmployee(state, engineer.id);
  const backup = JSON.stringify(state), restored = JSON.parse(backup);
  assert.equal(validStaffState(restored), true); migrateStaffState(restored);
  assert.equal(JSON.stringify(restored), backup);
  assert.equal(refreshCandidates(restored).ok, false);
  const cash = restored.cash;
  restored.d = 14;
  assert.equal(advanceStaffWeek(restored).completed.length, 1);
  assert.equal(restored.cash, cash);
  assert.equal(restored.staff.employees.find(employee => employee.id === engineer.id).skill, 3);
  const completed = JSON.stringify(restored);
  migrateStaffState(restored); advanceStaffWeek(restored);
  assert.equal(JSON.stringify(restored), completed);
  assert.equal(validStaffState(restored), true);
});

test('only one Game advisor may be recruited, even after upgrading office capacity', () => {
  const state = fixture();
  assert.equal(refreshCandidates(state).ok, true);
  const first = state.staff.candidates.find(entry => entry.role === 'advisor' && entry.skill === 3);
  const second = state.staff.candidates.find(entry => entry.role === 'advisor' && entry.skill === 2);
  assert.ok(first && second);
  const hired = recruitEmployee(state, first.id);
  assert.equal(hired.ok, true);
  assert.equal(hired.employee.role, 'advisor');
  assert.equal(hired.employee.skill, 3);
  const afterFirst = JSON.stringify(state), cash = state.cash;
  const duplicate = recruitEmployee(state, second.id);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.error, /Only one Game advisor/);
  assert.equal(hireBaselineEmployee(state, 'advisor').ok, false,
    'direct baseline hiring cannot bypass the one-advisor limit');
  assert.equal(JSON.stringify(state), afterFirst,
    'rejecting an extra advisor does not charge cash, consume candidates or alter the team');
  assert.equal(state.cash, cash);
  assert.equal(upgradeFacility(state, 'office').ok, true);
  const upgraded = JSON.stringify(state);
  assert.match(recruitEmployee(state, second.id).error, /Only one Game advisor/);
  assert.equal(JSON.stringify(state), upgraded, 'larger offices never add advisor slots');
  assert.equal(validStaffState(state), true);
  const snapshot = JSON.parse(JSON.stringify(state));
  assert.equal(validStaffState(snapshot), true, 'the single advisor survives save/restore');

  assert.equal(dismissEmployee(state, hired.employee.id).ok, true);
  assert.equal(staffSummary(state).counts.advisor, 0);
  assert.equal(recruitEmployee(state, second.id).ok, true,
    'dismissing an advisor releases the slot for a replacement');
  assert.equal(staffSummary(state).counts.advisor, 1);
  assert.equal(state.staff.employees.find(entry => entry.role === 'advisor').skill, 2);
  assert.equal(validStaffState(state), true);
});

test('a studio can still recruit other specialties after its advisor slot is filled', () => {
  const state = fixture();
  const advisor = baseline(state, 'advisor');
  assert.equal(advisor.role, 'advisor');
  assert.equal(hireBaselineEmployee(state, 'eng').ok, true);
  assert.equal(hireBaselineEmployee(state, 'des').ok, true);
  assert.equal(staffSummary(state).counts.advisor, 1);
  assert.equal(staffSummary(state).headcount, 3);
});

test('group training validates the whole selection before touching cash, slots or the ledger', () => {
  const state = fixture({eng:3, art:2});
  const [a,b,c,d,e] = state.staff.employees.map(employee => employee.id);
  const refuse = ids => {
    const before = structuredClone(state);
    assert.equal(trainEmployees(state, ids).ok, false);
    assert.deepEqual(state, before);
  };
  refuse([]); refuse(null); refuse([a,a]); refuse([a,9999]); refuse([a,b,c,d,e]);
  state.cash = 3999;
  refuse([a,b]);
  state.cash = 100000;
  assert.equal(trainEmployee(state, c).ok, true);
  refuse([a,c]); refuse([a,b,d,e]);
  state.employeeWellbeing.employees[d].leave = { startWeek:2, endWeek:3 };
  refuse([b,d]);
  state.staff.employees[4].skill=5;
  state.staff.employees[4].salary=1600;
  refuse([b,e]);
  assert.equal(validStaffState(state), true);
  assert.deepEqual(trainingOptions(state).filter(q=>q.ok).map(q=>q.employeeId), [a,b]);
});

test('group enrollment posts one game expense, with independent costs, cancellations and completion', () => {
  const state = fixture();
  state.gameId = 2;
  const first = baseline(state), second = candidate(state,'finance',3), third = baseline(state,'tester');
  const cash = state.cash;
  const result = trainEmployees(state, [first.id, second.id, third.id]);
  assert.equal(result.ok, true);
  assert.equal(result.cost, 10000);
  assert.equal(state.cash, cash - 10000);
  assert.equal(staffSummary(state).trainingCount, 3);
  assert.deepEqual(state.finance.entries.filter(e=>e.category==='Staff training').map(e=>[e.amount,e.gameId]), [[-10000,2]]);
  assert.equal(cancelEmployeeTraining(state,third.id).ok,true);
  assert.equal(state.cash,cash-10000);
  assert.equal(trainEmployee(state,third.id).training.id,2);
  const restored=JSON.parse(JSON.stringify(state));
  migrateStaffState(restored);
  restored.d=14;
  assert.equal(advanceStaffWeek(restored).completed.length,3);
  assert.deepEqual(restored.staff.employees.map(e=>[e.skill,e.salary]), [[2,1000],[4,1400],[2,1000]]);
  assert.equal(advanceStaffWeek(restored).completed.length,0);
  assert.equal(validStaffState(restored),true);
});

test('training seats scale with the office and active courses survive upgrading past the old limit', () => {
  const state = fixture({des:60,eng:60,cm:60,art:60});
  state.cash=5000000;
  state.staff.facilities.office=10;
  const ids=state.staff.employees.map(e=>e.id);
  for (let level=0;level<=10;level++) {
    if (level>0) assert.equal(upgradeFacility(state,'training').ok,true);
    assert.equal(staffSummary(state).trainingSlots,4+2*level);
    if (level===3) assert.equal(trainEmployees(state,ids.slice(0,4)).ok,true);
  }
  assert.equal(trainEmployees(state,ids.slice(4,24)).ok,true);
  assert.equal(trainEmployee(state,ids[24]).ok,false);
  assert.equal(trainingOptions(state).filter(q=>q.ok).length,0);
  const invalid=structuredClone(state);
  invalid.staff.facilities.training=9;
  assert.equal(validStaffState(invalid),false);
  state.d=14;
  assert.equal(advanceStaffWeek(state).completed.length,24);
  assert.equal(trainingOptions(state).filter(q=>q.ok).length,240);
});
