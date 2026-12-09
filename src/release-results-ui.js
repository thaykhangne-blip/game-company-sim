import { runtime } from './state.js';
import { modal } from './ui.js';
import { esc, n } from './utils.js';

const num = value => Number.isFinite(value) ? value : 0;
const signed = value => (value > 0 ? '+' : '') + num(value).toFixed(1);
const round = value => Math.round(num(value)).toLocaleString('en-US');

function releaseResultMarkup(state, result) {
  const { plan, release } = result || {};
  if (!plan || !release) return '';
  const reviews = (state?.reviews || []).filter(review =>
    review.version === release.version && review.day === release.day).slice(0, 3);
  const rating = reviews.length ? (reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1) : null;
  const items = Array.isArray(plan.contents) ? plan.contents.length :
    Array.isArray(plan.contentKeys) ? plan.contentKeys.length : 0;
  const fixed = Array.isArray(plan.fixedIssueIds) ? plan.fixedIssueIds.length : 0;
  const numbers = [
    ['Polish', Number.isFinite(release.polishScore) ? release.polishScore + '/100' : '—'],
    ['Satisfaction change', signed(release.satisfactionGain)],
    ['Current satisfaction', num(state.sat).toFixed(1) + '/100'],
    ['Current players', round(state.mau)],
    ['New content', String(items)],
    ['Bugs fixed', String(fixed)],
    ['Research earned', '+' + round(release.researchPoints || 0) + ' RP'],
    ['Banners', String((plan.bannerIds || []).length)]
  ];
  return '<section class="release-result-screen" data-release-result="' + release.id + '">' +
    '<div class="release-result-hero"><span class="release-result-check" aria-hidden="true">✦</span>' +
    '<small>UPDATE RELEASED · WEEK ' + release.week + '</small>' +
    '<h3>v' + esc(release.version) + ' · ' + esc(release.name) + '</h3>' +
    '<p>Your update is live. Here are the results.</p></div>' +
    '<div class="release-result-stats">' +
    numbers.map(([label, value]) => '<div class="release-result-stat"><small>' + esc(label) +
      '</small><strong>' + esc(value) + '</strong></div>').join('') + '</div>' +
    (rating ? '<p class="release-result-review">First player reviews: <b>' + rating + '/5 ★</b> (' +
      reviews.length + ' reviews)</p>' : '') +
    (release.livestream ? '<p class="release-result-review">Livestream audience: <b>' +
      round(release.livestreamViewers) + ' viewers</b></p>' : '') +
    '<p class="mu release-result-note">Banner sales and player reactions will appear in Finance as the update runs.</p>' +
    '</section>';
}

function showReleaseResults(state, result) {
  if (!state?.g || !result?.ok || !result.plan || !result.release ||
      runtime.S !== state) return false;
  modal('🚀 Release results', releaseResultMarkup(state, result),
    [['Continue', () => {}]], 'release-result-dialog');
  return true;
}

export { releaseResultMarkup, showReleaseResults };
