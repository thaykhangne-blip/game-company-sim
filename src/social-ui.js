import { runtime } from './state.js';
import { ASP, PHASES } from './config.js';
import { esc, cl, n, $f } from './utils.js';
import { designImpact } from './design.js';
import { currentGameVersion } from './releases.js';
import { socialTimeline } from './social-timeline-ui.js';
import { storePage } from './app-store-ui.js';

const SOCIAL_TABS = [['media', 'Timeline'], ['reviews', 'App Store'], ['history', 'Version history']];
const RELEASE_LABELS = {
  launch: 'Initial release', patch: 'Quality patch', event: 'Seasonal event', chapter: 'Story chapter',
  feature: 'Feature update', character: 'New character', weapon: 'New weapon', improvement: 'Game improvement'
};
const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const nonnegative = value => Math.max(0, number(value));
const count = value => Math.floor(nonnegative(value));
const signed = value => (value >= 0 ? '+' : '') + value;
const empty = (title, text) => '<div class="empty-state"><h3>' + esc(title) + '</h3><p class="mu">' + esc(text) + '</p></div>';

// Older posts contain escaped names. Decode only the basic entities once, then
// escape the complete post: saved text can never inject markup into this view.
function postText(value) {
  const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  return esc(String(value ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]));
}

function metric(label, value) {
  return '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
}

function socialMedia(state) { return socialTimeline(state); }

function stars(rating) {
  const value = cl(Math.round(number(rating)), 0, 5);
  return '<span class="review-stars" role="img" aria-label="' + value + ' out of 5 stars">' + '★'.repeat(value) + '☆'.repeat(5 - value) + '</span>';
}

function gameHeader(state) {
  const game = state.g;
  return '<div class="social-app-header"><div class="social-app-icon" aria-hidden="true">' + esc(game?.logo || '🎮') + '</div><div><h3>' +
    esc(game?.n || 'Your next game') + '</h3><p class="mu">' + esc(game?.theme || game?.genre || 'Create a game to begin') + ' · ' +
    (state.ph === 3 ? 'Version ' + esc(currentGameVersion(state)) : 'Not released') + '</p></div></div>';
}

function playerReviews(state) { return storePage(state); }

function versionHistory(state) {
  const releases = (Array.isArray(state.releases) ? state.releases : []).filter(release => release && typeof release === 'object').slice().reverse();
  return '<section class="c workspace-panel">' + gameHeader(state) + '<p class="mu">A saved record of shipped releases, their notes and research rewards. Planned work appears in Development.</p></section>' +
    '<section class="c workspace-panel"><div class="workspace-header"><h3>Version history</h3><span class="mu">' + releases.length + ' release' + (releases.length === 1 ? '' : 's') + '</span></div>' +
    '<div class="release-list">' + (releases.length ? releases.map(release => {
      const notes = (Array.isArray(release.notes) ? release.notes : [release.notes]).filter(note => typeof note === 'string' && note.trim());
      return '<article class="release-card"><div class="workspace-header"><div><h3>Version ' + esc(release.version || 'Unrecorded') + '</h3><strong>' +
        esc(release.name || RELEASE_LABELS[release.type] || 'Game update') + '</strong></div><span class="research-cost">' +
        (release.legacy ? 'Imported history' : '+' + count(release.researchPoints) + ' RP') + '</span></div><div class="release-meta"><span>' +
        esc(RELEASE_LABELS[release.type] || 'Game update') + '</span><span>Week ' + Math.max(1, count(release.week) || Math.floor(nonnegative(release.day) / 7) + 1) + '</span>' +
        (Number.isFinite(release.satisfaction) ? '<span>' + Math.round(cl(release.satisfaction)) + '% satisfaction at release</span>' : '') +
        (Number.isFinite(release.players) ? '<span>' + n(nonnegative(release.players)) + ' players at release</span>' : '') + '</div>' +
        (notes.length ? '<ul>' + notes.map(note => '<li>' + esc(note) + '</li>').join('') + '</ul>' : '<p class="mu">No release notes were recorded.</p>') +
        (release.legacy ? '<p class="mu">Historical release imported from an earlier save. Research rewards were not replayed.</p>' : '') + '</article>';
    }).join('') : empty('No releases yet', 'Your initial launch and every completed update will be recorded here.')) + '</div></section>';
}

function socialScreen() {
  const state = runtime.S;
  const active = SOCIAL_TABS.some(([key]) => key === state.ui?.socialTab) ? state.ui.socialTab : 'media';
  return '<header class="workspace-header"><div><h2>📱 Social</h2><p class="mu">Explore a fictional player timeline, your app listing and version history.</p></div></header>' +
    '<nav class="subnav" aria-label="Social views">' + SOCIAL_TABS.map(([key, label]) =>
      '<button id="social-tab-' + key + '" class="bt subnav-button' + (key === active ? ' on' : '') + '"' +
      (key === active ? ' aria-current="page"' : '') + ' onclick="selectSocialTab(\'' + key + '\')">' + label + '</button>').join('') + '</nav>' +
    '<div id="social-panel" role="region" aria-labelledby="social-tab-' + active + '">' +
    (active === 'reviews' ? playerReviews(state) : active === 'history' ? versionHistory(state) : socialMedia(state)) + '</div>';
}

export { socialScreen };
