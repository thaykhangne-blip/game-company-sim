import { DEPARTMENTS, departmentForRole } from './organization-model.js';
import { recordFinance } from './finance-model.js';

const WORK_MODES = Object.freeze({
  balanced: { label: 'Balanced', factor: 1, payrollFactor: 1, fatigue: -2, happiness: 0 },
  overtime: { label: 'Overtime', factor: 1.2, payrollFactor: 1.2, fatigue: 9, happiness: -2 },
  crunch: { label: 'Crunch', factor: 1.35, payrollFactor: 1.35, fatigue: 18, happiness: -6 },
  recovery: { label: 'Recovery', factor: .75, payrollFactor: 1, fatigue: -14, happiness: 3 }
});
const LEAVE_TYPES = Object.freeze({
  annual: { label: 'Annual leave', paid: true, usesBalance: true },
  sick: { label: 'Sick leave', paid: true, usesBalance: false },
  recovery: { label: 'Burnout recovery', paid: true, usesBalance: false },
  personal: { label: 'Personal leave', paid: true, usesBalance: true },
  unpaid: { label: 'Unpaid leave', paid: false, usesBalance: false }
});
const MAX_CASES = 40, MAX_LEAVE_HISTORY = 30;
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = n => Number.isSafeInteger(n) && n > 0;
const int = n => Number.isSafeInteger(n) && n >= 0;
const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const departmentId = (state, employee) =>
  state?.organization?.assignments?.[employee.id] || departmentForRole(employee.role);
const profileDefaults = week => ({
  happiness: 70, fatigue: 10, loyalty: 65, leaveBalance: 4, leave: null,
  leaveYear: Math.floor((week - 1) / 48), lastBonusWeek: null, workStreak: 0
});
function initialEmployeeWellbeing(state) {
  const week = weekOf(state);
  return { version: 1, lastWeek: week, workModes: Object.fromEntries(DEPARTMENTS.map(dept => [dept.id, 'balanced'])),
    employees: Object.fromEntries((state?.staff?.employees || []).map(e => [e.id, profileDefaults(week)])),
    cases: [], nextCaseId: 1, leaveHistory: [] };
}
function migrateEmployeeWellbeing(state) {
  if (!object(state) || !state.staff) return state;
  if (state.employeeWellbeing === undefined) state.employeeWellbeing = initialEmployeeWellbeing(state);
  const hr = state.employeeWellbeing;
  if (!object(hr) || hr.version !== 1 || !object(hr.employees)) return state;
  const existing = new Set((state.staff.employees || []).map(e => String(e.id)));
  for (const key of Object.keys(hr.employees))
    if (!existing.has(key)) delete hr.employees[key];
  for (const employee of state.staff.employees || [])
    if (!Object.hasOwn(hr.employees, employee.id)) hr.employees[employee.id] = profileDefaults(weekOf(state));
  for (const item of hr.cases || []) if (item.status === 'open' && !existing.has(String(item.employeeId))) {
    item.status = 'resolved'; item.resolvedWeek = weekOf(state); item.action = 'employee-left';
  }
  return state;
}
function validLeave(leave, week) {
  return leave === null || (object(leave) && Object.hasOwn(LEAVE_TYPES, leave.type) &&
    positive(leave.startWeek) && positive(leave.weeks) && leave.weeks <= 4 &&
    leave.endWeek === leave.startWeek + leave.weeks - 1 &&
    leave.startWeek <= week + 12 && leave.endWeek >= leave.startWeek &&
    positive(leave.approvedWeek) && leave.approvedWeek <= week &&
    leave.approvedWeek <= leave.startWeek);
}
function validEmployeeWellbeing(state) {
  if (state?.employeeWellbeing === undefined) return true;
  const hr = state.employeeWellbeing, week = weekOf(state);
  if (!object(hr) || hr.version !== 1 || !positive(hr.lastWeek) || hr.lastWeek > week ||
      !object(hr.workModes) || !object(hr.employees) ||
      Object.keys(hr.workModes).length !== DEPARTMENTS.length ||
      !DEPARTMENTS.every(dept => Object.hasOwn(WORK_MODES, hr.workModes[dept.id])) ||
      !Array.isArray(hr.cases) || hr.cases.length > MAX_CASES ||
      !positive(hr.nextCaseId) || !Array.isArray(hr.leaveHistory) ||
      hr.leaveHistory.length > MAX_LEAVE_HISTORY) return false;
  const staff = state.staff?.employees || [];
  if (Object.keys(hr.employees).length !== staff.length) return false;
  for (const employee of staff) {
    const p = hr.employees[employee.id];
    if (!object(p) || !['happiness', 'fatigue', 'loyalty'].every(k =>
        Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= 100) ||
      !int(p.leaveBalance) || p.leaveBalance > 6 ||
      !int(p.leaveYear) || p.leaveYear > Math.floor((week - 1) / 48) ||
      !int(p.workStreak) || p.workStreak > 1000 ||
      !(p.lastBonusWeek === null || positive(p.lastBonusWeek) && p.lastBonusWeek <= week) ||
      !validLeave(p.leave, week)) return false;
  }
  if (!Object.keys(hr.employees).every(id => /^[1-9]\d*$/.test(id) &&
    staff.some(employee => employee.id === Number(id)))) return false;
  const ids = new Set();
  for (const item of hr.cases) {
    if (!object(item) || !positive(item.id) || item.id >= hr.nextCaseId || ids.has(item.id) ||
      !positive(item.employeeId) || !['burnout','morale'].includes(item.type) ||
      !['open','resolved'].includes(item.status) || !positive(item.week) || item.week > week ||
      (item.status === 'resolved' && (!positive(item.resolvedWeek) ||
        item.resolvedWeek < item.week || item.resolvedWeek > week))) return false;
    ids.add(item.id);
  }
  return hr.leaveHistory.every(item => object(item) && positive(item.employeeId) &&
    Object.hasOwn(LEAVE_TYPES, item.type) && positive(item.startWeek) &&
    positive(item.endWeek) && item.endWeek >= item.startWeek && item.endWeek < week);
}
function currentProfile(state, employee) {
  return state?.employeeWellbeing?.employees?.[employee.id] || profileDefaults(weekOf(state));
}
function workModeFor(state, employee) {
  return WORK_MODES[state?.employeeWellbeing?.workModes?.[departmentId(state, employee)]] || WORK_MODES.balanced;
}
function isOnLeave(state, employee, week = weekOf(state)) {
  const leave = currentProfile(state, employee).leave;
  return !!leave && leave.startWeek <= week && leave.endWeek >= week;
}
function availableFraction(state, employee, week = weekOf(state)) {
  return isOnLeave(state, employee, week) ? 0 : 1;
}
function effectiveMultiplier(state, employee, week = weekOf(state)) {
  if (isOnLeave(state, employee, week)) return 0;
  const p = currentProfile(state, employee), mode = workModeFor(state, employee);
  const wellbeing = clamp(1 + .0015 * (p.happiness - 70) -
    .004 * Math.max(0, p.fatigue - 25), .55, 1.08);
  return Math.round(wellbeing * mode.factor * 1e6) / 1e6;
}
function activeWorkRoles(state) {
  const roles = new Set();
  // Each job contributes only its current unfinished stage; old non-staged jobs
  // retain their declared roles without changing the production engine.
  for (const job of Object.values(state?.jobs || {})) {
    if (!job || !(job.need > 0) || !(job.prog < job.need)) continue;
    if (Array.isArray(job.stages) && job.stages.length) {
      let cumulative = 0;
      for (const stage of job.stages) {
        cumulative += stage.need || 0;
        if (job.prog < cumulative - 1e-8) {
          if (typeof stage.role === 'string') roles.add(stage.role);
          break;
        }
      }
    } else for (const role of job.roles || []) roles.add(role);
  }
  if (state?.ph === 3) {
    roles.add('ops'); roles.add('cm'); roles.add('marketing'); roles.add('tester');
  }
  if (state?.ph === 2) roles.add('tester');
  return roles;
}
function staffPayMultiplier(state, employee, busyRoles = activeWorkRoles(state)) {
  if (isOnLeave(state, employee)) return currentProfile(state, employee).leave.type === 'unpaid' ? 0 : 1;
  const mode = workModeFor(state, employee);
  return busyRoles.has(employee.role) ? mode.payrollFactor : 1;
}
function setDepartmentWorkMode(state, id, mode) {
  migrateEmployeeWellbeing(state);
  if (!DEPARTMENTS.some(dept => dept.id === id) || !Object.hasOwn(WORK_MODES, mode) ||
      !validEmployeeWellbeing(state)) return { ok: false, error: 'Choose an available department and work mode.' };
  const old = state.employeeWellbeing.workModes[id];
  state.employeeWellbeing.workModes[id] = mode;
  return { ok: true, changed: old !== mode };
}
function scheduleEmployeeLeave(state, employeeId, type, startWeek, weeks = 1) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'The HR records need recovery.' };
  const current = weekOf(state);
  const employee = state.staff.employees.find(e => e.id === employeeId);
  const details = LEAVE_TYPES[type];
  if (!employee || !details || !positive(startWeek) || startWeek < current || startWeek > current + 12 ||
      !positive(weeks) || weeks > 4) return { ok: false, error: 'Choose a current employee and valid leave dates.' };
  const profile = state.employeeWellbeing.employees[employeeId];
  if (profile.leave) return { ok: false, error: 'This employee already has approved leave.' };
  if (employee.training) return { ok: false, error: 'Complete or cancel training before scheduling leave.' };
  if (details.usesBalance && profile.leaveBalance < weeks)
    return { ok: false, error: 'Not enough paid leave remains.' };
  if (details.usesBalance) profile.leaveBalance -= weeks;
  profile.leave = { type, startWeek, weeks, endWeek: startWeek + weeks - 1, approvedWeek: current };
  return { ok: true, employee, leave: { ...profile.leave } };
}
function cancelEmployeeLeave(state, employeeId) {
  migrateEmployeeWellbeing(state);
  const profile = state?.employeeWellbeing?.employees?.[employeeId];
  if (!profile?.leave || !validEmployeeWellbeing(state)) return { ok: false, error: 'No valid leave schedule.' };
  if (weekOf(state) >= profile.leave.startWeek) return { ok: false, error: 'Leave has already started.' };
  if (LEAVE_TYPES[profile.leave.type].usesBalance)
    profile.leaveBalance = Math.min(6, profile.leaveBalance + profile.leave.weeks);
  profile.leave = null;
  return { ok: true };
}
function grantEmployeeBonus(state, employeeId, amount) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'The HR records need recovery.' };
  const employee = state.staff.employees.find(e => e.id === employeeId);
  const profile = state.employeeWellbeing.employees[employeeId];
  if (!employee || !Number.isSafeInteger(amount) || amount < 100 || amount > 10000)
    return { ok: false, error: 'Choose an employee and a bonus between $100 and $10,000.' };
  if (profile.lastBonusWeek !== null && weekOf(state) - profile.lastBonusWeek < 4)
    return { ok: false, error: 'This employee received a bonus in the last four weeks.' };
  if (state.cash < amount) return { ok: false, error: 'The company cannot afford this bonus.' };
  state.cash -= amount;
  recordFinance(state, -amount, 'expense', 'Employee bonuses', 'Bonus paid to ' + employee.name);
  profile.happiness = clamp(profile.happiness + Math.min(12, 3 + amount / 500));
  profile.loyalty = clamp(profile.loyalty + 3);
  profile.lastBonusWeek = weekOf(state);
  return { ok: true, employee, cost: amount };
}
function addCase(hr, employee, type, week) {
  if (hr.cases.some(item => item.employeeId === employee.id && item.type === type &&
    (item.status === 'open' || week - (item.resolvedWeek || item.week) < 4))) return;
  if (!Number.isSafeInteger(hr.nextCaseId + 1)) return;
  hr.cases.push({ id: hr.nextCaseId++, employeeId: employee.id, type, week, status: 'open' });
  if (hr.cases.length > MAX_CASES) {
    const doneIndex = hr.cases.findIndex(item => item.status === 'resolved');
    if (doneIndex >= 0) hr.cases.splice(doneIndex, 1);
    else hr.cases.shift();
  }
}
function advanceEmployeeWellbeingWeek(state, week = weekOf(state), busyRoles = activeWorkRoles(state)) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state) || !positive(week) || week > weekOf(state))
    return { ok: false, error: 'Cannot advance invalid HR state.' };
  const hr = state.employeeWellbeing;
  if (week <= hr.lastWeek) return { ok: true, changed: false, casesAdded: 0 };
  const previousCount = hr.cases.length;
  for (let current = hr.lastWeek + 1; current <= week; current++) {
    for (const employee of state.staff.employees) {
      const p = hr.employees[employee.id];
      const year = Math.floor((current - 1) / 48);
      if (year > p.leaveYear) {
        p.leaveBalance = Math.min(6, p.leaveBalance + (year - p.leaveYear) * 4);
        p.leaveYear = year;
      }
      const leave = p.leave, away = leave && current >= leave.startWeek && current <= leave.endWeek;
      const mode = workModeFor(state, employee);
      const working = !away && busyRoles.has(employee.role);
      if (away) {
        p.fatigue = clamp(p.fatigue - (leave.type === 'sick' ? 12 : 25));
        p.happiness = clamp(p.happiness + (leave.type === 'unpaid' ? 0 : 4));
        p.workStreak = 0;
      } else if (working) {
        p.fatigue = clamp(p.fatigue + mode.fatigue);
        p.happiness = clamp(p.happiness + mode.happiness);
        p.workStreak = ['overtime', 'crunch'].includes(hr.workModes[departmentId(state, employee)]) ?
          Math.min(1000, p.workStreak + 1) : 0;
        if (p.workStreak >= 3) p.happiness = clamp(p.happiness - 1);
      } else {
        p.fatigue = clamp(p.fatigue - 6); p.happiness = clamp(p.happiness + 1); p.workStreak = 0;
      }
      p.loyalty = clamp(p.loyalty + (p.happiness >= 80 && p.fatigue < 55 ? 1 :
        p.happiness <= 35 ? -1 : 0));
      if (leave && current > leave.endWeek) {
        hr.leaveHistory.push({ employeeId: employee.id, type: leave.type,
          startWeek: leave.startWeek, endWeek: leave.endWeek });
        if (hr.leaveHistory.length > MAX_LEAVE_HISTORY) hr.leaveHistory.shift();
        p.leave = null;
      }
      if (p.fatigue >= 82) addCase(hr, employee, 'burnout', current);
      if (p.happiness <= 30) addCase(hr, employee, 'morale', current);
    }
  }
  hr.lastWeek = week;
  return { ok: true, changed: true, casesAdded: Math.max(0, hr.cases.length - previousCount) };
}
function resolveEmployeeCase(state, caseId, action) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'Invalid HR data.' };
  const item = state.employeeWellbeing.cases.find(c => c.id === caseId && c.status === 'open');
  const employee = state.staff.employees.find(e => e.id === item?.employeeId);
  if (!item || !employee) return { ok: false, error: 'No open case for an active employee.' };
  const profile = state.employeeWellbeing.employees[employee.id];
  if (action === 'recovery') {
    const result = scheduleEmployeeLeave(state, employee.id, 'recovery', weekOf(state) + 1, 1);
    if (!result.ok) return result;
  } else if (action === 'bonus') {
    const result = grantEmployeeBonus(state, employee.id, 1000);
    if (!result.ok) return result;
  } else if (action === 'rebalance') {
    state.employeeWellbeing.workModes[departmentId(state, employee)] = 'recovery';
    profile.happiness = clamp(profile.happiness + 5);
    profile.fatigue = clamp(profile.fatigue - 5);
  } else return { ok: false, error: 'Choose a recognized HR intervention.' };
  item.status = 'resolved'; item.resolvedWeek = weekOf(state); item.action = action;
  return { ok: true, employee, type: item.type, action };
}

export { WORK_MODES, LEAVE_TYPES, profileDefaults, initialEmployeeWellbeing,
  migrateEmployeeWellbeing, validEmployeeWellbeing, currentProfile, workModeFor,
  isOnLeave, availableFraction, effectiveMultiplier, activeWorkRoles, staffPayMultiplier,
  setDepartmentWorkMode, scheduleEmployeeLeave, cancelEmployeeLeave, grantEmployeeBonus,
  advanceEmployeeWellbeingWeek, resolveEmployeeCase };
