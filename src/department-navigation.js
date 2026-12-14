// Company navigation: CEO decisions, one active production project, and six
// read-only departmental metrics views. Legacy workflow links keep their
// existing handlers; they open the project or a contextual company tool.
const DEPARTMENT_MENUS = [
  { id: 'development', label: 'Game Development & R&D Lab', icon: '🛠️', items: [
    ['View metrics', "selectDepartment('development')", 'department:development']
  ] },
  { id: 'qa', label: 'Quality Assurance', icon: '🧪', items: [
    ['View metrics', "selectDepartment('qa')", 'department:qa']
  ] },
  { id: 'operations', label: 'Live Operations', icon: '📡', items: [
    ['View metrics', "selectDepartment('operations')", 'department:operations']
  ] },
  { id: 'marketing', label: 'Marketing & Community', icon: '📣', items: [
    ['View metrics', "selectDepartment('marketing')", 'department:marketing']
  ] },
  { id: 'hr', label: 'Human Resources', icon: '👥', items: [
    ['View metrics', "selectDepartment('hr')", 'department:hr']
  ] },
  { id: 'finance', label: 'Finance', icon: '💵', items: [
    ['View metrics', "selectDepartment('finance')", 'department:finance']
  ] }
];
const TOOL_LABELS = Object.freeze({
  research: 'R&D Research', finance: 'Finance Reports',
  market: 'Market Intelligence', social: 'Social & Community',
  training: 'HR Operations', dev: 'Launch Archive'
});
const activePlan = plan => ['draft', 'qa', 'ready'].includes(plan?.status);
const escapeAttribute = value => String(value).replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function currentDestination(state) {
  const ui = state.ui || {};
  if (ui.tab === 'department') return 'department:' + (ui.departmentId || 'development');
  return state.ph === 3 && ui.tab === 'dev' && ui.devTab === 'overview' ? 'dev:overview' :
    ui.tab === 'dev' ? 'dev:' + (ui.devTab || 'overview') :
    ui.tab === 'live' ? 'live:' + (ui.liveTab || 'overview') :
    ui.tab === 'social' ? 'social:' + (ui.socialTab || 'media') :
    ui.tab === 'training' ? 'training:' + (ui.trainingTab || 'recruitment') :
    ui.tab === 'finance' ? 'finance:' + (ui.financeTab || 'overview') :
    ui.tab;
}
function activeEntry(entry, destination) {
  return entry === destination;
}
function projectTab(state, { devAlert = false, liveAlert = false, ceoAlert = false } = {}) {
  const ui = state.ui || {};
  const active = (state.releasePlans || []).find(activePlan);
  const beforeLaunch = state.ph !== 3;
  const tab = beforeLaunch ? 'dev' : 'live';
  // The tab appears for every new launch project, and for an active live
  // update. Keep a contextual Live Operations tab while viewing past work.
  if (!beforeLaunch && !active && ui.tab !== 'live') return '';
  const label = beforeLaunch ? '🎮 Launch-a-Game' :
    active ? '📦 ' + active.name : '📁 Live Operations';
  const selected = ui.tab === tab;
  const hasAlert = beforeLaunch ? devAlert : liveAlert || ceoAlert;
  const route = beforeLaunch ? "selectTab('dev')" : "selectTab('live')";
  const tooltip = beforeLaunch ? 'Original game project' :
    active ? 'Active update: ' + active.name : 'Live release history';
  return '<button type="button" class="bt project-workspace-tab' +
    (selected ? ' on' : '') + '" data-project-tab="' +
    (beforeLaunch ? 'launch' : active ? 'update' : 'history') + '"' +
    (active ? ' data-project-plan-id="' + active.id + '"' : '') +
    ' title="' + escapeAttribute(tooltip) + '" onclick="' + route + '"' +
    (selected ? ' aria-current="page"' : '') + '><span class="project-workspace-label">' +
    escapeAttribute(label) + '</span>' + (hasAlert ?
      '<span class="pending-design-mark" aria-label="Project action required">!</span>' : '') +
    '</button>';
}
function departmentNavigationBar(state, { devAlert = false, liveAlert = false,
  watchAttention = false, ceoAlert = false } = {}) {
  const destination = currentDestination(state);
  const ceo = state.ui?.tab === 'ceo';
  const selected = state.ui?.tab;
  const groups = DEPARTMENT_MENUS.map(group => {
    const isActive = group.items.some(item => activeEntry(item[2], destination));
    const items = group.items.map(([label, action, id]) =>
      '<button type="button" class="rnd-nav-item' + (activeEntry(id, destination) ? ' is-active' : '') +
      '" onclick="' + action + '"' +
      (activeEntry(id, destination) ? ' aria-current="page"' : '') +
      '>' + label + '</button>').join('');
    return '<details class="department-nav-group" name="department-workspace">' +
      '<summary class="department-nav-heading' + (isActive ? ' is-active' : '') +
      '"><span>' + group.icon + ' ' + group.label + '</span>' +
      '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
      '<div class="department-nav-items">' + items + '</div></details>';
  }).join('');
  const tool = TOOL_LABELS[selected] && !(selected === 'dev' && state.ph !== 3) ?
    '<button type="button" class="bt company-tool-tab on" onclick="selectTab(\'' +
    selected + '\')" aria-current="page">' +
    escapeAttribute(TOOL_LABELS[selected]) +
    (watchAttention && selected === 'social' ?
      '<span class="pending-design-mark" aria-label="Social action required">!</span>' : '') +
    '</button>' : '';
  return '<button type="button" class="bt' + (ceo ? ' on' : '') +
    '" onclick="selectTab(\'ceo\')"' + (ceo ? ' aria-current="page"' : '') + '>🏢 CEO Office</button>' +
    projectTab(state, { devAlert, liveAlert, ceoAlert }) +
    '<details class="rnd-nav-dropdown department-nav-dropdown" data-department-nav>' +
    '<summary class="bt rnd-nav-toggle' + (selected === 'department' ? ' on' : '') +
    '" aria-label="Departments, view performance metrics">🏢 Departments' +
    '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
    '<div class="rnd-nav-list department-nav-list" role="group" aria-label="Department metrics">' +
    groups + '</div></details>' +
    tool +
    '<button type="button" class="bt' + (selected === 'settings' ? ' on' : '') +
    '" onclick="selectTab(\'settings\')"' +
    (selected === 'settings' ? ' aria-current="page"' : '') + '>⚙ Settings</button>';
}
export { DEPARTMENT_MENUS, currentDestination, departmentNavigationBar, projectTab };
