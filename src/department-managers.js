import { configureManagerLaunchStages } from './department-automation.js';
import { projectCash } from './company-resources.js';
// Leadership is a career assignment on a real employee, not an extra advisor or work role.
import { DEPARTMENTS, migrateOrganizationState, managerHeadFor, managerWeeklyAllowance } from './organization-model.js';
import { recruitEmployee } from './studio-staff.js';
import { currentProfile, isOnLeave } from './employee-wellbeing.js';
import { recordFinance } from './finance-model.js';
import { recordManagementDecision } from './management-legacy.js';
import { primeManagerPlanningAfterAppointment } from './executive-planning.js';

const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const clamp = x => Math.max(1, Math.min(5, x));
const fail = error => ({ ok: false, error });
const department = id => DEPARTMENTS.find(item => item.id === id);
const managerOf = (state, id) => managerHeadFor(state, id);
function leadershipRatings(employee, source = 'promotion') {
  const domain = employee?.skill || 1;
  return { leadership: clamp(Math.floor((domain + (source === 'hire' ? 1 : 0)) / 2) + 1),
    management: clamp(Math.floor(domain / 2) + 1), expertise: clamp(domain) };
}
function managerCandidateQuote(state, departmentId, employeeId) {
  const dept = department(departmentId);
  const employee = state?.staff?.employees?.find(e => e.id === employeeId);
  if (!dept) return fail('Unknown department.');
  if (managerOf(state, departmentId)) return fail('This department already has a head. Remove the current head first.');
  if (!employee) return fail('Choose an employed staff member.');
  if (Object.values(state?.organization?.managerIds || {}).includes(employee.id))
    return fail('One employee cannot manage two departments.');
  if (employee.role === 'advisor') return fail('The Game Advisor cannot also be a department manager.');
  if (employee.training || isOnLeave(state, employee)) return fail('The candidate must finish training or leave first.');
  if (currentProfile(state, employee).noticeUntilWeek != null) return fail('Resolve the employee departure first.');
  const assigned = state?.organization?.assignments?.[employee.id];
  if (assigned !== departmentId) return fail('Assign the employee to this department before promotion.');
  const fee = 3000 + 500 * (employee.skill - 1);
  if (projectCash(state) < fee) return fail('Not enough funds for the leadership appointment.');
  return { ok: true, department: dept, employee, fee, ratings: leadershipRatings(employee) };
}
function appointManager(state, departmentId, employeeId) {
  const quote = managerCandidateQuote(state, departmentId, employeeId);
  if (!quote.ok) return quote;
  migrateOrganizationState(state);
  if (!state.organization || !state.organization.managerProfiles) return fail('Invalid management records.');
  const { employee, fee } = quote;
  state.organization.managerIds[departmentId] = employee.id;
  state.organization.managerProfiles[employee.id] = { ...quote.ratings,
    appointedWeek: weekOf(state), source: 'promotion', lastCoachingWeek: null };
  state.cash -= fee;
  recordFinance(state, -fee, 'expense', 'Leadership appointment', employee.name + ' — ' + quote.department.name);
  const profile = state.employeeWellbeing?.employees?.[employee.id];
  if (profile) { profile.loyalty = Math.min(100, profile.loyalty + 8); profile.happiness = Math.min(100, profile.happiness + 5); }
  recordManagementDecision(state, {kind:'manager-appointment',
    summary:'Promoted ' + employee.name + ' to head of ' + quote.department.name,
    details:{employeeId:employee.id,department:departmentId,fee}});
  primeManagerPlanningAfterAppointment(state);
  configureManagerLaunchStages(state,departmentId);
  return { ok:true, employee, department:quote.department, fee, allowance:managerWeeklyAllowance(state,employee) };
}
export function acceptsManagerApplicant(departmentId, role) {
  if (role === 'advisor') return false;
  return departmentId === 'hr' || departmentId === 'finance' ? role === departmentId : true;
}
function hireManagerCandidate(state, departmentId, candidateId) {
  const dept = department(departmentId);
  const candidate = state?.staff?.candidates?.find(e => e.id === candidateId);
  if (!dept) return fail('Unknown department.');
  if (managerOf(state, departmentId)) return fail('This department already has a head.');
  if (!candidate || candidate.role === 'advisor') return fail('Choose a current non-advisor applicant.');
  if (!acceptsManagerApplicant(departmentId,candidate.role))
    return fail(departmentId === 'hr' ? 'Hire an HR specialist to manage Human Resources.' :
      'Hire a Finance specialist to manage Finance.');
  // Recruiting through the canonical staff API performs all headcount, role, fee and finance checks.
  // A separate fee is unnecessary: the weekly leadership allowance is the recurring cost.
  const hired = recruitEmployee(state, candidateId);
  if (!hired.ok) return hired;
  migrateOrganizationState(state);
  state.organization.assignments[hired.employee.id] = departmentId;
  state.organization.managerIds[departmentId] = hired.employee.id;
  state.organization.managerProfiles[hired.employee.id] = {
    ...leadershipRatings(hired.employee, 'hire'), appointedWeek:weekOf(state),
    source:'hire',lastCoachingWeek:null
  };
  recordManagementDecision(state, {kind:'manager-appointment',
    summary:'Hired ' + hired.employee.name + ' to head ' + dept.name,
    details:{employeeId:hired.employee.id,department:departmentId,fee:hired.cost}});
  primeManagerPlanningAfterAppointment(state);
  configureManagerLaunchStages(state,departmentId);
  return { ok:true, employee:hired.employee, department:dept, fee:hired.cost,
    allowance:managerWeeklyAllowance(state,hired.employee) };
}
function removeManager(state, departmentId) {
  const head = managerOf(state,departmentId);
  if (!head) return fail('No department head is assigned.');
  // Demotion retains the employee, professional role, training and original salary.
  state.organization.managerIds[departmentId] = null;
  delete state.organization.managerProfiles[head.employee.id];
  recordManagementDecision(state,{kind:'manager-succession',
    summary:head.employee.name + ' returned to a specialist position',
    details:{department:departmentId,employeeId:head.employee.id}});
  return {ok:true,employee:head.employee};
}
function trainManager(state, departmentId, area) {
  const head = managerOf(state, departmentId);
  if (!head || !['leadership','management','expertise'].includes(area))
    return fail('Select an active department head and leadership discipline.');
  if (head.profile[area] >= 5) return fail('This leadership discipline is already at level five.');
  if (isOnLeave(state,head.employee) || head.employee.training) return fail('Manager must be available to attend training.');
  const week = weekOf(state);
  if (head.profile.lastCoachingWeek != null && week-head.profile.lastCoachingWeek < 8)
    return fail('Leadership coaching is limited to once every eight weeks.');
  const fee = 1200 * head.profile[area];
  if (projectCash(state) < fee) return fail('Insufficient cash for leadership coaching.');
  state.cash -= fee;
  recordFinance(state,-fee,'expense','Leadership training',head.employee.name+' — '+area);
  head.profile[area]++;
  head.profile.lastCoachingWeek=week;
  return {ok:true,employee:head.employee,area,fee,level:head.profile[area]};
}
function managementCoverage(state, id) {
  const head = managerOf(state,id);
  if (!head) return {mode:'manual',available:false,reason:'CEO-managed'};
  if (isOnLeave(state,head.employee)) return {mode:'manual',available:false,reason:'Manager on leave'};
  if (head.employee.training) return {mode:'manual',available:false,reason:'Manager in training'};
  if (currentProfile(state,head.employee).noticeUntilWeek != null)
    return {mode:'manual',available:false,reason:'Manager departure pending'};
  return {mode:'assisted',available:true,reason:'Manager proposes; CEO approves',head};
}
export { leadershipRatings, managerCandidateQuote, appointManager, hireManagerCandidate,
  removeManager, trainManager, managementCoverage };
