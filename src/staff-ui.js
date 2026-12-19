import { projectCash, projectSeats } from './company-resources.js';
import { financeTeamSupport } from './platform-fees.js';
import { runtime } from './state.js';
import { currentProfile } from './employee-wellbeing.js';
import { teamOf, teamWorkFraction } from './workforce-teams.js';
import { careerAllowance, CAREER_LEVELS } from './hr-careers.js';
import { departmentRoster, managerWeeklyAllowance } from './organization-model.js';
import { employeeCareerControls, careerFeedbackNotice } from './hr-career-ui.js';
import { esc } from './utils.js';
import { STAFF_ROLES, FACILITIES, MAX_GAME_ADVISORS, validStaffState, staffSummary, companyStaff, trainingOptions, trainEmployees,
  trainingSeats, qaLabBenefits,
  officeCapacity, officeLimitMessage, facilityUpgradeQuote, refreshCandidates, recruitEmployee, trainEmployee,
  cancelEmployeeTraining, dismissEmployee, upgradeFacility, liveUpdateRoleCapacity } from './studio-staff.js';
import { modal, R, hud } from './ui.js';

const count = (value, digits = 0) => (Number.isFinite(value) ? value : 0).toLocaleString('en-US', { maximumFractionDigits: digits });
const money = value => '$' + count(value);
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const roleOf = id => STAFF_ROLES.find(role => role.id === id);
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
const disabled = available => available ? '' : ' disabled';

function notices(state) {
  return (state.ui?.staffError ? '<p class="bad" role="alert">' + esc(state.ui.staffError) + '</p>' : '') +
    (state.ui?.staffMessage ? '<p class="ok" role="status">' + esc(state.ui.staffMessage) + '</p>' : '');
}

function unavailableScreen(state, kind) {
  if (!state?.g) return '<section class="c empty-state"><h3>Create a game to manage staff</h3>' +
    notices(state || {}) + '<button type="button" class="bt" onclick="setup()">Create game</button></section>';
  if (!validStaffState(state)) return '<section class="c empty-state"><h3>' + kind + ' records need attention</h3><p class="bad" role="alert">The saved staff records are invalid. Load a valid backup in Settings to continue.</p></section>';
  return '';
}

function allocations(state) {
  if (!state.otherGame) return '';
  return '<div class="studio-allocations"><span><b>'+esc(state.g.n)+'</b> · '+state.staff.employees.length+
    ' staff &nbsp; / &nbsp; <b>'+esc(state.otherGame.g.n)+'</b> · '+state.otherGame.staff.employees.length+' staff</span>'+
    '<button type="button" class="bt" onclick="openGameTeams()">Assign staff</button>'+
    '<button type="button" class="bt" onclick="openStudioResources()">Allocate resources</button></div>';
}

function staffOverview(state, summary) {
  return '<section class="c workspace-panel"><div class="workspace-stats">' +
    metric('Studio headcount', summary.headcount + ' / ' + summary.headcountLimit) +
    metric('Weekly salaries', money(summary.payroll)) + metric('Intern stipends', money(summary.internStipends||0)) +
    metric('Weekly facility upkeep', money(summary.facilityUpkeep)) +
    metric('Weekly staff and facilities', money(summary.weeklyCost)) +
    metric('Training slots in use', summary.trainingCount + ' / ' + summary.trainingSlots) + '</div>' +
    (state.otherGame ? allocations(state) : '<p class="mu staff-training-note">Training reduces availability.</p>') + notices(state) + '</section>';
}

function roleCards(summary) {
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Role capacity and limits</h3>' +
    (runtime.S.otherGame ? '<p class="mu">Studio limits · Output for '+esc(runtime.S.g.n)+'</p>' : '') +
    '</div>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'recruitment\')">Recruit staff</button></div>' +
    '<div class="role-capacity-grid">' + STAFF_ROLES.map(role => {
      const employed = summary.counts[role.id] || 0;
      const limit = role.id === 'advisor' ? MAX_GAME_ADVISORS : Math.max(1, summary.roleLimit);
      const fill = Math.max(0, Math.min(100, Math.round(employed / limit * 100)));
      const impact = role.production ? count(summary.capacity[role.id], 2) + ' work points / week (base) · ' +
    count(liveUpdateRoleCapacity({ ...runtime.S, ph: 3 }, role.id), 2) + ' Live pts/week' : role.id === 'ops' ?
        count((1 - summary.effects.serverCostMultiplier) * 100, 2) + '% server-cost saving (25% cap)' :
        role.id === 'tester' ?
          'QA specialist · +test reliability and up to 9 release Polish points' :
        role.id === 'advisor' ? (employed ?
          'Advice expertise: ' + Math.max(...summary.employees.filter(e => e.role === 'advisor').map(e => e.skill)) +
          ' / 5 · train for better judgement' : 'Hire to unlock design and strategy recommendations') :
        role.id === 'hr' ? 'Employee wellbeing · supports recovery and morale' :
        role.id === 'finance' ? financeTeamSupport(runtime.S).rateLabel + ' platform fee rate' :
        '+' + count((summary.effects.marketingMultiplier - 1) * 100, 2) + '% player acquisition (30% cap)';
      return '<article class="role-capacity-card" aria-label="' + esc(role.name) + ': ' + employed + ' of ' + limit +
        ' employees, ' + fill + '% filled">' +
        '<div class="role-capacity-ring" role="progressbar" aria-label="' + esc(role.name) +
        ' staff capacity" aria-valuemin="0" aria-valuemax="' + limit + '" aria-valuenow="' +
        employed + '" aria-valuetext="' + employed + ' of ' + limit +
        ' employees" style="--role-fill:' + fill + '%">' +
        '<span class="role-capacity-inner"><strong>' + employed + '<span>/' + limit +
        '</span></strong><small>staff</small></span></div>' +
        '<h4>' + esc(role.name) + '</h4><p class="role-capacity-impact">' + esc(impact) +
        '</p></article>';
    }).join('') + '</div>' +
    '</section>';
}

function employeeContribution(employee) {
  const factor = employee.training ? .5 : 1;
  if (roleOf(employee.role)?.production) return count(4 * (1 + .15 * (employee.skill - 1)) * factor, 2) + ' work points / week (base) · Live sprints gain team synergy';
  if (employee.role === 'ops') return count(2 * employee.skill * factor, 2) + '% server-cost saving before team cap';
  if (employee.role === 'tester') return 'QA skill ' + employee.skill + '/5 · improves test success and release polish';
  if (employee.role === 'advisor') return 'Advice skill ' + employee.skill + '/5' +
    (employee.training ? ' · judgement reduced while training' : ' · available for recommendations');
  if (employee.role === 'finance')
    return 'Finance skill ' + employee.skill + '/5 · reduces platform fees';
  if (employee.role === 'hr')
    return 'HR skill ' + employee.skill + '/5 · supports team wellbeing and recovery';
  return '+' + count(1.5 * employee.skill * factor, 2) + '% player acquisition before team cap';
}

function trainingHistory(employee) {
  if (!employee.trainingHistory.length) return '';
  return '<details data-detail-key="staff-history:' + employee.id + '"><summary>Training history (' + employee.trainingHistory.length + ')</summary><ul>' +
    [...employee.trainingHistory].reverse().map(entry => '<li>Skill ' + entry.fromSkill + ' → ' + entry.toSkill + ' · ' +
      (entry.status === 'completed' ? 'Completed in week ' + entry.completedWeek : 'Cancelled in week ' + entry.cancelledWeek) +
      ' · ' + money(entry.cost) + ' paid</li>').join('') + '</ul></details>';
}

function employeeRows(state, employee, quote) {
  // Show the complete roster. Costly actions stay bound to the owning game.
  const remote=!quote && state.otherGame;
  if (remote) state=remote;
  const training = employee.training;
  const role = state.organization?.managerIds?.finance === employee.id ? 'Finance manager' :
    roleOf(employee.role)?.name || employee.role;
  const hrProfile = currentProfile(state, employee);
  const grade = CAREER_LEVELS[hrProfile.careerLevel || 0] || CAREER_LEVELS[0];
  const actualSalary = employee.salary + careerAllowance(hrProfile) +
    managerWeeklyAllowance(state,employee);
  const onNotice = hrProfile.noticeUntilWeek !== null && hrProfile.noticeUntilWeek !== undefined;
  const onboarding = hrProfile.onboardingUntilWeek != null && weekOf(state) < hrProfile.onboardingUntilWeek;
  const status = training ? 'Training' : employee.skill >= 5 ? 'Max skill' : 'Available';
  const team=teamOf(state,employee);
  const duty=team ? (teamWorkFraction(state,employee)<1?'Light duty':'Active') : '—';
  const trainingContent = remote ? '' : training ?
    '<div class="staff-training-summary"><h5>Training in progress</h5>' +
    '<p>Skill ' + training.fromSkill + ' → ' + training.toSkill + ' · finishes in week ' +
    training.finishWeek + ' · ' + Math.max(0, training.finishWeek - weekOf(state)) +
    ' weekly cycle(s) remaining</p>' +
    '<p class="mu">' + money(training.cost) + ' paid. Current contribution is halved. Weekly salary becomes ' +
    money(quote.salaryAfter) + ' after completion.</p></div>' :
    employee.skill >= 5 ? '<p class="ok">Maximum skill reached (5 / 5).</p>' :
      '<div class="staff-training-summary"><h5>Next skill level</h5><p>Skill ' + quote.fromSkill +
      ' → ' + quote.toSkill + ' · ' + quote.weeks + ' weekly work cycles · ' + money(quote.cost) +
      ' training fee</p><p>Completes in week ' + quote.finishWeek +
      '.</p><p class="mu">Uses one training slot. Contribution is halved during training; salary becomes ' +
      money(quote.salaryAfter) + ' / week after completion.</p>' +
      (!quote.available ? '<p class="mu">' + esc(quote.error) + '</p>' : '') + '</div>';
  const trainingAction = remote ? '' : training ?
    '<button type="button" class="bt staff-action-secondary" onclick="confirmCancelStaffTraining(' +
      employee.id + ')" aria-label="Cancel training for ' + esc(employee.name) +
      '">Cancel training</button>' : employee.skill < 5 ?
    '<button type="button" class="bt on staff-action-primary" onclick="startStaffTraining(' +
      employee.id + ')" aria-label="Train ' + esc(employee.name) + ' to skill ' + quote.toSkill +
      '" title="' + esc(quote.available ? 'Train for ' + money(quote.cost) +
        ' · finishes in week ' + quote.finishWeek : quote.error) + '"' +
      disabled(quote.available) + '>Train · ' + money(quote.cost) + '</button>' : '';
  const remaining = training ? Math.max(0, training.finishWeek - weekOf(state)) : 0;
  return '<tr class="staff-employee-row" data-staff-employee-id="' + employee.id + '">' +
    '<th scope="row" class="staff-name-cell"><strong>' + esc(employee.name) + '</strong>' +
    (state.gameId ? '<small>'+esc(state.g.n)+'</small>' : '')+'<small>' +
    (employee.legacy ? 'Existing studio employee' : 'Hired in week ' + employee.hiredWeek) +
    (onNotice ? ' · Leaving week ' + hrProfile.noticeUntilWeek :
      onboarding ? ' · Onboarding' : '') +
    '</small></th>' +
    '<td>' + esc(role) + '</td>' +
    '<td>' + (team?'Team '+team+' <small>'+duty+'</small>':'—') + '</td>' +
    '<td class="staff-skill-cell"><strong>' + employee.skill + '</strong> / 5</td>' +
    '<td class="staff-career-cell"><strong>' + esc(grade.label) + '</strong></td>' +
    '<td class="staff-money-cell">' + money(actualSalary) +
    (careerAllowance(hrProfile) ? '<small>Incl. ' + money(careerAllowance(hrProfile)) + ' career pay</small>' : '') + '</td>' +
    '<td class="staff-contribution-cell">' + esc(employeeContribution(employee)) + '</td>' +
    '<td><span class="staff-status' + (training ? ' is-training' :
      employee.skill >= 5 ? ' is-max' : ' is-available') + '">' + status + '</span>' +
    (training ? '<small class="staff-status-detail">' + remaining + ' cycle' +
      (remaining === 1 ? '' : 's') + ' left</small>' : '') + '</td>' +
    (remote ? '<td class="staff-actions-cell"><button type="button" class="bt" onclick="manageGameStaff('+state.gameId+')">Manage in '+
      esc(state.g.n)+'</button></td></tr>' :
    '<td class="staff-actions-cell"><div class="staff-row-actions">' + trainingAction +
    '<button type="button" class="bt staff-action-dismiss" onclick="confirmDismissStaff(' +
      employee.id + ')" aria-label="Dismiss ' + esc(employee.name) + '">Dismiss</button>' +
    '</div></td></tr>' +
    '<tr class="staff-training-row" data-staff-training-id="' + employee.id +
    '"><td colspan="9"><details data-detail-key="staff-training:' + employee.id +
    '" class="staff-training-details"><summary>Career &amp; training · ' +
      esc(employee.name) + '</summary><div class="staff-training-body">' +
      employeeCareerControls(state,employee) +
      '<div class="staff-training-content">' + trainingContent + trainingHistory(employee) +
      '</div></div></details></td></tr>');
}

function employeesTable(state, department, quotes) {
  const employees=[...department.employees].sort((a,b)=>Number(quotes.has(b.id))-Number(quotes.has(a.id))||
    a.role.localeCompare(b.role)||
    String(teamOf(state,a)||'').localeCompare(String(teamOf(state,b)||''))||a.id-b.id);
  return '<section class="c workspace-panel staff-department-section" data-staff-department="' +
    department.id + '">' +
    '<div class="workspace-header"><div><h3>' + esc(department.name) + '</h3>' +
    '<p class="mu">' + (state.otherGame ? 'Studio employees' : department.managerId ?
      'Department head appointed' : 'CEO-managed') + '</p></div>' +
    '<span class="research-status">' + employees.length + ' employee' +
    (employees.length===1?'':'s') + '</span></div>' +
    '<div class="staff-table-scroll" id="staff-department-scroll-' + department.id +
    '" role="region" aria-label="' + esc(department.name) + ' employee table" tabindex="0">' +
    '<table class="staff-table staff-department-table">' +
    '<thead><tr><th scope="col">Employee</th><th scope="col">Role</th><th scope="col">Team</th>' +
    '<th scope="col">Skill</th><th scope="col">Career grade</th>' +
    '<th scope="col">Weekly salary</th><th scope="col">Contribution</th>' +
    '<th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>' +
    (employees.length ? employees.map(employee=>employeeRows(state,employee,quotes.get(employee.id))).join('') :
      '<tr class="staff-department-empty"><td colspan="9" class="mu">' +
      'No employees assigned to this department.</td></tr>') +
    '</tbody></table></div></section>';
}
function candidateProblem(state, summary, candidate) {
  if (candidate.role === 'advisor' && (summary.counts.advisor >= MAX_GAME_ADVISORS ||
      state.otherGame?.staff?.employees.some(e=>e.role==='advisor')))
    return !state.otherGame?.staff?.employees.some(e=>e.role==='advisor') ? 'Advisor position filled. Dismiss your current Game advisor to recruit another.' :
      'Advisor position filled. Transfer the advisor from your other game in Manage teams.';
  if (summary.headcount >= summary.headcountLimit) return officeLimitMessage(summary.facilities.office);
  if (state.otherGame && state.staff.employees.length >= projectSeats(state,'office',summary.headcountLimit))
    return 'Office seats reserved for the other game.';
  if (summary.counts[candidate.role] >= summary.roleLimit) return officeLimitMessage(summary.facilities.office,true);
  if (projectCash(state) < candidate.fee) return 'Insufficient cash for the recruitment fee.';
  return '';
}

function recruitment(state, summary) {
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Weekly recruitment</h3><p class="mu">' +
    (summary.candidateWeek ? 'Candidate list from week ' + summary.candidateWeek + '.' : 'No candidate list has been generated yet.') +
    ' Recruitment lists are stable within each week. Each list contains one candidate at skills 1, 2 and 3 for every role.</p></div>' +
    '<button type="button" class="bt" onclick="refreshRecruitment()"' + disabled(summary.canRefreshCandidates) + '>' +
    (summary.canRefreshCandidates ? (summary.candidateWeek ? 'Refresh for week ' + weekOf(state) : 'Find candidates') : 'Candidates refreshed this week') + '</button></div>' +
    '<p class="mu">Hiring adds a weekly salary.</p>' +
    (summary.candidates.length ? STAFF_ROLES.map(role => {
      const candidates = summary.candidates.filter(candidate => candidate.role === role.id);
      if (!candidates.length) return '';
      return '<section class="config-frame" data-hiring-role="' + role.id + '"><h4>' + esc(role.name) + '</h4>' +
        (role.id === 'finance' ? '<p class="mu">' + esc(role.description) + '</p>' +
          '<button type="button" class="bt" onclick="selectTrainingTab(\'managers\');selectManagerDepartment(\'finance\')">' +
          (state.organization?.managerIds?.finance ? 'Manage Finance' : 'Appoint Finance manager') + '</button>' : '') +
        '<div class="workspace-grid">' + candidates.map(candidate => {
        const problem = candidateProblem(state, summary, candidate);
        return '<article class="config-frame"><h5>' + esc(candidate.name) + '</h5><div class="m">' + metric('Skill', candidate.skill + ' / 5') +
          metric('Recruitment fee', money(candidate.fee)) + metric('Weekly salary', money(candidate.salary)) + '</div>' +
          (problem ? '<p class="mu">' + esc(problem) + '</p>' : '') +
          '<button type="button" class="bt on" onclick="recruitStaff(' + candidate.id + ')" aria-label="Recruit ' + esc(candidate.name) + ' as ' + esc(role.name) + '"' +
          disabled(!problem) + '>Recruit for ' + money(candidate.fee) + '</button></article>';
      }).join('') + '</div></section>';
    }).join('') : '<p class="mu">No candidates available.</p>') + '</section>';
}

const trainButton = () => '<button type="button" class="bt" onclick="openGroupTraining()">Train staff</button>';

function staffScreen() {
  const state=runtime.S,unavailable=unavailableScreen(state,'Staff');
  if(unavailable) return unavailable;
  const summary=companyStaff(state);
  // Unmigrated historical saves can expose synthetic legacy staff through
  // staffSummary before storage migration. Keep rendering pure and place those
  // employees in their default department without rewriting the save.
  const quotes = new Map(trainingOptions(state).map(q => [q.employeeId, q]));
  const departments=departmentRoster({...state,
    organization:{...state.organization,assignments:{...state.otherGame?.organization?.assignments,...state.organization?.assignments}},
    staff:{...(state.staff||{}),employees:summary.employees}});
  return '<header class="workspace-header"><h2>Staff &amp; Careers</h2>' +
    '<div class="workspace-actions">' + trainButton() +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'recruitment\')">Recruit employees</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'teams\')">Manage teams</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'facilities\')">Manage facilities</button>' +
    '</div></header>' +
    staffOverview(state,summary) + careerFeedbackNotice(state) +
    '<details class="c workspace-panel staff-role-capacity-drawer" data-detail-key="staff-role-capacity">' +
    '<summary>Role capacity &amp; limits</summary>' + roleCards(summary) + '</details>' +
    '<div class="staff-department-tables">' +
    departments.map(dept=>employeesTable(state,dept,quotes)).join('') +
    '</div>';
}
function recruitmentScreen() {
  const state = runtime.S, unavailable = unavailableScreen(state, 'Recruitment');
  if (unavailable) return unavailable;
  const summary = companyStaff(state);
  return '<header class="workspace-header"><div><h2>Recruitment' + (state.otherGame?' · '+esc(state.g.n):'') + '</h2></div>' +
    '<div class="workspace-actions"><button type="button" class="bt" onclick="selectTrainingTab(\'staff\')">View employees</button>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'facilities\')">Increase capacity</button></div></header>' +
    '<section class="c workspace-panel"><div class="m workspace-stats">' +
    metric('Studio headcount', summary.headcount + ' / ' + summary.headcountLimit) +
    metric('Standard role limit', summary.roleLimit + ' each · Advisor ' + MAX_GAME_ADVISORS) +
    metric('Weekly payroll', money(summary.payroll)) +
    metric('Available funds', money(projectCash(state))) + '</div>' + allocations(state) + notices(state) + '</section>' +
    recruitment(state, summary);
}

function facilityStats(id, level, summary) {
  if (id === 'office') {
    const cap = officeCapacity(level);
    return [['Staff capacity', cap.headcountLimit], ['Per standard role', cap.roleLimit]];
  }
  if (id === 'training') return [['Training slots', trainingSeats(level)],
    ['Open slots', Math.max(0, trainingSeats(level) - summary.trainingCount)]];
  const lab = qaLabBenefits(level);
  return [['Risk reduction', lab.riskReduction + ' pp'], ['QA speed', '+' + lab.speedBonus + '%']];
}

function facilityCard(facility, quote, summary) {
  const { id, name, maxLevel, description } = facility;
  const maximum = quote.level >= maxLevel;
  const stats = level => facilityStats(id, level, summary);
  const current = stats(quote.level), next = stats(quote.nextLevel);
  const change = (label, value, after) => '<div><span class="mu">' + label +
    '</span><b>' + value + (maximum ? '' : '<span class="office-next"> → ' + after + '</span>') + '</b></div>';
  const steps = Array.from({length:maxLevel}, (_,i) =>
    '<i class="' + (i < quote.level ? 'built' : i === quote.level ? 'next' : '') + '"></i>').join('');
  const note = id === 'office' ? Math.max(0, summary.headcountLimit - summary.headcount) +
    ' open places · One Game advisor per studio' : description;
  const columns = id === 'office' ? ['Staff','Per role'] : id === 'training' ? ['Training slots'] : ['Risk reduction','QA speed'];
  return '<article class="c workspace-panel facility-card ' + id + '-capacity">' +
    '<div class="workspace-header"><h3>' + esc(name) + '</h3><span class="research-status">Level ' +
    quote.level + ' / ' + maxLevel + '</span></div>' +
    '<div class="office-levels" aria-hidden="true">' + steps + '</div>' +
    '<div class="workspace-stats">' +
    current.map(([label,value], i) => change(label, value, next[i][1])).join('') +
    change('Weekly upkeep',money(quote.upkeep),money(quote.upkeepAfter)) + '</div>' +
    '<div class="workspace-header"><p class="mu">' + esc(note) + '</p><div class="workspace-actions">' +
    (id === 'training' ? trainButton() : '') +
    (maximum ? '<button type="button" class="bt" disabled>Maximum level</button>' :
      '<button type="button" class="bt on" onclick="upgradeStaffFacility(\'' + id + '\')" aria-label="Upgrade ' +
      esc(name) + '"' + disabled(quote.available) + '>Upgrade to level ' + quote.nextLevel + ' · ' + money(quote.cost) + '</button>') +
    '</div></div>' + (!maximum && !quote.available ? '<p class="bad">' + esc(quote.error) + '</p>' : '') +
    '<details data-detail-key="' + id + '-levels"><summary>All ' + (id === 'office' ? 'office' : id === 'training' ? 'training room' : name) + ' levels</summary>' +
    '<div class="staff-table-scroll"><table class="staff-table"><thead><tr><th>Level</th>' +
    columns.map(label => '<th>' + label + '</th>').join('') + '<th>Upgrade cost</th><th>Upkeep / week</th></tr></thead><tbody>' +
    Array.from({length:maxLevel+1},(_,level) => {
      const values = stats(level);
      return '<tr' + (level === quote.level ? ' aria-current="step"' : '') + '><th>' +
        level + (level === quote.level ? ' · Current' : '') + '</th>' +
        columns.map((_,i) => '<td>' + values[i][1] + '</td>').join('') + '<td>' + money(facility.baseCost * level) +
        '</td><td>' + money(facility.upkeepPerLevel * level) + '</td></tr>';
    }).join('') + '</tbody></table></div></details></article>';
}

function facilitiesScreen() {
  const state = runtime.S, unavailable = unavailableScreen(state, 'Facility');
  if (unavailable) return unavailable;
  const summary = companyStaff(state);
  return '<header class="workspace-header"><div><h2>Studio facilities</h2></div>' +
    '<button type="button" class="bt" onclick="selectTrainingTab(\'staff\')">Manage staff</button></header>' +
    staffOverview(state, summary) + '<div class="workspace-grid">' + FACILITIES.map(facility =>
      facilityCard(facility, facilityUpgradeQuote(state, facility.id), summary)).join('') + '</div>';
}

function resultNotice(result, message) {
  if (!runtime.S) return false;
  runtime.S.ui ||= {};
  runtime.S.ui.staffError = result.ok ? '' : result.error || 'The studio action could not be completed.';
  runtime.S.ui.staffMessage = result.ok ? message : '';
  R(); hud();
  return result.ok;
}

function ready() {
  if (runtime.S?.g && validStaffState(runtime.S)) return true;
  resultNotice({ ok: false, error: !runtime.S?.g ? 'Create a game before managing staff or facilities.' : 'The saved staff records are invalid.' }, '');
  return false;
}

function refreshRecruitment() {
  if (!ready()) return false;
  const result = refreshCandidates(runtime.S);
  return resultNotice(result, result.ok ? 'Week ' + result.week + ' recruitment list is ready. These candidates remain the same for this week.' : '');
}

function recruitStaff(id) {
  if (!ready()) return false;
  const result = recruitEmployee(runtime.S, id);
  return resultNotice(result, result.ok ? result.employee.name + ' recruited for ' + money(result.cost) + '. Weekly salary: ' + money(result.employee.salary) + '.' : '');
}

function startStaffTraining(id) {
  if (!ready()) return false;
  const result = trainEmployee(runtime.S, id);
  return resultNotice(result, result.ok ? result.employee.name + ' began two weekly work cycles of training for ' + money(result.cost) + '. Their contribution is halved until completion in week ' + result.training.finishWeek + '; salary continues.' : '');
}

function openGroupTraining() {
  if (!ready() || runtime.modalOpen) return false;
  const state = runtime.S, game = state.g, staff = state.staff;
  const summary = staffSummary(state), open = Math.max(0,summary.trainingSlots - summary.trainingCount);
  const departments = departmentRoster({ ...state, staff: { employees: summary.employees } })
    .filter(dept => dept.employees.length);
  const assignments = new Map(departments.flatMap(dept => dept.employees.map(e => [e.id, dept.id])));
  const options = trainingOptions(state).sort((a,b) => Number(b.ok) - Number(a.ok) ||
    a.cost - b.cost || a.employee.name.localeCompare(b.employee.name));
  const title = 'Train staff' + (state.otherGame ? ' · ' + esc(game.n) : '');
  if (!open || !options.length) {
    const next = Math.min(...summary.employees.filter(e => e.training).map(e => e.training.finishWeek));
    const expandable = summary.facilities.training < FACILITIES.find(f => f.id === 'training').maxLevel;
    modal(title, '<p>' + (!options.length ? 'Recruit employees to start training.' :
      state.otherGame ? 'No open training slots for '+esc(game.n)+'. Check current courses and reserved slots.' :
      'All ' + summary.trainingSlots + ' slots are in use. Next opening in week ' + next + '.') + '</p>',
      [!options.length ? ['Recruit employees', () => window.selectTrainingTab('recruitment')] :
        state.otherGame ? ['Allocate resources', () => window.openStudioResources()] :
        expandable ? ['View facilities', () => window.selectTrainingTab('facilities')] :
          ['Manage staff', () => window.selectTrainingTab('staff')], ['Close', () => {}]], 'training-dialog');
    return true;
  }
  const finish = options[0].finishWeek;
  const body = '<div class="training-picker">' +
    '<div class="training-filters"><input type="search" placeholder="Name or role" aria-label="Search name or role">' +
    '<select aria-label="Department"><option value="">All departments</option>' +
    departments.map(d => '<option value="' + d.id + '">' + esc(d.name) + '</option>').join('') + '</select></div>' +
    '<div class="training-tools"><b aria-live="polite"></b><button type="button" class="bt" data-fill>Fill slots</button>' +
    '<button type="button" class="bt" data-clear>Clear</button></div>' +
    '<div class="training-list" role="group" aria-label="Employees">' + options.map(q => {
      const e = q.employee;
      const role = state.organization?.managerIds?.finance === e.id ? 'Finance manager' : roleOf(e.role).name;
      const reason = e.training ? 'Training until week ' + e.training.finishWeek :
        e.skill >= 5 ? 'Max skill' : currentProfile(state,e).leave ? 'Leave scheduled' : 'Insufficient funds';
      return '<label><input type="checkbox" value="' + e.id + '"' + disabled(q.ok) + '>' +
        '<span><b>' + esc(e.name) + '</b><small>' + esc(role) + '</small></span>' +
        (q.ok ? '<span class="training-skill">Skill ' + q.fromSkill + ' → ' + q.toSkill + '</span><b>' +
          money(q.cost) + '</b>' : '<small class="training-unavailable">' + reason + '</small>') + '</label>';
    }).join('') + '<p class="mu" hidden>No matching employees</p></div>' +
    '<div class="training-totals" aria-live="polite"></div>' +
    '<small>Staff contribute half for two weeks. Fees are nonrefundable.</small></div>';
  let selected = [], handled = false;
  const confirm = () => {
    if (handled) return;
    handled = true;
    if (runtime.S !== state || state.g !== game || state.staff !== staff) return;
    // Do not charge a changed fee or train a replacement employee.
    if (weekOf(state) + 2 !== finish || selected.some(q => staff && (
      !staff.employees.includes(q.employee) || q.employee.skill !== q.fromSkill))) {
      resultNotice({ ok:false, error:'Staff or dates changed. Select the group again.' });
      return;
    }
    const result = trainEmployees(state, selected.map(q => q.employeeId));
    resultNotice(result, result.ok ? selected.length + (selected.length === 1 ? ' employee' : ' employees') +
      ' started training for ' + money(result.cost) + '. Finishes in week ' + result.finishWeek + '.' : '');
  };
  modal(title, body, [['Start training', confirm], ['Cancel', () => { handled = true; }]], 'training-dialog');
  const dialog = document.querySelector('#md .training-dialog');
  const search = dialog.querySelector('input[type=search]'), department = dialog.querySelector('select');
  const list = dialog.querySelector('.training-list'), start = dialog.querySelector('.modal-actions button');
  const fill = dialog.querySelector('[data-fill]'), clear = dialog.querySelector('[data-clear]');
  const rows = Array.from(list.querySelectorAll('label'), (label, i) => ({
    label, check: label.querySelector('input'), option: options[i],
    text: Array.from(label.querySelector('span').children, el => el.textContent.toLowerCase()).join(' '), department: assignments.get(options[i].employeeId)
  }));
  function refresh() {
    selected = rows.filter(row => row.check.checked).map(row => row.option);
    const cost = selected.reduce((sum,q) => sum + q.cost, 0);
    const raises = selected.reduce((sum,q) => sum + q.salaryAfter - q.employee.salary, 0);
    const term = search.value.trim().toLowerCase();
    for (const row of rows) {
      row.label.hidden = !!(department.value && row.department !== department.value) || !row.text.includes(term);
      row.check.disabled = !row.check.checked && (!row.option.ok || selected.length >= open || cost + row.option.cost > projectCash(state));
    }
    list.querySelector('p').hidden = rows.some(row => !row.label.hidden);
    fill.disabled = !rows.some(row => !row.label.hidden && !row.check.disabled && !row.check.checked);
    start.disabled = clear.disabled = !selected.length;
    dialog.querySelector('.training-tools b').textContent = selected.length + ' / ' + open + ' selected';
    dialog.querySelector('.training-totals').innerHTML = metric('Training fee', money(cost)) +
      metric('Pay / week', '+' + money(raises)) + metric('Finish', 'Week ' + finish);
    start.textContent = selected.length ? 'Train ' + selected.length + ' · ' + money(cost) : 'Start training';
  }
  fill.onclick = () => {
    // Rows are sorted by tuition, so partial budgets fill as many seats as possible.
    let left = open - selected.length;
    let cash = projectCash(state) - selected.reduce((sum,q) => sum + q.cost, 0);
    for (const {label, check, option} of rows) {
      if (!left) break;
      if (label.hidden || check.checked || check.disabled || option.cost > cash) continue;
      check.checked = true;
      cash -= option.cost;
      left--;
    }
    refresh();
  };
  clear.onclick = () => { for (const row of rows) row.check.checked = false; refresh(); };
  list.onchange = refresh;
  search.oninput = department.onchange = () => { list.scrollTop = 0; refresh(); };
  refresh();
  return true;
}

function confirmEmployeeAction(id, type) {
  if (!ready()) return false;
  const state = runtime.S, staff = state.staff, game = state.g;
  const employee = staffSummary(state).employees.find(entry => entry.id === id);
  if (!employee || type === 'cancel' && !employee.training) return resultNotice({ ok: false, error: type === 'cancel' ? 'This employee has no active training to cancel.' : 'Choose a current employee.' }, '');
  const snapshot = JSON.stringify(employee), cancellation = type === 'cancel';
  let handled = false;
  const confirm = () => {
    if (handled) return;
    handled = true;
    const current = runtime.S === state && state.staff === staff && state.g === game && validStaffState(state) ? staffSummary(state).employees.find(entry => entry.id === id) : null;
    if (!current || JSON.stringify(current) !== snapshot) {
      resultNotice({ ok: false, error: 'The staff record changed. Review the current employee before trying again.' }, '');
      return;
    }
    const result = cancellation ? cancelEmployeeTraining(state, id) : dismissEmployee(state, id);
    resultNotice(result, result.ok ? cancellation ? employee.name + ' stopped training. Their full contribution is restored; the training fee is not refunded.' :
      employee.name + ' was dismissed. Their production or business contribution and future salary have been removed.' : '');
  };
  modal(cancellation ? 'Cancel employee training?' : 'Dismiss employee?', '<p><b>' + esc(employee.name) + '</b> · ' + esc(roleOf(employee.role)?.name || employee.role) + '</p>' +
    (cancellation ? '<p>Cancel this course and restore the employee’s full contribution immediately. No skill is gained, and the training fee is not refunded.</p>' :
      '<p>Remove this employee from the studio. Their contribution and future weekly salary of ' + money(employee.salary) + ' will end.</p>' +
      (employee.training ? '<p class="bad">Their active training will also be lost. Recruitment and training fees are not refunded.</p>' : '<p class="mu">The recruitment fee is not refunded.</p>')),
    [[cancellation ? 'Keep training' : 'Keep employee', () => {}], [cancellation ? 'Cancel training' : 'Dismiss employee', confirm]]);
  return true;
}

function confirmCancelStaffTraining(id) { return confirmEmployeeAction(id, 'cancel'); }
function confirmDismissStaff(id) { return confirmEmployeeAction(id, 'dismiss'); }

function upgradeStaffFacility(id) {
  if (!ready()) return false;
  const result = upgradeFacility(runtime.S, id);
  return resultNotice(result, result.ok ? result.facility.name + ' upgraded to level ' + result.level + ' for ' + money(result.cost) + '. Its weekly upkeep is now ' + money(result.upkeep) + '.' : '');
}

export { openGroupTraining, staffScreen, recruitmentScreen, facilitiesScreen, refreshRecruitment, recruitStaff, startStaffTraining,
  confirmCancelStaffTraining, confirmDismissStaff, upgradeStaffFacility };
