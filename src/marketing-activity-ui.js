import { runtime } from './state.js';
import { $f, esc } from './utils.js';
import { R, hud } from './ui.js';
import { MARKETING_ACTIVITIES, MARKETING_TYPES, marketingActivitiesStatus,
  quoteMarketingActivity, startMarketingActivity, releaseMarketingStatus } from './marketing-activities.js';

const phaseName = ['Pre-production', 'Production', 'Post-production', 'Live'];
const weekOf = day => Math.floor(day / 7) + 1;

function marketingActivityScreen(state = runtime.S) {
  if (!state?.g) return '';
  const summary = marketingActivitiesStatus(state);
  const plan = state.ph === 3 ? (state.releasePlans || []).find(plan =>
    ['draft','qa','ready'].includes(plan?.status)) : null;
  const releaseMarketing = releaseMarketingStatus(state, plan);
  const selected = MARKETING_TYPES.some(type => type.id === state.ui?.marketingType) ?
    state.ui.marketingType : 'all';
  const campaignRows = MARKETING_ACTIVITIES.filter(activity =>
    activity.phases.includes(state.ph) && (selected === 'all' || activity.type === selected));
  return (plan?.marketingRequired ?
    '<section class="c marketing-release-requirement" data-release-marketing-plan="' + plan.id +
    '"><div class="workspace-header"><div><h3>Release marketing · ' + esc(plan.name) +
    '</h3><p class="mu">Complete at least one campaign for this update before Release QA. ' +
    'Campaigns build hype gradually while the simulation runs.</p></div><span class="' +
    (releaseMarketing.ready ? 'ok' : 'mu') + '">' + esc(releaseMarketing.status) +
    '</span></div></section>' : '') +
    '<section class="c marketing-hype-panel" data-marketing-hype="true">' +
    '<div class="workspace-header"><div><h3>Public hype</h3>' +
    '<p class="mu">Social posts and campaigns build hype. It fades when you stop promoting.</p></div>' +
    '<span class="marketing-hype-score">' + summary.score.toFixed(0) + '<small>/100</small></span></div>' +
    '<div class="marketing-hype-track" role="progressbar" aria-label="Public hype" aria-valuenow="' +
    summary.score + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + summary.score + '%"></span></div>' +
    '<div class="marketing-hype-info"><span>' + summary.active.length +
    ' active campaign' + (summary.active.length === 1 ? '' : 's') + ' · ' +
    summary.freeSlots + ' open slot' + (summary.freeSlots === 1 ? '' : 's') + '</span>' +
    '<span>Ad fatigue: ' + Math.round(summary.fatigue * 100) + '%</span>' +
    '<span>Hype boosts launch interest, live player growth and spending.</span></div>' +
    (summary.fatigue >= .14 ? '<p class="mu">Repeated ads have less impact. Space out campaigns.</p>' : '') +
    (summary.expectations.risk >= .15 ?
      '<p class="bad">Players expect more from your game. Improve satisfaction before another big campaign.</p>' : '') +
    (summary.active.length ? '<div class="marketing-active-campaigns">' +
      summary.active.map(entry => {
        const activity = MARKETING_ACTIVITIES.find(row => row.id === entry.type);
        return '<div class="marketing-active-item" data-marketing-progress="' + entry.id + '">' +
          '<b>' + esc(activity?.name || entry.type) + '</b>' +
          '<span>' + entry.progress + '% complete · ' + entry.remainingDays +
            ' day' + (entry.remainingDays === 1 ? '' : 's') + ' left</span>' +
          '<div class="marketing-hype-track marketing-work-track" role="progressbar" ' +
            'aria-label="' + esc(activity?.name || entry.type) +
            ' campaign progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
            entry.progress + '"><span style="width:' + entry.progress + '%"></span></div>' +
          '<span>Hype built: +' + entry.delivered.toFixed(1) + ' / +' +
            entry.gain.toFixed(1) + '</span></div>';
      }).join('') + '</div>' : '<p class="mu">No campaign is running. Post on Social or choose an activity below.</p>') +
    (state.ui?.marketingActivityMessage ? '<p class="' + (state.ui.marketingActivityError ? 'bad' : 'ok') +
      '" role="status">' + esc(state.ui.marketingActivityMessage) + '</p>' : '') + '</section>' +
    '<section class="c marketing-activity-section"><div class="workspace-header"><div><h3>Marketing activities</h3>' +
    '<p class="mu">Choose an activity for your current game stage: ' + esc(phaseName[state.ph]) +
    '. Each campaign builds hype over time.</p></div></div>' +
    '<div class="marketing-type-filters" role="group" aria-label="Marketing types">' +
    MARKETING_TYPES.map(type => '<button type="button" class="bt' +
      (selected === type.id ? ' on' : '') + '" onclick="chooseMarketingType(\'' +
      type.id + '\')"' + (selected === type.id ? ' aria-pressed="true"' : ' aria-pressed="false"') +
      '>' + esc(type.name) + '</button>').join('') + '</div>' +
    '<div class="marketing-activity-grid">' + (campaignRows.length ? campaignRows.map(activity => {
      const quote = quoteMarketingActivity(state, activity.id);
      return '<article class="marketing-activity-card" data-marketing-activity="' + activity.id + '">' +
        '<div class="marketing-activity-heading"><h4>' + esc(activity.name) + '</h4>' +
        '<small>' + activity.days + ' days</small></div>' +
        '<p>' + esc(activity.description) + '</p>' +
        '<div class="marketing-activity-metrics"><span>Cost <b>' + $f(activity.cost) + '</b></span>' +
        '<span>Hype over ' + activity.days + ' days ' +
          (quote.ok ? '<b>up to +' + quote.gain.toFixed(1) + '</b>' :
          '<b>up to +' + activity.gain + '</b>') + '</span></div>' +
        '<button type="button" class="bt' + (quote.ok ? ' on' : '') +
        '" onclick="startMarketingCampaign(\'' + activity.id + '\')"' +
        (quote.ok ? '' : ' disabled') + '>Run campaign</button>' +
        (!quote.ok ? '<small class="marketing-activity-lock">' + esc(quote.error) + '</small>' : '') +
      '</article>';
    }).join('') : '<p class="mu">No activities in this category right now. Choose another type.</p>') + '</div>' +
    (summary.history.length ? '<details class="marketing-campaign-history"><summary>Previous campaigns (' +
      summary.history.length + ')</summary><div class="marketing-history-list">' +
      summary.history.slice(0, 12).map(entry => {
        const activity = MARKETING_ACTIVITIES.find(row => row.id === entry.type);
        return '<p>' + esc(activity?.name || entry.type) + ' · Week ' +
          weekOf(entry.day) + ' · ' + $f(entry.cost) + ' · +' +
          entry.gain.toFixed(1) + ' hype</p>';
      }).join('') + '</div></details>' : '') + '</section>';
}

function chooseMarketingType(type) {
  if (!runtime.S || !MARKETING_TYPES.some(item => item.id === type)) return false;
  runtime.S.ui ||= {};
  runtime.S.ui.marketingType = type;
  R();
  return true;
}
function startMarketingCampaign(id) {
  if (!runtime.S) return false;
  const result = startMarketingActivity(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.marketingActivityError = !result.ok;
  runtime.S.ui.marketingActivityMessage = result.ok ?
    result.activity.name + ' started. Hype builds over ' + result.days + ' days.' : result.error;
  R(); hud();
  return result.ok;
}

export { marketingActivityScreen, chooseMarketingType, startMarketingCampaign };
