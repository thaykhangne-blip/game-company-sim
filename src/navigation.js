import { runtime } from './state.js';
import { activePixelHqRoom, isPixelHqRoomPreview, setPixelHqRoomTab, closePixelHqRoom } from './pixel-hq-ui.js';

const TOP_TABS = ['home', 'dev', 'live', 'research', 'finance', 'market', 'social', 'training', 'settings'];
const DEVELOPMENT_TABS = [
  ['overview', 'Overview'], ['gameplay', 'Gameplay'], ['story', 'Story'],
  ['art', 'Art'], ['audio', 'Audio'], ['tech', 'Technology'],
  ['comm', 'Community'], ['marketing', 'Marketing'], ['economy', 'Economy'], ['roster', 'Roster'], ['events', 'Events'], ['banners', 'Banners'], ['qa', 'QA & Polish'], ['updates', 'Updates']
];
const SOCIAL_TABS = [['media', 'Timeline'], ['watch', 'Watch'], ['reviews', 'App Store'], ['critics', 'Metacritic']];
const TRAINING_TABS = [['recruitment', 'Recruitment'], ['staff', 'Staff'], ['facilities', 'Facilities']];
const LIVE_TAB_IDS = ['overview', 'releases', 'bugfix', 'features', 'roster', 'improvements', 'cosmetics', 'events', 'endgame', 'promotions', 'marketing', 'banners'];
const legacyLiveTab = tab => ({ projects: 'releases', history: 'releases', health: 'overview', qa: 'releases' })[tab] || tab;
const FINANCE_TAB_IDS = ['overview', 'live', 'analytics', 'ledger', 'annual'];
const MARKET_TAB_IDS = ['ranking', 'releases', 'banners', 'trends'];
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
          const area = state.ph === 3 && /^(r:|u:|i:)/.test(key) ? 'live' :
            key.startsWith('a:') || key.startsWith('i:') ? key.slice(2) :
              key.startsWith('r:') ? 'roster' :
              key.startsWith('u:') ? (state.updates?.some(update =>
                update.launchEvent === true && key === 'u:' + update.id) ? 'events' : 'live') :
                key === 'gacha' ? 'economy' : key === 'qa' ? 'qa' : 'overview';
          if (area === 'live' || DEVELOPMENT_TABS.some(([id]) => id === area))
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
  // Home is a physical studio hub; older saves that last visited Home now
  // resume the room map without changing unrelated workspace tabs.
  if (key === 'home') return { tab: 'home' };
  if (key === 'live') return { tab: 'live' };
  if (key === 'rnd') return { tab: state?.ph === 3 ? 'live' : 'dev' };
  if (key === 'ros') return runtime.S?.ph === 3 ?
    { tab: 'live', liveTab: 'roster' } : { tab: 'dev', devTab: 'roster' };
  if (key === 'gacha') return { tab: 'dev', devTab: 'economy' };
  if (key === 'marketing') return runtime.S?.ph === 3 ? { tab: 'live', liveTab: 'marketing' } : { tab: 'dev', devTab: 'marketing' };
  if (key === 'ban' || key === 'banners') return runtime.S?.ph === 3 ?
    { tab: 'live', liveTab: 'banners' } : { tab: 'dev', devTab: 'banners' };
  if (key === 'data') return { tab: 'settings' };
  if (key === 'feed') return { tab: 'social' };
  if (key === 'updates') return runtime.S?.ph === 3 ? { tab: 'live', liveTab: 'features' } :
    { tab: 'dev', devTab: 'updates' };
  return { tab: TOP_TABS.includes(key) ? key : 'dev' };
}

// Restore a saved destination when state is loaded, while accepting old callers
// that still assign runtime.tab before asking the workspace to render.
function normalizeNavigation(state = runtime.S, targetRuntime = runtime) {
  // A department is being rendered inside Home's dialog. Return existing
  // subtab choices without replacing the saved Home destination.
  if (targetRuntime === runtime && isPixelHqRoomPreview()) return state?.ui || {};
  if (!state) return { tab: 'dev', devTab: 'overview', socialTab: 'media', trainingTab: 'recruitment',
    liveTab: 'overview', financeTab: 'overview', marketTab: 'ranking' };
  if (!state.ui || typeof state.ui !== 'object' || Array.isArray(state.ui)) state.ui = {};
  const previous = observedNavigation.get(targetRuntime);
  const runtimeChanged = previous?.state === state && targetRuntime.tab !== previous.tab;
  const selected = runtimeChanged ? targetRuntime.tab : state.ui.tab ?? targetRuntime.tab;
  // Legacy saves and deep links that opened HR → Research now reach R&D Lab.
  const destination = route(selected === 'training' && state.ui.trainingTab === 'research' ?
    'research' : selected, state);
  state.ui.tab = destination.tab;
  const legacyDevTab = state.ui.devTab;
  state.ui.devTab = destination.devTab ?? (state.ui.devTab === 'gacha' ? 'economy' : state.ui.devTab);
  if (!DEVELOPMENT_TABS.some(([key]) => key === state.ui.devTab)) state.ui.devTab = 'overview';
  if (state.ui.socialTab === 'history') state.ui.socialTab = 'reviews';
  if (!SOCIAL_TABS.some(([key]) => key === state.ui.socialTab)) state.ui.socialTab = 'media';
  if (!TRAINING_TABS.some(([key]) => key === state.ui.trainingTab)) state.ui.trainingTab = 'recruitment';
  const savedLiveTab = legacyLiveTab(state.ui.liveTab);
  state.ui.liveTab = destination.liveTab || (LIVE_TAB_IDS.includes(savedLiveTab) ? savedLiveTab : 'overview');
  if (!FINANCE_TAB_IDS.includes(state.ui.financeTab)) state.ui.financeTab = 'overview';
  if (state.ui.financeRevenueView != null && !['day', 'month', 'year'].includes(state.ui.financeRevenueView)) delete state.ui.financeRevenueView;
  if (!MARKET_TAB_IDS.includes(state.ui.marketTab)) state.ui.marketTab = 'ranking';
  if (!['day','month','year'].includes(state.ui.marketView)) state.ui.marketView = 'month';
  if (!Number.isSafeInteger(state.ui.marketRankingYear) || state.ui.marketRankingYear < 1) state.ui.marketRankingYear = Math.floor((state.d || 0) / 336) + 1;
  if (state.ui.marketFocusDay != null && (!Number.isSafeInteger(state.ui.marketFocusDay) || state.ui.marketFocusDay < 0)) delete state.ui.marketFocusDay;
  // Convert saved v0.9.5 Development → Live Operations destinations to the
  // restored top-level Live workspace. Old Roster/Updates/Banners deep links
  // must not reopen editable content in the now read-only Development archive.
  if (state.ph === 3 && state.ui.tab === 'dev' &&
      ['live', 'updates', 'banners', 'roster', 'events'].includes(legacyDevTab)) {
    const old = legacyDevTab;
    state.ui.liveTab = old === 'updates' ? 'features' : old === 'banners' ? 'banners' :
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

function selectTab(key) {
  const ui = normalizeNavigation();
  const destination = route(key);
  // Department links and subtabs operate within the HQ dialog; they never
  // navigate away from Home or overwrite the saved top-level destination.
  if (runtime.tab === 'home' && activePixelHqRoom() && destination.tab !== 'home' &&
      setPixelHqRoomTab(destination.tab)) {
    if (destination.devTab) ui.devTab = destination.devTab;
    if (destination.liveTab) ui.liveTab = destination.liveTab;
    renderNavigation();
    return;
  }
  if (activePixelHqRoom()) closePixelHqRoom(false);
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
  const next = legacyLiveTab(key);
  ui.liveTab = LIVE_TAB_IDS.includes(next) ? next : 'overview';
  selectTab('live');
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
  if (key === 'research') return selectTab('research'); // Legacy links remain useful.
  const ui = normalizeNavigation();
  ui.trainingTab = TRAINING_TABS.some(([id]) => id === key) ? key : 'recruitment';
  selectTab('training');
}

export {
  TOP_TABS, DEVELOPMENT_TABS, SOCIAL_TABS, TRAINING_TABS, normalizeNavigation,
  setNavigationRenderer, selectTab, selectDevelopmentTab, selectSocialTab, selectTrainingTab,
  selectLiveTab, selectFinanceTab, selectMarketTab, LIVE_TAB_IDS, FINANCE_TAB_IDS, MARKET_TAB_IDS,
  pendingDesignTabs, hasPendingDesign
};
