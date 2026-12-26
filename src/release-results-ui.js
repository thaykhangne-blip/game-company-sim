import { technologySummary } from './game-technology.js';
import { runtime } from './state.js';
import { modal } from './ui.js';
import { esc } from './utils.js';
import { ASP } from './config.js';
import { MARKETING_CAMPAIGNS } from './marketing.js';
import { playerMovementCounts } from './live-analytics.js';

const num = value => Number.isFinite(value) ? value : 0;
const signed = value => (value > 0 ? '+' : '') + num(value).toFixed(1);
const round = value => Math.round(num(value)).toLocaleString('en-US');

function releaseResultMarkup(state, result) {
  const { plan, release } = result || {};
  const launching = release?.type === 'launch';
  if (!release || !launching && !plan) return '';
  const showName = launching || release.name !== 'Update ' + release.version;
  const opening = !launching && state.liveAnalytics?.eras.find(row=>row.key===release.key)?.opening;
  const movement = opening && playerMovementCounts(opening.newPlayers + opening.returningPlayers,
    opening.returningPlayers, opening.lostPlayers);
  const reviews = (state?.reviews || []).filter(review =>
    review.version === release.version && review.day === release.day).slice(0, 3);
  const rating = reviews.length ? (reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1) : null;
  const items = Array.isArray(plan?.contents) ? plan.contents.length :
    Array.isArray(plan?.contentKeys) ? plan.contentKeys.length : 0;
  const fixed = Array.isArray(plan?.fixedIssueIds) ? plan.fixedIssueIds.length : 0;
  const quality = ASP.reduce((total, [key]) =>
    total + Math.max(0, Math.min(5, num(state?.q?.[key]))), 0) / ASP.length;
  const technology=launching ? state?.launchTechnology||[] :
    (state?.updates||[]).filter(row=>row.technology && plan.contentKeys?.includes('u:'+row.id))
      .flatMap(row=>row.technology);
  const startingRoster = (state?.items || []).filter(item => item?.done && !item.releasePending).length;
  const startingBanners = (state?.bans || []).filter(banner =>
    banner?.s === release.week && ['standard', 'limited', 'weapon', 'beginner'].includes(banner.kind)).length;
  const campaign = MARKETING_CAMPAIGNS.find(entry =>
    entry.id === state?.marketingCampaign?.id) || MARKETING_CAMPAIGNS[state?.mk];
  const numbers = launching ? [
    ['Game quality', quality.toFixed(1) + '/5'],
    ['Launch satisfaction', num(release.satisfaction).toFixed(1) + '/100'],
    ['Starting players', round(release.players)],
    ['Starting roster', String(startingRoster)],
    ['Launch banners', String(startingBanners)],
    ['Marketing', campaign?.name || '—'],
    ...(state.watchChannel?.videos.some(video=>video.launch && video.premiered) ?
      [['Launch livestream','Premiered on Watch']] : []),
    ['Launch QA', state?.qa ? 'Passed' : '—'],
    ['Research earned', '+' + round(release.researchPoints || 0) + ' RP']
  ] : [
    ['Polish', Number.isFinite(release.polishScore) ? release.polishScore + '/100' : '—'],
    ...ASP.filter(([key])=>Number.isFinite(release.aspectFeatureGains?.[key]))
      .map(([key,name])=>[name+' · Features','+'+release.aspectFeatureGains[key].toFixed(2)+' quality']),
    ...(Number.isFinite(release.aspectQualityLoss) ?
      [['Quality per area', '−'+release.aspectQualityLoss.toFixed(1)+' after release']] : []),
    ['Satisfaction change', signed(release.satisfactionGain)],
    ['Current satisfaction', num(state.sat).toFixed(1) + '/100'],
    ['Current players', round(state.mau)],
    ...(movement ? [
      ['New players', round(movement.newPlayers)],
      ['Returning players', round(movement.returningPlayers)],
      ['Players lost', round(movement.lostPlayers)],
      ['Net player change', (movement.net>0?'+':'') + round(movement.net)]
    ] : []),
    ['New content', String(items)],
    ['Bugs fixed', String(fixed)],
    ['Research earned', '+' + round(release.researchPoints || 0) + ' RP'],
    ['Banners', String((plan.bannerIds || []).length)]
  ];
  return '<section class="release-result-screen" data-release-result="' + release.id + '">' +
    '<div class="release-result-hero"><span class="release-result-check" aria-hidden="true">✦</span>' +
    '<small>' + (launching ? 'LAUNCH DAY' : 'UPDATE RELEASED') + ' · WEEK ' + release.week + '</small>' +
    '<h3>v' + esc(release.version) + (showName ? ' · ' +
      (launching && state?.g?.logo ? esc(state.g.logo) + ' ' : '') + esc(release.name) : '') + '</h3>' +
    '<p>' + (launching ? 'Your game is live. Here are the launch results.' :
      'Your update is live. Here are the results.') + '</p></div>' +
    '<div class="release-result-stats">' +
    numbers.map(([label, value]) => '<div class="release-result-stat"><small>' + esc(label) +
      '</small><strong>' + esc(value) + '</strong></div>').join('') + '</div>' +
    (release.guideBonus ? '<p class="release-result-review">Includes +' + round(release.guideBonus) +
      ' RP for completing your guided launch.</p>' : '') +
    (technology.length?'<p class="release-result-review"><b>Technology</b> · '+
      esc(technologySummary(technology))+'</p>':'')+
    (rating ? '<p class="release-result-review">First player reviews: <b>' + rating + '/5 ★</b> (' +
      reviews.length + ' reviews)</p>' : '') +
    (release.livestream ? '<p class="release-result-review">Livestream audience: <b>' +
      round(release.livestreamViewers) + ' viewers</b></p>' : '') +
    '<p class="mu release-result-note">' +
    (launching ? 'See your first sales in Finance and player reactions in Social.' :
      'Banner sales and player reactions will appear in Finance as the update runs.') +
    '</p>' +
    '</section>';
}

function showReleaseResults(state, result, acknowledge=()=>{}) {
  if (!state?.g || !result?.ok || !result.release ||
      result.release.type !== 'launch' && !result.plan ||
      runtime.S !== state) return false;
  modal((result.release.type === 'launch' ? '🚀 Launch results' : '🚀 Release results') +
    (state.otherGame ? ' · '+esc(state.g.n) : ''),
    releaseResultMarkup(state, result),
    [['Continue', acknowledge]], 'release-result-dialog');
  return true;
}

export { releaseResultMarkup, showReleaseResults };
