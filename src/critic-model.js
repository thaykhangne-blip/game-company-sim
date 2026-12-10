// Fictional critic aggregator: every score is reproducible from a saved release
// snapshot. No outside critics, real Metacritic data, RNG or API keys are used.
const CRITIC_OUTLETS = Object.freeze([
  { id: 'pixel-ledger', name: 'The Pixel Ledger', focus: 'combat', bias: 3 },
  { id: 'worlds-review', name: 'Worlds Review', focus: 'story', bias: 1 },
  { id: 'quest-signal', name: 'Quest Signal', focus: 'adventure', bias: -2 },
  { id: 'gamecraft-weekly', name: 'Gamecraft Weekly', focus: 'polish', bias: 4 },
  { id: 'console-current', name: 'Console Current', focus: 'systems', bias: -3 },
  { id: 'controller-culture', name: 'Controller Culture', focus: 'characters', bias: 0 },
  { id: 'the-save-point', name: 'The Save Point', focus: 'long-term play', bias: 2 }
]);
const scoreColor = score => score >= 75 ? 'positive' : score >= 50 ? 'mixed' : 'negative';
const bound = (v, a, b) => Math.max(a, Math.min(b, v));
const validVersion = value => typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value);
function hash(text) {
  let v = 2166136261;
  for (const character of String(text)) v = Math.imul(v ^ character.charCodeAt(0), 16777619);
  return v >>> 0;
}
function criticReview(release, outlet) {
  const mood = Number.isFinite(release.satisfaction) ? bound(release.satisfaction, 0, 100) : 60;
  const offset = hash(String(release.version) + ':' + outlet.id) % 21 - 10;
  const releaseBoost = ['feature', 'chapter', 'character'].includes(release.type) ? 3 :
    release.type === 'patch' ? 1 : 0;
  // A visibly unfinished release disappoints reviewers independently of
  // the studio's overall satisfaction rating. Above-average polish helps a
  // little, but low polish is penalized substantially more.
  const polishImpact = Number.isFinite(release.polishScore) ?
    Math.round((release.polishScore - 75) * (release.polishScore < 75 ? .32 : .10)) : 0;
  const score = bound(Math.round(mood * .68 + 19 + releaseBoost + outlet.bias + offset +
    polishImpact - (Number.isSafeInteger(release.reviewPenalty)?release.reviewPenalty:0)),18,98);
  const adjective = score >= 85 ? 'impressive' : score >= 70 ? 'rewarding' :
    score >= 55 ? 'promising' : 'uneven';
  const verdict = score >= 85 ? 'This release is a confident step forward.' :
    score >= 70 ? 'Its strengths outweigh its rough edges.' :
      score >= 55 ? 'There is plenty to enjoy, although polish is still needed.' :
        'The game needs more care before its ambitions fully land.';
  const review = {
    combat: 'The combat loop feels ' + adjective + ', with plenty of room for team strategy.',
    story: 'The world and its characters make this a ' + adjective + ' chapter of the experience.',
    adventure: 'The exploration and progression loop is ' + adjective + ' for returning players.',
    polish: 'Quality, presentation and stability make a ' + adjective + ' overall impression.',
    systems: 'Its systems and reward economy offer an ' + adjective + ' long-term proposition.',
    characters: 'Collecting heroes and building teams is a ' + adjective + ' part of the game.',
    'long-term play': 'There is a ' + adjective + ' reason to return for this version.'
  }[outlet.focus];
  return { id: outlet.id, outlet: outlet.name, focus: outlet.focus, score,
    scoreClass: scoreColor(score),
    excerpt: review + ' ' + verdict, version: release.version };
}
function criticSnapshot(state, requestedVersion) {
  const releases = (Array.isArray(state?.releases) ? state.releases : [])
    .filter(item => item && validVersion(item.version) && typeof item.name === 'string');
  const unique = releases.filter((release, index) =>
    releases.findIndex(item => item.version === release.version) === index);
  const latest = unique.at(-1);
  const selected = unique.find(release => release.version === requestedVersion) || latest;
  if (!selected) return { released: false, versions: [], reviews: [], metascore: null,
    userScore: null, userCount: 0, positive: 0, mixed: 0, negative: 0, release: null };
  const reviews = CRITIC_OUTLETS.map(outlet => criticReview(selected, outlet))
    .sort((a, b) => b.score - a.score || a.outlet.localeCompare(b.outlet));
  const metascore = Math.round(reviews.reduce((sum, review) => sum + review.score, 0) / reviews.length);
  const userReviews = (Array.isArray(state.reviews) ? state.reviews : [])
    .filter(review => review?.version === selected.version &&
      Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5);
  const userScore = userReviews.length ?
    Math.round(userReviews.reduce((sum, review) => sum + review.rating, 0) / userReviews.length * 20) / 10 : null;
  return {
    released: true, release: selected, metascore, userScore, userCount: userReviews.length,
    scoreClass: scoreColor(metascore),
    reviews, positive: reviews.filter(review => review.score >= 75).length,
    mixed: reviews.filter(review => review.score >= 50 && review.score < 75).length,
    negative: reviews.filter(review => review.score < 50).length,
    versions: unique.map(release => ({ version: release.version, name: release.name,
      day: release.day }))
  };
}
function setCriticVersion(state, version) {
  if (!state || !validVersion(version) || !criticSnapshot(state, version).versions.some(row => row.version === version))
    return false;
  state.ui ||= {};
  state.ui.criticVersion = version;
  return true;
}
export { CRITIC_OUTLETS, criticReview, criticSnapshot, setCriticVersion, scoreColor };
