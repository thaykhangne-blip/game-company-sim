import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { R, hud } from './ui.js';
import { departmentRoster } from './organization-model.js';
import { recordManagementDecision } from './management-legacy.js';
import { migrateStaffState } from './studio-staff.js';
import { hrCaseOptions, coverageForecastScreen } from './hr-career-ui.js';
import { WORK_MODES, LEAVE_TYPES, currentProfile, effectiveMultiplier, migrateEmployeeWellbeing,
  setDepartmentWorkMode, scheduleEmployeeLeave, cancelEmployeeLeave, grantEmployeeBonus,
  resolveEmployeeCase, validEmployeeWellbeing } from './employee-wellbeing.js';

const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const percent = value => Math.round(value) + '/100';
const nameOf = (state, id) => state?.staff?.employees?.find(employee => employee.id === id)?.name || 'Former employee';
function message(state) {
  const ui = state.ui || {};
  return (ui.hrError ? '<p class="bad" role="alert">' + esc(ui.hrError) + '</p>' : '') +
    (ui.hrMessage ? '<p class="ok" role="status">' + esc(ui.hrMessage) + '</p>' : '');
}
function feedback(result, text) {
  runtime.S.ui ||= {};
  runtime.S.ui.hrError = result?.ok ? '' : result?.error || 'The HR action could not be completed.';
  runtime.S.ui.hrMessage = result?.ok ? text : '';
  R(); hud(); return result?.ok === true;
}
function available(state) {
  if (!state?.g) return '<section class="c empty-state"><p>Create a game before managing employees.</p></section>';
  if (state.employeeWellbeing && !validEmployeeWellbeing(state))
    return '<section class="c"><p class="bad">HR records need recovery. Load a valid backup from Settings.</p></section>';
  return '';
}
function summaryStats(state) {
  const employees = state.staff?.employees || [];
  const total = employees.length || 1;
  const mean = key => Math.round(employees.reduce((sum, employee) =>
    sum + currentProfile(state, employee)[key], 0) / total);
  const away = employees.filter(e => {
    const leave = currentProfile(state, e).leave;
    const week = weekOf(state);
    return leave && leave.startWeek <= week && leave.endWeek >= week;
  }).length;
  return '<div class="m workspace-stats">' +
    '<div><span class="mu">Team happiness</span><b>' + percent(mean('happiness')) + '</b></div>' +
    '<div><span class="mu">Team fatigue</span><b>' + percent(mean('fatigue')) + '</b></div>' +
    '<div><span class="mu">Average loyalty</span><b>' + percent(mean('loyalty')) + '</b></div>' +
    '<div><span class="mu">On leave</span><b>' + away + ' / ' + employees.length + '</b></div></div>';
}
function wellbeingScreen() {
  const state = runtime.S, blocked = available(state);
  if (blocked) return blocked;
  const departments = departmentRoster(state);
  const week = weekOf(state);
  return '<section class="c workspace-panel"><div class="workspace-header"><h3>Employee wellbeing</h3>' +
    '<span class="research-status">Week ' + week + '</span></div>' +
    summaryStats(state) + message(state) + '</section>' +
    '<section class="c workspace-panel"><h3>Department work intensity</h3>' +
    '<div class="workspace-grid">' + departments.map(dept => {
      const mode = state.employeeWellbeing?.workModes?.[dept.id] || 'balanced';
      return '<div class="config-frame hr-workmode-card"><div class="hr-workmode-heading">' +
        '<label for="hr-mode-' + dept.id + '"><b>' + esc(dept.name) +
        '</b></label><select id="hr-mode-' + dept.id + '" ' +
        'onchange="setHRWorkMode(\'' + dept.id + '\',this.value)">' +
        Object.entries(WORK_MODES).map(([key, value]) =>
          '<option value="' + key + '"' + (key === mode ? ' selected' : '') + '>' +
          esc(value.label) + '</option>').join('') +
        '</select></div><small class="hr-workmode-meta">' + dept.employees.length + ' employees · ' +
        Math.round((WORK_MODES[mode]?.factor || 1) * 100) + '% base output factor</small></div>';
    }).join('') + '</div></section>' +
    '<section class="c workspace-panel"><div class="workspace-header"><h3>Employee conditions</h3>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'leave\')">Plan leave</button></div>' +
    '<div class="staff-table-scroll" role="region" tabindex="0" aria-label="Employee wellbeing table">' +
    '<table class="staff-table"><thead><tr><th>Employee</th><th>Happiness</th><th>Fatigue</th>' +
    '<th>Loyalty</th><th>Effectiveness</th><th>Action</th></tr></thead><tbody>' +
    (state.staff?.employees || []).map(e => {
      const p = currentProfile(state, e);
      const abs = p.leave && week >= p.leave.startWeek && week <= p.leave.endWeek;
      return '<tr><th scope="row">' + esc(e.name) + '<small>' +
        esc(e.role) + (abs ? ' · On leave' : '') + '</small></th>' +
        '<td>' + percent(p.happiness) + '</td><td>' + percent(p.fatigue) +
        '</td><td>' + percent(p.loyalty) + '</td><td>' +
        Math.round(effectiveMultiplier(state, e) * 100) + '%</td>' +
        '<td><button class="bt" type="button" onclick="giveHRBonus(' + e.id +
        ')"' + (p.lastBonusWeek != null && week - p.lastBonusWeek < 4 || state.cash < 1000 ? ' disabled' : '') +
        '>Bonus · $1,000</button></td></tr>';
    }).join('') +
    '</tbody></table></div></section>';
}
function leaveScreen() {
  const state = runtime.S, blocked = available(state);
  if (blocked) return blocked;
  const week = weekOf(state);
  const employees = state.staff?.employees || [];
  return '<section class="c workspace-panel"><h3>Leave planner</h3>' + message(state) +
    '<div class="workspace-grid">' +
    '<label>Employee<select id="hr-leave-employee">' + employees.map(e =>
      '<option value="' + e.id + '">' + esc(e.name) + ' · ' +
      currentProfile(state,e).leaveBalance + ' paid week(s) available</option>').join('') +
    '</select></label>' +
    '<label>Type<select id="hr-leave-type">' + Object.entries(LEAVE_TYPES).map(([key,value]) =>
      '<option value="' + key + '">' + esc(value.label) + '</option>').join('') + '</select></label>' +
    '<label>Starting week<input type="number" id="hr-leave-start" min="' + week +
    '" max="' + (week+12) + '" value="' + week + '"></label>' +
    '<label>Duration (weeks)<input type="number" id="hr-leave-weeks" min="1" max="4" value="1"></label>' +
    '</div><div class="workspace-actions"><button type="button" class="bt on" onclick="scheduleHRLeaveFromForm()"' +
    (employees.length ? '' : ' disabled') + '>Approve leave</button></div></section>' +
    '<section class="c workspace-panel"><h3>Approved leave</h3>' +
    (employees.filter(e => currentProfile(state,e).leave).length ?
      '<div class="workspace-grid">' + employees.filter(e => currentProfile(state,e).leave).map(e => {
        const l = currentProfile(state,e).leave;
        return '<div class="config-frame"><h4>' + esc(e.name) + '</h4><p>' +
          esc(LEAVE_TYPES[l.type].label) + ' · Week ' + l.startWeek +
          (l.endWeek !== l.startWeek ? '–' + l.endWeek : '') + '</p>' +
          '<button class="bt" type="button" onclick="cancelHRLeave(' + e.id +
          ')"' + (week >= l.startWeek ? ' disabled' : '') + '>Cancel upcoming leave</button></div>';
      }).join('') + '</div>' : '<p class="mu">No upcoming leave.</p>') + '</section>' + coverageForecastScreen(state);
}
function hrCasesScreen() {
  const state = runtime.S, blocked = available(state);
  if (blocked) return blocked;
  const cases = (state.employeeWellbeing?.cases || []).filter(item => item.status === 'open');
  const descriptions = {
    burnout: 'Fatigue is threatening this employee’s ability to keep working.',
    morale: 'Low happiness is affecting motivation and performance.',
    retention: 'Happiness and loyalty indicate a growing risk of resignation.',
    resignation: 'This employee is on notice. A meaningful offer may reverse the decision.',
    career: 'An experienced employee needs a clearer career path.'
  };
  return '<section class="c workspace-panel"><div class="workspace-header"><h3>HR cases</h3>' +
    '<span class="research-status">' + cases.length + ' open</span></div>' + message(state) +
    (cases.length ? '<div class="workspace-grid">' + cases.map(item => {
      const employee = state.staff?.employees?.find(e => e.id === item.employeeId);
      if (!employee) return '';
      const profile = currentProfile(state, employee);
      return '<article class="config-frame"><h4>' + esc(employee.name) + '</h4>' +
        '<p>' + esc(descriptions[item.type] || 'Employee wellbeing concern') +
        ' · Reported week ' + item.week + '</p>' +
        '<p class="mu">Happiness ' + percent(profile.happiness) +
        ' · Fatigue ' + percent(profile.fatigue) +
        ' · Loyalty ' + percent(profile.loyalty) +
        (profile.noticeUntilWeek != null ? ' · Leaving week ' + profile.noticeUntilWeek : '') +
        '</p>' + hrCaseOptions(state, item, employee) + '</article>';
    }).join('') + '</div>' :
      '<p class="mu">No employee cases need attention.</p>') + '</section>';
}
function setHRWorkMode(department, mode) {
  migrateStaffState(runtime.S);
  const result = setDepartmentWorkMode(runtime.S, department, mode);
  if (result.ok && result.changed) recordManagementDecision(runtime.S, { kind: 'work-mode',
    summary: 'Set ' + department + ' workload to ' + mode,
    details: { department, mode } });
  return feedback(result, result.changed ? 'Department work policy updated.' : 'Work policy unchanged.');
}
function scheduleHRLeaveFromForm() {
  const state = runtime.S;
  const id = Number(document.querySelector('#hr-leave-employee')?.value);
  const type = document.querySelector('#hr-leave-type')?.value;
  const start = Number(document.querySelector('#hr-leave-start')?.value);
  const weeks = Number(document.querySelector('#hr-leave-weeks')?.value);
  const result = scheduleEmployeeLeave(state, id, type, start, weeks);
  if (result.ok) recordManagementDecision(state, { kind: 'leave-approval',
    summary: 'Approved ' + weeks + ' week(s) of leave for ' + result.employee.name,
    details: { employeeId: id, type, startWeek: start, weeks } });
  return feedback(result, result.ok ? 'Leave scheduled for ' + result.employee.name + '.' : '');
}
function cancelHRLeave(id) {
  const result = cancelEmployeeLeave(runtime.S, Number(id));
  return feedback(result, 'Upcoming leave cancelled.');
}
function giveHRBonus(id) {
  const result = grantEmployeeBonus(runtime.S, Number(id), 1000);
  if (result.ok) recordManagementDecision(runtime.S, { kind: 'staff-bonus',
    summary: 'Awarded bonus to ' + result.employee.name,
    details: { employeeId: Number(id), amount: result.cost } });
  return feedback(result, result.ok ? 'Bonus paid to ' + result.employee.name + '.' : '');
}
function resolveHRCase(id, action) {
  const result = resolveEmployeeCase(runtime.S, Number(id), action);
  if (result.ok) recordManagementDecision(runtime.S, { kind: 'hr-case',
    summary: 'Resolved ' + result.type + ' case for ' + result.employee.name,
    details: { employeeId: result.employee.id, action } });
  return feedback(result, result.ok ? 'HR intervention approved for ' + result.employee.name + '.' : '');
}

export { wellbeingScreen, leaveScreen, hrCasesScreen, setHRWorkMode,
  scheduleHRLeaveFromForm, cancelHRLeave, giveHRBonus, resolveHRCase };
