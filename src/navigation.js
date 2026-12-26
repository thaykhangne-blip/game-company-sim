import { resetSchedulePage } from './schedule-calendar.js';
import { hasStudio } from './studio-identity.js';
import { LAUNCH_TABS, LIVE_TABS, isLaunchAspect, launchDestination } from './project-workspace-nav.js';
import { runtime } from './state.js';
import { pulseTopLoading } from './top-loading.js';
import { DEPARTMENTS } from './organization-model.js';
import { reconcileApprovedManagerScope } from './manager-release-commission.js';

const TOP_TABS = ['ceo', 'department', 'dev', 'live', 'research', 'finance', 'market', 'social', 'training', 'settings'];
const CEO_TABS = [['overview','Overview'],['performance','Live performance'],
  ['reviews','Post-release reviews'],['decisions','Decisions']];
const DEVELOPMENT_TABS = LAUNCH_TABS;
const SOCIAL_TABS = [['media', 'Timeline'], ['watch', 'Watch'], ['reviews', 'App Store'], ['critics', 'Metacritic']];
const TRAINING_TABS = [['recruitment', 'Recruitment'], ['staff', 'Staff & Careers'], ['facilities', 'Facilities']];
const HR_TABS = [...TRAINING_TABS, ['teams','Teams'], ['wellbeing','Wellbeing'], ['leave','Leave'],
  ['managers','Managers'], ['policies','Benefits'], ['cases','HR Cases']];
const LIVE_TAB_IDS = LIVE_TABS.map(([id]) => id);
const legacyLiveTab = tab => ({ projects: 'releases', history: 'releases', health: 'overview', qa: 'releases' })[tab] || tab;
const FINANCE_TAB_IDS = ['overview', 'resources', 'live', 'analytics', 'ledger', 'annual'];
const MARKET_TAB_IDS = ['ranking', 'games', 'releases', 'banners', 'trends'];
// Market Research and Social & Community are workspace destinations, not
// staffing departments; the six operational department IDs stay untouched.
const EXTRA_DEPARTMENT_VIEWS = ['market-research', 'social-community'];
const DEPARTMENT_WORKSPACES = [
  ...DEPARTMENTS.map(dept => dept.id), ...EXTRA_DEPARTMENT_VIEWS
];
const DEPARTMENT_SUBTABS = Object.freeze({
  development: ['metrics','research','released-roster','released-banners'],
  qa: ['metrics'], operations: ['metrics'], marketing: ['metrics'],
  hr: ['metrics',...HR_TABS.map(([id])=>id)],
  finance: ['metrics',...FINANCE_TAB_IDS],
  'market-research': MARKET_TAB_IDS,
  'social-community': SOCIAL_TABS.map(([id])=>id)
});
function departmentSubtabs(state,id){
  const tabs=DEPARTMENT_SUBTABS[id];
  if (id==='hr' && !state?.g && hasStudio(state)) return tabs.filter(tab=>tab!=='metrics');
  if (id==='finance' && !state?.otherGame) return tabs.filter(tab=>tab!=='resources');
  return id==='development' && state?.ph!==3 ? ['metrics'] : tabs;
}
// The same tool can be opened from a department menu, an old save or a
// shortcut. Keep the highlighted subtab and the embedded tool in sync.
function syncDepartment(ui) {
  const key = ui.departmentTab;
  if (key === 'metrics') return;
  const field = {hr:'trainingTab', finance:'financeTab',
    'market-research':'marketTab', 'social-community':'socialTab'}[ui.departmentId];
  if (field) ui[field] = key;
}

function rememberDepartment(ui) {
  if (!DEPARTMENT_WORKSPACES.includes(ui.departmentId) ||
      !DEPARTMENT_SUBTABS[ui.departmentId].includes(ui.departmentTab)) return;
  if (!ui.departmentTabs || typeof ui.departmentTabs !== 'object' || Array.isArray(ui.departmentTabs))
    ui.departmentTabs = {};
  ui.departmentTabs[ui.departmentId] = ui.departmentTab;
}
const observedNavigation = new WeakMap();
// Per-title, in-memory only. Imported saves can already be on Settings.
const beforeSettings = new WeakMap();
export function tabBeforeSettings(state) {
  return beforeSettings.get(state.ui) || (hasStudio(state)?'ceo':'dev');
}
let renderNavigation = () => {};

// Only the current, unfinished stage can require design approval. Future
// stages are queued, not pending; completed stages are permanently locked.
function pendingDesignTabs(state = runtime.S) {
  const counts = {};
  if (!state?.g) return counts;
  if (state.ph === 1 && !state.gacha) counts.economy = 1;
  for (const [key, job] of Object.entries(state.jobs || {})) {
    if (!Array.isArray(job?.stages) || !Number.isFinite(job.prog) || !Number.isFinite(job.need) ||
        job.prog >= job.need - 1e-8) continue;
    let end = 0;
    for (const stage of job.stages) {
      if (!Number.isFinite(stage?.need) || stage.need <= 0) break;
      end += stage.need;
      if (job.prog < end - 1e-8) {
        if (!stage.approved) {
          const area = state.ph === 3 && /^(r:|u:|i:)/.test(key) ? 'live' :
            key.startsWith('a:') || key.startsWith('i:') ? key.slice(2) :
              key.startsWith('r:') ? 'roster' :
              key.startsWith('u:') ? (state.updates?.some(update =>
                update.launchEvent === true && key === 'u:' + update.id) ? 'events' : 'live') :
                key === 'gacha' ? 'economy' : key === 'qa' ? 'qa' : 'overview';
          if (area === 'live' || isLaunchAspect(area) || DEVELOPMENT_TABS.some(([id]) => id === area))
            counts[area] = (counts[area] || 0) + 1;
        }
        break;
      }
    }
  }
  return counts;
}
function hasPendingDesign(state = runtime.S) {
  return Object.values(pendingDesignTabs(state)).some(value => value > 0);
}

function route(key, state = runtime.S) {
  // Home is temporarily retired. Redirect legacy Home destinations to the
  // active gameplay workspace without changing the rest of the saved UI state.
  if (key === 'home') return { tab: state?.ph === 3 ? 'live' : 'dev' };
  if (key === 'live') return { tab: 'live' };
  if (key === 'rnd') return { tab: state?.ph === 3 ? 'live' : 'dev' };
  if (key === 'ros') return state?.ph === 3 ?
    { tab: 'live', liveTab: 'roster' } : { tab: 'dev', devTab: 'roster' };
  if (key === 'gacha') return { tab: 'dev', devTab: 'economy' };
  if (key === 'marketing') return state?.ph === 3 ? { tab: 'live', liveTab: 'marketing' } : { tab: 'dev', devTab: 'marketing' };
  if (key === 'ban' || key === 'banners') return state?.ph === 3 ?
    { tab: 'live', liveTab: 'banners' } : { tab: 'dev', devTab: 'banners' };
  if (key === 'data') return { tab: 'settings' };
  if (key === 'feed') return { tab:'department',
    departmentId:'social-community',departmentTab:state?.ui?.socialTab || 'media' };
  if (key === 'updates') return state?.ph === 3 ? { tab: 'live', liveTab: 'features' } :
    { tab: 'dev', devTab: 'overview' };
  // Old links and saved tool routes open the same content in Departments.
  const tools = {
    research:['development',state?.ph===3?'research':'metrics'],
    training:['hr',HR_TABS.some(([id])=>id === state?.ui?.trainingTab) ?
      state.ui.trainingTab : 'recruitment'],
    finance:['finance',FINANCE_TAB_IDS.includes(state?.ui?.financeTab) ?
      state.ui.financeTab : 'overview'],
    market:['market-research',MARKET_TAB_IDS.includes(state?.ui?.marketTab) ?
      state.ui.marketTab : 'ranking'],
    social:['social-community',SOCIAL_TABS.some(([id])=>id===state?.ui?.socialTab) ?
      state.ui.socialTab : 'media']
  };
  if (tools[key]) return {tab:'department',
    departmentId:tools[key][0],departmentTab:tools[key][1]};
  return { tab: TOP_TABS.includes(key) ? key : 'dev' };
}

// Restore a saved destination when state is loaded, while accepting old callers
// that still assign runtime.tab before asking the workspace to render.
function normalizeNavigation(state = runtime.S, targetRuntime = runtime) {
  if (!state) return { tab: 'dev', ceoTab:'overview', devTab: 'overview', departmentId: 'development',
    socialTab: 'media', trainingTab: 'recruitment',
    liveTab: 'brief', financeTab: 'overview', marketTab: 'ranking' };
  if (!state.ui || typeof state.ui !== 'object' || Array.isArray(state.ui)) state.ui = {};
  // Careers was merged into Staff. Keep saved bookmarks and older UI links
  // valid without adding another active HR subtab or changing employee data.
  if (state.ui.trainingTab === 'career') state.ui.trainingTab = 'staff';
  if (state.ui.departmentId === 'hr' && state.ui.departmentTab === 'career')
    state.ui.departmentTab = 'staff';
  if (!CEO_TABS.some(([id]) => id === state.ui.ceoTab) ||
      (state.ph !== 3 && ['performance','reviews'].includes(state.ui.ceoTab)))
    state.ui.ceoTab = 'overview';
  if (state.ui.socialTab === 'history') state.ui.socialTab = 'reviews';
  if (state.ui.departmentId === 'social-community' && state.ui.departmentTab === 'history')
    state.ui.departmentTab = 'reviews';
  const previous = observedNavigation.get(targetRuntime);
  const runtimeChanged = previous?.state === state && targetRuntime.tab !== previous.tab;
  const selected = runtimeChanged ? targetRuntime.tab : state.ui.tab ?? targetRuntime.tab;
  // Legacy saves and deep links that opened HR → Research now reach R&D Lab.
  const destination = route(selected === 'training' && state.ui.trainingTab === 'research' ?
    'research' : selected, state);
  state.ui.tab = destination.tab;
  if (destination.departmentId) state.ui.departmentId=destination.departmentId;
  if (!DEPARTMENT_WORKSPACES.includes(state.ui.departmentId)) state.ui.departmentId = 'development';
  if (!state.g && hasStudio(state) && state.ui.tab!=='settings' &&
      !(state.ui.tab==='department' && state.ui.departmentId==='hr')) state.ui.tab='ceo';
  if (destination.departmentTab) state.ui.departmentTab=destination.departmentTab;
  if (state.ui.tab==='department' &&
      !departmentSubtabs(state,state.ui.departmentId).includes(state.ui.departmentTab)) {
    const tabs = departmentSubtabs(state,state.ui.departmentId);
    const last = state.ui.departmentTabs?.[state.ui.departmentId];
    state.ui.departmentTab = tabs.includes(last) ? last : tabs[0];
  }
  if (state.ui.tab==='department') syncDepartment(state.ui);
  const legacyDevTab = state.ui.devTab;
  const launchTab = launchDestination(destination.devTab ?? state.ui.devTab,state.ph);
  state.ui.devTab = isLaunchAspect(launchTab) || DEVELOPMENT_TABS.some(([key])=>key===launchTab)
    ? launchTab : 'overview';
  if (!SOCIAL_TABS.some(([key]) => key === state.ui.socialTab)) state.ui.socialTab = 'media';
  if (!HR_TABS.some(([key]) => key === state.ui.trainingTab)) state.ui.trainingTab = 'recruitment';
  const savedLiveTab = legacyLiveTab(state.ui.liveTab);
  // The former Live Operations Overview now belongs to CEO Office.
  // Old saves keep their other settings, but move the current destination.
  if (state.ph === 3 && state.ui.tab === 'live' && savedLiveTab === 'overview') {
    state.ui.tab = 'ceo';
    state.ui.ceoTab = 'performance';
  }
  state.ui.liveTab = destination.liveTab || (LIVE_TAB_IDS.includes(savedLiveTab) ? savedLiveTab : 'brief');
  if (!FINANCE_TAB_IDS.includes(state.ui.financeTab) || (!state.otherGame && state.ui.financeTab==='resources')) state.ui.financeTab = 'overview';
  if (state.ui.financeRevenueView != null && !['day', 'month', 'year'].includes(state.ui.financeRevenueView)) delete state.ui.financeRevenueView;
  if (!MARKET_TAB_IDS.includes(state.ui.marketTab)) state.ui.marketTab = 'ranking';
  if (!['day','month','year'].includes(state.ui.marketView)) state.ui.marketView = 'month';
  const currentYear = Math.floor((state.d || 0) / 336) + 1;
  if (state.ui.marketRankingHistory !== true || !Number.isSafeInteger(state.ui.marketRankingYear) ||
      state.ui.marketRankingYear < 1 || state.ui.marketRankingYear >= currentYear) {
    state.ui.marketRankingYear = currentYear;
    delete state.ui.marketRankingHistory;
  }
  if (state.ui.marketFocusDay != null && (!Number.isSafeInteger(state.ui.marketFocusDay) || state.ui.marketFocusDay < 0)) delete state.ui.marketFocusDay;
  // Convert saved v0.9.5 Development → Live Operations destinations to the
  // restored top-level Live workspace. Old Roster/Updates/Banners deep links
  // must not reopen editable content in the now read-only Development archive.
  if (state.ph === 3 && state.ui.tab === 'dev' &&
      ['live', 'updates', 'features', 'banners', 'roster', 'events'].includes(legacyDevTab)) {
    const old = legacyDevTab;
    state.ui.liveTab = ['updates','features'].includes(old) ? 'features' : old === 'banners' ? 'banners' :
      old === 'roster' ? 'roster' : old === 'events' ? 'events' : state.ui.liveTab;
    state.ui.tab = 'live';
    state.ui.devTab = 'overview';
  }

  targetRuntime.tab = state.ui.tab;
  observedNavigation.set(targetRuntime, { state, tab: state.ui.tab });
  return state.ui;
}

function setNavigationRenderer(renderer) {
  renderNavigation = typeof renderer === 'function' ? renderer : () => {};
}

function selectTab(key, {previewFeature=false}={}) {
  resetSchedulePage(runtime.S);
  const ui = normalizeNavigation();
  const destination = route(key);
  if (destination.tab==='settings' && ui.tab!=='settings') beforeSettings.set(ui,ui.tab);
  ui.tab = destination.tab;
  if (destination.departmentId) ui.departmentId=destination.departmentId;
  if (destination.departmentTab) ui.departmentTab=destination.departmentTab;
  if (destination.devTab) ui.devTab = destination.devTab;
  if (destination.liveTab) ui.liveTab = destination.liveTab;
  if (ui.tab === 'department') rememberDepartment(ui);
  runtime.tab = ui.tab;
  if(!runtime.entryPending) pulseTopLoading();
  // Reconcile older, already-approved plans on real navigation, not during
  // render or save-file loading. The manager handoff is idempotent and keeps
  // every job in the canonical production/release package models.
  // Following a research result is a read-only preview. A new unlock can
  // make a previously blocked manager order possible on a normal tab visit.
  if(ui.tab==='live' && runtime.S?.ph===3 && !previewFeature){
    const handoff=reconcileApprovedManagerScope(runtime.S);
    if(!handoff.ok) ui.executiveError=handoff.error||
      'Manager production could not be assigned. Review your approved plan.';
  }
  if (runtime.S) observedNavigation.set(runtime, { state: runtime.S, tab: runtime.tab });
  renderNavigation();
}

function selectCEOTab(key) {
  if (!CEO_TABS.some(([id]) => id === key) ||
      (runtime.S?.ph !== 3 && ['performance','reviews'].includes(key))) return false;
  const ui = normalizeNavigation();
  ui.ceoTab = key;
  selectTab('ceo');
  return true;
}

function selectDevelopmentTab(key) {
  const ui = normalizeNavigation();
  const destination = key === 'gacha' ? 'economy' : key === 'releases' ? 'overview' :
    key === 'updates' && runtime.S?.ph !== 3 ? 'overview' : key;
  if (runtime.S?.ph === 3) {
    if (destination === 'overview' || destination === 'economy') {
      ui.devTab = destination;
      return selectTab('dev');
    }
    return selectLiveTab(destination === 'qa' ? 'releases' : destination === 'roster' ? 'roster' :
      destination === 'banners' ? 'banners' : destination === 'events' ? 'events' :
      destination === 'marketing' ? 'marketing' :
        ['gameplay', 'story', 'art', 'audio', 'tech', 'comm'].includes(destination) ?
          'improvements' : 'features');
  }
  const next=launchDestination(destination,runtime.S?.ph);
  ui.devTab = isLaunchAspect(next) || DEVELOPMENT_TABS.some(([id]) => id === next) ? next : 'overview';
  selectTab('dev');
}

function selectDepartment(id,section) {
  if (!DEPARTMENT_WORKSPACES.includes(id)) return false;
  const available = departmentSubtabs(runtime.S,id);
  if (section!==undefined && !available.includes(section)) return false;
  const ui = normalizeNavigation();
  rememberDepartment(ui);
  const previous = ui.departmentTabs?.[id];
  ui.departmentId = id;
  ui.departmentTab = section ?? (available.includes(previous) ? previous : available[0]);
  syncDepartment(ui);
  selectTab('department');
  return true;
}
function selectDepartmentTab(key) {
  const ui=normalizeNavigation(), id=ui.departmentId;
  if (id==='hr' && key==='career') key='staff';
  if (!departmentSubtabs(runtime.S,id)?.includes(key)) return false;
  ui.departmentTab=key;
  syncDepartment(ui);
  selectTab('department');
  return true;
}
function selectSocialTab(key) {
  const ui=normalizeNavigation();
  ui.socialTab = key === 'history' ? 'reviews' : SOCIAL_TABS.some(([id])=>id===key) ? key : 'media';
  ui.departmentId='social-community';
  ui.departmentTab=ui.socialTab;
  selectTab('department');
}

function selectLiveTab(key) {
  const ui = normalizeNavigation();
  const next = legacyLiveTab(key);
  if (next === 'overview') return selectCEOTab('performance');
  ui.liveTab = LIVE_TAB_IDS.includes(next) ? next : 'brief';
  selectTab('live');
}
function selectFinanceTab(key) {
  const ui=normalizeNavigation();
  ui.financeTab=FINANCE_TAB_IDS.includes(key) && departmentSubtabs(runtime.S,'finance').includes(key)?key:'overview';
  ui.departmentId='finance'; ui.departmentTab=ui.financeTab;
  selectTab('department');
}
function selectMarketTab(key) {
  const ui=normalizeNavigation();
  ui.marketTab=MARKET_TAB_IDS.includes(key)?key:'ranking';
  ui.departmentId='market-research'; ui.departmentTab=ui.marketTab;
  selectTab('department');
}
function selectTrainingTab(key) {
  if (key==='research') return selectTab('research');
  if (key==='career') key='staff'; // Legacy Careers links.
  const ui=normalizeNavigation();
  ui.trainingTab=HR_TABS.some(([id])=>id===key)?key:'recruitment';
  ui.departmentId='hr'; ui.departmentTab=ui.trainingTab;
  selectTab('department');
}

export {
  TOP_TABS, CEO_TABS, DEVELOPMENT_TABS, SOCIAL_TABS, TRAINING_TABS, HR_TABS, normalizeNavigation,
  setNavigationRenderer, selectTab, selectCEOTab, selectDevelopmentTab, selectDepartment,
  selectDepartmentTab, DEPARTMENT_WORKSPACES, DEPARTMENT_SUBTABS, departmentSubtabs,
  selectSocialTab, selectTrainingTab,
  selectLiveTab, selectFinanceTab, selectMarketTab, LIVE_TAB_IDS, FINANCE_TAB_IDS, MARKET_TAB_IDS,
  pendingDesignTabs, hasPendingDesign
};
