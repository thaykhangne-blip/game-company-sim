import { PHASES } from './config.js';
import { esc, n, $f } from './utils.js';
import { otherTitle } from './portfolio-state.js';
import { canExpand } from './game-portfolio.js';
import { pendingDecision } from './pending-decision.js';
import { uiIcon } from './ui-icons.js';
// Company navigation: CEO Office, active production project and department tools.
import { pendingReleasePlan, previewReleaseVersion } from './release-planning.js';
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
  const active = pendingReleasePlan(state);
  const launch = state.ph !== 3;
  const tab = launch ? 'dev' : 'live';
  const selected = state.ui?.tab === tab;
  if (!launch && !active && !selected) return '';
  const id = state.gameId || 1;
  const version = active ? previewReleaseVersion(state,active.contentKeys || [],
    active.updateKind,active.versionBump) : currentGameVersion(state);
  const suggested = 'Update ' + version;
  const name = launch ? 'Launch-a-Game' : active?.name || (active ? suggested : 'Release history');
  const game = !launch || state.gameId ? state.g?.n : '';
  const label = (game ? game+' - ' : '') + name;
  const tooltip = launch ? label + (devTitle ? ': '+devTitle : ' (workspace)') :
    label + (name!==suggested ? ' · '+suggested : '') +
    ' (workspace)' + (liveTitle ? ' · '+liveTitle : '');
  const alert = launch ? devAlert : liveAlert || ceoAlert;
  const route = state.gameId ? 'openGameWorkspace('+id+','+(active?.id || 0)+')' : "selectTab('"+tab+"')";
  return '<button type="button" class="bt project-workspace-tab' +
    (selected ? ' on' : '') + '" data-project-tab="' +
    (launch ? 'launch' : active ? 'update' : 'history') + '" data-game-id="'+id+'"' +
    (active ? ' data-project-plan-id="' + active.id + '"' : '') +
    ' title="' + esc(tooltip) + '" onclick="' + route + '"' +
    (selected ? ' aria-current="page"' : '') + '>' + uiIcon(launch ? 'launch' : 'update') +
    '<span class="project-workspace-label">'+(game ? '<span class="project-game">'+esc(game)+
    '</span><span class="project-divider"> - </span>' : '')+
    '<span class="project-name">'+esc(name)+'</span></span>' + (alert ?
      '<span class="pending-design-mark" aria-label="Project action required">!</span>' : '') +
    '</button>';
}

function officeMenu(state, games, selected) {
  // The first launch and guided account keep their single, direct Office link.
  if (!state.otherGame && !canExpand(state))
    return '<button type="button" class="bt' + (selected ? ' on' : '') +
      '" onclick="selectTab(\'ceo\')"' + (selected ? ' aria-current="page"' : '') + '>' +
      uiIcon('office') + 'CEO Office</button>';
  const rows = games.map(game=>{
    const current = game===state;
    const id = game.gameId || 1;
    const decision = pendingDecision(game);
    const phase = game.ph===3 ? 'Live · v'+currentGameVersion(game) : PHASES[game.ph];
    return '<button type="button" class="rnd-nav-item office-game'+(current?' is-active':'')+
      '" onclick="openGameOffice('+id+')" data-office-game="'+id+'"'+
      (current?' aria-current="true"':'')+'><span class="office-logo" aria-hidden="true">'+
      esc(game.g.logo || '🎮')+'</span><span class="office-game-copy"><strong>'+esc(game.g.n)+
      '</strong><small>'+esc(phase)+' · '+(game.staff?.employees?.length || 0)+' staff</small>'+
      (game.ph===3 ? '<small data-office-sales="'+id+'">'+salesLabel(game)+'</small>' : '')+
      '</span>'+(decision && decision.kind!=='ceo-event' ? '<span class="pending-design-mark" aria-label="Action required" title="'+
      esc(current ? decision.message : 'Action required')+'">!</span>' : current ? '<span class="office-check" aria-hidden="true">✓</span>' : '')+
      '</button>';
  }).join('');
  return '<div class="office-switch"><button type="button" class="bt office-home'+(selected?' on':'')+
    '" onclick="selectTab(\'ceo\')"'+(selected?' aria-current="page"':'')+'>'+uiIcon('office')+'CEO Office</button>'+
    '<details class="rnd-nav-dropdown office-dropdown" data-ceo-nav>'+
    '<summary class="bt rnd-nav-toggle'+(selected?' on':'')+'" aria-label="CEO Office and games" title="Games">'+
    '<span class="office-mobile">'+uiIcon('office')+'CEO Office</span><span class="rnd-nav-chevron" aria-hidden="true"></span></summary>'+
    '<div class="rnd-nav-list office-game-list" role="group" aria-label="Games">'+rows+
    (canExpand(state) ? '<button type="button" class="rnd-nav-item office-create" onclick="setup(true)">+ Create new game</button>' : '')+
    '</div></details></div>';
}

const salesLabel = game => n(game.mau)+' players · '+$f(game.drev)+' today';
export function refreshOfficeSales(state) {
  const menu=document.querySelector('#nav [data-ceo-nav][open]');
  if (!menu) return;
  for (const game of [state,state.otherGame]) {
    if (game?.ph!==3) continue;
    const line=menu.querySelector('[data-office-sales="'+(game.gameId || 1)+'"]');
    if (line) line.textContent=salesLabel(game);
  }
}

function departmentNavigationBar(state, alerts = {}) {
  if (!state.g) {
    const tab = (key,icon,label,action) => {
      const active = state.ui.tab === key;
      return '<button type="button" class="bt' + (active?' on':'') + '" onclick="' + action +
        '"' + (active?' aria-current="page"':'') + '>' + uiIcon(icon) + label + '</button>';
    };
    return tab('ceo','office','CEO Office',"selectTab('ceo')") +
      tab('department','people','Human Resources',"selectDepartment('hr')") +
      tab('settings','settings','Settings',"selectTab('settings')");
  }
  const { watchAttention = false } = alerts;
  const games = state.otherGame ? [state,otherTitle(state)].sort((a,b)=>a.gameId-b.gameId) : [state];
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
  return officeMenu(state,games,ceo) +
    projectTab(state,alerts) +
    '<details class="rnd-nav-dropdown department-nav-dropdown" data-department-nav>' +
    '<summary class="bt rnd-nav-toggle' + (selected === 'department' ? ' on' : '') +
    '" aria-label="Departments and tools">' + uiIcon('departments') + 'Departments' +
    '<span class="rnd-nav-chevron" aria-hidden="true"></span></summary>' +
    '<div class="rnd-nav-list department-nav-list" role="group" aria-label="Department workspaces">' +
    '<input type="search" class="department-search" placeholder="Find a department or tool" '+
    'aria-label="Find a department or tool" autocomplete="off" maxlength="60" oninput="filterDepartments(this)">'+
    groups + '<div class="department-results" aria-live="polite" hidden></div></div></details>' +
    tool +
    '<button type="button" class="bt' + (selected === 'settings' ? ' on' : '') +
    '" onclick="selectTab(\'settings\')"' +
    (selected === 'settings' ? ' aria-current="page"' : '') + '>' + uiIcon('settings') + 'Settings</button>';
}
export { DEPARTMENT_MENUS, currentDestination, departmentNavigationBar, projectTab };
