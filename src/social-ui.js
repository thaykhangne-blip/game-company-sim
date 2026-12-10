import { runtime } from './state.js';
import { socialTimeline } from './social-timeline-ui.js';
import { storePage } from './app-store-ui.js';
import { criticPage } from './critic-ui.js';
import { watchScreen } from './watch-ui.js';
import { watchPlanningNeeded } from './watch-model.js';

const SOCIAL_TABS = [
  ['media', 'Timeline'],
  ['watch', 'Watch'],
  ['reviews', 'App Store'],
  ['critics', 'Metacritic']
];
function socialScreen() {
  const state = runtime.S;
  const active = SOCIAL_TABS.some(([key]) => key === state.ui?.socialTab) ?
    state.ui.socialTab : 'media';
  // Watch takes over the Social surface for an immersive video-platform layout.
  // The Watch top-right menu still exposes the other Social destinations.
  if (active === 'watch') return '<div id="social-panel" role="region" aria-label="Watch">' +
    watchScreen(state) + '</div>';
  return '<header class="workspace-header"><div><h2>📱 Social</h2>' +
    '<p class="mu">Announcements, player reviews and critic scores.</p></div></header>' +
    '<nav class="subnav" aria-label="Social views">' +
      SOCIAL_TABS.map(([key, label]) => '<button id="social-tab-' + key +
        '" class="bt subnav-button' + (key === active ? ' on' : '') + '"' +
        (key === active ? ' aria-current="page"' : '') +
        ' onclick="selectSocialTab(\'' + key + '\')">' + label +
        (key==='watch' && (state.releasePlans||[]).some(plan=>watchPlanningNeeded(state,plan)) ?
          ' <span class="watch-tab-alert" aria-label="Livestream planning required">!</span>' : '') +
        '</button>').join('') +
    '</nav><div id="social-panel" role="region" aria-labelledby="social-tab-' +
    active + '">' + (active === 'reviews' ? storePage(state) :
      active === 'critics' ? criticPage(state) :
      active === 'watch' ? watchScreen(state) : socialTimeline(state)) + '</div>';
}
// Update the visible Social panel every simulated day without navigating away.
// Preserve scroll positions when the feed receives new posts.
function refreshSocialTimeline(state = runtime.S) {
  if (!state || runtime.tab !== 'social' || state.ui?.socialTab !== 'media') return false;
  const panel = document.querySelector?.('#social-panel');
  if (!panel) return false;
  const main = document.querySelector?.('#main');
  const oldBody = panel.querySelector?.('.x-main');
  const outerScroll = main?.scrollTop, panelScroll = panel.scrollTop, bodyScroll = oldBody?.scrollTop;
  panel.innerHTML = socialTimeline(state);
  if (main && Number.isFinite(outerScroll)) main.scrollTop = outerScroll;
  if (Number.isFinite(panelScroll)) panel.scrollTop = panelScroll;
  const newBody = panel.querySelector?.('.x-main');
  if (newBody && Number.isFinite(bodyScroll)) newBody.scrollTop = bodyScroll;
  return true;
}
export { SOCIAL_TABS, socialScreen, refreshSocialTimeline };
