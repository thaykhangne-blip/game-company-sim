import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { MARKETING_CAMPAIGNS, quoteMarketingCampaign, commitMarketingCampaign, marketingSummary } from './marketing.js';
import { R, hud } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';

const count = value => (Number.isFinite(value) ? Math.max(0, value) : 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';

function marketingScreen() {
  const state = runtime.S;
  if (!state?.g) return '';
  const saved = marketingSummary(state);
  if (saved.committed) {
    const campaign = saved.preset;
    return '<section class="c"><div class="workspace-header"><div><h3>Launch campaign</h3><p class="mu">' +
      (saved.legacy ? 'This existing campaign retains its original cost and audience contribution.' : 'The selected package and quoted audience contribution are committed.') +
      '</p></div><span class="ok">Committed · locked</span></div><h4>' + esc(campaign?.name || saved.name) + '</h4>' +
      (campaign ? '<p><b>Audience:</b> ' + esc(campaign.audience) + '</p><p><b>Creative:</b> ' + esc(campaign.creative) +
        '</p><p><b>Channel:</b> ' + esc(campaign.channel) + '</p>' : '') +
      '<div class="workspace-stats">' + metric('Campaign cost paid', $f(saved.cost)) + metric('Base campaign reach', count(saved.baseReach)) +
      metric('Committed fit', saved.fit.toFixed(2) + '×') + metric(state.ph === 3 ? 'Launch audience contribution' : 'Additional launch players', count(saved.launchPlayers)) +
      '</div><p class="mu">The campaign contribution is added once when the game launches. It is separate from the normal launch audience and ongoing player retention.</p></section>';
  }
  if (state.ph !== 2) return '<section class="c"><h3>Launch marketing</h3><p class="mu">Campaign selection opens in post-production. Completed game quality, theme and available roster breadth determine each package’s audience fit.</p></section>';
  return '<section class="c"><div class="workspace-header"><div><h3>Choose a launch campaign</h3><p class="mu">Predefined audience, creative and channel packages. Prices and audience fit are fictional game presets.</p></div></div>' +
    inlineAdvisor('marketing') +
    (state.ui?.marketingError ? '<p class="bad" role="alert">' + esc(state.ui.marketingError) + '</p>' : '') +
    '<p>Review the completed game and roster before committing. Each package is paid once; its quoted reach and fit are saved for launch.</p><div class="workspace-grid">' +
    MARKETING_CAMPAIGNS.map(campaign => {
      const quote = quoteMarketingCampaign(state, campaign.id), affordable = quote.cost === 0 || state.cash >= quote.cost;
      return '<article class="config-frame"><h4>' + esc(campaign.name) + '</h4><p><b>Audience:</b> ' + esc(campaign.audience) + '</p>' +
        '<p><b>Creative:</b> ' + esc(campaign.creative) + '</p><p><b>Channel:</b> ' + esc(campaign.channel) + '</p>' +
        '<div class="m">' + metric('Cost', $f(quote.cost)) + metric('Base reach', count(quote.baseReach)) + metric('Fit', quote.fit.toFixed(2) + '×') +
        metric('Additional launch players', count(quote.reach)) + '</div>' +
        (campaign.id === 'none' ? '<p class="mu">' + esc(quote.reason) + '</p>' : '<p class="mu">Relevant completed quality: ' + quote.quality.toFixed(2) +
          '/5 · roster coverage: ' + (quote.composition === null ? 'neutral legacy reference' : count(quote.composition * 100) + '%') +
          ' · theme fit: ' + (quote.genreMatch ? 'matching audience' : 'general audience') + '.</p>') +
        '<button type="button" class="bt' + (affordable ? ' on' : '') + '" onclick="selectMarketingCampaign(\'' + campaign.id + '\')"' +
        (affordable ? '' : ' disabled') + '>Commit ' + esc(campaign.name.toLowerCase()) + ' · ' + $f(quote.cost) + '</button></article>';
    }).join('') + '</div><p class="mu">' + esc(quoteMarketingCampaign(state, 'community').formula) + '</p></section>';
}

function selectMarketingCampaign(id) {
  if (!runtime.S) return false;
  const result = commitMarketingCampaign(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.marketingError = result.ok ? '' : result.error || 'This campaign could not be committed.';
  R(); hud();
  return result.ok;
}

export { marketingScreen, selectMarketingCampaign };
