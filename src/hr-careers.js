import { projectCash } from './company-resources.js';
// v0.15 HR career/benefit actions. The historic skill-based salary in
// studio-staff.js stays unchanged; career allowances are a separate payroll
// component so every existing employee/save keeps its validated salary.
import { recordFinance } from './finance-model.js';
import { managerWeeklyAllowance } from './organization-model.js';

const CAREER_LEVELS = Object.freeze([
  { id: 'associate', label: 'Associate', minSkill: 1, minWeeks: 0, allowance: 0, fee: 0 },
  { id: 'specialist', label: 'Specialist', minSkill: 2, minWeeks: 12, allowance: 150, fee: 1500 },
  { id: 'senior', label: 'Senior specialist', minSkill: 3, minWeeks: 28, allowance: 350, fee: 3000 },
  { id: 'principal', label: 'Principal specialist', minSkill: 4, minWeeks: 52, allowance: 650, fee: 5000 }
]);
const BENEFIT_PLANS = Object.freeze({
  basic: { label: 'Core coverage', rate: 0, annualLeave: 4, weeklyRest: 0, morale: 0, loyalty: 0,
    description: 'Existing studio benefits, with four paid leave weeks per year.' },
  standard: { label: 'Balanced benefits', rate: .04, annualLeave: 5, weeklyRest: 1, morale: .5, loyalty: .25,
    description: 'Better recovery and retention, five paid leave weeks a year.' },
  generous: { label: 'People-first benefits', rate: .08, annualLeave: 6, weeklyRest: 2, morale: 1, loyalty: .5,
    description: 'Strong wellbeing support and six annual paid leave weeks.' }
});
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const cap = value => Math.max(0, Math.min(100, value));
const fail = error => ({ ok: false, error });
function careerAllowance(profile) {
  const level = Number.isInteger(profile?.careerLevel) ? profile.careerLevel : 0;
  return CAREER_LEVELS[level]?.allowance || 0;
}
function currentBenefitPlan(state) {
  const name = state?.employeeWellbeing?.benefitPlan || 'basic';
  return BENEFIT_PLANS[name] || BENEFIT_PLANS.basic;
}
function weeklyBenefitsCost(state) {
  const plan = currentBenefitPlan(state);
  return Math.round((state?.staff?.employees || []).reduce((total, employee) => total +
    employee.salary + careerAllowance(state?.employeeWellbeing?.employees?.[employee.id]) + managerWeeklyAllowance(state,employee), 0) * plan.rate);
}
function employeeProgress(state, id) {
  const employee = state?.staff?.employees?.find(e => e.id === id);
  const profile = state?.employeeWellbeing?.employees?.[id];
  if (!employee || !profile) return { ok: false, error: 'Choose an existing employee.' };
  const currentLevel = CAREER_LEVELS[profile.careerLevel ?? 0];
  const next = CAREER_LEVELS[(profile.careerLevel ?? 0) + 1];
  const week = weekOf(state);
  const tenure = employee.hiredWeek === null ? week - (profile.careerStartedWeek ?? week) :
    week - employee.hiredWeek;
  if (!next) return { ok: false, max: true, employee, profile,
    grade: currentLevel, error: 'This employee has reached the principal specialist grade.' };
  const issue = employee.skill < next.minSkill ?
    'Requires skill ' + next.minSkill + ' (train this employee in Staff).' :
    tenure < next.minWeeks ? 'Requires ' + next.minWeeks + ' weeks of tenure (' +
      Math.max(0, next.minWeeks - tenure) + ' remaining).' :
      employee.training ? 'Finish the active training course before promotion.' :
      profile.leave && profile.leave.startWeek <= week && profile.leave.endWeek >= week ?
        'Wait until this employee returns from leave.' :
      profile.lastPromotionWeek !== null && profile.lastPromotionWeek !== undefined &&
        week - profile.lastPromotionWeek < 8 ? 'Promotions require an eight-week review interval.' :
      !(projectCash(state) >= next.fee) ? 'The studio cannot afford this promotion.' : '';
  return { ok: !issue, available: !issue, error: issue, employee, profile,
    grade: currentLevel, next, cost: next.fee, tenure };
}
function promoteEmployee(state, id) {
  const quote = employeeProgress(state, id);
  if (!quote.ok) return fail(quote.error);
  const { employee, profile, next } = quote;
  state.cash -= next.fee;
  recordFinance(state, -next.fee, 'expense', 'Staff promotion', 'Career advancement for ' + employee.name);
  profile.careerLevel = (profile.careerLevel ?? 0) + 1;
  profile.lastPromotionWeek = weekOf(state);
  profile.happiness = cap(profile.happiness + 9);
  profile.loyalty = cap(profile.loyalty + 11);
  profile.riskWeeks = Math.max(0, (profile.riskWeeks || 0) - 4);
  return { ok: true, employee, grade: next, cost: next.fee, allowance: next.allowance };
}
function coachEmployee(state, id) {
  const employee = state?.staff?.employees?.find(e => e.id === id);
  const profile = state?.employeeWellbeing?.employees?.[id];
  const week = weekOf(state);
  if (!employee || !profile) return fail('Choose an active employee.');
  if (profile.lastCoachingWeek !== null && profile.lastCoachingWeek !== undefined &&
      week - profile.lastCoachingWeek < 8) return fail('Coaching is available once every eight weeks.');
  if (!(projectCash(state) >= 650)) return fail('Coaching costs $650.');
  state.cash -= 650;
  recordFinance(state, -650, 'expense', 'Staff development', 'Mentorship for ' + employee.name);
  profile.lastCoachingWeek = week;
  profile.happiness = cap(profile.happiness + 7);
  profile.loyalty = cap(profile.loyalty + 6);
  profile.fatigue = cap(profile.fatigue - 7);
  if (profile.onboardingUntilWeek !== null && profile.onboardingUntilWeek !== undefined)
    profile.onboardingUntilWeek = week;
  profile.riskWeeks = Math.max(0, (profile.riskWeeks || 0) - 2);
  return { ok: true, employee, cost: 650 };
}
function retentionOffer(state, id) {
  const employee = state?.staff?.employees?.find(e => e.id === id);
  const profile = state?.employeeWellbeing?.employees?.[id];
  const week = weekOf(state);
  if (!employee || !profile) return fail('Choose an active employee.');
  if (profile.lastRetentionWeek !== null && profile.lastRetentionWeek !== undefined &&
      week - profile.lastRetentionWeek < 24) return fail('A retention package was offered within the last 24 weeks.');
  const cost = 2400;
  if (!(projectCash(state) >= cost)) return fail('This retention offer requires $2,400.');
  state.cash -= cost;
  recordFinance(state, -cost, 'expense', 'Staff retention', 'Retention package for ' + employee.name);
  profile.lastRetentionWeek = week;
  profile.happiness = cap(profile.happiness + 18);
  profile.loyalty = cap(profile.loyalty + 25);
  profile.fatigue = cap(profile.fatigue - 5);
  profile.riskWeeks = 0;
  profile.noticeUntilWeek = null;
  return { ok: true, employee, cost };
}
function setBenefitPlan(state, name) {
  const plan = BENEFIT_PLANS[name];
  if (!plan || !state?.employeeWellbeing) return fail('Choose a valid benefits policy.');
  const hr = state.employeeWellbeing, week = weekOf(state);
  const old = hr.benefitPlan || 'basic';
  if (name === old) return { ok: true, changed: false, plan };
  if (hr.benefitChangedWeek !== null && hr.benefitChangedWeek !== undefined &&
      week - hr.benefitChangedWeek < 12)
    return fail('Benefit policies can be changed every twelve weeks to avoid payroll loopholes.');
  hr.benefitPlan = name;
  hr.benefitChangedWeek = week;
  return { ok: true, changed: true, plan, weeklyCost: weeklyBenefitsCost(state) };
}
export { CAREER_LEVELS, BENEFIT_PLANS, careerAllowance, currentBenefitPlan,
  weeklyBenefitsCost, employeeProgress, promoteEmployee, coachEmployee, retentionOffer, setBenefitPlan };