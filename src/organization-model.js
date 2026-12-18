// Department ownership is separate from professional roles and work allocation.
// v0.17 keeps specialist roles independent of department head assignments.
const DEPARTMENTS = Object.freeze([
  { id: 'development', name: 'Game Development & R&D', roles: ['des', 'art', 'eng', 'advisor'] },
  { id: 'qa', name: 'Quality Assurance', roles: ['tester'] },
  { id: 'operations', name: 'Live Operations', roles: ['ops'] },
  { id: 'marketing', name: 'Marketing & Community', roles: ['cm', 'marketing'] },
  { id: 'hr', name: 'Human Resources', roles: ['hr'] },
  { id: 'finance', name: 'Finance', roles: ['finance'] }
]);
const ids = new Set(DEPARTMENTS.map(department => department.id));
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const managerProfileValid = (value, state) => object(value) &&
  ['leadership', 'management', 'expertise'].every(key =>
    Number.isSafeInteger(value[key]) && value[key] >= 1 && value[key] <= 5) &&
  positive(value.appointedWeek) && value.appointedWeek <= weekOf(state) &&
  ['hire', 'promotion'].includes(value.source) &&
  (value.lastCoachingWeek === null || (positive(value.lastCoachingWeek) &&
    value.lastCoachingWeek >= value.appointedWeek && value.lastCoachingWeek <= weekOf(state)));

function departmentForRole(role) {
  return DEPARTMENTS.find(department => department.roles.includes(role))?.id || 'development';
}
function initialOrganization(state) {
  const assignments = {};
  for (const employee of state?.staff?.employees || []) assignments[employee.id] = departmentForRole(employee.role);
  return { version: 1, assignments,
    managerIds: Object.fromEntries(DEPARTMENTS.map(department => [department.id, null])), managerProfiles: {} };
}
function validOrganizationState(state) {
  if (state?.organization === undefined) return true; // Pre-v0.14 saves.
  const org = state.organization;
  if (!object(org) || org.version !== 1 || !object(org.assignments) || !object(org.managerIds)) return false;
  const employees = state?.staff?.employees || [];
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  if (Object.keys(org.managerIds).length !== DEPARTMENTS.length ||
      !DEPARTMENTS.every(department => Object.hasOwn(org.managerIds, department.id) &&
        (org.managerIds[department.id] === null ||
          (positive(org.managerIds[department.id]) && employeesById.has(org.managerIds[department.id]))))) return false;
  if (Object.keys(org.assignments).length !== employeesById.size) return false;
  if (!Object.entries(org.assignments).every(([id, department]) =>
    /^[1-9]\d*$/.test(id) && employeesById.has(Number(id)) && ids.has(department))) return false;
  const assignedManagers = Object.values(org.managerIds).filter(positive);
  const profiles = org.managerProfiles ?? {};
  return object(profiles) && new Set(assignedManagers).size === assignedManagers.length &&
    Object.keys(profiles).length === assignedManagers.length &&
    Object.entries(profiles).every(([id, profile]) =>
      /^[1-9]\d*$/.test(id) && assignedManagers.includes(Number(id)) &&
      managerProfileValid(profile, state)) &&
    DEPARTMENTS.every(department => org.managerIds[department.id] === null ||
      org.assignments[org.managerIds[department.id]] === department.id);
}
function migrateOrganizationState(state) {
  if (!object(state)) return state;
  if (state.organization === undefined) state.organization = initialOrganization(state);
  const org = state.organization;
  if (!object(org) || org.version !== 1 || !object(org.assignments) || !object(org.managerIds)) return state;
  if (org.managerProfiles === undefined) org.managerProfiles = {};
  const employees = state.staff?.employees || [];
  const available = new Set(employees.map(employee => String(employee.id)));
  for (const key of Object.keys(org.assignments)) if (!available.has(key)) delete org.assignments[key];
  for (const employee of employees)
    if (!Object.hasOwn(org.assignments, employee.id)) org.assignments[employee.id] = departmentForRole(employee.role);
  for (const department of DEPARTMENTS) {
    const managerId = org.managerIds[department.id];
    if (managerId && (org.assignments[managerId] !== department.id || !available.has(String(managerId))))
      org.managerIds[department.id] = null;
  }
  if (object(org.managerProfiles)) {
    const currentManagers = new Set(Object.values(org.managerIds).filter(positive).map(String));
    for (const id of Object.keys(org.managerProfiles))
      if (!currentManagers.has(id)) delete org.managerProfiles[id];
  }
  return state;
}
function managerHeadFor(state, departmentId) {
  const id = state?.organization?.managerIds?.[departmentId];
  const employee = (state?.staff?.employees || []).find(item => item.id === id);
  const profile = state?.organization?.managerProfiles?.[id];
  return employee && profile ? { employee, profile, departmentId } : null;
}
function managerWeeklyAllowance(state, employee) {
  if (!employee) return 0;
  const head = DEPARTMENTS.some(dept => state?.organization?.managerIds?.[dept.id] === employee.id);
  const p = state?.organization?.managerProfiles?.[employee.id];
  return head && p ? 200 + p.leadership * 65 + p.management * 65 + p.expertise * 50 : 0;
}
function managerCapacityFraction(state, employee) {
  return managerWeeklyAllowance(state, employee) ? .78 : 1;
}
function departmentRoster(state) {
  const org = state?.organization;
  const entries = state?.staff?.employees || [];
  return DEPARTMENTS.map(department => ({
    ...department,
    managerId: org?.managerIds?.[department.id] || null,
    managerProfile: org?.managerProfiles?.[org?.managerIds?.[department.id]] || null,
    employees: entries.filter(employee =>
      (org?.assignments?.[employee.id] || departmentForRole(employee.role)) === department.id)
  }));
}

export { DEPARTMENTS, departmentForRole, initialOrganization, validOrganizationState,
  migrateOrganizationState, departmentRoster, managerHeadFor,
  managerWeeklyAllowance, managerCapacityFraction };
