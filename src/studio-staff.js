import { projectCash, officeCapacity, trainingSeats, labShare, projectSeats } from './company-resources.js';
import { otherTitle } from './portfolio-state.js';
export { officeCapacity, trainingSeats };
import { recordFinance } from './finance-model.js';
import { migrateOrganizationState, managerWeeklyAllowance, managerCapacityFraction } from './organization-model.js';
import { migrateEmployeeWellbeing, effectiveMultiplier, availableFraction, staffPayMultiplier, currentProfile } from './employee-wellbeing.js';
import { careerAllowance } from './hr-careers.js';
import { migrateWorkforce, teamWorkFraction, internCapacity, outsourcedCapacity } from './workforce-teams.js';

const STAFF_ROLES = [
  { id: 'des', name: 'Designer', production: true, description: 'Develops gameplay, stories and roster concepts.' },
  { id: 'art', name: 'Artist', production: true, description: 'Produces visual assets, animation, audio and roster presentation.' },
  { id: 'eng', name: 'Engineer', production: true, description: 'Implements game systems and production pipelines.' },
  { id: 'tester', name: 'Tester', production: false,
    description: 'Dedicated QA specialist. Higher tester skill improves release polish and test reliability.' },
  { id: 'cm', name: 'Community manager', production: true, description: 'Develops community support, communications and issue triage.' },
  { id: 'ops', name: 'Operations engineer', production: false,
    description: 'Reduces live server costs by 2% per skill point, up to a 25% total saving.' },
  { id: 'marketing', name: 'Marketing specialist', production: false,
    description: 'Improves player acquisition by 1.5% per skill point, up to a 30% total bonus.' },
  { id: 'hr', name: 'HR specialist', production: false,
    description: 'Supports employee wellbeing, reducing fatigue and improving morale as your HR team grows.' },
  { id: 'finance', name: 'Finance specialist', production: false,
    description: 'Negotiates lower platform fees on this game’s sales. A Finance manager can secure a further discount.' },
  { id: 'advisor', name: 'Game advisor', production: false,
    description: 'Only one may be hired at a time. Offers recommendations on design, roster, economy, launch and updates; training improves judgement.' }
];

const FACILITIES = [
  { id: 'office', name: 'Studio office', maxLevel: 10, baseCost: 25000, upkeepPerLevel: 750,
    description: 'Each level adds 20 staff places and 5 per standard role. One Game advisor per studio.' },
  { id: 'training', name: 'Training room', maxLevel: 10, baseCost: 18000, upkeepPerLevel: 400,
    description: 'Start with 4 seats. Each level adds 2 more, up to 24.' },
  { id: 'qa', name: 'QA lab', maxLevel: 10, baseCost: 22000, upkeepPerLevel: 600,
    description: 'Levels 1–3 cut test risk by 3 percentage points each, with a 1% floor. Levels 4–10 speed up launch and release QA by 5% each.' }
];

const PRODUCTION_ROLES = STAFF_ROLES.filter(role => role.production).map(role => role.id);
const FIRST_NAMES = ['Mina', 'Kai', 'Rin', 'Sora', 'Theo', 'Ada', 'Lena', 'Noah', 'Jun', 'Iris', 'Ari', 'Niko', 'Eli', 'Maya'];
const LAST_NAMES = ['Vale', 'Rowan', 'Aster', 'Reed', 'Park', 'Lin', 'Hart', 'Mori', 'Stone', 'Quinn', 'Wren', 'Lane', 'Lake', 'Moon'];
const MAX_PROFILES = 1000;
const MAX_GAME_ADVISORS = 1;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const weekOf = state => Math.floor(Math.max(0, finite(state?.d) ? state.d : 0) / 7) + 1;
const roleOf = id => typeof id === 'string' ? STAFF_ROLES.find(role => role.id === id) : undefined;
const facilityOf = id => typeof id === 'string' ? FACILITIES.find(facility => facility.id === id) : undefined;
const validSkill = skill => Number.isInteger(skill) && skill >= 1 && skill <= 5;
const salaryFor = skill => 800 + 200 * (skill - 1);
const salaryWithRaises = (skill, raises = 0) => Math.round(salaryFor(skill) * Math.pow(1.045, raises));
const feeFor = skill => 2000 + 1200 * (skill - 1);
const rounded = value => Number(value.toFixed(6));
const error = message => ({ ok: false, error: message });
const roleLimit = staff => officeCapacity(staff.facilities.office).roleLimit;
const hiringRoleLimit = (staff, role) => role === 'advisor' ? MAX_GAME_ADVISORS : roleLimit(staff);
const headcountLimit = staff => officeCapacity(staff.facilities.office).headcountLimit;
const trainingSlots = staff => trainingSeats(staff.facilities.training);
const openToProject = (state,staff) => projectSeats(state,'training',trainingSlots(staff));

// Preserve the original risk curve and the tester bonus. Advanced labs
// accelerate QA work without changing any saved test result or work target.
export function qaLabBenefits(level = 0, state, splitLab) {
  const share=labShare(state,splitLab);
  return { riskReduction: rounded(3 * Math.min(level, 3)*share), speedBonus: rounded(5 * Math.max(0, level-3)*share) };
}
export const qaWorkRate = (state,splitLab) => 1 + qaLabBenefits(state?.staff?.facilities?.qa,state,splitLab).speedBonus / 100;
const activeTraining = employee => record(employee.training);

function syncCounts(state) {
  if (!record(state.st)) state.st = {};
  for (const role of PRODUCTION_ROLES) state.st[role] = state.staff.employees.filter(employee => employee.role === role).length;
}

function legacyCounts(state) {
  return Object.fromEntries(PRODUCTION_ROLES.map(role => [role, nonnegative(state?.st?.[role]) ? state.st[role] : 0]));
}

function seedRandom(seed) {
  let value = 2166136261;
  for (const char of String(seed)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value += 0x6D2B79F5;
    let next = Math.imul(value ^ value >>> 15, value | 1);
    next ^= next + Math.imul(next ^ next >>> 7, next | 61);
    return ((next ^ next >>> 14) >>> 0) / 4294967296;
  };
}

function randomValue(random) {
  try {
    const value = random();
    return finite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : .5;
  } catch { return .5; }
}

function uniqueName(random, used, fallbackId) {
  let base = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    base = FIRST_NAMES[Math.floor(randomValue(random) * FIRST_NAMES.length)] + ' ' +
      LAST_NAMES[Math.floor(randomValue(random) * LAST_NAMES.length)];
    if (!used.has(base.toLowerCase())) { used.add(base.toLowerCase()); return base; }
  }
  for (let suffix = 0; suffix <= used.size; suffix++) {
    const tail = ' ' + fallbackId + (suffix ? '-' + suffix : '');
    const name = base.slice(0, 40 - tail.length) + tail;
    if (!used.has(name.toLowerCase())) { used.add(name.toLowerCase()); return name; }
  }
}

function migrateStaffState(state) {
  if (!record(state)) return state;
  if (state.staff === undefined) {
    const counts = legacyCounts(state), total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    if (total > MAX_PROFILES) return state;
    const employees = [], used = new Set(), random = seedRandom('legacy:' + (state.g?.n || 'studio'));
    let id = 1;
    for (const role of PRODUCTION_ROLES) for (let index = 0; index < counts[role]; index++) {
      employees.push({ id, name: uniqueName(random, used, id), role, skill: 1, salary: 800,
        hiredWeek: null, legacy: true, training: null, trainingHistory: [] });
      id++;
    }
    state.staff = { version: 1, nextEmployeeId: id, nextCandidateId: 1, employees, candidates: [],
      candidateWeek: 0, lastWeek: weekOf(state), facilities: { office: 0, training: 0, qa: 0 } };
  }
  if (record(state.staff) && state.staff.version === 1 && Array.isArray(state.staff.employees)) {
    upgradeCandidateBoard(state);
    syncCounts(state);
  }
  return state;
}

// Old boards keep their hires, remaining candidates and IDs. Record the pool
// version so hiring the last specialist never refills their slot on reload.
const CANDIDATE_POOL_VERSION = 2;
function upgradeCandidateBoard(state) {
  const staff = state.staff, week = weekOf(state);
  if (staff.candidatePoolVersion === CANDIDATE_POOL_VERSION ||
      !Array.isArray(staff.candidates) || staff.candidateWeek !== week) return;
  const missing = ['hr','finance'].filter(role => !staff.candidates.some(c => c.role === role));
  if (!Number.isSafeInteger(staff.nextCandidateId + missing.length * 3) ||
      staff.candidates.length + missing.length * 3 > STAFF_ROLES.length * 3) return;
  const used = new Set([...staff.employees,...staff.candidates].map(c => c.name.toLowerCase()));
  for (const role of missing) {
    const random = seedRandom((state.g?.n || 'studio') + ':' + role + ':' + week + ':' + staff.nextCandidateId);
    for (const skill of [1,2,3]) {
      const id = staff.nextCandidateId++;
      staff.candidates.push({id, name:uniqueName(random,used,id), role, skill,
        salary:salaryFor(skill), fee:feeFor(skill), week});
    }
  }
  staff.candidatePoolVersion = CANDIDATE_POOL_VERSION;
}
function prepared(state) {
  if (!validStaffState(state)) return null;
  if (state.staff !== undefined) return { staff: state.staff, migrated: false };
  const preview = { ...state, st: { ...(state.st || {}) } };
  migrateStaffState(preview);
  return preview.staff ? { staff: preview.staff, migrated: true } : null;
}

function install(state, preparation) {
  if (preparation.migrated) state.staff = preparation.staff;
  syncCounts(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  migrateWorkforce(state);
}

function viewStaff(state) {
  return prepared(state)?.staff ?? { employees: [], candidates: [], candidateWeek: 0,
    facilities: { office: 0, training: 0, qa: 0 } };
}

function refreshCandidates(state, random) {
  const preparation = prepared(state);
  if (!preparation) return error('The saved staff records are invalid.');
  const { staff } = preparation, week = weekOf(state);
  if (staff.candidateWeek >= week) return error('The candidate list has already been refreshed this week.');
  if (!Number.isSafeInteger(staff.nextCandidateId + STAFF_ROLES.length * 3)) return error('No more candidate IDs are available.');
  const rng = typeof random === 'function' ? random : seedRandom((state.g?.n || 'studio') + ':' + week + ':' + staff.nextCandidateId);
  const used = new Set(staff.employees.map(employee => employee.name.toLowerCase())), candidates = [];
  let nextId = staff.nextCandidateId;
  for (const role of STAFF_ROLES) for (const skill of [1, 2, 3]) {
    candidates.push({ id: nextId, name: uniqueName(rng, used, nextId), role: role.id, skill,
      salary: salaryFor(skill), fee: feeFor(skill), week });
    nextId++;
  }
  staff.candidatePoolVersion = CANDIDATE_POOL_VERSION;
  staff.candidates = candidates; staff.nextCandidateId = nextId; staff.candidateWeek = week;
  install(state, preparation);
  return { ok: true, candidates, week };
}

export function officeLimitMessage(level, roleFull=false) {
  const limit = roleFull ? 'Role limit reached.' : 'Studio is full.';
  return limit + (level >= facilityOf('office').maxLevel ?
    ' The office is at maximum level.' : ' Upgrade the office to hire more staff.');
}

function hiringError(state, staff, role, fee) {
  if (!roleOf(role)) return 'Choose a valid staff role.';
  if (role === 'advisor' && (staff.employees.some(employee => employee.role === 'advisor') ||
      state.otherGame?.staff?.employees.some(employee => employee.role === 'advisor')))
    return 'Only one Game advisor can be hired. Dismiss the current advisor before recruiting another.';
  const elsewhere = state.otherGame?.staff?.employees || [];
  if (staff.employees.length + elsewhere.length >= headcountLimit(staff)) return officeLimitMessage(staff.facilities.office);
  if (staff.employees.length >= projectSeats(state,'office',headcountLimit(staff)))
    return 'Office seats are reserved for the other game. Adjust resource allocation.';
  if ([...staff.employees,...elsewhere].filter(employee => employee.role === role).length >= hiringRoleLimit(staff, role))
    return officeLimitMessage(staff.facilities.office,true);
  if (!finite(state.cash) || projectCash(state) < fee) return 'There is not enough cash to pay this recruitment fee.';
  if (!positive(staff.nextEmployeeId) || !Number.isSafeInteger(staff.nextEmployeeId + 1)) return 'No more employee IDs are available.';
  return '';
}

function hireProfile(state, preparation, profile, candidateId) {
  const { staff } = preparation;
  if (state.otherGame?.staff)
    staff.nextEmployeeId = Math.max(staff.nextEmployeeId,state.otherGame.staff.nextEmployeeId);
  const employee = { id: staff.nextEmployeeId++, name: profile.name, role: profile.role, skill: profile.skill,
    salary: salaryFor(profile.skill), hiredWeek: weekOf(state), training: null, trainingHistory: [] };
  staff.employees.push(employee);
  if (candidateId !== undefined) staff.candidates = staff.candidates.filter(candidate => candidate.id !== candidateId);
  state.cash -= feeFor(profile.skill);
  recordFinance(state,-feeFor(profile.skill),'expense','Staff recruitment','Hiring '+profile.name);
  install(state, preparation);
  // Both direct hires and recruited candidates receive a short, non-punitive
  // onboarding period. Mentorship can complete it early; legacy staff are unchanged.
  if (state.employeeWellbeing?.employees?.[employee.id])
    state.employeeWellbeing.employees[employee.id].onboardingUntilWeek = weekOf(state) + 3;
  return { ok: true, employee, cost: feeFor(profile.skill) };
}

function recruitEmployee(state, candidateId) {
  const preparation = prepared(state);
  if (!preparation || !positive(candidateId)) return error('Choose an available recruitment candidate.');
  const candidate = preparation.staff.candidates.find(candidate => candidate.id === candidateId);
  if (!candidate) return error('This candidate is no longer available. Refresh recruitment when the next week arrives.');
  const problem = hiringError(state, preparation.staff, candidate.role, candidate.fee);
  if (problem) return error(problem);
  return hireProfile(state, preparation, candidate, candidateId);
}

function hireBaselineEmployee(state, role, random) {
  const preparation = prepared(state);
  if (!preparation) return error('The saved staff records are invalid.');
  const problem = hiringError(state, preparation.staff, role, 2000);
  if (problem) return error(problem);
  const { staff } = preparation;
  const rng = typeof random === 'function' ? random : seedRandom('hire:' + (state.g?.n || 'studio') + ':' + staff.nextEmployeeId);
  const used = new Set([...staff.employees, ...staff.candidates].map(profile => profile.name.toLowerCase()));
  return hireProfile(state, preparation, { name: uniqueName(rng, used, staff.nextEmployeeId), role, skill: 1 });
}

function dismissEmployee(state, id) {
  const preparation = prepared(state);
  if (!preparation || !positive(id)) return error('Choose a current employee.');
  const employee = preparation.staff.employees.find(employee => employee.id === id);
  if (!employee) return error('This employee is no longer employed by the studio.');
  preparation.staff.employees = preparation.staff.employees.filter(employee => employee.id !== id);
  install(state, preparation);
  return { ok: true, employee, cost: 0 };
}

function trainingDetails(state, employee, slots, used) {
  const cost = employee ? 2000 * employee.skill : 0;
  const problem = !employee ? 'Choose a current employee.' : currentProfile(state, employee).leave ? 'Complete or cancel scheduled leave before training.' : activeTraining(employee) ? 'This employee is already training.' :
    employee.skill >= 5 ? 'This employee has reached the maximum skill level.' :
      used >= slots ? 'All training slots are in use.' :
        !finite(state.cash) || projectCash(state) < cost ? 'There is not enough cash to pay for this training.' : '';
  // The duration counts weekly work cycles. Starting partway through a week
  // still finishes at the second upcoming weekly boundary, not after 14 days.
  return { ok: !problem, available: !problem, error: problem, employeeId: employee?.id ?? null,
    fromSkill: employee?.skill ?? 0, toSkill: employee ? Math.min(5, employee.skill + 1) : 0,
    cost, weeks: 2, salaryAfter: employee ? salaryWithRaises(Math.min(5, employee.skill + 1), employee.raiseCount || 0) : 0,
    slots, used, capacityMultiplier: .5, startsWeek: weekOf(state), finishWeek: weekOf(state) + 2 };
}

// Build a whole roster from one validation pass, even in a 240-person studio.
function trainingOptions(state) {
  const staff = viewStaff(state);
  const slots = openToProject(state, staff), used = staff.employees.filter(activeTraining).length;
  return staff.employees.map(employee => ({ employee, ...trainingDetails(state, employee, slots, used) }));
}

function trainingQuote(state, id) {
  const staff = prepared(state)?.staff;
  if (!staff) return { ok: false, available: false, error: 'The saved staff records are invalid.',
    employeeId: null, cost: 0, weeks: 2, slots: 0, used: 0 };
  return trainingDetails(state, staff.employees.find(e => e.id === id), openToProject(state, staff),
    staff.employees.filter(activeTraining).length);
}

function trainEmployees(state, ids) {
  const preparation = prepared(state);
  if (!preparation) return error('The saved staff records are invalid.');
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length)
    return error('Choose each employee once.');
  const { staff } = preparation;
  const used = staff.employees.filter(activeTraining).length, slots = openToProject(state, staff);
  if (ids.length > slots - used) return error(used === slots ?
    'All training slots are in use.' : 'There are not enough open training slots.');
  // Validate every selection and the combined fee before starting any course.
  const byId = new Map(staff.employees.map(employee => [employee.id, employee]));
  const courses = [];
  let cost = 0;
  for (const id of ids) {
    const employee = byId.get(id);
    const quote = trainingDetails(state, employee, slots, used);
    if (!quote.ok) return error(quote.error);
    const nextId = employee.trainingHistory.reduce((highest, entry) => Math.max(highest, entry.id), 0) + 1;
    if (!positive(nextId)) return error('No more training IDs are available.');
    courses.push({ employee, training: { id: nextId, startedWeek: quote.startsWeek, finishWeek: quote.finishWeek,
      fromSkill: quote.fromSkill, toSkill: quote.toSkill, cost: quote.cost } });
    cost += quote.cost;
  }
  if (projectCash(state) < cost) return error('There is not enough cash to train this group.');
  for (const { employee, training } of courses) employee.training = training;
  state.cash -= cost;
  recordFinance(state, -cost, 'expense', 'Staff training', courses.length === 1 ?
    'Employee skills training' : 'Skills training for ' + courses.length + ' employees');
  install(state, preparation);
  return { ok: true, courses, cost, finishWeek: courses[0].training.finishWeek };
}

function trainEmployee(state, id) {
  const result = trainEmployees(state, [id]);
  return result.ok ? { ok: true, ...result.courses[0], cost: result.cost } : result;
}

function rememberTraining(employee, entry) {
  employee.trainingHistory.push(entry);
  employee.trainingHistory = employee.trainingHistory.slice(-40);
}

function cancelEmployeeTraining(state, id) {
  const preparation = prepared(state);
  if (!preparation || !positive(id)) return error('Choose a current employee.');
  const employee = preparation.staff.employees.find(employee => employee.id === id);
  if (!employee || !activeTraining(employee)) return error('This employee has no active training to cancel.');
  const training = { ...employee.training, status: 'cancelled', cancelledWeek: weekOf(state) };
  rememberTraining(employee, training); employee.training = null;
  install(state, preparation);
  return { ok: true, employee, training, cost: 0 };
}

function advanceStaffWeek(state, week = weekOf(state)) {
  const preparation = prepared(state);
  if (!preparation || !positive(week) || week > weekOf(state)) return error('Choose a valid elapsed studio week.');
  const { staff } = preparation;
  if (week <= staff.lastWeek) return { ok: true, week: staff.lastWeek, completed: [], raises: [], changed: false };
  const completed = [], raises = [];
  // Annual reviews are automatic and preserve existing skill-based salaries.
  // Each employee earns a 4.5% raise for each year of tenure.
  for (const employee of staff.employees) {
    const hireWeek = employee.hiredWeek || 1;
    const earned = Math.min(30, Math.max(0, Math.floor((week - hireWeek) / 48)));
    if (earned > (employee.raiseCount || 0)) {
      employee.raiseCount = earned;
      employee.salary = salaryWithRaises(employee.skill, earned);
      raises.push({ employeeId: employee.id, name: employee.name, salary: employee.salary });
    }
  }
  for (const employee of staff.employees) {
    if (!activeTraining(employee) || employee.training.finishWeek > week) continue;
    const training = { ...employee.training, status: 'completed', completedWeek: week };
    employee.skill = training.toSkill; employee.salary = salaryWithRaises(employee.skill, employee.raiseCount || 0); employee.training = null;
    rememberTraining(employee, training);
    completed.push({ employeeId: employee.id, name: employee.name, skill: employee.skill,
      salary: employee.salary, trainingId: training.id });
  }
  staff.lastWeek = week;
  install(state, preparation);
  return { ok: true, week, completed, raises, changed: true };
}

function facilityDetails(state, staff, id) {
  const facility = facilityOf(id), level = facility ? staff.facilities[id] : 0;
  const nextLevel = facility ? Math.min(facility.maxLevel, level + 1) : 0;
  const cost = facility ? facility.baseCost * (level + 1) : 0;
  const problem = !facility ? 'Choose a valid studio facility.' : level >= facility.maxLevel ? 'This facility is already at its maximum level.' :
    !finite(state.cash) || projectCash(state) < cost ? 'There is not enough cash for this facility upgrade.' : '';
  return { ok: !problem, available: !problem, error: problem, id, level, nextLevel, cost,
    upkeep: facility ? facility.upkeepPerLevel * level : 0,
    upkeepAfter: facility ? facility.upkeepPerLevel * nextLevel : 0 };
}

function facilityUpgradeQuote(state, id) {
  const preparation = prepared(state);
  return preparation ? facilityDetails(state, preparation.staff, id) : { ok: false, available: false,
    error: 'The saved staff records are invalid.', id, cost: 0 };
}

function upgradeFacility(state, id) {
  const preparation = prepared(state);
  if (!preparation) return error('The saved staff records are invalid.');
  const quote = facilityDetails(state, preparation.staff, id);
  if (!quote.ok) return error(quote.error);
  preparation.staff.facilities[id] = quote.nextLevel;
  if (state.otherGame) state.otherGame.staff.facilities[id] = quote.nextLevel;
  state.cash -= quote.cost;
  recordFinance(state,-quote.cost,'expense','Facilities','Studio facility upgrade');
  install(state, preparation);
  return { ok: true, facility: facilityOf(id), level: quote.nextLevel, cost: quote.cost, upkeep: quote.upkeepAfter };
}

function roleCapacity(state, role) {
  if (!PRODUCTION_ROLES.includes(role)) return 0;
  const staffCapacity=viewStaff(state).employees.filter(employee => employee.role === role).reduce((sum, employee) =>
    sum + 4 * (1 + .15 * (employee.skill - 1)) * (activeTraining(employee) ? .5 : 1) *
      effectiveMultiplier(state, employee) * teamWorkFraction(state,employee) *
      managerCapacityFraction(state, employee), 0);
  return rounded(staffCapacity + internCapacity(state,role) + outsourcedCapacity(state,role));
}

// Live updates are shorter, focused production sprints rather than an entire
// game's development cycle. Every available specialist adds capacity, while a
// skilled team also collaborates more efficiently. Only Live release-managed
// projects use this boost; launch development and legacy jobs are unchanged.
function liveUpdateRoleCapacity(state, role) {
  const base = roleCapacity(state, role);
  if (base <= 0 || state?.ph !== 3) return base;
  const workers = viewStaff(state).employees.filter(employee => employee.role === role);
  const effective = workers.reduce((sum, employee) => sum +
    (activeTraining(employee) ? .5 : 1) * availableFraction(state, employee) *
    managerCapacityFraction(state, employee) * teamWorkFraction(state,employee), 0);
  const skill = effective ? workers.reduce((sum, employee) =>
    sum + employee.skill * (activeTraining(employee) ? .5 : 1) *
    availableFraction(state, employee) * managerCapacityFraction(state, employee) *
    teamWorkFraction(state,employee), 0) / effective : 1;
  const teamSynergy = 1 + .16 * Math.max(0, Math.min(6, effective) - 1);
  const skillSynergy = 1 + .20 * (skill - 1);
  return rounded(base * Math.min(7.5, 2.8 * teamSynergy * skillSynergy));
}

function staffPayroll(state) {
  return viewStaff(state).employees.reduce((sum, employee) => sum +
    Math.round((employee.salary + careerAllowance(currentProfile(state, employee)) + managerWeeklyAllowance(state, employee)) *
      staffPayMultiplier(state, employee)), 0);
}

function effectsFor(staff, state, splitLab) {
  const skills = role => staff.employees.filter(employee => employee.role === role).reduce((sum, employee) =>
    sum + employee.skill * (activeTraining(employee) ? .5 : 1) *
      effectiveMultiplier(state, employee) * teamWorkFraction(state,employee) *
      managerCapacityFraction(state, employee), 0) + .35 * internCapacity(state,role);
  return { serverCostMultiplier: rounded(1 - Math.min(.25, .02 * skills('ops'))),
    marketingMultiplier: rounded(1 + Math.min(.3, .015 * skills('marketing'))),
    qualityBonus: qaLabBenefits(staff.facilities.qa,state,splitLab).riskReduction + Math.min(6, skills('tester') * .65),
    facilityUpkeep: FACILITIES.reduce((sum, facility) => sum + facility.upkeepPerLevel * staff.facilities[facility.id], 0) /
      (state?.studioResources ? 2 : 1) };
}

function staffEffects(state,splitLab) {
  return effectsFor(viewStaff(state), state,splitLab);
}

function staffSummary(state) {
  const staff = viewStaff(state), effects = effectsFor(staff, state);
  const payroll = staffPayroll(state);
  const interns = (state.workforce?.interns || []).filter(intern => intern.endWeek >= weekOf(state));
  const internStipends = interns.reduce((sum,intern)=>sum+intern.stipend,0);
  return { employees: staff.employees, candidates: staff.candidates, headcount: staff.employees.length,
    interns, internStipends,
    ...officeCapacity(staff.facilities.office),
    counts: Object.fromEntries(STAFF_ROLES.map(role => [role.id, staff.employees.filter(employee => employee.role === role.id).length])),
    trainingCount: staff.employees.filter(activeTraining).length, trainingSlots: openToProject(state, staff),
    payroll, facilityUpkeep: effects.facilityUpkeep, weeklyCost: payroll + effects.facilityUpkeep + internStipends,
    capacity: Object.fromEntries(PRODUCTION_ROLES.map(role => [role, roleCapacity(state, role)])),
    facilities: { ...staff.facilities }, effects, candidateWeek: staff.candidateWeek,
    canRefreshCandidates: staff.candidateWeek < weekOf(state) };
}

// HR reports all employees. Production still uses just the assigned roster.
export function companyStaff(state) {
  const a=staffSummary(state), other=otherTitle(state);
  if (!other) return a;
  const b=staffSummary(other);
  return {...a, employees:[...a.employees,...b.employees],headcount:a.headcount+b.headcount,
    counts:Object.fromEntries(STAFF_ROLES.map(({id})=>[id,a.counts[id]+b.counts[id]])),
    payroll:a.payroll+b.payroll,internStipends:a.internStipends+b.internStipends,
    facilityUpkeep:a.facilityUpkeep+b.facilityUpkeep, weeklyCost:a.weeklyCost+b.weeklyCost,
    trainingCount:a.trainingCount+b.trainingCount,trainingSlots:trainingSeats(a.facilities.training)};
}

function validTraining(entry, state) {
  return record(entry) && positive(entry.id) && positive(entry.startedWeek) && positive(entry.finishWeek) &&
    entry.startedWeek <= weekOf(state) && entry.finishWeek === entry.startedWeek + 2 &&
    Number.isInteger(entry.fromSkill) && entry.fromSkill >= 1 && entry.fromSkill < 5 &&
    entry.toSkill === entry.fromSkill + 1 && entry.cost === 2000 * entry.fromSkill;
}

function validStaffState(state) {
  if (!record(state)) return false;
  if (state.staff === undefined) {
    if (state.st === undefined) return true;
    return record(state.st) && PRODUCTION_ROLES.every(role => nonnegative(state.st[role])) &&
      PRODUCTION_ROLES.reduce((sum, role) => sum + state.st[role], 0) <= MAX_PROFILES;
  }
  const staff = state.staff, week = weekOf(state);
  if (!record(staff) || staff.version !== 1 || !positive(staff.nextEmployeeId) || !positive(staff.nextCandidateId) ||
      !Array.isArray(staff.employees) || staff.employees.length > MAX_PROFILES || !Array.isArray(staff.candidates) ||
      (staff.candidatePoolVersion !== undefined && staff.candidatePoolVersion !== CANDIDATE_POOL_VERSION) ||
      staff.candidates.length > STAFF_ROLES.length * 3 || !nonnegative(staff.candidateWeek) || staff.candidateWeek > week ||
      !positive(staff.lastWeek) || staff.lastWeek > week || !record(staff.facilities) ||
      !FACILITIES.every(facility => nonnegative(staff.facilities[facility.id]) && staff.facilities[facility.id] <= facility.maxLevel)) return false;
  const validName = name => typeof name === 'string' && !!name.trim() && name.length <= 40;
  for (const employee of staff.employees) {
    if (!record(employee) || !positive(employee.id) || employee.id >= staff.nextEmployeeId || !validName(employee.name) ||
        !roleOf(employee.role) || !validSkill(employee.skill) || employee.salary !== salaryWithRaises(employee.skill, employee.raiseCount || 0) ||
        (employee.raiseCount !== undefined && (!nonnegative(employee.raiseCount) || employee.raiseCount > 30)) ||
        !(positive(employee.hiredWeek) && employee.hiredWeek <= week || employee.hiredWeek === null && employee.legacy === true) ||
        !Array.isArray(employee.trainingHistory) || employee.trainingHistory.length > 40) return false;
    if (employee.training !== null && employee.training !== undefined &&
        (!validTraining(employee.training, state) || employee.training.fromSkill !== employee.skill ||
          employee.training.finishWeek <= staff.lastWeek)) return false;
    for (const entry of employee.trainingHistory) {
      if (!validTraining(entry, state) || !['completed', 'cancelled'].includes(entry.status)) return false;
      const ended = entry.status === 'completed' ? entry.completedWeek : entry.cancelledWeek;
      if (!positive(ended) || ended > week || ended < entry.startedWeek ||
          entry.status === 'completed' && ended < entry.finishWeek) return false;
    }
    const ids = [...employee.trainingHistory.map(entry => entry.id), ...(employee.training ? [employee.training.id] : [])];
    if (new Set(ids).size !== ids.length) return false;
  }
  for (const candidate of staff.candidates) if (!record(candidate) || !positive(candidate.id) || candidate.id >= staff.nextCandidateId ||
      !validName(candidate.name) || !roleOf(candidate.role) || !validSkill(candidate.skill) || candidate.skill > 3 ||
      candidate.salary !== salaryFor(candidate.skill) || candidate.fee !== feeFor(candidate.skill) ||
      !positive(candidate.week) || candidate.week !== staff.candidateWeek) return false;
  if (new Set(staff.employees.map(employee => employee.id)).size !== staff.employees.length ||
      new Set(staff.candidates.map(candidate => candidate.id)).size !== staff.candidates.length ||
      staff.employees.filter(activeTraining).length > trainingSlots(staff) || !record(state.st)) return false;
  return PRODUCTION_ROLES.every(role => state.st[role] === staff.employees.filter(employee => employee.role === role).length);
}

export { STAFF_ROLES, FACILITIES, MAX_GAME_ADVISORS, salaryFor, migrateStaffState, validStaffState, refreshCandidates, recruitEmployee,
  hireBaselineEmployee, dismissEmployee, trainingQuote, trainingOptions, trainEmployee, trainEmployees, cancelEmployeeTraining, advanceStaffWeek,
  facilityUpgradeQuote, upgradeFacility, roleCapacity, liveUpdateRoleCapacity, staffPayroll, staffEffects, staffSummary };
