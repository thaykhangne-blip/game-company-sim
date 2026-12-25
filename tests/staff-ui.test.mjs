import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { mc, mclose } from '../src/ui.js';
import { resetCashFeedback } from '../src/cash-feedback.js';
import { STAFF_ROLES, migrateStaffState, staffSummary, advanceStaffWeek, hireBaselineEmployee } from '../src/studio-staff.js';
import { staffScreen, recruitmentScreen, facilitiesScreen, refreshRecruitment, recruitStaff, startStaffTraining,
  confirmCancelStaffTraining, confirmDismissStaff, upgradeStaffFacility } from '../src/staff-ui.js';

function fixture(t, { game = true, counts = { des: 1, art: 1, eng: 1, cm: 1 } } = {}) {
  const before = { ...runtime };
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const elements = new Map(['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {} }]));
  const writes = [], stored = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, querySelector: selector => elements.get(selector) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, json) => { stored.set(key,json);writes.push({ key, state: JSON.parse(json) }); },
    getItem: key => stored.get(key) ?? null
  } });
  init();
  const state = runtime.S;
  Object.assign(state, {
    g: game ? { n: 'Studio test', logo: '⭐', genre: 'RPG', col: '#7c5cff', mon: 1 } : null,
    ph: game ? 1 : 0, st: { ...counts },
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])), inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    ui: { tab: 'dev', devTab: 'overview' }
  });
  delete state.staff;
  if (game) migrateStaffState(state);
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0;
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback(); Object.assign(runtime, before);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { state, elements, writes };
}

function economicState(state) {
  return structuredClone({ cash: state.cash, staff: state.staff, st: state.st, jobs: state.jobs,
    research: state.research, rs: state.rs, items: state.items });
}

test('staff and facilities need a created studio; pregame actions do not hire or charge', t => {
  const { state } = fixture(t, { game: false });
  const before = economicState(state);
  assert.match(staffScreen(), /Create a studio to manage staff/);
  assert.match(facilitiesScreen(), /Create a studio to manage staff/);
  for (const action of [() => refreshRecruitment(), () => recruitStaff(1), () => startStaffTraining(1),
    () => confirmDismissStaff(1), () => confirmCancelStaffTraining(1), () => upgradeStaffFacility('office')]) {
    assert.equal(action(), false);
    assert.match(state.ui.staffError, /Create a studio/);
  }
  assert.deepEqual(economicState(state), before);
  assert.equal(runtime.modalOpen, false);
});

test('staff rendering previews legacy employees without migration and explains all roles', t => {
  const { state } = fixture(t);
  delete state.staff;
  const before = structuredClone(state), html = staffScreen();
  for (const role of STAFF_ROLES) assert.ok(html.includes(role.name));
  assert.match(html, /4 \/ 40/);
  assert.match(recruitmentScreen(), /10 each · Advisor 1/);
  assert.match(html, /4 work points \/ week/);
  assert.match(html, /Training reduces availability/);
  assert.match(html, /25% cap/);
  assert.match(html, /30% cap/);
  assert.match(html, /Existing studio employee/);
  assert.match(recruitmentScreen(), /No candidate list has been generated yet/);
  assert.deepEqual(state, before);
});

test('HR Staff renders accessible department tables for the full team', t => {
  const { state } = fixture(t);
  const before = economicState(state);
  const html = staffScreen();
  assert.match(html, /id="staff-department-scroll-finance" role="region" aria-label="Finance employee table" tabindex="0"/);
  assert.equal((html.match(/<table class="staff-table staff-department-table">/g) || []).length,6);
  assert.match(html, /<thead><tr><th scope="col">Employee<\/th><th scope="col">Role<\/th>/);
  for (const heading of ['Team', 'Skill', 'Career grade', 'Weekly salary', 'Contribution', 'Status', 'Actions'])
    assert.match(html, new RegExp('<th scope="col">' + heading + '</th>'));
  assert.equal((html.match(/class="staff-employee-row"/g) || []).length, state.staff.employees.length);
  assert.equal((html.match(/class="staff-training-row"/g) || []).length, state.staff.employees.length);
  assert.equal((html.match(/<td colspan="9"><details data-detail-key="staff-training:/g) || []).length,
    state.staff.employees.length, 'training details span the table beneath each employee');
  for (const employee of state.staff.employees) {
    assert.match(html, new RegExp('data-staff-employee-id="' + employee.id + '"'));
    assert.match(html, new RegExp('data-staff-training-id="' + employee.id + '"'));
    assert.match(html, new RegExp('onclick="confirmDismissStaff\\(' + employee.id + '\\)"'));
  }
  assert.doesNotMatch(html, /<article class="c workspace-panel"><div class="workspace-header"><div><h4>/,
    'the former full-size employee cards are gone');
  assert.deepEqual(economicState(state), before, 'table rendering must not change staff or money');
});

test('table rows show current training and preserve individual employee actions', t => {
  const { state } = fixture(t);
  const employee = state.staff.employees[0];
  let html = staffScreen();
  assert.match(html, new RegExp('onclick="startStaffTraining\\(' + employee.id + '\\)"'));
  assert.match(html, /Career &amp; training/);
  assert.equal(startStaffTraining(employee.id), true);
  html = staffScreen();
  assert.match(html, new RegExp('data-staff-employee-id="' + employee.id + '"'));
  assert.match(html, /staff-status is-training/);
  assert.match(html, /Training in progress/);
  assert.match(html, /Cancel training/);
  assert.match(html, new RegExp('onclick="confirmCancelStaffTraining\\(' + employee.id + '\\)"'));
  assert.doesNotMatch(html, new RegExp('onclick="startStaffTraining\\(' + employee.id + '\\)"'));
  assert.match(html, /Current contribution is halved/);
  state.d = 14;
  advanceStaffWeek(state);
  html = staffScreen();
  assert.match(html, /Training history \(1\)/);
  assert.match(html, /staff-status is-available/);
  assert.match(html, /Weekly salary/);
});

test('department staff circles track headcount and office capacity', t => {
  const { state } = fixture(t);
  let html = staffScreen();
  assert.equal((html.match(/class="role-capacity-ring"/g) || []).length, STAFF_ROLES.length);
  assert.match(html, /role="progressbar" aria-label="Designer staff capacity" aria-valuemin="0" aria-valuemax="10" aria-valuenow="1"/);
  assert.match(html, /aria-valuetext="1 of 10 employees" style="--role-fill:10%"/);
  assert.match(html, /aria-label="Operations engineer staff capacity" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0"/);
  const before = structuredClone(state);
  staffScreen();
  assert.deepEqual(state, before, 'rendering must not hire staff or change capacity');
  assert.equal(upgradeStaffFacility('office'), true);
  html = staffScreen();
  assert.match(html, /aria-label="Designer staff capacity" aria-valuemin="0" aria-valuemax="15" aria-valuenow="1"/);
  assert.match(html, /aria-valuetext="1 of 15 employees" style="--role-fill:7%"/);
  assert.equal(hireBaselineEmployee(state, 'des').ok, true);
  html = staffScreen();
  assert.match(html, /aria-valuetext="2 of 15 employees" style="--role-fill:13%"/);
});

test('weekly candidates stay stable during rendering; recruitment charges one fee and adds the selected profile', t => {
  const { state, writes } = fixture(t);
  const cash = state.cash;
  assert.equal(refreshRecruitment(), true);
  assert.equal(state.staff.candidates.length, STAFF_ROLES.length * 3);
  const before = structuredClone(state);
  const html = staffScreen();
  assert.match(recruitmentScreen(), /Candidates refreshed this week/);
  assert.match(recruitmentScreen(), /Recruitment fee/);
  assert.match(html, /Weekly salary/);
  assert.match(recruitmentScreen(), /\$2,000/);
  assert.match(html, /\$3,200/);
  assert.match(recruitmentScreen(), /\$4,400/);
  assert.equal([...recruitmentScreen().matchAll(/onclick="recruitStaff\(/g)].length, STAFF_ROLES.length * 3);
  assert.doesNotMatch(html, /Weekly recruitment|onclick="recruitStaff\(/);
  staffScreen(); recruitmentScreen(); facilitiesScreen();
  assert.deepEqual(state, before);
  assert.equal(refreshRecruitment(), false);
  assert.deepEqual(state.staff, before.staff);
  assert.equal(state.cash, cash);
  const candidate = state.staff.candidates.find(entry => entry.role === 'ops' && entry.skill === 3);
  assert.equal(recruitStaff(candidate.id), true);
  const employee = state.staff.employees.at(-1);
  assert.equal(employee.name, candidate.name);
  assert.equal(employee.role, 'ops');
  assert.equal(employee.skill, 3);
  assert.equal(employee.salary, 1200);
  assert.equal(state.cash, cash - 4400);
  assert.equal(state.staff.candidates.some(entry => entry.id === candidate.id), false);
  assert.equal(staffSummary(state).effects.serverCostMultiplier, .94);
  assert.equal(writes.at(-1).state.staff.employees.at(-1).id, employee.id);
  const after = economicState(state);
  assert.equal(recruitStaff(candidate.id), false);
  assert.deepEqual(economicState(state), after);
});

test('recruitment controls explain cash, role and headcount limits and rejected actions preserve the roster', t => {
  const { state } = fixture(t, { counts: { des: 10, art: 1, eng: 1, cm: 1 } });
  refreshRecruitment();
  const designer = state.staff.candidates.find(entry => entry.role === 'des');
  let html = recruitmentScreen();
  assert.match(html, /Role limit reached/);
  assert.match(html, new RegExp('onclick="recruitStaff\\(' + designer.id + '\\)"[^>]* disabled'));
  let before = economicState(state);
  assert.equal(recruitStaff(designer.id), false);
  assert.deepEqual(economicState(state), before);
  state.cash = 0;
  const artist = state.staff.candidates.find(entry => entry.role === 'art');
  assert.match(recruitmentScreen(), /Insufficient cash for the recruitment fee/);
  before = economicState(state);
  assert.equal(recruitStaff(artist.id), false);
  assert.deepEqual(economicState(state), before);
  delete state.staff;
  state.st = { des: 10, art: 10, eng: 10, cm: 10 };
  state.cash = 100000;
  migrateStaffState(state);
  refreshRecruitment();
  assert.match(recruitmentScreen(), /Studio is full/);
  const candidate = state.staff.candidates.find(entry => entry.role === 'ops');
  before = economicState(state);
  assert.equal(recruitStaff(candidate.id), false);
  assert.deepEqual(economicState(state), before);
});

test('training displays the real fee, slot limit, reduced work and later salary increase', t => {
  const { state } = fixture(t);
  const employee = state.staff.employees[0], cash = state.cash;
  state.d = 6;
  assert.match(staffScreen(), /Training reduces availability/);
  assert.match(staffScreen(), /Completes in week 3/);
  assert.equal(startStaffTraining(employee.id), true);
  assert.equal(state.cash, cash - 2000);
  assert.equal(employee.salary, 800);
  let html = staffScreen();
  assert.match(html, /Training in progress/);
  assert.match(html, /finishes in week 3/);
  assert.match(html, /2 work points \/ week/);
  assert.match(html, /Weekly salary becomes \$1,000/);
  assert.match(html, /1 \/ 4/);
  assert.match(html, /openGroupTraining/);
  for (const other of state.staff.employees.slice(1)) assert.equal(startStaffTraining(other.id), true);
  assert.match(staffScreen(), /4 \/ 4/);
  const extra = hireBaselineEmployee(state,'eng').employee;
  assert.match(staffScreen(), /All training slots are in use/);
  const before = economicState(state);
  assert.equal(startStaffTraining(extra.id), false);
  assert.deepEqual(economicState(state), before);
  state.d = 14;
  assert.equal(advanceStaffWeek(state).completed.length, 4);
  html = staffScreen();
  assert.match(html, /4\.6 work points \/ week/);
  assert.match(html, /Training history \(1\)/);
  assert.match(html, /Completed in week 3/);
  assert.equal(employee.skill, 2);
  assert.equal(employee.salary, 1000);
  assert.equal(state.cash, cash - 4 * 2000 - 2000);
});

test('training cancellation and employee dismissal wait for confirmation and never refund fees', t => {
  const { state, elements } = fixture(t);
  const employee = state.staff.employees[0];
  startStaffTraining(employee.id);
  const cash = state.cash, before = economicState(state);
  assert.equal(confirmCancelStaffTraining(employee.id), true);
  assert.match(elements.get('#md').innerHTML, /training fee is not refunded/);
  assert.deepEqual(economicState(state), before);
  mc(0);
  assert.deepEqual(economicState(state), before);
  assert.equal(runtime.modalOpen, false);
  confirmCancelStaffTraining(employee.id);
  mc(1);
  assert.equal(employee.training, null);
  assert.equal(employee.skill, 1);
  assert.equal(employee.trainingHistory[0].status, 'cancelled');
  assert.equal(state.cash, cash);
  startStaffTraining(employee.id);
  const chargedCash = state.cash, headcount = state.staff.employees.length;
  assert.equal(confirmDismissStaff(employee.id), true);
  assert.match(elements.get('#md').innerHTML, /active training will also be lost/);
  assert.equal(state.staff.employees.length, headcount);
  mc(0);
  assert.equal(state.staff.employees.length, headcount);
  confirmDismissStaff(employee.id);
  mc(1);
  assert.equal(state.staff.employees.length, headcount - 1);
  assert.equal(state.st.des, 0);
  assert.equal(state.cash, chargedCash);
  assert.equal(runtime.modalOpen, false);
});

test('old confirmation callbacks cannot dismiss a changed employee or a replacement game', t => {
  const { state } = fixture(t);
  const employee = state.staff.employees[0];
  confirmDismissStaff(employee.id);
  const staleEmployee = runtime.MB[1];
  mclose();
  assert.equal(startStaffTraining(employee.id), true);
  const afterTraining = economicState(state);
  staleEmployee();
  assert.deepEqual(economicState(state), afterTraining);
  assert.match(state.ui.staffError, /staff record changed/);
  confirmDismissStaff(employee.id);
  const staleGame = runtime.MB[1];
  mclose();
  runtime.S = structuredClone(state);
  const replacement = runtime.S, beforeReplacement = economicState(replacement);
  staleGame();
  assert.deepEqual(economicState(replacement), beforeReplacement);
  assert.match(replacement.ui.staffError, /staff record changed/);
});

test('facility screens expose actual immediate benefits, rising prices, upkeep and maximum level', t => {
  const { state } = fixture(t);
  const before = structuredClone(state), html = facilitiesScreen();
  assert.match(html, /Studio office/);
  assert.match(html, /Training room/);
  assert.match(html, /QA lab/);
  assert.match(html, /Training slots.*4<span class="office-next"> → 6/);
  assert.match(html, /Risk reduction.*0 pp<span class="office-next"> → 3 pp/);
  assert.match(html, /openGroupTraining/);
  assert.match(html, /<td>24<\/td>/);
  assert.match(html, /<td>\+35%<\/td>/);
  assert.match(html, /Staff capacity.*40<span class="office-next"> → 60/);
  assert.match(html, /Per standard role.*10<span class="office-next"> → 15/);
  assert.match(html, /\$25,000/);
  assert.match(html, /\$18,000/);
  assert.match(html, /\$22,000/);
  assert.match(html, /Weekly upkeep.*\$0<span class="office-next"> → \$750/);
  assert.match(html, /One Game advisor per studio/);
  assert.deepEqual(state, before);
  const cash = state.cash;
  assert.equal(upgradeStaffFacility('office'), true);
  assert.equal(state.cash, cash - 25000);
  assert.equal(state.staff.employees.length, 4);
  assert.equal(staffSummary(state).headcountLimit, 60);
  assert.equal(staffSummary(state).facilityUpkeep, 750);
  assert.match(facilitiesScreen(), /Upgrade to level 2 · \$50,000/);
  assert.equal(upgradeStaffFacility('office'), true);
  assert.equal(upgradeStaffFacility('office'), true);
  for(let level=4;level<=10;level++) assert.equal(upgradeStaffFacility('office'), true);
  assert.match(facilitiesScreen(), /Level 10 \/ 10/);
  assert.doesNotMatch(facilitiesScreen(), /onclick="upgradeStaffFacility\('office'\)"/);
  assert.match(facilitiesScreen(), /disabled>Maximum level/);
  const maximum = economicState(state);
  assert.equal(upgradeStaffFacility('office'), false);
  assert.deepEqual(economicState(state), maximum);
  assert.equal(upgradeStaffFacility('constructor'), false);
  assert.deepEqual(economicState(state), maximum);
  state.cash = 0;
  assert.match(facilitiesScreen(), /not enough cash for this facility upgrade/);
  const insufficient = economicState(state);
  assert.equal(upgradeStaffFacility('training'), false);
  assert.deepEqual(economicState(state), insufficient);
});

test('employee and candidate names and status messages are escaped in cards, labels and confirmations', t => {
  const { state, elements } = fixture(t);
  refreshRecruitment();
  const employee = state.staff.employees[0];
  employee.name = '<img src=x onerror="bad()">';
  state.staff.candidates[0].name = 'A & <svg> "candidate"';
  state.ui.staffError = '<script>bad()</script>';
  state.ui.staffMessage = 'A <b>saved</b> message';
  const html = staffScreen();
  assert.doesNotMatch(html, /<img\b|<script\b|<svg\b|<b>saved<\/b>/);
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt;/);
  const recruitmentHtml = recruitmentScreen();
  assert.doesNotMatch(recruitmentHtml, /<img\b|<script\b|<svg\b|<b>saved<\/b>/);
  assert.match(recruitmentHtml, /A &amp; &lt;svg&gt; &quot;candidate&quot;/);
  assert.doesNotMatch(html, /&lt;svg&gt; &quot;candidate&quot;/);
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  confirmDismissStaff(employee.id);
  assert.doesNotMatch(elements.get('#md').innerHTML, /<img\b/);
  assert.match(elements.get('#md').innerHTML, /&lt;img/);
});

test('maximum skills and optional business roles show truthful contributions without starting new training', t => {
  const { state } = fixture(t);
  const employee = state.staff.employees[0];
  employee.skill = 5; employee.salary = 1600;
  assert.equal(hireBaselineEmployee(state, 'marketing').ok, true);
  assert.match(staffScreen(), /Maximum skill reached \(5 \/ 5\)/);
  assert.match(staffScreen(), /6\.4 work points \/ week/);
  assert.match(staffScreen(), /\+1\.5% player acquisition before team cap/);
  assert.doesNotMatch(staffScreen(), new RegExp('onclick="startStaffTraining\\(' + employee.id + '\\)"'));
  const before = economicState(state);
  assert.equal(startStaffTraining(employee.id), false);
  assert.match(state.ui.staffError, /maximum skill level/);
  assert.deepEqual(economicState(state), before);
});

test('Advisor recruitment controls show one slot and disable extra candidates after hiring', t => {
  const { state } = fixture(t);
  assert.equal(refreshRecruitment(), true);
  const offers = state.staff.candidates.filter(candidate => candidate.role === 'advisor');
  assert.equal(offers.length, 3, 'the candidate list still offers advisor skill levels');
  assert.equal(recruitStaff(offers[2].id), true);
  assert.equal(staffSummary(state).counts.advisor, 1);
  const html = recruitmentScreen();
  for (const offer of offers.slice(0, 2)) {
    assert.match(html, new RegExp('onclick="recruitStaff\\(' + offer.id + '\\)"[^>]* disabled'));
  }
  assert.match(html, /Advisor position filled/);
  assert.match(html, /Dismiss your current Game advisor/);
  assert.match(staffScreen(), /aria-label="Game advisor staff capacity" aria-valuemin="0" aria-valuemax="1" aria-valuenow="1"/);
  assert.match(staffScreen(), /1 of 1 employees/);

  const before = economicState(state);
  assert.equal(recruitStaff(offers[0].id), false);
  assert.deepEqual(economicState(state), before, 'a forced click cannot hire or charge a second advisor');

  const employee = state.staff.employees.find(entry => entry.role === 'advisor');
  assert.equal(confirmDismissStaff(employee.id), true);
  mc(1);
  assert.equal(staffSummary(state).counts.advisor, 0);
  assert.match(staffScreen(), /aria-label="Game advisor staff capacity" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0"/);
  assert.doesNotMatch(recruitmentScreen(), /Advisor position filled/);
  assert.equal(recruitStaff(offers[0].id), true);
  assert.equal(staffSummary(state).counts.advisor, 1);
});
