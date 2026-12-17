import { uiIcon } from './ui-icons.js';
// Company navigation: CEO Office, active production project and department tools.
import { previewReleaseVersion } from './release-planning.js';
import { currentGameVersion } from './releases.js';
// The eight workspace destinations include six staffed simulation departments.
const DEPARTMENT_MENUS = [
  { id: 'development', label: 'R&D Lab', icon: '🛠️', items: [
    ['Open R&D Lab', "selectDepartment('development')", 'department:development']
  ] },
  { id: 'qa', label: 'Quality Assurance', icon: '🧪', items: [
    ['Open QA', "selectDepartment('qa')", 'department:qa']
  ] },
  { id: 'operations', label: 'Live Operations', icon: '📡', items: [
    ['Open Live Operations', "selectDepartment('operations')", 'department:operations']
  ] },
  { id: 'marketing', label: 'Marketing & Community', icon: '📣', items: [
    ['Open Marketing', "selectDepartment('marketing')", 'department:marketing']
  ] },
  { id: 'hr', label: 'Human Resources', icon: '👥', items: [
    ['Open HR', "selectDepartment('hr')", 'department:hr']
  ] },
  { id: 'finance', label: 'Finance', icon: '💵', items: [
    ['Open Finance', "selectDepartment('finance')", 'department:finance']
  ] },
  { id: 'market-research', label: 'Market Research', icon: '📊', items: [
    ['Open Market Research', "selectDepartment('market-research')", 'department:market-research']
  ] },
  { id: 'social-community', label: 'Social & Community', icon: '📱', items: [
    ['Open Community', "selectDepartment('social-community')", 'department:social-community']
  ] }
];
const TOOL_LABELS = Object.freeze({dev:'Launch Archive'});
const activePlan = plan => ['draft', 'qa', 'ready'].includes(plan?.status);
const escapeAttribute = value => String(value).replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function currentDestination(state) {
  const ui = state.ui || {};
  if (ui.tab === 'department') return 'department:' +
    (ui.departmentId || 'development') + (ui.departmentTab &&
      ui.departmentTab!=='metrics' ? ':'+ui.departmentTab : '');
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
function projectTab(state, { devAlert = false, liveAlert = false, ceoAlert = false,
  devTitle = '', liveTitle = '' } = {}) {
  const ui = state.ui || {};
  const active = (state.releasePlans || []).find(activePlan);
  const beforeLaunch = state.ph !== 3;
  const tab = beforeLaunch ? 'dev' : 'live';
  // The tab appears for every new launch project, and for an active live
  // update. Keep a contextual Live Operations tab while viewing past work.
  if (!beforeLaunch && !active && ui.tab !== 'live') return '';
  const version = active ? previewReleaseVersion(state,active.contentKeys || [],
    active.updateKind,active.versionBump) : currentGameVersion(state);
  const label = beforeLaunch ? 'Launch-a-Game' : 'Update ' + version;
  const selected = ui.tab === tab;
  const hasAlert = beforeLaunch ? devAlert : liveAlert || ceoAlert;
  const route = beforeLaunch ? "selectTab('dev')" : "selectTab('live')";
  const tooltip = beforeLaunch ? 'Launch-a-Game: ' + (devTitle || 'Original game project') :
    'Update ' + version + (active ? ': ' + active.name : ' · Release history') +
    (liveTitle ? ' · ' + liveTitle : '');
  return '<button type="button" class="bt project-workspace-tab' +
    (selected ? ' on' : '') + '" data-project-tab="' +
    (beforeLaunch ? 'launch' : active ? 'update' : 'history') + '"' +
    (active ? ' data-project-plan-id="' + active.id + '"' : '') +
    ' title="' + escapeAttribute(tooltip) + '" onclick="' + route + '"' +
    (selected ? ' aria-current="page"' : '') + '>' + uiIcon(beforeLaunch ? 'launch' : 'update') + '<span class="project-workspace-label">' +
    escapeAttribute(label) + '</span>' + (hasAlert ?
      '<span class="pending-design-mark" aria-label="Project action required">!</span>' : '') +
    '</button>';
}
function departmentNavigationBar(state, { devAlert = false, liveAlert = false,
  watchAttention = false, ceoAlert = false, devTitle = '', liveTitle = '' } = {}) {
  const destination = currentDestination(state);
  const ceo = state.ui?.tab === 'ceo';
  const selected = state.ui?.tab;
  const groups = DEPARTMENT_MENUS.map(group => {
    const [, action, id] = group.items[0];
    const isActive = destination===id || destination.startsWith(id+':');
    const virtual=['market-research','social-community'].includes(group.id);
    return '<button type="button" class="rnd-nav-item department-nav-group ' +
      (virtual ? 'department-tool-link' : 'department-metrics-link') +
      (isActive ? ' is-active' : '') + '" onclick="' + action + '"' +
      (isActive ? ' aria-current="page"' : '') +
      '><span>' + group.icon + ' ' + escapeAttribute(group.label) + '</span>' +
      '<small class="mu">' + (virtual ? 'Views' : group.id==='hr' || group.id==='finance' ||
        group.id==='development' ? 'Overview & tools' : 'Overview') + '</small>' +
      (group.id==='social-community' && watchAttention ?
        '<span class="pending-design-mark" aria-label="Social action required">!</span>' : '') +
      '</button>';
  }).join('');
  const tool = TOOL_LABELS[selected] && !(selected === 'dev' && state.ph !== 3) ?
    '<button type="button" class="bt company-tool-tab on" onclick="selectTab(\'' +
    selected + '\')" aria-current="page">' +
    escapeAttribute(TOOL_LABELS[selected]) +
    (watchAttention && selected === 'social' ?
      '<span class="pending-design-mark" aria-label="Social action required">!</span>' : '') +
    '</button>' : '';
  return '<button type="button" class="bt' + (ceo ? ' on' : '') +
    '" onclick="selectTab(\'ceo\')"' + (ceo ? ' aria-current="page"' : '') + '>' + uiIcon('office') + 'CEO Office</button>' +
    projectTab(state, { devAlert, liveAlert, ceoAlert, devTitle, liveTitle }) +
    '<details class="rnd-nav-dropdown department-nav-dropdown" data-department-nav>' +
    '<summary class="bt rnd-nav-toggle' + (selected === 'department' ? ' on' : '') +
    '" aria-label="Departments and tools">' + uiIcon('departments') + 'Departments' +
    '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
    '<div class="rnd-nav-list department-nav-list" role="group" aria-label="Department workspaces">' +
    groups + '</div></details>' +
    tool +
    '<button type="button" class="bt' + (selected === 'settings' ? ' on' : '') +
    '" onclick="selectTab(\'settings\')"' +
    (selected === 'settings' ? ' aria-current="page"' : '') + '>' + uiIcon('settings') + 'Settings</button>';
}
export { DEPARTMENT_MENUS, currentDestination, departmentNavigationBar, projectTab };
