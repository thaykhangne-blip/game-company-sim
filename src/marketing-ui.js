import { projectCash } from './company-resources.js';
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { MARKETING_CAMPAIGNS, quoteMarketingCampaign, commitMarketingCampaign, marketingSummary } from './marketing.js';
import { R, hud } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';
import { marketingActivityScreen } from './marketing-activity-ui.js';

const count = value => (Number.isFinite(value) ? Math.max(0, value) : 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';

function launchMarketingScreen() {
  const state = runtime.S;
  if (!state?.g) return '';
  const saved = marketingSummary(state);
  const stream=state.executivePlanning?.launch?.directives?.launchMarketing?.livestream?
    '<p class="mu">Watch livestream · '+(state.lw?'Launch week '+state.lw:'Follows the release week')+'</p>':'';
  if (saved.committed) {
    const campaign = saved.preset;
    return '<section class="c"><div class="workspace-header"><div><h3>Launch campaign</h3><p class="mu">' +
      (saved.legacy ? 'Your original campaign is unchanged.' : 'Your launch campaign is confirmed.') +
      '</p></div><span class="ok">Committed · locked</span></div><h4>' + esc(campaign?.name || saved.name) + '</h4>' + stream +
      (campaign ? '<p><b>Audience:</b> ' + esc(campaign.audience) + '</p><p><b>Creative:</b> ' + esc(campaign.creative) +
        '</p><p><b>Channel:</b> ' + esc(campaign.channel) + '</p>' : '') +
      '<div class="workspace-stats">' + metric('Campaign cost paid', $f(saved.cost)) + metric('Base campaign reach', count(saved.baseReach)) +
      metric('Committed fit', saved.fit.toFixed(2) + '×') + metric(state.ph === 3 ? 'Launch audience contribution' : 'Additional launch players', count(saved.launchPlayers)) +
      '</div></section>';
  }
  if (state.ph !== 2) return '<section class="c"><h3>Launch marketing</h3><p class="mu">Choose your launch campaign after production.</p></section>';
  return '<section class="c"><div class="workspace-header"><div><h3>Choose a launch campaign</h3></div></div>' +
    stream + inlineAdvisor('marketing') +
    (state.ui?.marketingError ? '<p class="bad" role="alert">' + esc(state.ui.marketingError) + '</p>' : '') +
    '<div class="workspace-grid">' +
    MARKETING_CAMPAIGNS.map(campaign => {
      const quote = quoteMarketingCampaign(state, campaign.id), affordable = quote.cost === 0 || projectCash(state) >= quote.cost;
      return '<article class="config-frame"><h4>' + esc(campaign.name) + '</h4><p><b>Audience:</b> ' + esc(campaign.audience) + '</p>' +
        '<p><b>Creative:</b> ' + esc(campaign.creative) + '</p><p><b>Channel:</b> ' + esc(campaign.channel) + '</p>' +
        '<div class="m">' + metric('Cost', $f(quote.cost)) + metric('Base reach', count(quote.baseReach)) + metric('Fit', quote.fit.toFixed(2) + '×') +
        metric('Additional launch players', count(quote.reach)) + '</div>' +
        (campaign.id === 'none' ? '<p class="mu">' + esc(quote.reason) + '</p>' : '<p class="mu">Game quality: ' + quote.quality.toFixed(2) +
          '/5 · roster coverage: ' + (quote.composition === null ? 'Not available' : count(quote.composition * 100) + '%') +
          ' · Audience: ' + (quote.genreMatch ? 'matching audience' : 'general audience') + '.</p>') +
        '<button type="button" class="bt' + (affordable ? ' on' : '') + '" onclick="selectMarketingCampaign(\'' + campaign.id + '\')"' +
        (affordable ? '' : ' disabled') + '>Commit ' + esc(campaign.name.toLowerCase()) + ' · ' + $f(quote.cost) + '</button></article>';
    }).join('') + '</div><details class="config-frame"><summary>How reach is calculated</summary><p class="mu">' +
      esc(quoteMarketingCampaign(state, 'community').formula) + '</p></details></section>';
}

function selectMarketingCampaign(id) {
  if (!runtime.S) return false;
  const result = commitMarketingCampaign(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.marketingError = result.ok ? '' : result.error || 'This campaign could not be committed.';
  R(); hud();
  return result.ok;
}

function marketingScreen() {
  // Campaign activities are available throughout development; the required
  // one-time launch campaign stays in Post-production and is shown first.
  return (runtime.S?.ph === 2 ? launchMarketingScreen() : '') + marketingActivityScreen();
}
export { marketingScreen, launchMarketingScreen, selectMarketingCampaign };
