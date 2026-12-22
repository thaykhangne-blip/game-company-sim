import { uiIcon } from './ui-icons.js';
// Department workspace navigation wraps existing tool screens in contextual subtabs.
// Staffing departments remain a separate six-department simulation model.
import { runtime } from './state.js';
import { esc } from './utils.js';
import { departmentSubtabs, HR_TABS, SOCIAL_TABS } from './navigation.js';
import { departmentDashboard } from './department-dashboard.js';
import { trainingScreen, researchScreen } from './training-ui.js';
import { financeScreen, FINANCE_TABS } from './finance-ui.js';
import { marketScreen, MARKET_TABS } from './market-ui.js';
import { socialScreen, socialGameSwitch } from './social-ui.js';

const LABELS={
  development:'R&D Lab',qa:'Quality Assurance',operations:'Live Operations',
  marketing:'Marketing & Community',hr:'Human Resources',finance:'Finance',
  'market-research':'Market Research','social-community':'Social & Community'
};
const sectionIcons={
  metrics:'catalog', research:'research', recruitment:'hire', staff:'people', facilities:'building',
  teams:'departments', wellbeing:'heart', leave:'planner', managers:'office', policies:'qa', cases:'inbox',
  overview:'brief', resources:'catalog', live:'chart', analytics:'bars', ledger:'budget', annual:'planner',
  ranking:'trophy', games:'chart', releases:'update', banners:'banners', trends:'chart',
  media:'news', watch:'play', reviews:'chat', critics:'star'
};
const sectionName=(id,key) => key==='metrics' ? 'Overview' :
  id==='development' ? 'Research' :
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
    id==='hr' ? trainingScreen(true) :
    id==='finance' ? financeScreen(true) :
    id==='market-research' ? marketScreen(true) :
    id==='social-community' ? socialScreen(true) :
    '<section class="c empty-state">Department section unavailable.</section>';
  return '<header class="workspace-header department-workspace-header"><div>' +
    '<span class="mu">DEPARTMENTS</span><h2>' + esc(LABELS[id]||id) + '</h2>' +
    '</div>' + (id==='social-community' ? socialGameSwitch(state) : '') + '</header>' +
    (tabs.length>1 ? '<nav class="subnav department-workspace-subnav" aria-label="' +
      esc(LABELS[id])+' sections">' +
      tabs.map(tab=>'<button type="button" class="bt subnav-button' +
        (tab===key?' on':'') + '"' + (tab===key?' aria-current="page"':'') +
        ' onclick="selectDepartmentTab(\'' + tab + '\')">' +
        esc(sectionName(id,tab)) + uiIcon(sectionIcons[tab]) + '</button>').join('')+'</nav>' : '') +
    '<div class="department-workspace-content" data-department-workspace="' +
      esc(id) + '" data-department-subtab="' + esc(key) + '">' + panel + '</div>';
}
export { departmentWorkspace, LABELS };
