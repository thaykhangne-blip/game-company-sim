import { runtime } from './state.js';

const TOP_TABS = ['dev', 'social', 'training', 'settings'];
const DEVELOPMENT_TABS = [
  ['overview', 'Overview'], ['gameplay', 'Gameplay'], ['story', 'Story'],
  ['art', 'Art'], ['audio', 'Audio'], ['tech', 'Technology'],
  ['comm', 'Community'], ['economy', 'Economy'], ['roster', 'Roster'], ['banners', 'Banners'], ['updates', 'Updates']
];
const SOCIAL_TABS = [['media', 'Timeline'], ['reviews', 'App Store'], ['history', 'Version history']];
const TRAINING_TABS = [['research', 'Research'], ['recruitment', 'Recruitment'], ['staff', 'Staff'], ['facilities', 'Facilities']];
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
            key.startsWith('r:') ? 'roster' : key.startsWith('u:') ? 'updates' :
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
  if (key === 'ros') return { tab: 'dev', devTab: 'roster' };
  if (key === 'gacha') return { tab: 'dev', devTab: 'economy' };
  if (key === 'ban' || key === 'banners') return { tab: 'dev', devTab: 'banners' };
  if (key === 'data') return { tab: 'settings' };
  if (key === 'feed') return { tab: 'social' };
  return { tab: TOP_TABS.includes(key) ? key : 'dev' };
}

// Restore a saved destination when state is loaded, while accepting old callers
// that still assign runtime.tab before asking the workspace to render.
function normalizeNavigation(state = runtime.S, targetRuntime = runtime) {
  if (!state) return { tab: 'dev', devTab: 'overview', socialTab: 'media', trainingTab: 'research' };
  if (!state.ui || typeof state.ui !== 'object' || Array.isArray(state.ui)) state.ui = {};
  const previous = observedNavigation.get(targetRuntime);
  const runtimeChanged = previous?.state === state && targetRuntime.tab !== previous.tab;
  const destination = route(runtimeChanged ? targetRuntime.tab : state.ui.tab ?? targetRuntime.tab);
  state.ui.tab = destination.tab;
  state.ui.devTab = destination.devTab ?? (state.ui.devTab === 'gacha' ? 'economy' : state.ui.devTab);
  if (!DEVELOPMENT_TABS.some(([key]) => key === state.ui.devTab)) state.ui.devTab = 'overview';
  if (!SOCIAL_TABS.some(([key]) => key === state.ui.socialTab)) state.ui.socialTab = 'media';
  if (!TRAINING_TABS.some(([key]) => key === state.ui.trainingTab)) state.ui.trainingTab = 'research';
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
  runtime.tab = ui.tab;
  if (runtime.S) observedNavigation.set(runtime, { state: runtime.S, tab: runtime.tab });
  renderNavigation();
}

function selectDevelopmentTab(key) {
  const ui = normalizeNavigation();
  const destination = key === 'gacha' ? 'economy' : key;
  ui.devTab = DEVELOPMENT_TABS.some(([id]) => id === destination) ? destination : 'overview';
  selectTab('dev');
}

function selectSocialTab(key) {
  const ui = normalizeNavigation();
  ui.socialTab = SOCIAL_TABS.some(([id]) => id === key) ? key : 'media';
  selectTab('social');
}

function selectTrainingTab(key) {
  const ui = normalizeNavigation();
  ui.trainingTab = TRAINING_TABS.some(([id]) => id === key) ? key : 'research';
  selectTab('training');
}

export {
  TOP_TABS, DEVELOPMENT_TABS, SOCIAL_TABS, TRAINING_TABS, normalizeNavigation,
  setNavigationRenderer, selectTab, selectDevelopmentTab, selectSocialTab, selectTrainingTab,
  pendingDesignTabs, hasPendingDesign
};
