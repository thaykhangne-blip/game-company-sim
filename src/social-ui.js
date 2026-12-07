import { runtime } from './state.js';
import { socialTimeline } from './social-timeline-ui.js';
import { storePage } from './app-store-ui.js';
import { criticPage } from './critic-ui.js';

const SOCIAL_TABS = [
  ['media', 'Timeline'],
  ['reviews', 'App Store'],
  ['critics', 'Metacritic']
];
function socialScreen() {
  const state = runtime.S;
  const active = SOCIAL_TABS.some(([key]) => key === state.ui?.socialTab) ?
    state.ui.socialTab : 'media';
  return '<header class="workspace-header"><div><h2>📱 Social</h2>' +
    '<p class="mu">Follow your community, read player reviews and check version history, ' +
      'and see how critics rate your game.</p></div></header>' +
    '<nav class="subnav" aria-label="Social views">' +
      SOCIAL_TABS.map(([key, label]) => '<button id="social-tab-' + key +
        '" class="bt subnav-button' + (key === active ? ' on' : '') + '"' +
        (key === active ? ' aria-current="page"' : '') +
        ' onclick="selectSocialTab(\'' + key + '\')">' + label + '</button>').join('') +
    '</nav><div id="social-panel" role="region" aria-labelledby="social-tab-' +
    active + '">' + (active === 'reviews' ? storePage(state) :
      active === 'critics' ? criticPage(state) : socialTimeline(state)) + '</div>';
}
export { SOCIAL_TABS, socialScreen };
