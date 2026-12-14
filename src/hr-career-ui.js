import { runtime } from './state.js';
import { esc } from './utils.js';
import { R, hud } from './ui.js';
import { migrateStaffState } from './studio-staff.js';
import { departmentRoster } from './organization-model.js';
import { recordManagementDecision } from './management-legacy.js';
import { CAREER_LEVELS, BENEFIT_PLANS, weeklyBenefitsCost, careerAllowance } from './hr-careers.js';
import { currentProfile, validEmployeeWellbeing, employeeProgress, leaveCoverageForecast,
  promoteEmployeeCareer, coachEmployeeCareer, offerEmployeeRetention, setStudioBenefits } from './employee-wellbeing.js';

const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const money = amount => '$' + amount.toLocaleString('en-US');
const ready = state => state?.g && (!state.employeeWellbeing || validEmployeeWellbeing(state));
function message(state) {
  const ui = state?.ui || {};
  return (ui.hrError ? '<p class="bad" role="alert">' + esc(ui.hrError) + '</p>' : '') +
    (ui.hrMessage ? '<p class="ok" role="status">' + esc(ui.hrMessage) + '</p>' : '');
}
function feedback(result, note) {
  runtime.S.ui ||= {};
  runtime.S.ui.hrError = result?.ok ? '' : result?.error || 'HR action could not be completed.';
  runtime.S.ui.hrMessage = result?.ok ? note : '';
  R(); hud();
  return result?.ok === true;
}
function careerScreen() {
  const state = runtime.S;
  if (!ready(state)) return '<section class="c">Create a valid studio to manage careers.</section>';
  const employees = state.staff?.employees || [], week = weekOf(state);
  return '<section class="c workspace-panel"><div class="workspace-header"><h3>Careers & retention</h3>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'staff\')">Training</button></div>' +
    '<p class="mu">Career grades recognize experienced specialists separately from their skill level. ' +
    'Promotions add permanent weekly pay, while mentoring helps morale and new-hire onboarding.</p>' +
    message(state) + '<div class="workspace-grid">' + employees.map(employee => {
      const profile = currentProfile(state, employee);
      const quote = employeeProgress(state, employee.id);
      const level = CAREER_LEVELS[profile.careerLevel || 0] || CAREER_LEVELS[0];
      const coachingAllowed = profile.lastCoachingWeek == null ||
        week - profile.lastCoachingWeek >= 8;
      const retentionAllowed = profile.lastRetentionWeek == null ||
        week - profile.lastRetentionWeek >= 24;
      return '<article class="config-frame"><div class="workspace-header"><h4>' + esc(employee.name) +
        '</h4><span class="research-status">' + esc(level.label) + '</span></div>' +
        '<p class="mu">' + esc(employee.role) + ' · Skill ' + employee.skill + '/5 · ' +
        money(employee.salary + careerAllowance(profile)) + ' weekly salary' +
        (profile.noticeUntilWeek != null ? ' · Leaving week ' + profile.noticeUntilWeek :
          profile.riskWeeks >= 4 ? ' · Retention risk' : '') + '</p>' +
        '<p>' + (quote.max ? 'Highest career grade reached.' :
          quote.ok ? 'Next: ' + esc(quote.next.label) + ' · +' +
            money(quote.next.allowance - level.allowance) + '/week · ' + money(quote.cost) + ' one-time' :
            'Next: ' + esc(quote.next.label) + ' · ' + esc(quote.error)) + '</p>' +
        '<div class="workspace-actions"><button type="button" class="bt on" onclick="promoteHRStaff(' +
        employee.id + ')"' + (quote.ok ? '' : ' disabled') + '>Promote</button>' +
        '<button type="button" class="bt" onclick="mentorHRStaff(' + employee.id +
        ')"' + (coachingAllowed && state.cash >= 650 ? '' : ' disabled') + '>Mentor · $650</button>' +
        (profile.riskWeeks >= 3 || profile.noticeUntilWeek != null ?
          '<button type="button" class="bt" onclick="offerHRRetention(' + employee.id +
            ')"' + (retentionAllowed && state.cash >= 2400 ? '' : ' disabled') +
            '>Retention · $2,400</button>' : '') +
        '</div></article>';
    }).join('') + '</div>' +
    (employees.length ? '' : '<p class="mu">Recruit employees to open career paths.</p>') +
    '</section>';
}
function benefitsScreen() {
  const state = runtime.S;
  if (!ready(state)) return '<section class="c">Create a valid studio to manage benefits.</section>';
  const hr = state.employeeWellbeing;
  const chosen = hr?.benefitPlan || 'basic', changed = hr?.benefitChangedWeek;
  const canChange = changed == null || weekOf(state) - changed >= 12;
  return '<section class="c workspace-panel"><div class="workspace-header"><h3>Benefits policy</h3>' +
    '<span class="research-status">' + money(weeklyBenefitsCost(state)) +
    ' / week</span></div>' + message(state) +
    '<p class="mu">Benefits are a separate recurring Finance expense. Improved plans support recovery, ' +
    'loyalty and new annual leave accrual. Policies can change once every twelve weeks.</p>' +
    '<div class="workspace-grid">' + Object.entries(BENEFIT_PLANS).map(([key, plan]) =>
      '<article class="config-frame"><h4>' + esc(plan.label) + '</h4><p class="mu">' +
      esc(plan.description) + '</p><p>' + Math.round(plan.rate * 100) +
      '% of base salaries / week · ' + plan.annualLeave +
      ' paid weeks / service year</p><button type="button" class="bt' +
      (chosen === key ? ' on' : '') + '" onclick="applyHRBenefits(\'' + key + '\')"' +
      (chosen === key || !canChange ? ' disabled' : '') +
      '>' + (chosen === key ? 'Current policy' : 'Adopt policy') + '</button></article>').join('') +
    '</div>' + (!canChange ? '<p class="mu">Next policy review: week ' +
      (changed + 12) + '.</p>' : '') + '</section>';
}
function coverageForecastScreen(state) {
  const weeks = leaveCoverageForecast(state, 4);
  return '<section class="c workspace-panel"><h3>Four-week team coverage</h3>' +
    '<div class="staff-table-scroll" role="region" aria-label="Leave coverage forecast" tabindex="0">' +
    '<table class="staff-table"><thead><tr><th>Department</th>' +
    weeks.map(entry => '<th>Week ' + entry.week + '</th>').join('') +
    '</tr></thead><tbody>' +
    departmentRoster(state).filter(d => d.employees.length).map(d =>
      '<tr><th scope="row">' + esc(d.name) + '</th>' + weeks.map(entry => {
        const row = entry.teams.find(team => team.departmentId === d.id);
        return '<td title="' + esc(row.absent.join(', ')) + '">' + row.available +
          '/' + row.total + ' available</td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div></section>';
}
function hrCaseOptions(state, item, employee) {
  const p = currentProfile(state, employee), quote = employeeProgress(state, employee.id);
  const week = weekOf(state);
  const buttons = [
    ['Recovery leave', 'recovery', !p.leave && !employee.training],
    ['Reduce workload', 'rebalance', true],
    ['Mentorship · $650', 'coaching', state.cash >= 650 &&
      (p.lastCoachingWeek == null || week - p.lastCoachingWeek >= 8)],
    ['Bonus · $1,000', 'bonus', state.cash >= 1000 &&
      (p.lastBonusWeek == null || week - p.lastBonusWeek >= 4)]
  ];
  if (['career', 'morale', 'retention', 'resignation'].includes(item.type)) {
    buttons.push(['Promote', 'promotion', quote.ok]);
    buttons.push(['Retention · $2,400', 'retention', state.cash >= 2400 &&
      (p.lastRetentionWeek == null || week - p.lastRetentionWeek >= 24)]);
  }
  if (['retention', 'resignation'].includes(item.type))
    buttons.push(['Accept departure', 'accept-departure', true]);
  return '<div class="workspace-actions">' + buttons.map(([label, action, enabled]) =>
    '<button type="button" class="bt" onclick="resolveHRCase(' + item.id + ',\'' + action + '\')"' +
    (enabled ? '' : ' disabled') + '>' + label + '</button>').join('') + '</div>';
}
function promoteHRStaff(id) {
  const state = runtime.S, result = promoteEmployeeCareer(state, Number(id));
  if (result.ok) recordManagementDecision(state, { kind: 'staff-promotion',
    summary: 'Promoted ' + result.employee.name + ' to ' + result.grade.label,
    details: { employeeId: Number(id), grade: result.grade.id, cost: result.cost } });
  return feedback(result, result.ok ? result.employee.name + ' promoted to ' + result.grade.label + '.' : '');
}
function mentorHRStaff(id) {
  const state = runtime.S, result = coachEmployeeCareer(state, Number(id));
  if (result.ok) recordManagementDecision(state, { kind: 'staff-mentoring',
    summary: 'Approved mentorship for ' + result.employee.name,
    details: { employeeId: Number(id), cost: result.cost } });
  return feedback(result, result.ok ? 'Mentorship approved for ' + result.employee.name + '.' : '');
}
function offerHRRetention(id) {
  const state = runtime.S, result = offerEmployeeRetention(state, Number(id));
  if (result.ok) recordManagementDecision(state, { kind: 'staff-retention',
    summary: 'Offered retention package to ' + result.employee.name,
    details: { employeeId: Number(id), cost: result.cost } });
  return feedback(result, result.ok ? 'Retention offer made to ' + result.employee.name + '.' : '');
}
function applyHRBenefits(plan) {
  const state = runtime.S;
  migrateStaffState(state);
  const result = setStudioBenefits(state, plan);
  if (result.ok && result.changed) recordManagementDecision(state, { kind: 'benefits-policy',
    summary: 'Changed studio benefits to ' + result.plan.label,
    details: { plan, weeklyCost: result.weeklyCost } });
  return feedback(result, result.ok ? result.changed ?
    'Benefits updated to ' + result.plan.label + ' · ' + money(result.weeklyCost) + '/week.' :
    'Benefits unchanged.' : '');
}
export { careerScreen, benefitsScreen, coverageForecastScreen, hrCaseOptions,
  promoteHRStaff, mentorHRStaff, offerHRRetention, applyHRBenefits };