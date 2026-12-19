import { initResources, officeCapacity, reservedElsewhere } from './company-resources.js';
import { freshState } from './state.js';
import { gameFields, otherTitle, swapTitles, visitOther } from './portfolio-state.js';
import { guidedStudio } from './tutorial-model.js';
import { initializeNewExecutivePlanning } from './executive-planning.js';
import { hireBaselineEmployee, migrateStaffState, staffSummary } from './studio-staff.js';
import { migrateOrganizationState } from './organization-model.js';
import { migrateEmployeeWellbeing } from './employee-wellbeing.js';
import { migrateWorkforce } from './workforce-teams.js';
import { pendingCEOEvent } from './ceo-events.js';
import { pendingDecision } from './pending-decision.js';

export const launchCrew = ['des','art','eng','cm','tester'];
export const crewCost = launchCrew.length * 2000;
export const canExpand = state => !!state?.g && state.ph===3 && !state.over &&
  !state.otherGame && !guidedStudio(state);

export function otherDecision(state) {
  const other = otherTitle(state);
  return other && pendingDecision(other);
}

function organize(state) {
  migrateStaffState(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  migrateWorkforce(state);
}

export function startSecondGame(state, game, hireCrew=false) {
  if (!canExpand(state)) return 'Launch your first game before starting another.';
  const name = game?.n?.trim();
  if (!name || name.length>22 || /[<>&"]/.test(name)) return 'Enter a game title.';
  if (name.toLowerCase()===state.g.n.trim().toLowerCase()) return 'Choose a different game title.';
  if (hireCrew && state.cash<crewCost) return 'Not enough cash to hire the launch team.';
  organize(state);
  const summary=staffSummary(state);
  if (hireCrew && (summary.headcount+launchCrew.length>summary.headcountLimit ||
      launchCrew.some(role=>summary.counts[role]>=summary.roleLimit)))
    return 'Upgrade the studio office or assign existing employees instead.';
  const next = freshState(state.d);
  next.gameId = 2;
  next.g = {n:name,logo:game.logo,col:game.col,theme:null,mechanics:null,mon:1};
  next.ui = {tab:'dev',devTab:'brief'};
  next.launchFeatures = [];
  next.lastProcessedWeek = Math.floor(state.d/7)+1;
  next.market.startDay = state.d;
  next.market.lastDay = state.d-1;
  organize(next);
  next.staff.nextEmployeeId = state.staff.nextEmployeeId;
  initializeNewExecutivePlanning(next);
  state.gameId = 1;
  state.otherGame = gameFields(next);
  initResources(state);
  swapTitles(state);
  // Use actual entry-level hires, with normal fees, benefits and payroll.
  if (hireCrew) for (const role of launchCrew) hireBaselineEmployee(state,role);
  return '';
}

export function transferBlocker(source, destination, employee, summary=staffSummary(destination)) {
  if (!employee) return 'Employee unavailable';
  const id = employee.id;
  if (Object.values(source.organization?.managerIds || {}).includes(id)) return 'Reassign manager first';
  if (employee.training) return 'In training';
  if (source.employeeWellbeing?.employees?.[id]?.noticeUntilWeek) return 'Serving notice';
  if (source.employeeWellbeing?.cases?.some(c=>c.employeeId===id && c.status==='open')) return 'Open HR case';
  if (pendingCEOEvent(source)?.employeeId===id) return 'Waiting in Chat';
  // Transfers move one existing seat and never add to company headcount.
  const held=reservedElsewhere(destination,'office');
  if (held && summary.headcount>=officeCapacity(destination.staff.facilities.office).headcountLimit-held)
    return 'Office seats reserved';
  if (summary.employees.some(person=>person.id===id)) return 'Employee already assigned';
  return '';
}

export function moveEmployee(state, fromId, employeeId) {
  if (!state?.otherGame || state.over || ![1,2].includes(fromId)) return 'Team unavailable.';
  return visitOther(state,other=>{
    const [source,destination] = state.gameId===fromId ? [state,other] : [other,state];
    const employee = source.staff?.employees.find(e=>e.id===employeeId);
    const blocker = transferBlocker(source,destination,employee);
    if (blocker) return blocker;
    const profile = source.employeeWellbeing.employees[employeeId];
    const assignment = source.organization.assignments[employeeId];
    source.staff.employees = source.staff.employees.filter(e=>e.id!==employeeId);
    destination.staff.employees.push(employee);
    destination.staff.nextEmployeeId = Math.max(destination.staff.nextEmployeeId,employeeId+1);
    destination.employeeWellbeing.employees[employeeId] = profile;
    destination.organization.assignments[employeeId] = assignment;
    // Rebalance A/B rotations in both departments without resetting careers.
    organize(source);
    organize(destination);
    return '';
  });
}
