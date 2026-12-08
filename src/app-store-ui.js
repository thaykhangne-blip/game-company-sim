import { helpTip } from './ui-help.js';
import { esc } from './utils.js';
import { currentGameVersion } from './releases.js';
import { gameThemeLabel, gameMechanicsLabel } from './game-concept.js';
import { reviewHeadline } from './social-model.js';
import { storeVersionHistory } from './store-version-history.js';

const finite = value => Number.isFinite(value) ? value : 0;
const amount = value => Math.max(0, Math.floor(finite(value)));
const gameTitle = state => state?.g?.n || 'Your next game';
const safeColor = value => /^#[a-fA-F0-9]{6}$/.test(value || '') ? value : '#7c5cff';
const stars = rating => {
  const score = Math.max(0, Math.min(5, Math.round(finite(rating))));
  return '<span class="review-stars" role="img" aria-label="' + score + ' out of 5 stars">' +
    '★'.repeat(score) + '☆'.repeat(5 - score) + '</span>';
};
function distributionMarkup(reviews) {
  return [5, 4, 3, 2, 1].map(rating => {
    const total = reviews.length;
    const count = reviews.filter(item => item.rating === rating).length;
    const width = total ? count / total * 100 : 0;
    return '<div class="review-distribution-row"><span>' + rating + ' ★</span>' +
      '<div class="bar" role="progressbar" aria-label="' + rating +
      '-star reviews" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' +
      count + '"><i style="width:' + width + '%"></i></div>' +
      '<span>' + count + '</span></div>';
  }).join('');
}
function screenshotPanels(state) {
  const theme = gameThemeLabel(state.g);
  const mechanics = gameMechanicsLabel(state.g);
  const screens = [
    { key: 'world', icon: '🏰', label: 'Explore your world', title: theme + ' awaits',
      detail: 'A whole new story to uncover', theme: 'world' },
    { key: 'combat', icon: '⚔️', label: 'Master your combat', title: mechanics,
      detail: 'Build your ultimate team', theme: 'combat' },
    { key: 'characters', icon: '🌟', label: 'Meet the cast', title: 'Legendary heroes',
      detail: 'Every character has a story', theme: 'characters' },
    { key: 'gacha', icon: '💎', label: 'Discover new rewards', title: 'Make every pull count',
      detail: 'Collect your favorites', theme: 'gacha' }
  ];
  return '<section class="store-section"><div class="store-section-head"><h3>Preview</h3>' +
    '<span>In-game concept previews</span></div>' +
    '<div class="store-screenshots" role="list" aria-label="Illustrative screenshots of game features">' +
    screens.map((s, index) => '<article class="store-screenshot store-screen-' + s.theme +
      '" role="listitem" aria-label="' + esc(s.label) + '"><div class="store-screen-top">' +
      '<span class="store-screen-dots">● ● ●</span><span>' + esc(gameTitle(state)) + '</span></div>' +
      '<div class="store-screen-art"><div class="store-orb orb-' + index + '"></div><span>' +
      s.icon + '</span></div><div class="store-screen-copy"><small>' + esc(s.label) +
      '</small><strong>' + esc(s.title) + '</strong><p>' + esc(s.detail) +
      '</p></div><div class="store-screen-foot"><span>✦</span><span>✦</span><span>✦</span></div></article>').join('') +
    '</div><p class="store-disclaimer">Illustrative in-game feature previews, not actual captured gameplay screenshots.</p></section>';
}
function latestUpdate(state) {
  const releases = (state.releases || []).filter(item => item && typeof item === 'object');
  const latest = releases.at(-1);
  if (!latest) return '<p class="store-empty-note">This game has not been released yet. Release notes will appear after launch.</p>';
  const notes = (Array.isArray(latest.notes) ? latest.notes : [latest.notes])
    .filter(note => typeof note === 'string' && note.trim()).slice(0, 5);
  return '<div class="store-update"><div class="store-update-meta"><b>Version ' +
    esc(latest.version || currentGameVersion(state)) + '</b><span>Week ' +
    amount(latest.week || Math.floor(finite(latest.day) / 7) + 1) + '</span></div>' +
    '<strong>' + esc(latest.name || 'Latest update') + '</strong>' +
    (notes.length ? '<ul>' + notes.map(note => '<li>' + esc(note) + '</li>').join('') + '</ul>' :
      '<p class="store-empty-note">New improvements and additional content.</p>') + '</div>';
}
function reviewCards(state, reviews) {
  const sort = state.ui?.storeReviewSort === 'highest' || state.ui?.storeReviewSort === 'lowest'
    ? state.ui.storeReviewSort : 'recent';
  const sorted = reviews.map((review, index) => ({ review, index })).sort((a, b) => {
    if (sort === 'highest') return b.review.rating - a.review.rating || b.review.day - a.review.day || a.index - b.index;
    if (sort === 'lowest') return a.review.rating - b.review.rating || b.review.day - a.review.day || a.index - b.index;
    return finite(b.review.day) - finite(a.review.day) || b.index - a.index;
  }).map(entry => entry.review);
  const select = '<div class="store-review-sort" role="group" aria-label="Sort player reviews">' +
    [['recent', 'Most recent'], ['highest', 'Highest rated'], ['lowest', 'Lowest rated']].map(([key, label]) =>
      '<button type="button" class="' + (sort === key ? 'selected' : '') +
      '" aria-pressed="' + (sort === key) + '" onclick="setStoreReviewSort(\'' + key +
      '\')">' + label + '</button>').join('') + '</div>';
  const items = sorted.map(review => {
    const week = Math.max(1, amount(review.week) || Math.floor(amount(review.day) / 7) + 1);
    return '<article class="store-review-card review-card"><div class="store-review-card-header"><div><h4>' +
      esc(reviewHeadline(review)) + '</h4>' + stars(review.rating) +
      '</div><span>Week ' + week + '</span></div><p>' + esc(review.text) + '</p>' +
      '<div class="review-meta"><span>by ' + esc(review.author || 'player') + '</span><span>Version ' +
      esc(review.version || 'Unrecorded') + '</span><span>Simulated review</span></div></article>';
  }).join('');
  const empty = state.ph === 3
    ? '<div class="empty-state"><h3>Waiting for player reviews</h3><p>Ratings appear when players experience new releases and as the live game progresses.</p></div>'
    : '<div class="empty-state"><h3>Not rated yet</h3><p>Launch your game to collect player ratings and reviews.</p></div>';
  return select + '<div class="review-list store-review-grid">' + (items || empty) + '</div>';
}
function storePage(state) {
  const game = state.g || {};
  const reviews = (Array.isArray(state.reviews) ? state.reviews : []).filter(item =>
    item && Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5);
  const total = reviews.length;
  const average = total ? reviews.reduce((sum, review) => sum + review.rating, 0) / total : 0;
  const current = currentGameVersion(state);
  const currentReviews = reviews.filter(review => review.version === current);
  const currentTotal = currentReviews.length;
  const currentAverage = currentTotal ? currentReviews.reduce((sum, review) => sum + review.rating, 0) / currentTotal : 0;
  const theme = gameThemeLabel(game), mechanics = gameMechanicsLabel(game);
  return '<div class="store-shell" style="--store-accent:' + safeColor(game.col) + '">' +
    '<div class="store-topbar"><div class="store-topbar-mark" aria-hidden="true">A</div><strong>App Store</strong>' +
    '<div class="store-search-faux" aria-hidden="true">⌕ &nbsp; Games</div>' +
    '<span class="store-sim-label">Fictional storefront</span></div>' +
    '<div class="store-content"><nav class="store-breadcrumb" aria-label="Store path">Games <span>›</span> Role Playing <span>›</span> ' +
      esc(gameTitle(state)) + '</nav>' +
    '<section class="store-product-hero"><div class="store-app-icon" aria-label="Game icon">' +
      esc(game.logo || '🎮') + '</div><div class="store-hero-copy"><h2>' + esc(gameTitle(state)) + '</h2>' +
      '<p>' + esc(theme) + ' · ' + esc(mechanics) + '</p>' +
      '<div class="store-publisher">Published by Your Studio</div>' +
      '<div class="store-download-row"><span class="store-get">' + (state.ph === 3 ? 'Available' : 'Coming Soon') +
      '</span><span>In-App Purchases</span></div></div></section>' +
    '<div class="store-highlights">' +
      '<div class="store-highlight"><small>RATINGS &amp; REVIEWS</small><strong>' +
        (total ? average.toFixed(1) : '—') + '</strong>' + (total ? stars(average) : '<span>Not yet rated</span>') + '</div>' +
      '<div class="store-highlight"><small>AGE RATING</small><strong>12+</strong><span>Fictional rating</span></div>' +
      '<div class="store-highlight"><small>CATEGORY</small><strong>RPG</strong><span>Role Playing</span></div>' +
      '<div class="store-highlight"><small>VERSION</small><strong>' + esc(current) + '</strong><span>Current release</span></div>' +
    '</div>' +
    '<div class="store-version-ratings"><div><small>OVERALL RATING</small><strong>' + (total ? average.toFixed(1) : '—') + ' ★</strong><span>' + total + ' ratings</span></div>' +
    '<div><small>CURRENT VERSION ' + esc(current) + '</small><strong>' + (currentTotal ? currentAverage.toFixed(1) : '—') + ' ★</strong><span>' + currentTotal + ' ratings since this release</span></div></div>' +
    screenshotPanels(state) +
    '<section class="store-section"><div class="store-section-head"><h3>What’s New</h3>' +
      '<button type="button" onclick="openStoreVersionHistory()">View all versions ›</button></div>' +
      latestUpdate(state) + '</section>' + storeVersionHistory(state) +
    '<section class="store-section"><div class="store-section-head"><h3>Ratings &amp; Reviews</h3>' +
      '<span>' + total + ' saved review' + (total === 1 ? '' : 's') + '</span></div>' +
      '<div class="store-rating-summary review-summary"><div><div class="review-rating">' +
        (total ? average.toFixed(1) : '—') + '</div><strong>out of 5</strong>' +
        '<p>' + (total ? total + ' saved reviews' : 'No ratings yet') + '</p></div>' +
        '<div class="review-distribution">' + distributionMarkup(reviews) + '</div></div>' +
      '<div class="store-feedback-disclaimer">Ratings and reviews are generated from simulated players and saved with the game. New player reviews and ratings appear when a launch or update is published.</div>' +
      reviewCards(state, reviews) + '</section>' +
    '<section class="store-section"><h3>App Privacy ' + helpTip('This is a simulated store listing. No real account or external app-store data is used.') + '</h3></section>' +
    '<section class="store-section store-information"><h3>Information</h3>' +
      '<div><span>Seller</span><strong>Your Studio</strong></div>' +
      '<div><span>Category</span><strong>Games · Role Playing</strong></div>' +
      '<div><span>World</span><strong>' + esc(theme) + '</strong></div>' +
      '<div><span>Gameplay</span><strong>' + esc(mechanics) + '</strong></div>' +
      '<div><span>Latest version</span><strong>' + esc(current) + '</strong></div>' +
      '<div><span>In-App Purchases</span><strong>Available after launch</strong></div></section>' +
    '</div></div>';
}
function setReviewSort(state, value) {
  if (!state?.ui || !['recent', 'highest', 'lowest'].includes(value)) return false;
  state.ui.storeReviewSort = value;
  return true;
}
export { storePage, setReviewSort };
