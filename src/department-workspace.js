import { uiIcon } from './ui-icons.js';
// Department workspace navigation wraps existing tool screens in contextual subtabs.
// Staffing departments remain a separate six-department simulation model.
import { runtime } from './state.js';
import { esc } from './utils.js';
import { departmentSubtabs, HR_TABS, SOCIAL_TABS } from './navigation.js';
import { releasedRosterIndex } from './released-roster.js';
import { releasedCollection } from './released-roster-ui.js';
import { releasedBanners } from './released-banners.js';
import { departmentDashboard } from './department-dashboard.js';
import { trainingScreen, researchScreen } from './training-ui.js';
import { financeScreen, FINANCE_TABS } from './finance-ui.js';
import { marketScreen, MARKET_TABS } from './market-ui.js';
import { watchPlanningNeeded } from './watch-model.js';
import { socialScreen, socialGameSwitch } from './social-ui.js';

const LABELS={
  development:'R&D Lab',qa:'Quality Assurance',operations:'Live Operations',
  marketing:'Marketing & Community',hr:'Human Resources',finance:'Finance',
  'market-research':'Market Research','social-community':'Social & Community'
};
const sectionIcons={
  'released-roster':'people', 'released-banners':'banners',
  metrics:'catalog', research:'research', recruitment:'hire', staff:'people', facilities:'building',
  teams:'departments', wellbeing:'heart', leave:'planner', managers:'office', policies:'qa', cases:'inbox',
  overview:'brief', resources:'catalog', live:'chart', analytics:'bars', ledger:'budget', annual:'planner',
  ranking:'trophy', games:'chart', releases:'update', banners:'banners', trends:'chart',
  media:'news', watch:'play', reviews:'chat', critics:'star'
};
const sectionName=(id,key) => key==='metrics' ? 'Overview' :
  id==='development' ? {research:'Research','released-roster':'Released roster','released-banners':'Released banners'}[key] :
  id==='hr' ? HR_TABS.find(([tab])=>tab===key)?.[1] :
  id==='finance' ? (key==='overview' ? 'Finance Reports' : FINANCE_TABS.find(([tab])=>tab===key)?.[1]) :
  id==='market-research' ? MARKET_TABS.find(([tab])=>tab===key)?.[1] :
  id==='social-community' ? SOCIAL_TABS.find(([tab])=>tab===key)?.[1] : key;
function departmentWorkspace(state=runtime.S) {
  const id=state?.ui?.departmentId || 'development';
  const tabs=departmentSubtabs(state,id);
  if (!tabs) return '<section class="c empty-state">Unknown department.</section>';
  const key=tabs.includes(state?.ui?.departmentTab)?state.ui.departmentTab:tabs[0];
  const panel=key==='metrics' ? departmentDashboard(state,true) :
    id==='development' && key==='research' ? researchScreen(true) :
    key==='released-roster' ? releasedCollection(state,releasedRosterIndex(state),{ standalone:true }) :
    key==='released-banners' ? releasedBanners(state) :
    id==='hr' ? trainingScreen(true) :
    id==='finance' ? financeScreen(true) :
    id==='market-research' ? marketScreen(true) :
    id==='social-community' ? socialScreen(true) :
    '<section class="c empty-state">Department section unavailable.</section>';
  return '<header class="workspace-header department-workspace-header"><div>' +
    '<h2>' + esc(LABELS[id]||id) + '</h2>' +
    '</div>' + (id==='social-community' ? socialGameSwitch(state) : '') +
    (!state.g && state.studio ? '<button type="button" class="bt on" onclick="setup()">Create a game</button>' : '') +
    '</header>' +
    (tabs.length>1 ? '<nav class="subnav department-workspace-subnav" aria-label="' +
      esc(LABELS[id])+' sections">' +
      tabs.map(tab=>'<button type="button" class="bt subnav-button' +
        (tab===key?' on':'') + '"' +
        (id==='social-community'?' id="social-tab-'+tab+'"':'') + (tab===key?' aria-current="page"':'') +
        ' onclick="selectDepartmentTab(\'' + tab + '\')">' +
        esc(sectionName(id,tab)) + uiIcon(sectionIcons[tab]) +
        (tab==='watch' && state.releasePlans?.some(plan=>watchPlanningNeeded(state,plan)) ?
          '<span class="pending-design-mark" aria-label="Livestream planning required">!</span>' : '') + '</button>').join('')+'</nav>' : '') +
    '<div class="department-workspace-content" data-department-workspace="' +
      esc(id) + '" data-department-subtab="' + esc(key) + '">' + panel + '</div>';
}
export { departmentWorkspace, LABELS };

// Reuse the visible tabs and their availability rules. Search never stores
// a query in the save or opens an unavailable section for another title.
export function departmentMatches(state,query) {
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rows=[];
  for(const [id,department] of Object.entries(LABELS)) {
    const alias={hr:'hr',qa:'qa',development:'r&d development',operations:'live ops'}[id] || '';
    const match=label=>words.every(word=>label.toLowerCase().includes(word));
    if(match(department+' '+alias)) {
      rows.push({id,department});
      continue;
    }
    for(const tab of departmentSubtabs(state,id)) {
      const label=sectionName(id,tab);
      const extra=tab==='recruitment'?'hiring hire':tab==='ledger'?'ledger expenses':tab==='media'?'social posts':'';
      if(match(department+' '+label+' '+alias+' '+extra))
        rows.push({id,department,tab,label});
    }
  }
  return rows;
}

export function filterDepartments(input) {
  const menu=input.closest('.department-nav-list');
  const results=menu.querySelector('.department-results');
  const searching=Boolean(input.value.trim());
  for(const button of menu.querySelectorAll('.department-nav-group')) button.hidden=searching;
  results.hidden=!searching;
  results.innerHTML=searching ? departmentMatches(runtime.S,input.value).map(({id,tab,label,department})=>
    '<button type="button" class="rnd-nav-item" onclick="selectDepartment(\''+id+'\''+
    (tab?',\''+tab+'\'':'')+')"><span>'+esc(label || department)+'</span>'+
    (tab?'<small class="mu">'+esc(department)+'</small>':'')+'</button>').join('') ||
    '<p class="mu" role="status">No matching tools</p>' : '';
  menu.scrollTop=0;
}
