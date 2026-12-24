import { itemArt } from './gacha-art.js';
import { runtime } from './state.js';
import { esc } from './utils.js';
import { gachaPullSummary, gachaPlayerResponse } from './gacha-pulls.js';
import { bars } from './ui.js';

const OUTCOMES = [
  ['pulls', 'All pulls'], ['rarity5', '5★ outcomes'], ['rarity4', '4★ outcomes'], ['rarity3', '3★ outcomes'],
  ['featured', 'Featured rewards'], ['pityHits', 'Hard-pity outcomes'], ['guaranteeHits', 'Featured-guarantee outcomes'],
  ['duplicates', 'Duplicate roster rewards'], ['materials', 'Universal material awards']
];
const KIND_NAMES = { standard: 'Standard', limited: 'Limited', weapon: 'Weapon', beginner: 'Beginner' };
const value = amount => Number.isFinite(amount) ? Math.max(0, amount) : 0;
const count = (amount, digits = 0) => value(amount).toLocaleString('en-US', { maximumFractionDigits: digits });
const money = amount => '$' + value(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gameDay = day => 'Week ' + (Math.floor(value(day) / 7) + 1) + ', day ' + (Math.floor(value(day)) % 7 + 1);
const metric = (label, amount) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(amount) + '</b></div>';

function outcomeTable(metrics, caption) {
  return '<div class="economy-ledger-wrap"><table class="economy-ledger" style="min-width:460px"><caption>' + esc(caption) + '</caption>' +
    '<thead><tr><th scope="col">Outcome</th><th scope="col" style="text-align:right">Actual sample count</th><th scope="col">Weighted population estimate</th></tr></thead><tbody>' +
    OUTCOMES.map(([key, label]) => '<tr><th scope="row">' + label + '</th><td style="text-align:right">' + count(metrics?.sample?.[key]) + '</td><td>' +
      count(metrics?.estimated?.[key], 1) + '</td></tr>').join('') + '</tbody></table></div>';
}

function receiptFlags(receipt) {
  const flags = [
    [receipt.featured, 'Featured'], [receipt.duplicate, 'Duplicate'], [receipt.pityHit, 'Hard pity'],
    [receipt.guaranteeHit, 'Featured guarantee'], [receipt.material, 'Universal materials']
  ].filter(([enabled]) => enabled).map(([, label]) => '<span class="design-effect">' + label + '</span>').join('');
  return flags ? '<div class="design-effects">' + flags + '</div>' : '';
}

function recentReceipts(state, summary) {
  const items = new Map((state.items || []).map(item => [item.id, item]));
  const recent = Array.isArray(summary.today?.recent) ? [...summary.today.recent].reverse() : [];
  const profiles = new Map((summary.today?.profiles || []).map(profile => [profile.id, profile.name]));
  return '<section class="c"><h3>Representative pull receipts</h3><p class="mu">Each receipt is one simulated sample roll. Its population weight shows how much it contributes to the estimates. '
    + 'The latest resolved day retains up to 40 receipts, shown newest first.</p>' +
    (recent.length ? '<div class="economy-ledger-wrap"><table class="economy-ledger"><caption>Sample receipts for ' + gameDay(summary.today.day) +
      '</caption><thead><tr><th scope="col">Sample wallet</th><th scope="col">Banner</th><th scope="col">Resolved reward</th><th scope="col">Pity before → after</th><th scope="col">Population weight</th></tr></thead><tbody>' +
      recent.map(receipt => '<tr><th scope="row">' + esc(receipt.walletId) + '<br><small class="mu">' + esc(profiles.get(receipt.profileId) || receipt.profileId) +
        '</small></th><td>' + esc(receipt.bannerName) + '<br><small class="mu">' + esc(KIND_NAMES[receipt.kind] || receipt.kind) + '</small></td><td style="text-align:left">' +
        itemArt(state,items.get(receipt.itemId)) + count(receipt.rarity) + '★ · ' + esc(receipt.itemName) + receiptFlags(receipt) + '</td><td>' + count(receipt.pityBefore) + ' → ' + count(receipt.pityAfter) +
        '</td><td>' + count(receipt.weight, 4) + '</td></tr>').join('') + '</tbody></table></div>' :
      '<p class="mu">No sample receipts are available yet. Funded player pulls will appear as live simulation days run.</p>') + '</section>';
}

function pityProgress(state, summary) {
  const threshold = value(state.gacha?.pity), tracking = summary.pity.filter(row => row.wallets > 0);
  return '<section class="c"><h3>Sample pity progress</h3><p class="mu">Saved counters are grouped by banner type. Wallet counts and guarantee flags are actual sample counts. '
    + 'Average and maximum progress describe those sampled wallets. The current hard-pity threshold is shown as a reference.</p>' +
    (tracking.length ? '<div class="workspace-grid">' + tracking.map(row => '<article class="config-frame"><h4>' + esc(KIND_NAMES[row.kind] || row.kind) +
      '</h4><div class="m">' + metric('Sample wallets with counters', count(row.wallets)) + metric('Average counter', count(row.average, 2)) +
      metric('Highest counter', count(row.maximum)) + metric('Wallets with saved guarantee', count(row.guaranteedWallets)) + '</div>' +
      (threshold > 0 ? '<p class="mu">Average progress toward the current ' + count(threshold) + '-pull hard pity</p>' + bars(row.average, threshold, 'sample-pity:' + row.kind) :
        '<p class="mu">Hard pity is currently disabled.</p>') + '</article>').join('') + '</div>' :
      '<p class="mu">Pity counters appear after representative wallets make funded pulls.</p>') +
    '<p class="mu">With carryover on, counters follow the matching banner type. With carryover off, a new banner starts its own counter. Saved guarantee flags apply only when the featured-guarantee rule is enabled.</p></section>';
}

function bannerTotals(summary) {
  const banners = Array.isArray(summary.byBanner) ? summary.byBanner : [];
  return '<section class="c"><h3>Per-banner outcome totals</h3><p class="mu">Recorded outcomes across all resolved days. Expand a banner to inspect each outcome category.</p>' +
    (banners.length ? banners.map(banner => '<details class="config-frame" data-detail-key="gacha-results:banner:' + esc(banner.id) + '" style="margin-top:10px"><summary><b>' + esc(banner.name || 'Banner #' + banner.id) + '</b> · ' +
      esc(KIND_NAMES[banner.kind] || banner.kind) + ' · ' + count(banner.sample?.pulls) + ' sample pulls / ' + count(banner.estimated?.pulls, 1) + ' estimated population pulls</summary>' +
      '<p class="mu">Purchase revenue associated with these funded orders: <b>' + money(banner.revenue) + '</b>.</p>' +
      outcomeTable(banner, 'Recorded outcomes for ' + (banner.name || 'Banner #' + banner.id)) + '</details>').join('') :
      '<p class="mu">No resolved banner outcomes have been recorded.</p>') + '</section>';
}

function playerResponse(state) {
  const response = gachaPlayerResponse(state);
  const satisfaction = response.satisfactionDelta;
  return '<section class="c"><h3>Player response to recent outcomes</h3><p class="mu">This is a fictional simulation rule based on the last ' +
    count(response.windowDays) + ' game days of resolved pulls. It affects future reception and purchase interest without changing the configured odds.</p>' +
    '<div class="workspace-stats">' + metric('Satisfaction modifier', (satisfaction >= 0 ? '+' : '') + satisfaction.toFixed(2) + ' pts') +
    metric('Future purchase interest', response.demandMultiplier.toFixed(3) + '×') + metric('Evidence weight', count(response.confidence * 100, 1) + '%') +
    metric('Actual sample pulls in window', count(response.samplePulls)) + '</div><p class="mu">Weighted population pull estimate in this window: <b>' +
    count(response.estimatedPulls, 1) + '</b>. Evidence reaches full weight at 100 actual sample pulls.</p>' +
    '<div class="config-frame"><h4>Outcome response formula</h4><p class="mu">' + esc(response.formula) + '</p>' +
    (response.samplePulls ? '' : '<p class="mu">No measured recent outcomes are available. The response is neutral until new pulls are resolved.</p>') + '</div></section>';
}

function gachaResultsScreen() {
  const state = runtime.S;
  if (!state?.g) return '<section class="c empty-state"><h3>Gacha results appear after game creation</h3><p>Funded player pulls will produce saved outcome reports after the game launches.</p></section>';
  const summary = gachaPullSummary(state), report = summary.today;
  const rules = state.gacha, rarity5 = value(rules?.rate), rarity4 = value(rules?.mid), rarity3 = Math.max(0, 100 - rarity5 - rarity4);
  const history = Array.isArray(summary.history) ? summary.history : [];
  return '<section class="c"><div class="workspace-header"><div><h2>Gacha outcomes</h2><p class="mu">Saved results from the representative player wallets.</p></div></div>' +
    '<p>' + esc(summary.method) + ' Sample counts are actual simulated rolls; weighted estimates describe the represented population.</p><div class="workspace-stats">' +
    metric('Representative wallet sample', count(summary.sampleSize)) + metric('Actual sample pulls recorded', count(summary.totals.sample.pulls)) +
    metric('Weighted population pull estimate', count(summary.totals.estimated.pulls, 1)) + metric('Daily reports retained', count(history.length)) + '</div>' +
    (rules ? '<div class="config-frame"><h3>Current gacha rules</h3><div class="m">' + metric('Base 5★ chance', count(rarity5, 2) + '%') + metric('Base 4★ chance', count(rarity4, 2) + '%') +
      metric('Base 3★ chance', count(rarity3, 2) + '%') + metric('Hard pity', rules.pity > 0 ? count(rules.pity) + ' pulls' : 'Disabled') +
      metric('Featured share', count(rules.featured, 2) + '%') + metric('Pity carryover', rules.carry === false ? 'Off' : 'On') +
      metric('Featured guarantee', rules.featuredGuarantee === true ? 'On' : 'Off') + '</div><p class="mu">These are the current configuration. Saved receipts keep the outcomes generated under the rules used for their own funded day.</p></div>' :
      '<p class="mu">Configure the gacha system during production to define the rules for future pulls.</p>') +
    '<p class="mu">' + esc(summary.materialRule) + '</p>' + (state.ph !== 3 ? '<p class="mu">Outcome generation begins after launch. This report does not perform pulls or spend player currency.</p>' : '') + '</section>' + playerResponse(state) +
    '<section class="c"><h3>Recorded outcome counts</h3>' + outcomeTable(summary.totals, 'All recorded resolved days: sample counts and weighted population estimates') +
    '<p class="mu">Rarity rows partition the pulls. Featured, pity, guarantee and duplicate flags can overlap on the same outcome.</p></section>' +
    (report ? '<details class="c" data-detail-key="gacha-results:latest"><summary>Latest resolved day · ' + gameDay(report.day) + ' · ' + count(report.sample?.pulls) + ' sample pulls</summary><div class="workspace-stats">' +
      metric('Actual sample pulls', count(report.sample?.pulls)) + metric('Weighted population pulls', count(report.estimated?.pulls, 1)) +
      metric('Associated purchase revenue', money(report.revenue)) + '</div>' + outcomeTable(report, 'Outcome counts for ' + gameDay(report.day)) + '</details>' :
      '<section class="c empty-state"><h3>No resolved pulls yet</h3><p>Player wallets must fund pulls on an eligible active banner before outcome reports are recorded.</p></section>') +
    bannerTotals(summary) + pityProgress(state, summary) + recentReceipts(state, summary);
}

export { gachaResultsScreen };
