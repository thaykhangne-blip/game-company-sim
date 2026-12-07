import { runtime } from './state.js';

const TOP_TABS = ['dev', 'finance', 'market', 'social', 'training', 'settings'];
const DEVELOPMENT_TABS = [
  ['overview', 'Overview'], ['gameplay', 'Gameplay'], ['story', 'Story'],
  ['art', 'Art'], ['audio', 'Audio'], ['tech', 'Technology'],
  ['comm', 'Community'], ['economy', 'Economy'], ['roster', 'Roster'], ['banners', 'Banners'], ['updates', 'Updates'], ['live', 'Live Operations']
];
const SOCIAL_TABS = [['media', 'Timeline'], ['reviews', 'App Store'], ['critics', 'Metacritic']];
const TRAINING_TABS = [['research', 'Research'], ['recruitment', 'Recruitment'], ['staff', 'Staff'], ['facilities', 'Facilities']];
const LIVE_TAB_IDS = ['overview', 'projects', 'releases', 'banners', 'health'];
const FINANCE_TAB_IDS = ['overview', 'ledger', 'annual'];
const MARKET_TAB_IDS = ['ranking', 'releases', 'trends'];
const observedNavigation = new WeakMap();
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
          const area = key.startsWith('a:') || key.startsWith('i:') ? key.slice(2) :
            key.startsWith('r:') ? 'roster' : key.startsWith('u:') ? 'live' :
            key === 'gacha' ? 'economy' : 'overview';
          if (DEVELOPMENT_TABS.some(([id]) => id === area)) counts[area] = (counts[area] || 0) + 1;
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

function route(key) {
  if (key === 'live') return { tab: 'dev', devTab: 'live' };
  if (key === 'ros') return { tab: 'dev', devTab: 'roster' };
  if (key === 'gacha') return { tab: 'dev', devTab: 'economy' };
  if (key === 'ban' || key === 'banners') return runtime.S?.ph === 3 ?
    { tab: 'dev', devTab: 'live', liveTab: 'banners' } : { tab: 'dev', devTab: 'banners' };
  if (key === 'data') return { tab: 'settings' };
  if (key === 'feed') return { tab: 'social' };
  if (key === 'updates') return runtime.S?.ph === 3 ? { tab: 'dev', devTab: 'live', liveTab: 'projects' } :
    { tab: 'dev', devTab: 'updates' };
  return { tab: TOP_TABS.includes(key) ? key : 'dev' };
}

// Restore a saved destination when state is loaded, while accepting old callers
// that still assign runtime.tab before asking the workspace to render.
function normalizeNavigation(state = runtime.S, targetRuntime = runtime) {
  if (!state) return { tab: 'dev', devTab: 'overview', socialTab: 'media', trainingTab: 'research',
    liveTab: 'overview', financeTab: 'overview', marketTab: 'ranking' };
  if (!state.ui || typeof state.ui !== 'object' || Array.isArray(state.ui)) state.ui = {};
  const previous = observedNavigation.get(targetRuntime);
  const runtimeChanged = previous?.state === state && targetRuntime.tab !== previous.tab;
  const destination = route(runtimeChanged ? targetRuntime.tab : state.ui.tab ?? targetRuntime.tab);
  state.ui.tab = destination.tab;
  state.ui.devTab = destination.devTab ?? (state.ui.devTab === 'gacha' ? 'economy' : state.ui.devTab);
  if (!DEVELOPMENT_TABS.some(([key]) => key === state.ui.devTab)) state.ui.devTab = 'overview';
  if (state.ui.socialTab === 'history') state.ui.socialTab = 'reviews';
  if (!SOCIAL_TABS.some(([key]) => key === state.ui.socialTab)) state.ui.socialTab = 'media';
  if (!TRAINING_TABS.some(([key]) => key === state.ui.trainingTab)) state.ui.trainingTab = 'research';
  state.ui.liveTab = destination.liveTab || (LIVE_TAB_IDS.includes(state.ui.liveTab) ? state.ui.liveTab : 'overview');
  if (!FINANCE_TAB_IDS.includes(state.ui.financeTab)) state.ui.financeTab = 'overview';
  if (!MARKET_TAB_IDS.includes(state.ui.marketTab)) state.ui.marketTab = 'ranking';
  if (!['day','month','year'].includes(state.ui.marketView)) state.ui.marketView = 'month';
  if (!Number.isSafeInteger(state.ui.marketRankingYear) || state.ui.marketRankingYear < 1) state.ui.marketRankingYear = Math.floor((state.d || 0) / 336) + 1;
  if (state.ui.marketFocusDay != null && (!Number.isSafeInteger(state.ui.marketFocusDay) || state.ui.marketFocusDay < 0)) delete state.ui.marketFocusDay;
  // Old live routes and Development → Updates/Banners become a single nested workspace.
  if (state.ph === 3 && state.ui.tab === 'dev' && ['updates', 'banners'].includes(state.ui.devTab)) {
    state.ui.liveTab = state.ui.devTab === 'updates' ? 'projects' : 'banners';
    state.ui.devTab = 'live';
  }
  targetRuntime.tab = state.ui.tab;
  observedNavigation.set(targetRuntime, { state, tab: state.ui.tab });
  return state.ui;
}

function setNavigationRenderer(renderer) {
  renderNavigation = typeof renderer === 'function' ? renderer : () => {};
}

function selectTab(key) {
  const ui = normalizeNavigation();
  const destination = route(key);
  ui.tab = destination.tab;
  if (destination.devTab) ui.devTab = destination.devTab;
  if (destination.liveTab) ui.liveTab = destination.liveTab;
  runtime.tab = ui.tab;
  if (runtime.S) observedNavigation.set(runtime, { state: runtime.S, tab: runtime.tab });
  renderNavigation();
}

function selectDevelopmentTab(key) {
  const ui = normalizeNavigation();
  const destination = key === 'gacha' ? 'economy' : key;
  if (runtime.S?.ph === 3 && (destination === 'updates' || destination === 'banners')) {
    return selectLiveTab(destination === 'updates' ? 'projects' : 'banners');
  }
  ui.devTab = DEVELOPMENT_TABS.some(([id]) => id === destination) ? destination : 'overview';
  selectTab('dev');
}

function selectSocialTab(key) {
  const ui = normalizeNavigation();
  ui.socialTab = key === 'history' ? 'reviews' : SOCIAL_TABS.some(([id]) => id === key) ? key : 'media';
  selectTab('social');
}

function selectLiveTab(key) {
  const ui = normalizeNavigation();
  ui.liveTab = LIVE_TAB_IDS.includes(key) ? key : 'overview';
  ui.devTab = 'live';
  selectTab('dev');
}
function selectFinanceTab(key) {
  normalizeNavigation().financeTab = FINANCE_TAB_IDS.includes(key) ? key : 'overview';
  selectTab('finance');
}
function selectMarketTab(key) {
  normalizeNavigation().marketTab = MARKET_TAB_IDS.includes(key) ? key : 'ranking';
  selectTab('market');
}
function selectTrainingTab(key) {
  const ui = normalizeNavigation();
  ui.trainingTab = TRAINING_TABS.some(([id]) => id === key) ? key : 'research';
  selectTab('training');
}

export {
  TOP_TABS, DEVELOPMENT_TABS, SOCIAL_TABS, TRAINING_TABS, normalizeNavigation,
  setNavigationRenderer, selectTab, selectDevelopmentTab, selectSocialTab, selectTrainingTab,
  selectLiveTab, selectFinanceTab, selectMarketTab, LIVE_TAB_IDS, FINANCE_TAB_IDS, MARKET_TAB_IDS,
  pendingDesignTabs, hasPendingDesign
};
