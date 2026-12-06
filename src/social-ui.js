import { runtime } from './state.js';
import { ASP, PHASES } from './config.js';
import { esc, cl, n, $f } from './utils.js';
import { designImpact } from './design.js';
import { currentGameVersion } from './releases.js';

const SOCIAL_TABS = [['media', 'Social media'], ['reviews', 'Reviews'], ['history', 'Version history']];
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

function socialMedia(state) {
  const live = state.ph === 3, satisfaction = cl(number(state.sat, 60));
  const impact = designImpact(state);
  const sentiment = satisfaction >= 70 ? 'Mostly positive' : satisfaction >= 45 ? 'Mixed' : 'Mostly negative';
  const metrics = live ? [
    ['Players', n(nonnegative(state.mau))], ['Satisfaction', Math.round(satisfaction) + '%'],
    ['Sentiment', sentiment], ['Design satisfaction', signed(number(impact.satisfaction)) + ' pts'],
    ['Banner sales modifier', signed(number(impact.sales)) + '%'], ['Banner revenue today', $f(nonnegative(state.bannerRevenue))],
    ['Revenue last week', $f(number(state.lr))], ['Costs last week', $f(number(state.lc))]
  ] : [['Phase', PHASES[state.ph] || 'Not started'], ['Release status', 'In development']];
  const posts = Array.isArray(state.posts) ? state.posts.filter(post => post && typeof post.t === 'string') : [];
  const aspects = ASP.map(([key, label, icon]) => {
    const available = Number.isFinite(state.q?.[key]) && (live || state.ph > 1);
    const quality = available ? cl(state.q[key] * 20) : 0;
    const complaints = count(state.cmp?.[key]);
    return '<div class="config-frame"><div class="workspace-header"><strong>' + icon + ' ' + esc(label) + '</strong><span class="mu">' +
      (available ? Math.round(quality) + '% quality' : 'Not released') + '</span></div>' +
      '<div class="bar" role="progressbar" aria-label="' + esc(label) + ' quality" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      Math.round(quality) + '"><i style="width:' + quality + '%;background:' + (quality < 50 ? 'var(--bad)' : quality < 70 ? 'var(--g)' : 'var(--ok)') + '"></i></div>' +
      '<small class="mu">' + (live ? n(complaints) + ' cumulative complaint' + (complaints === 1 ? '' : 's') : 'Player feedback starts after launch.') + '</small></div>';
  }).join('');
  return '<section class="c workspace-panel"><h3>Player reception</h3><p class="mu">Simulated player feedback from your game’s audience. Development choices affect satisfaction and banner sales after they ship.</p>' +
    '<div class="m workspace-stats">' + metrics.map(([label, value]) => metric(label, value)).join('') + '</div></section>' +
    '<div class="workspace-grid"><section class="c workspace-panel"><h3>Reception by aspect</h3>' + aspects + '</section>' +
    '<section class="c workspace-panel"><div class="workspace-header"><h3>Social media</h3><span class="mu">' + posts.length + ' saved post' + (posts.length === 1 ? '' : 's') + '</span></div>' +
    '<div class="social-post-list">' + (posts.length ? posts.map(post => {
      const aspect = ASP.find(([key]) => key === post.a);
      const type = post.sys ? 'Studio update' : post.s > 0 ? 'Positive feedback' : post.s < 0 ? 'Negative feedback' : 'Player post';
      return '<article class="social-post' + (post.sys ? ' sys' : '') + '"><div class="social-post-meta"><span>' +
        (post.sys ? '📢 ' : post.s > 0 ? '🟢 ' : post.s < 0 ? '🔴 ' : '💬 ') + type + '</span>' +
        (aspect ? '<span>' + esc(aspect[1]) + '</span>' : post.a === 'roster' ? '<span>Roster</span>' : '') + '</div><p>' + postText(post.t) + '</p></article>';
    }).join('') : empty('No posts yet', 'Studio news and audience reactions will appear as development progresses.')) + '</div></section></div>';
}

function stars(rating) {
  const value = cl(Math.round(number(rating)), 0, 5);
  return '<span class="review-stars" role="img" aria-label="' + value + ' out of 5 stars">' + '★'.repeat(value) + '☆'.repeat(5 - value) + '</span>';
}

function gameHeader(state) {
  const game = state.g;
  return '<div class="social-app-header"><div class="social-app-icon" aria-hidden="true">' + esc(game?.logo || '🎮') + '</div><div><h3>' +
    esc(game?.n || 'Your next game') + '</h3><p class="mu">' + esc(game?.genre || 'Create a game to begin') + ' · ' +
    (state.ph === 3 ? 'Version ' + esc(currentGameVersion(state)) : 'Not released') + '</p></div></div>';
}

function playerReviews(state) {
  const reviews = (Array.isArray(state.reviews) ? state.reviews : []).filter(review => review &&
    Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5);
  const total = reviews.length;
  const average = total ? reviews.reduce((sum, review) => sum + review.rating, 0) / total : 0;
  const distribution = [5, 4, 3, 2, 1].map(rating => {
    const amount = reviews.filter(review => review.rating === rating).length;
    const percentage = total ? amount / total * 100 : 0;
    return '<div class="review-distribution-row"><span>' + rating + ' ★</span><div class="bar" role="progressbar" aria-label="' + rating +
      '-star reviews" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + amount + '"><i style="width:' + percentage + '%"></i></div><span>' + amount + '</span></div>';
  }).join('');
  return '<section class="c workspace-panel">' + gameHeader(state) + '<p class="mu">Simulated player reviews of your released game. Ratings are saved when players react to a release and during live operation.</p>' +
    '<div class="review-summary"><div><div class="review-rating">' + (total ? average.toFixed(1) : '—') + '</div>' +
    (total ? stars(average) : '<span class="mu">No rating yet</span>') + '<p class="mu">' + total + ' saved review' + (total === 1 ? '' : 's') + '</p></div>' +
    '<div class="review-distribution">' + distribution + '</div></div></section>' +
    '<section class="c workspace-panel"><h3>Ratings and reviews</h3><div class="review-list">' +
    (total ? reviews.map(review => '<article class="review-card"><div class="workspace-header"><strong>@' + esc(review.author || 'player') + '</strong>' + stars(review.rating) + '</div>' +
      '<p>' + esc(review.text) + '</p><div class="review-meta"><span>Version ' + esc(review.version || 'Unrecorded') + '</span><span>Week ' +
      Math.max(1, count(review.week) || Math.floor(nonnegative(review.day) / 7) + 1) + '</span></div></article>').join('') :
      empty(state.ph === 3 ? 'Waiting for player reviews' : 'Your game is not live yet', state.ph === 3 ?
        'Reviews will appear as players experience your released game and future updates.' : 'Launch your game to start collecting ratings and reviews.')) + '</div></section>';
}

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
  return '<header class="workspace-header"><div><h2>📱 Social</h2><p class="mu">Follow player reactions, reviews and your game’s release history.</p></div></header>' +
    '<nav class="subnav" aria-label="Social views">' + SOCIAL_TABS.map(([key, label]) =>
      '<button id="social-tab-' + key + '" class="bt subnav-button' + (key === active ? ' on' : '') + '"' +
      (key === active ? ' aria-current="page"' : '') + ' onclick="selectSocialTab(\'' + key + '\')">' + label + '</button>').join('') + '</nav>' +
    '<div id="social-panel" role="region" aria-labelledby="social-tab-' + active + '">' +
    (active === 'reviews' ? playerReviews(state) : active === 'history' ? versionHistory(state) : socialMedia(state)) + '</div>';
}

export { socialScreen };
