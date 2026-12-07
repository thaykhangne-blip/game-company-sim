import { esc } from './utils.js';
import { gameThemeLabel, gameMechanicsLabel } from './game-concept.js';
import { criticSnapshot } from './critic-model.js';

const color = value => value === 'positive' ? 'positive' :
  value === 'negative' ? 'negative' : 'mixed';
function criticPage(state) {
  const game = state.g || {}, snapshot = criticSnapshot(state, state.ui?.criticVersion);
  const logo = game.logo || '🎮';
  const name = game.n || 'Your next game';
  const header = '<div class="critic-site-header"><span class="critic-site-icon" aria-hidden="true">M</span>' +
    '<strong>Metacritic</strong><span class="critic-sim-label">Fictional critic simulation</span></div>' +
    '<div class="critic-content"><div class="critic-breadcrumb">Games › Role-playing › ' +
      esc(name) + '</div><section class="critic-game-header"><div class="critic-game-logo">' +
      esc(logo) + '</div><div><h2>' + esc(name) + '</h2><p>' +
      esc(gameThemeLabel(game)) + ' · ' + esc(gameMechanicsLabel(game)) + '</p>' +
      '<p>Reviewed by fictional game publications. Scores reflect recorded launch and update quality.</p></div></section>';
  if (!snapshot.released) return '<div class="critic-shell">' + header +
    '<section class="critic-empty"><h3>Not reviewed yet</h3>' +
    '<p>Launch your game to receive fictional critics’ scores and reviews. ' +
      'Each new release will also have its own review page.</p></section></div></div>';
  const latest = snapshot.versions.at(-1);
  const versions = snapshot.versions.slice().reverse().map(release =>
    '<button type="button" class="critic-version-option' +
      (release.version === snapshot.release.version ? ' on' : '') +
      '" aria-pressed="' + (release.version === snapshot.release.version) +
      '" onclick="changeCriticVersion(\'' + esc(release.version) + '\')">' +
      'v' + esc(release.version) + '</button>').join('');
  const user = snapshot.userScore == null ? '—' : snapshot.userScore.toFixed(1);
  const overall = '<section class="critic-overview"><div class="critic-score-card"><div class="critic-score-circle ' +
    color(snapshot.scoreClass) + '" role="img" aria-label="Metascore ' + snapshot.metascore +
    ' out of 100"><b>' + snapshot.metascore + '</b></div><div><h3>Metascore</h3>' +
    '<p>Based on ' + snapshot.reviews.length + ' simulated critic reviews</p>' +
    '<small>For version ' + esc(snapshot.release.version) + '</small></div></div>' +
    '<div class="critic-score-card"><div class="critic-user-circle" role="img" aria-label="' +
    (snapshot.userScore == null ? 'No user score yet' : 'User score ' + user + ' out of 10') +
    '"><b>' + user + '</b></div><div><h3>User score</h3><p>' +
    (snapshot.userCount ? snapshot.userCount + ' simulated player reviews' : 'Awaiting player reviews') +
    '</p><button type="button" class="critic-store-link" onclick="selectSocialTab(\'reviews\')">' +
    'Read App Store reviews</button></div></div></section>';
  const bars = '<div class="critic-verdict-bars" role="group" aria-label="Critic sentiment distribution">' +
    [['positive', snapshot.positive, 'Positive'], ['mixed', snapshot.mixed, 'Mixed'],
      ['negative', snapshot.negative, 'Negative']].map(([kind, count, label]) =>
      '<div><span>' + label + '</span><div class="critic-meter" role="progressbar" aria-label="' +
        label + ' reviews" aria-valuemin="0" aria-valuemax="' + snapshot.reviews.length +
        '" aria-valuenow="' + count + '"><i class="' + kind + '" style="width:' +
        (count / snapshot.reviews.length * 100).toFixed(1) + '%"></i></div><b>' +
        count + '</b></div>').join('') + '</div>';
  const reviews = snapshot.reviews.map(review => '<article class="critic-review-card">' +
    '<span class="critic-review-score ' + color(review.scoreClass) + '" aria-label="Score ' +
    review.score + ' out of 100">' + review.score + '</span><div><h4>' +
    esc(review.outlet) + '</h4><p>' + esc(review.excerpt) + '</p><small>' +
    esc(review.focus) + ' · Version ' + esc(review.version) +
    ' · Simulated critic</small></div></article>').join('');
  return '<div class="critic-shell">' + header +
    '<section class="critic-version-section"><div><h3>Reviews by version</h3>' +
    '<p class="mu">View the critics’ reaction to each released update.</p></div><div class="critic-version-picker">' +
      versions + '</div></section>' +
    '<section class="critic-release-heading"><div><small>VERSION ' +
      esc(snapshot.release.version) + (latest.version === snapshot.release.version ? ' · LATEST' : '') +
      '</small><h3>' + esc(snapshot.release.name) + '</h3><p>Released in week ' +
      (snapshot.release.week || Math.floor((snapshot.release.day || 0) / 7) + 1) +
      '</p></div><span class="critic-number-note">Critic scores / 100</span></section>' +
    overall + '<section class="critic-review-summary"><h3>Critic consensus</h3>' + bars +
      '<p>These are simulated reviews, not articles or ratings from real publications. ' +
      'Results are generated deterministically from the satisfaction snapshot recorded at each release.</p></section>' +
    '<section class="critic-reviews"><div class="critic-section-head"><h3>Critic reviews</h3>' +
    '<span>' + snapshot.reviews.length + ' reviews</span></div>' + reviews + '</section>' +
    '</div></div>';
}
export { criticPage };
