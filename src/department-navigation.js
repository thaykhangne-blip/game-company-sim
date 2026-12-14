// A department-first menu over existing canonical game screens.
// Stable routing aliases keep old saves, attention links and UI actions valid.
const DEPARTMENT_MENUS = [
  { id: 'development', label: 'Game Development & R&D Lab', icon: '🧪', items: [
    ['Launch-a-Game', "selectTab('dev')", 'dev'],
    ['Gameplay & Story', "selectDevelopmentTab('gameplay')", 'dev:gameplay'],
    ['Update Production', "selectLiveTab('features')", 'live:features'],
    ['Roster', "selectDevelopmentTab('roster')", 'roster'],
    ['Improvements', "selectLiveTab('improvements')", 'live:improvements'],
    ['Cosmetics', "selectLiveTab('cosmetics')", 'live:cosmetics'],
    ['End-game', "selectLiveTab('endgame')", 'live:endgame'],
    ['Bug Fixing', "selectLiveTab('bugfix')", 'live:bugfix'],
    ['🔬 Research', "selectTab('research')", 'research']
  ] },
  { id: 'qa', label: 'Quality Assurance', icon: '🧪', items: [
    ['Launch QA & Polish', "selectDevelopmentTab('qa')", 'dev:qa'],
    ['Release QA', "selectLiveTab('releases')", 'live:releases']
  ] },
  { id: 'operations', label: 'Live Operations', icon: '📡', items: [
    ['Operations Overview', "selectTab('live')", 'live:overview'],
    ['Release Planner', "selectLiveTab('releases')", 'live:releases'],
    ['Banners & Reruns', "selectDevelopmentTab('banners')", 'banners'],
    ['Events', "selectDevelopmentTab('events')", 'events'],
    ['Promotions', "selectLiveTab('promotions')", 'live:promotions']
  ] },
  { id: 'marketing', label: 'Marketing & Community', icon: '📣', items: [
    ['Marketing', "selectTab('marketing')", 'marketing'],
    ['Social · Timeline', "selectSocialTab('media')", 'social:media'],
    ['Social · Watch', "selectSocialTab('watch')", 'social:watch'],
    ['App Store Reviews', "selectSocialTab('reviews')", 'social:reviews'],
    ['Metacritic', "selectSocialTab('critics')", 'social:critics']
  ] },
  { id: 'hr', label: 'Human Resources', icon: '👥', items: [
    ['HR Overview', "selectTab('training')", 'training:recruitment'],
    ['Recruitment', "selectTrainingTab('recruitment')", 'training:recruitment'],
    ['Staff & Training', "selectTrainingTab('staff')", 'training:staff'],
    ['Facilities', "selectTrainingTab('facilities')", 'training:facilities'],
    ['Employee Wellbeing', "selectTrainingTab('wellbeing')", 'training:wellbeing'],
    ['Leave Planner', "selectTrainingTab('leave')", 'training:leave'],
    ['HR Cases', "selectTrainingTab('cases')", 'training:cases'],
    ['Career Development', "selectTrainingTab('career')", 'training:career'],
    ['Policies & Benefits', "selectTrainingTab('policies')", 'training:policies']
  ] },
  { id: 'finance', label: 'Finance', icon: '💵', items: [
    ['Finance Overview', "selectTab('finance')", 'finance:overview'],
    ['Live Report', "selectFinanceTab('live')", 'finance:live'],
    ['Analytics', "selectFinanceTab('analytics')", 'finance:analytics'],
    ['Ledger', "selectFinanceTab('ledger')", 'finance:ledger'],
    ['Annual', "selectFinanceTab('annual')", 'finance:annual']
  ] }
];
function currentDestination(state) {
  const ui = state.ui || {};
  return state.ph === 3 && ui.tab === 'dev' && ui.devTab === 'overview' ? 'dev:overview' :
    ui.tab === 'dev' ? 'dev:' + (ui.devTab || 'overview') :
    ui.tab === 'live' ? 'live:' + (ui.liveTab || 'overview') :
    ui.tab === 'social' ? 'social:' + (ui.socialTab || 'media') :
    ui.tab === 'training' ? 'training:' + (ui.trainingTab || 'recruitment') :
    ui.tab === 'finance' ? 'finance:' + (ui.financeTab || 'overview') :
    ui.tab;
}
function activeEntry(entry, destination) {
  if (entry === destination || entry === destination.split(':')[0]) return true;
  if (entry === 'marketing' && (destination === 'live:marketing' || destination === 'dev:marketing')) return true;
  if (entry === 'roster' && (destination === 'dev:roster' || destination === 'live:roster')) return true;
  if (entry === 'events' && (destination === 'dev:events' || destination === 'live:events')) return true;
  if (entry === 'banners' && (destination === 'dev:banners' || destination === 'live:banners')) return true;
  return entry === 'dev' && destination === 'dev:overview';
}
function escapeAttribute(value) { return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'); }
function departmentNavigationBar(state, { devAlert = false, liveAlert = false,
  watchAttention = false, ceoAlert = false, devTitle = '', liveTitle = '' } = {}) {
  const destination = currentDestination(state);
  const ceo = state.ui?.tab === 'ceo';
  const groups = DEPARTMENT_MENUS.map(group => {
    const isActive = group.items.some(item => activeEntry(item[2], destination));
    const attention = group.id === 'development' ? devAlert :
      group.id === 'qa' ? devAlert && state.ph !== 3 :
      group.id === 'operations' ? liveAlert :
      group.id === 'marketing' ? watchAttention :
      group.id === 'hr' ? state.employeeWellbeing?.cases?.some(item => item.status === 'open') : false;
    const items = group.items.map(([label, action, id]) =>
      '<button type="button" class="rnd-nav-item' + (activeEntry(id, destination) ? ' is-active' : '') +
      '" onclick="' + action + '"' +
      (activeEntry(id, destination) ? ' aria-current="page"' : '') +
      (id === 'dev' && devTitle ? ' title="Launch-a-Game: ' + escapeAttribute(devTitle) + '"' : '') +
      '>' + label + '</button>').join('');
    return '<details class="department-nav-group" name="department-workspace">' +
      '<summary class="department-nav-heading' + (isActive ? ' is-active' : '') + '"' +
      (group.id === 'operations' && liveTitle ? ' title="Live Operations: ' + escapeAttribute(liveTitle) + '"' : '') +
      '>' +
      '<span>' + group.icon + ' ' + group.label + '</span>' +
      (attention ? '<span class="pending-design-mark" aria-label="Action required">!</span>' : '') +
      '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
      '<div class="department-nav-items">' + items + '</div></details>';
  }).join('');
  return '<button type="button" class="bt' + (ceo ? ' on' : '') +
    '" onclick="selectTab(\'ceo\')"' + (ceo ? ' aria-current="page"' : '') + '>🏢 CEO Office' +
    (ceoAlert ? '<span class="pending-design-mark" aria-label="Executive approval required">!</span>' : '') + '</button>' +
    '<details class="rnd-nav-dropdown department-nav-dropdown" data-department-nav>' +
    '<summary class="bt rnd-nav-toggle' + (!ceo && state.ui?.tab !== 'settings' ? ' on' : '') +
    '" aria-label="Departments, expand workspaces">🏢 Departments' +
    (devAlert || liveAlert || watchAttention ?
      '<span class="pending-design-mark" aria-label="Action required">!</span>' : '') +
    '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
    '<div class="rnd-nav-list department-nav-list" role="group" aria-label="Department workspaces">' +
    groups + '</div></details>' +
    '<button type="button" class="bt' + (state.ui?.tab === 'settings' ? ' on' : '') +
    '" onclick="selectTab(\'settings\')"' +
    (state.ui?.tab === 'settings' ? ' aria-current="page"' : '') + '>⚙ Settings</button>';
}
export { DEPARTMENT_MENUS, currentDestination, departmentNavigationBar };
