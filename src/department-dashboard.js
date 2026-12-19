import { projectResearch } from './company-resources.js';
// Read-only departmental dashboards. Production, staffing and financial actions
// remain in the active project or CEO-linked tools; these pages never mutate
// game state, allocate resources or duplicate the original workspaces.
import { DEPARTMENTS, departmentRoster } from './organization-model.js';
import { companyStaff, staffSummary, qaLabBenefits } from './studio-staff.js';
import { currentProfile, hrTeamSupport } from './employee-wellbeing.js';
import { marketingHype } from './marketing-activities.js';
import { financeYear, dayYear } from './finance-model.js';
import { financeTeamSupport } from './platform-fees.js';
import { pendingReleasePlan } from './release-planning.js';
import { policyFor, pendingManagerRequests } from './department-automation.js';
import { esc, $f, n } from './utils.js';

const number = value => Number.isFinite(value) ? value : 0;
const whole = value => Math.round(number(value));
const count = value => n(Math.max(0, whole(value)));
const money = value => $f(number(value));
const average = (employees, profiles, key, fallback) => employees.length ?
  Math.round(employees.reduce((sum, employee) =>
    sum + number(profiles?.[employee.id]?.[key] ?? fallback), 0) / employees.length) : null;
const status = (value, missing = 'No data') => value === null || value === undefined ? missing : String(value);
function card(label, value, caption) {
  return '<div class="department-metric"><span>' + esc(label) + '</span><strong>' +
    esc(String(value)) + '</strong><small>' + esc(caption) + '</small></div>';
}
function observations(values) {
  return '<div class="department-observations">' + values.map(([label,value]) =>
    '<div><span>' + esc(label) + '</span><b>' + esc(String(value)) + '</b></div>').join('') + '</div>';
}
function departmentMetrics(state, id) {
  const row = departmentRoster(state).find(dept => dept.id === id);
  if (!row) return null;
  const company = (id==='hr' || id==='finance') && state.otherGame;
  const staff = company ? companyStaff(state) : staffSummary(state);
  const profiles = company ? {...state.otherGame.employeeWellbeing?.employees,...state.employeeWellbeing?.employees} :
    state.employeeWellbeing?.employees;
  const week = Math.floor(number(state.d) / 7) + 1;
  const plan = pendingReleasePlan(state);
  const jobs = Object.entries(state.jobs || {});
  const running = jobs.filter(([, job]) => Number.isFinite(job?.need) &&
    number(job.prog) < job.need);
  const grade = employees => {
    const happiness = average(employees, profiles, 'happiness', 70);
    const fatigue = average(employees, profiles, 'fatigue', 10);
    return { happiness, fatigue };
  };
  if (company && id==='hr') {
    const other=departmentRoster(state.otherGame).find(dept=>dept.id==='hr');
    row.employees=[...row.employees,...other.employees];
  }
  const team = grade(row.employees);
  const shared = {
    id, name: row.name, headcount: row.employees.length,
    manager: row.managerId ? row.employees.find(e => e.id === row.managerId)?.name || 'Assigned' : 'CEO-managed',
    metrics: [], details: [], phase: state.ph === 3 ? 'Live studio' : 'Before launch'
  };
  const wellbeing = [
    card('Employees', count(row.employees.length), 'Assigned to this department'),
    card('Team happiness', status(team.happiness === null ? null : team.happiness + '/100', 'No employees'),
      'Current employee average'),
    card('Team fatigue', status(team.fatigue === null ? null : team.fatigue + '/100', 'No employees'),
      'Current employee average')
  ];
  const basePay = row.employees.reduce((sum, employee) => sum + number(employee.salary), 0);
  if (id === 'development') {
    const production = running.filter(([key]) => /^(a:|r:|i:|u:|gacha)/.test(key));
    const left = production.reduce((sum, [, job]) => sum + Math.max(0, job.need - number(job.prog)), 0);
    const recorded = Object.values(state.q || {}).filter(Number.isFinite);
    const quality = recorded.length ? (recorded.reduce((sum, value) => sum + value, 0) /
      recorded.length).toFixed(1) + '/5' : 'Not measured';
    shared.metrics = [...wellbeing.slice(0,1),
      card('Production jobs', count(production.length), 'Unfinished game content and systems'),
      card('Work remaining', count(left) + ' pts', 'Across unfinished development jobs'),
      ...(state.ph===3?[card('Research points', count(projectResearch(state)), 'Available R&D budget')]:[]),
      card('Game quality', quality, 'Average completed aspect rating'),
      card('Design capacity', (number(staff.capacity.des) + number(staff.capacity.art) +
        number(staff.capacity.eng)).toFixed(1) + ' pts/wk', 'Combined designer, artist and engineer capacity')];
    shared.details = [['Current project', state.g?.n || 'No game'],
      ['Active update', plan?.name || 'None'], ['Department head', shared.manager],
      ['Assigned payroll, base / week', money(basePay)]];
  } else if (id === 'qa') {
    const lab = qaLabBenefits(staff.facilities.qa,state);
    const qaJobs = running.filter(([key]) => key === 'qa' || key.startsWith('releaseqa:'));
    const qa = state.ph === 3 ? plan?.qa?.status || 'No update' :
      state.ph < 2 ? 'Not in QA phase' : state.qa ? 'Passed' : state.jobs?.qa ? 'Running' : 'Not started';
    shared.metrics = [...wellbeing.slice(0,1),
      card('Release QA', qa, 'Actual project testing status'),
      card('Active QA jobs', count(qaJobs.length), 'Tests in progress'),
      card('QA lab', 'Level ' + count(staff.facilities.qa), lab.riskReduction + ' pp less risk · +' + lab.speedBonus + '% QA speed'),
      card('Testing specialists', count(row.employees.filter(e => e.role === 'tester').length),
        'Testers assigned to QA'),
      card('QA work left', count(qaJobs.reduce((total, [,job]) =>
        total + Math.max(0, job.need - number(job.prog)), 0)) + ' pts',
        'Remaining QA production workload')];
    shared.details = [['Testing gate', state.ph === 3 ? 'Per update' : 'Before launch'],
      ['Current release', plan?.name || 'None'], ['Department head', shared.manager],
      ['Assigned payroll, base / week', money(basePay)]];
  } else if (id === 'operations') {
    const banners = (state.bans || []).filter(banner =>
      banner.s <= week && (banner.w === null || banner.s + banner.w > week));
    const published = (state.releasePlans || []).filter(release => release.status === 'published');
    shared.metrics = [card('Active players', state.ph === 3 ? count(state.mau) : 'Pre-launch',
        'Current player population'),
      card('Player satisfaction', state.ph === 3 ? whole(state.sat) + '/100' : 'Pre-launch',
        'Live player sentiment'),
      card('Running banners', count(banners.length), 'Banners on the current calendar week'),
      card('Published updates', count(published.length), 'Completed live release plans'),
      card('Scheduled release', plan?.targetWeek ? 'Week ' + plan.targetWeek : 'None',
        'Next planned update date'),
      card('Operations staff', count(row.employees.length), 'Operations department headcount')];
    shared.details = [['Current game', state.g?.n || 'No game'],
      ['Update in progress', plan?.name || 'None'], ['Department head', shared.manager],
      ['Assigned payroll, base / week', money(basePay)]];
  } else if (id === 'marketing') {
    const history = state.marketingActivities?.history || [];
    const campaigns = history.filter(entry => entry.day <= state.d && state.d < entry.endDay);
    const reviews = state.reviews || [];
    shared.metrics = [card('Community hype', whole(marketingHype(state)) + '/100',
        'Hype decays without ongoing publicity'),
      card('Active campaigns', count(campaigns.length), 'Marketing activities still delivering'),
      card('Studio posts', count((state.posts || []).length), 'Saved social posts'),
      card('Published videos', count((state.watchChannel?.videos || []).length), 'Watch channel catalog'),
      card('App Store reviews', count(reviews.length), 'Reviews in the saved catalog'),
      card('Acquisition bonus', '+' + whole((number(staff.effects.marketingMultiplier) - 1) * 100) + '%',
        'Staff marketing effectiveness')];
    shared.details = [['Public mood', state.ph === 3 ? whole(state.sat) + '/100 satisfaction' : 'Before launch'],
      ['Last campaign', history.length ? 'Day ' + history[0].day : 'None'],
      ['Department head', shared.manager], ['Assigned payroll, base / week', money(basePay)]];
  } else if (id === 'hr') {
    const employees = staff.employees;
    const all = grade(employees);
    const open = [...(state.employeeWellbeing?.cases || []),...(state.otherGame?.employeeWellbeing?.cases || [])]
      .filter(item => item.status === 'open').length;
    const leaves = employees.filter(employee => {
      const leave = profiles?.[employee.id]?.leave;
      return leave && leave.startWeek <= week && week <= leave.endWeek;
    }).length;
    shared.metrics = [card('Studio employees', count(staff.headcount) + ' / ' + count(staff.headcountLimit),
        'Hired staff and current capacity'),
      card('Happiness', all.happiness === null ? '—' : all.happiness + '/100',
        'Studio-wide employee average'),
      card('Fatigue', all.fatigue === null ? '—' : all.fatigue + '/100',
        'Studio-wide employee average'),
      card('Open HR cases', count(open), 'Require a decision in HR Operations'),
      card('Employees on leave', count(leaves), 'Currently unavailable staff'),
      card('In training', count(staff.trainingCount), 'Of ' + staff.trainingSlots + ' training slots'),
      card('HR specialists', count(employees.filter(e => e.role === 'hr').length),
        'Dedicated employee wellbeing team'),
      card('HR team support', '-' + hrTeamSupport(state).fatigueRecovery + ' fatigue / week',
        company ? 'Recovery across both games' : 'Additional staff recovery from your HR team')];
    shared.details = [['Workforce utilization', staff.headcount + ' / ' + staff.headcountLimit],
      ['Weekly payroll', money(staff.payroll)], ['Weekly facilities', money(staff.facilityUpkeep)],
      ['Department head', shared.manager]];
  } else if (id === 'finance') {
    const year = financeYear(state, dayYear(state.d));
    const support = financeTeamSupport(state);
    shared.metrics = [card('Available cash', money(state.cash), 'Liquid studio funds'),
      card('Savings reserve', money(state.finance?.savings), 'Held outside operating cash'),
      card('Revenue this year', money(year.revenue), 'Game income recorded in Finance'),
      card('Expenses this year', money(year.expense), 'Costs recorded in Finance'),
      card('Net this year', money(year.profit), 'Includes refunds and interest'),
      card('Payroll / week', money(staff.payroll), 'Current salary commitment')];
    shared.details = [['Finance specialists', count(support.headcount)],
      ['Platform fee rate', support.rateLabel + ' of game sales'],
      ['Manager discount', (support.managerBps / 100).toFixed(2) + ' percentage points'],
      ['Accounting year', 'Year ' + dayYear(state.d)],
      ['Studio facilities / week', money(staff.facilityUpkeep)],
      ['Active release', plan?.name || 'None'], ['Department head', shared.manager]];
  }
  const policy=policyFor(state,id);
  shared.details.push(['Management mode',policy.mode],
    ['Enabled manager permissions',policy.permissions.length],
    ['CEO manager approvals',pendingManagerRequests(state).filter(req=>req.department===id).length]);
  return shared;
}
function departmentDashboard(state,embedded=false) {
  const id = state?.ui?.departmentId || 'development';
  const data = departmentMetrics(state,id);
  if (!data) return '<section class="c empty-state">Department unavailable.</section>';
  return (embedded ? '' : '<header class="workspace-header department-dash-header"><div>' +
    '<span class="mu">DEPARTMENTS / METRICS</span>' +
    '<h2>' + esc(data.name) + '</h2></div>' +
    '<span class="workspace-phase">' + esc(data.phase) + '</span></header>') +
    '<section class="c workspace-panel department-metrics-screen" data-department-metrics="' +
    esc(data.id) + '"><div class="workspace-header"><h3>Performance snapshot</h3>' +
    '<span class="research-status">Read-only</span></div>' +
    '<div class="department-metrics-grid">' + data.metrics.join('') + '</div></section>' +
    '<section class="c workspace-panel department-detail-screen"><h3>Key signals</h3>' +
    observations(data.details) + '</section>';
}
export { departmentMetrics, departmentDashboard };
