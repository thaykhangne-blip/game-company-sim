import { hasStudio } from './studio-identity.js';
import { projectCash } from './company-resources.js';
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
  if (!hasStudio(state)) return '<section class="c empty-state"><p>Create a studio before managing employees.</p></section>';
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
        ')"' + (p.lastBonusWeek != null && week - p.lastBonusWeek < 4 || projectCash(state) < 1000 ? ' disabled' : '') +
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
const HR_CASE_TITLES = Object.freeze({
  burnout:'Burnout',morale:'Low morale',retention:'Retention risk',
  resignation:'Resignation',career:'Career development'
});
const HR_CASE_RESOLUTIONS = Object.freeze({
  recovery:'Recovery leave',rebalance:'Workload reduced',
  bonus:'Bonus paid',coaching:'Mentorship',promotion:'Promotion',
  retention:'Retention offer','accept-departure':'Departure accepted',
  'employee-left':'Employee left'
});
const hrCaseYear=week=>Math.floor((week-1)/48)+1;
function hrCasesScreen() {
  const state=runtime.S,blocked=available(state);
  if(blocked)return blocked;
  const cases=[...(state.employeeWellbeing?.cases||[])]
    .sort((a,b)=>b.week-a.week||b.id-a.id);
  const open=cases.filter(row=>row.status==='open').length;
  const resolved=cases.length-open;
  const currentYear=hrCaseYear(weekOf(state));
  const years=new Map();
  for(const item of cases){
    const year=hrCaseYear(item.week);
    if(!years.has(year))years.set(year,[]);
    years.get(year).push(item);
  }
  const yearTables=[...years.entries()].sort(([a],[b])=>b-a).map(([year,items])=>{
    const openCount=items.filter(item=>item.status==='open').length;
    const resolvedCount=items.length-openCount;
    const rows=items.map(item=>{
      const employee=state.staff?.employees?.find(row=>row.id===item.employeeId);
      const done=item.status==='resolved';
      const profile=employee?currentProfile(state,employee):null;
      const signals=!done && profile ?
        'H '+Math.round(profile.happiness)+' · F '+Math.round(profile.fatigue)+
        ' · L '+Math.round(profile.loyalty) : '—';
      const action=HR_CASE_RESOLUTIONS[item.action]||item.action||'—';
      const source=item.resolvedBy==='manager'?' · HR manager':
        item.resolvedBy==='ceo'?' · CEO':'';
      const resolvedNote=done?esc(action)+
        '<small>Week '+item.resolvedWeek+esc(source)+'</small>':'—';
      return '<tr data-hr-case-id="'+item.id+'" data-hr-case-status="'+
        esc(item.status)+'">'+
        '<th scope="row" title="'+esc(HR_CASE_TITLES[item.type]||item.type)+'">'+
          esc(HR_CASE_TITLES[item.type]||item.type)+'</th>'+
        '<td>'+esc(employee?.name||nameOf(state,item.employeeId))+'</td>'+
        '<td>Week '+item.week+'</td>'+
        '<td class="hr-case-signals" title="Happiness · Fatigue · Loyalty">'+
          esc(signals)+'</td>'+
        '<td><span class="hr-case-status '+(done?'is-resolved':'is-open')+
          '">'+(done?'Resolved':'Open')+'</span></td>'+
        '<td class="hr-case-outcome">'+resolvedNote+'</td>'+
        '<td>'+(done?'—':employee?
          '<details class="hr-case-actions"><summary class="bt">Resolve</summary>'+
          hrCaseOptions(state,item,employee)+'</details>':
          '<span class="mu">Unavailable</span>')+'</td></tr>';
    }).join('');
    return '<details class="hr-case-year" data-hr-case-year="'+year+'"'+
      (year===currentYear||openCount>0?' open':'')+'>'+
      '<summary><strong>Year '+year+'</strong><span class="mu">'+
      openCount+' open · '+resolvedCount+' resolved</span></summary>'+
      '<div class="staff-table-scroll hr-case-table-scroll" role="region" '+
      'aria-label="HR cases for year '+year+'" tabindex="0">'+
      '<table class="staff-table hr-case-table"><thead><tr>'+
      '<th scope="col">Case</th><th scope="col">Employee</th>'+
      '<th scope="col">Reported</th><th scope="col">Wellbeing</th>'+
      '<th scope="col">Status</th>'+
      '<th scope="col">Resolution</th><th scope="col">Action</th>'+
      '</tr></thead><tbody>'+rows+'</tbody></table></div></details>';
  }).join('');
  return '<section class="c workspace-panel" data-hr-cases>'+
    '<div class="workspace-header"><h3>HR cases</h3>'+
    '<span class="research-status">'+open+' open · '+resolved+' resolved</span></div>'+
    message(state)+
    (yearTables||'<p class="mu">No HR cases recorded.</p>')+'</section>';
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
  if (result.ok){
    const item=runtime.S.employeeWellbeing?.cases?.find(c=>c.id===Number(id));
    if(item)item.resolvedBy='ceo';
  }
  if (result.ok) recordManagementDecision(runtime.S, { kind: 'hr-case',
    summary: 'Resolved ' + result.type + ' case for ' + result.employee.name,
    details: { employeeId: result.employee.id, action } });
  return feedback(result, result.ok ? 'HR intervention approved for ' + result.employee.name + '.' : '');
}

export { wellbeingScreen, leaveScreen, hrCasesScreen, setHRWorkMode,
  scheduleHRLeaveFromForm, cancelHRLeave, giveHRBonus, resolveHRCase };
