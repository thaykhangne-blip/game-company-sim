// Department ownership is separate from professional roles and work allocation.
// v0.14 only organizes the existing staff; it does not change work capacity.
const DEPARTMENTS = Object.freeze([
  { id: 'development', name: 'Game Development & R&D', roles: ['des', 'art', 'eng', 'advisor'] },
  { id: 'qa', name: 'Quality Assurance', roles: ['tester'] },
  { id: 'operations', name: 'Live Operations', roles: ['ops'] },
  { id: 'marketing', name: 'Marketing & Community', roles: ['cm', 'marketing'] },
  { id: 'hr', name: 'Human Resources', roles: [] },
  { id: 'finance', name: 'Finance', roles: [] }
]);
const ids = new Set(DEPARTMENTS.map(department => department.id));
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;

function departmentForRole(role) {
  return DEPARTMENTS.find(department => department.roles.includes(role))?.id || 'development';
}
function initialOrganization(state) {
  const assignments = {};
  for (const employee of state?.staff?.employees || []) assignments[employee.id] = departmentForRole(employee.role);
  return { version: 1, assignments,
    managerIds: Object.fromEntries(DEPARTMENTS.map(department => [department.id, null])) };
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
  return new Set(assignedManagers).size === assignedManagers.length &&
    DEPARTMENTS.every(department => org.managerIds[department.id] === null ||
      org.assignments[org.managerIds[department.id]] === department.id);
}
function migrateOrganizationState(state) {
  if (!object(state)) return state;
  if (state.organization === undefined) state.organization = initialOrganization(state);
  const org = state.organization;
  if (!object(org) || org.version !== 1 || !object(org.assignments) || !object(org.managerIds)) return state;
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
  return state;
}
function departmentRoster(state) {
  const org = state?.organization;
  const entries = state?.staff?.employees || [];
  return DEPARTMENTS.map(department => ({
    ...department,
    managerId: org?.managerIds?.[department.id] || null,
    employees: entries.filter(employee =>
      (org?.assignments?.[employee.id] || departmentForRole(employee.role)) === department.id)
  }));
}

export { DEPARTMENTS, departmentForRole, initialOrganization, validOrganizationState,
  migrateOrganizationState, departmentRoster };
