import { projectCash } from './company-resources.js';
import { DEPARTMENTS, departmentForRole, managerWeeklyAllowance } from './organization-model.js';
import { recordFinance } from './finance-model.js';
import { teamWorkFraction } from './workforce-teams.js';
import { CAREER_LEVELS, BENEFIT_PLANS, currentBenefitPlan, careerAllowance,
  employeeProgress, promoteEmployee, coachEmployee, retentionOffer, setBenefitPlan } from './hr-careers.js';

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
  family: { label: 'Family leave', paid: true, usesBalance: false },
  unpaid: { label: 'Unpaid leave', paid: false, usesBalance: false }
});
const MAX_CASES = 240, MAX_LEAVE_HISTORY = 30;
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = n => Number.isSafeInteger(n) && n > 0;
const int = n => Number.isSafeInteger(n) && n >= 0;
const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const departmentId = (state, employee) =>
  state?.organization?.assignments?.[employee.id] || departmentForRole(employee.role);
const profileDefaults = week => ({
  happiness: 70, fatigue: 10, loyalty: 65, leaveBalance: 4, leave: null,
  leaveYear: Math.floor((week - 1) / 48), lastBonusWeek: null, workStreak: 0,
  careerLevel: 0, careerStartedWeek: week, lastPromotionWeek: null,
  lastCoachingWeek: null, lastRetentionWeek: null, onboardingUntilWeek: null,
  riskWeeks: 0, noticeUntilWeek: null
});
function initialEmployeeWellbeing(state) {
  const week = weekOf(state);
  return { version: 1, lastWeek: week, benefitPlan: 'basic', benefitChangedWeek: null,
    workModes: Object.fromEntries(DEPARTMENTS.map(dept => [dept.id, 'balanced'])),
    employees: Object.fromEntries((state?.staff?.employees || []).map(e => [e.id, profileDefaults(week)])),
    cases: [], nextCaseId: 1, leaveHistory: [] };
}
function migrateEmployeeWellbeing(state) {
  if (!object(state) || !state.staff) return state;
  if (state.employeeWellbeing === undefined) state.employeeWellbeing = initialEmployeeWellbeing(state);
  const hr = state.employeeWellbeing;
  if (!object(hr) || hr.version !== 1 || !object(hr.employees)) return state;
  if (hr.benefitPlan === undefined) hr.benefitPlan = 'basic';
  if (hr.benefitChangedWeek === undefined) hr.benefitChangedWeek = null;
  const existing = new Set((state.staff.employees || []).map(e => String(e.id)));
  for (const key of Object.keys(hr.employees))
    if (!existing.has(key)) delete hr.employees[key];
  for (const employee of state.staff.employees || []) {
    if (!Object.hasOwn(hr.employees, employee.id)) hr.employees[employee.id] = profileDefaults(weekOf(state));
    const profile = hr.employees[employee.id];
    if (!object(profile)) continue;
    const defaults = profileDefaults(weekOf(state));
    for (const [key, value] of Object.entries(defaults))
      if (profile[key] === undefined) profile[key] = value;
  }
  for (const item of hr.cases || []) if (item.status === 'open' && !existing.has(String(item.employeeId))) {
    item.status = 'resolved'; item.resolvedWeek = weekOf(state); item.action = 'employee-left';
    item.resolvedBy = 'system';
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
      hr.leaveHistory.length > MAX_LEAVE_HISTORY ||
      (hr.benefitPlan !== undefined && !Object.hasOwn(BENEFIT_PLANS, hr.benefitPlan)) ||
      (hr.benefitChangedWeek !== undefined && hr.benefitChangedWeek !== null &&
        (!positive(hr.benefitChangedWeek) || hr.benefitChangedWeek > week))) return false;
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
      !validLeave(p.leave, week) ||
      (p.careerLevel !== undefined && (!int(p.careerLevel) || p.careerLevel >= CAREER_LEVELS.length)) ||
      (p.careerStartedWeek !== undefined && (!positive(p.careerStartedWeek) || p.careerStartedWeek > week)) ||
      (p.riskWeeks !== undefined && (!int(p.riskWeeks) || p.riskWeeks > 1000)) ||
      !['lastPromotionWeek', 'lastCoachingWeek', 'lastRetentionWeek'].every(key =>
        p[key] === undefined || p[key] === null || positive(p[key]) && p[key] <= week) ||
      !['onboardingUntilWeek', 'noticeUntilWeek'].every(key =>
        p[key] === undefined || p[key] === null || positive(p[key]) && p[key] <= week + 4)) return false;
  }
  if (!Object.keys(hr.employees).every(id => /^[1-9]\d*$/.test(id) &&
    staff.some(employee => employee.id === Number(id)))) return false;
  const ids = new Set();
  for (const item of hr.cases) {
    if (!object(item) || !positive(item.id) || item.id >= hr.nextCaseId || ids.has(item.id) ||
      !positive(item.employeeId) || !['burnout','morale','retention','resignation','career'].includes(item.type) ||
      !['open','resolved'].includes(item.status) || !positive(item.week) || item.week > week ||
      (item.status === 'resolved' && (!positive(item.resolvedWeek) ||
        item.resolvedWeek < item.week || item.resolvedWeek > week)) ||
      (item.resolvedBy !== undefined &&
        (!['ceo','manager','system'].includes(item.resolvedBy) ||
          item.status!=='resolved')) ||
      (item.resolvedManagerId !== undefined &&
        (!positive(item.resolvedManagerId)||item.resolvedBy!=='manager'))) return false;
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
  const notice = p.noticeUntilWeek !== null && p.noticeUntilWeek !== undefined ? .85 : 1;
  return Math.round(wellbeing * mode.factor * notice * 1e6) / 1e6;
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
  // Light-duty reserve staff keep base pay rather than receiving overtime
  // premiums reserved for the squad doing the full production shift.
  return busyRoles.has(employee.role) && teamWorkFraction(state,employee)>=1 ?
    mode.payrollFactor : 1;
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
  if (projectCash(state) < amount) return { ok: false, error: 'The company cannot afford this bonus.' };
  state.cash -= amount;
  recordFinance(state, -amount, 'expense', 'Employee bonuses', 'Bonus paid to ' + employee.name);
  profile.happiness = clamp(profile.happiness + Math.min(12, 3 + amount / 500));
  profile.loyalty = clamp(profile.loyalty + 3);
  profile.lastBonusWeek = weekOf(state);
  return { ok: true, employee, cost: amount };
}
function addCase(hr, employee, type, week) {
  if (hr.cases.some(item => item.employeeId === employee.id &&
    (item.status === 'open' || item.type === type && week - (item.resolvedWeek || item.week) < 6))) return;
  if (!Number.isSafeInteger(hr.nextCaseId + 1)) return;
  if(hr.cases.length>=MAX_CASES){
    // Retain unresolved concerns; trim only the oldest resolved history.
    const doneIndex=hr.cases.findIndex(item=>item.status==='resolved');
    if(doneIndex<0)return;
    hr.cases.splice(doneIndex,1);
  }
  hr.cases.push({ id: hr.nextCaseId++, employeeId: employee.id, type, week, status: 'open' });
}
// HR specialists contribute actual work to studio wellbeing. The bonus is
// intentionally capped so HR hiring cannot make burnout/retention irrelevant.
function hrCapacity(state, week) {
  const points=(state.staff?.employees || []).filter(employee =>
    employee.role === 'hr' && departmentId(state,employee) === 'hr' &&
    !isOnLeave(state,employee,week)).reduce((sum, employee) =>
      sum + employee.skill * (employee.training ? .5 : 1) *
        (managerWeeklyAllowance(state,employee) ? .78 : 1), 0);
  const managerId=state.organization?.managerIds?.hr;
  const manager=managerId ? state.staff?.employees?.find(e=>e.id===managerId) : null;
  const lead=manager?.role === 'hr' && !isOnLeave(state,manager,week) ?
    Math.max(0,(state.organization?.managerProfiles?.[managerId]?.management||1)-1)*.6 : 0;
  return points+lead;
}
function hrTeamSupport(state, week = weekOf(state)) {
  const capacity=hrCapacity(state,week)+(state.otherGame ? hrCapacity(state.otherGame,week) : 0);
  return {capacity, fatigueRecovery:Math.min(3,Math.ceil(capacity/2)),
    moraleBonus:Math.min(2,Math.floor(capacity/4))};
}
function advanceEmployeeWellbeingWeek(state, week = weekOf(state), busyRoles = activeWorkRoles(state)) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state) || !positive(week) || week > weekOf(state))
    return { ok: false, error: 'Cannot advance invalid HR state.' };
  const hr = state.employeeWellbeing;
  if (week <= hr.lastWeek) return { ok: true, changed: false, casesAdded: 0 };
  const previousCount = hr.cases.length, departures = new Set();
  const benefits = currentBenefitPlan(state);
  for (let current = hr.lastWeek + 1; current <= week; current++) {
    const support=hrTeamSupport(state,current);
    for (const employee of state.staff.employees) {
      const p = hr.employees[employee.id];
      const year = Math.floor((current - 1) / 48);
      if (year > p.leaveYear) {
        p.leaveBalance = Math.min(6, p.leaveBalance + (year - p.leaveYear) * benefits.annualLeave);
        p.leaveYear = year;
      }
      const leave = p.leave, away = leave && current >= leave.startWeek && current <= leave.endWeek;
      const mode = workModeFor(state, employee);
      const leading = managerWeeklyAllowance(state, employee) > 0;
      const working = !away && (busyRoles.has(employee.role) || leading);
      const lightRotation = working && busyRoles.has(employee.role) &&
        teamWorkFraction(state,employee,current) < 1;
      if (away) {
        p.fatigue = clamp(p.fatigue - (leave.type === 'sick' ? 12 : 25) - benefits.weeklyRest);
        p.happiness = clamp(p.happiness + (leave.type === 'unpaid' ? 0 : 4) + benefits.morale);
        p.workStreak = 0;
      } else if (lightRotation) {
        // A reserve squad still supports hand-offs at reduced throughput,
        // but receives a meaningful recovery week even during crunch.
        p.fatigue = clamp(p.fatigue - 12 - benefits.weeklyRest);
        p.happiness = clamp(p.happiness + 2 + benefits.morale);
        p.workStreak = 0;
      } else if (working) {
        p.fatigue = clamp(p.fatigue + mode.fatigue + (leading ? 1 : 0) - benefits.weeklyRest);
        p.happiness = clamp(p.happiness + mode.happiness + benefits.morale);
        p.workStreak = ['overtime', 'crunch'].includes(hr.workModes[departmentId(state, employee)]) ?
          Math.min(1000, p.workStreak + 1) : 0;
        if (p.workStreak >= 3) p.happiness = clamp(p.happiness - 1);
      } else {
        p.fatigue = clamp(p.fatigue - 6 - benefits.weeklyRest);
        p.happiness = clamp(p.happiness + 1 + benefits.morale); p.workStreak = 0;
      }
      if(support.capacity > 0){
        p.fatigue=clamp(p.fatigue-support.fatigueRecovery);
        p.happiness=clamp(p.happiness+support.moraleBonus);
      }
      p.loyalty = clamp(p.loyalty + benefits.loyalty + (p.happiness >= 80 && p.fatigue < 55 ? 1 :
        p.happiness <= 35 ? -1 : 0));
      if (p.onboardingUntilWeek !== null && p.onboardingUntilWeek !== undefined &&
        current < p.onboardingUntilWeek) {
        p.happiness = clamp(p.happiness + 1);
        p.loyalty = clamp(p.loyalty + 1);
      }
      if (leave && current > leave.endWeek) {
        hr.leaveHistory.push({ employeeId: employee.id, type: leave.type,
          startWeek: leave.startWeek, endWeek: leave.endWeek });
        if (hr.leaveHistory.length > MAX_LEAVE_HISTORY) hr.leaveHistory.shift();
        p.leave = null;
      }
      if (p.happiness <= 38 && p.loyalty <= 45 || p.happiness <= 24)
        p.riskWeeks = Math.min(1000, (p.riskWeeks || 0) + 1);
      else p.riskWeeks = Math.max(0, (p.riskWeeks || 0) - 2);
      if (p.noticeUntilWeek !== null && p.noticeUntilWeek !== undefined) {
        if (current >= p.noticeUntilWeek) departures.add(employee.id);
        else if (!hr.cases.some(item => item.employeeId === employee.id &&
            item.status === 'resolved' && item.action === 'accept-departure'))
          addCase(hr, employee, 'resignation', current);
      } else {
        if (p.riskWeeks >= 12) {
          p.noticeUntilWeek = current + 3;
          addCase(hr, employee, 'resignation', current);
        } else if (p.riskWeeks >= 4) addCase(hr, employee, 'retention', current);
        if (p.fatigue >= 82) addCase(hr, employee, 'burnout', current);
        if (p.happiness <= 30) addCase(hr, employee, 'morale', current);
        if (!employee.legacy && employee.hiredWeek !== null &&
          current - employee.hiredWeek >= 48 && employee.skill >= 3 &&
          (p.careerLevel || 0) === 0 && p.happiness <= 60)
          addCase(hr, employee, 'career', current);
      }
    }
  }
  hr.lastWeek = week;
  return { ok: true, changed: true, casesAdded: Math.max(0, hr.cases.length - previousCount),
    departures: [...departures] };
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
  } else if (action === 'coaching') {
    const result = coachEmployee(state, employee.id);
    if (!result.ok) return result;
  } else if (action === 'promotion') {
    const result = promoteEmployee(state, employee.id);
    if (!result.ok) return result;
  } else if (action === 'retention') {
    const result = retentionOffer(state, employee.id);
    if (!result.ok) return result;
  } else if (action === 'accept-departure') {
    if (!['retention', 'resignation'].includes(item.type))
      return { ok: false, error: 'Only a resignation concern can start notice.' };
    profile.noticeUntilWeek = weekOf(state) + 3;
    profile.riskWeeks = 0;
  } else return { ok: false, error: 'Choose a recognized HR intervention.' };
  if (action !== 'accept-departure' && profile.noticeUntilWeek !== null &&
      profile.happiness >= 45 && profile.loyalty >= 45) {
    profile.noticeUntilWeek = null;
    profile.riskWeeks = 0;
  }
  item.status = 'resolved'; item.resolvedWeek = weekOf(state); item.action = action;
  return { ok: true, employee, type: item.type, action };
}

export { WORK_MODES, LEAVE_TYPES, profileDefaults, initialEmployeeWellbeing,
  migrateEmployeeWellbeing, validEmployeeWellbeing, currentProfile, workModeFor,
  isOnLeave, availableFraction, effectiveMultiplier, activeWorkRoles, staffPayMultiplier,
  setDepartmentWorkMode, scheduleEmployeeLeave, cancelEmployeeLeave, grantEmployeeBonus,
  advanceEmployeeWellbeingWeek, resolveEmployeeCase, hrTeamSupport };

// Preview only. No staff changes, work charges or game-time progression.
function leaveCoverageForecast(state, horizon = 4) {
  const weeks = Math.max(1, Math.min(8, Number.isInteger(horizon) ? horizon : 4));
  const start = weekOf(state), employees = state?.staff?.employees || [];
  return Array.from({ length: weeks }, (_, index) => {
    const week = start + index;
    return { week, teams: DEPARTMENTS.map(department => {
      const team = employees.filter(employee => departmentId(state, employee) === department.id);
      const away = team.filter(employee => isOnLeave(state, employee, week));
      return { departmentId: department.id, name: department.name, total: team.length,
        available: team.length - away.length, absent: away.map(employee => employee.name) };
    }) };
  });
}
function promoteEmployeeCareer(state, id) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'Invalid HR records.' };
  return promoteEmployee(state, id);
}
function coachEmployeeCareer(state, id) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'Invalid HR records.' };
  return coachEmployee(state, id);
}
function offerEmployeeRetention(state, id) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'Invalid HR records.' };
  return retentionOffer(state, id);
}
function setStudioBenefits(state, name) {
  migrateEmployeeWellbeing(state);
  if (!validEmployeeWellbeing(state)) return { ok: false, error: 'Invalid HR records.' };
  return setBenefitPlan(state, name);
}
export { leaveCoverageForecast, promoteEmployeeCareer, coachEmployeeCareer,
  offerEmployeeRetention, setStudioBenefits, employeeProgress, careerAllowance,
  currentBenefitPlan, BENEFIT_PLANS, CAREER_LEVELS };
