import { runtime } from './state.js';
import { esc } from './utils.js';
import { playerEconomySummary, setPlayerEconomyPolicy } from './player-economy.js';
import { PACK_TIERS, economyPacksOf, availablePacks, configureEconomyPacks } from './economy-packs.js';
import { R, hud, modal } from './ui.js';
import { gachaResultsScreen } from './gacha-results-ui.js';

const number = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const count = (value, digits = 0) => number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
const dollars = value => '$' + number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = value => (value > 0 ? '+' : '') + value;
const gameDay = day => 'Week ' + (Math.floor(number(day) / 7) + 1) + ', day ' + (Math.floor(number(day)) % 7 + 1);
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';

function packCards(state) {
  const currency = state.gacha?.currency || 'currency', cost = state.gacha?.cost;
  const packs = availablePacks(state, cost, state.gacha?.access);
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>1. Microtransaction packs</h3>' +
    '<p class="mu">Choose each offer’s price, amount and availability. Purchases use player budgets and preserve unspent paid balances.</p></div>' +
    '<button class="bt on" onclick="openEconomyPacks()">Configure packs</button></div>' +
    '<div class="economy-pack-grid">' + packs.map(pack => {
      const equivalent = Number.isInteger(cost) && cost > 0
        ? state.gacha?.access === 'Tickets only' ? pack.tickets + ' ticket(s)' : (pack.units / cost).toFixed(1) + ' pulls'
        : 'Pull cost not configured';
      return '<article class="config-frame economy-pack-card"><div class="workspace-header"><h4>' + esc(pack.name) + '</h4>' +
        '<span class="research-status ' + (pack.enabled ? 'ok' : '') + '">' + (pack.enabled ? 'Enabled' : 'Disabled') + '</span></div>' +
        '<strong>' + dollars(pack.priceCents / 100) + '</strong><p><b>' + count(pack.units) + ' ' +
        esc(currency) + '</b></p><small class="mu">' + esc(equivalent) + '</small>' +
        (pack.enabled && state.gacha?.access === 'Tickets only' && !pack.purchasable ?
          '<p class="bad">Too small to grant one full ticket. Increase the quantity.</p>' : '') + '</article>';
    }).join('') + '</div>' +
    '<p class="mu">The simulation chooses affordable enabled offers when a player needs currency. Shop changes affect future purchases only, not saved wallets or past sales.</p></section>';
}

function gachaPricingCard(state) {
  const g = state.gacha, configured = !!g, production = state.ph === 1;
  const summary = configured ? '<div class="workspace-stats">' +
    metric('Currency / pull', count(g.cost) + ' ' + esc(g.currency)) +
    metric('5★ base rate', count(g.rate, 2) + '%') +
    metric('4★ base rate', count(g.mid, 2) + '%') +
    metric('Hard pity', g.pity ? count(g.pity) + ' pulls' : 'None') + '</div>' +
    '<p class="mu">Featured share: ' + count(g.featured, 1) + '%. Pull access: ' + esc(g.access) +
    '. These values are shared directly with the Gacha pipeline and live player wallets.</p>' :
    '<p class="mu">Choose currency, pull cost, rarity rates and guarantees together when designing the Gacha system.</p>';
  const action = production && !configured ?
    '<button class="bt on" onclick="gachaConfig()">Configure pull cost and rates in Gacha</button>' :
    '<button class="bt" onclick="selectDevelopmentTab(\'gacha\')">Open Gacha development</button>';
  const locking = configured ? '<p class="mu">Core gacha rules are locked after system approval, just like completed development stages. The shop packs remain editable.</p>' :
    state.ph === 0 ? '<p class="mu">Gacha design unlocks when production begins.</p>' : '';
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>2. Pull cost and rarity rates</h3>' +
    '<p class="mu">One source of truth: the Gacha design also controls Economy pricing and banner outcomes.</p></div>' +
    action + '</div>' + summary + locking + '</section>';
}

function openEconomyPacks() {
  if (!runtime.S?.g) return false;
  const packs = economyPacksOf(runtime.S).packs, currency = runtime.S.gacha?.currency || 'currency';
  const body = '<div class="config-form"><p class="design-brief">Set the purchase price and contents for each predefined pack. Existing paid currency is never repriced.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Pack offers</legend>' +
    '<p class="config-caption">Enable at least one pack. Prices are USD-equivalent amounts in the simulation. Players must have enough spending allowance to buy an offer.</p>' +
    '<div class="economy-pack-editor-grid">' + PACK_TIERS.map((tier, i) => {
      const pack = packs[i];
      return '<div class="config-frame economy-pack-editor"><h4>' + esc(tier.name) + '</h4>' +
        '<div class="config-fields">' +
        '<label class="config-field"><span>Price (USD)</span><input id="pack-' + tier.id + '-price" type="number" min="0.99" max="99.99" step="0.01" value="' +
        (pack.priceCents / 100).toFixed(2) + '" oninput="refreshEconomyPacksQuote()"></label>' +
        '<label class="config-field"><span>' + esc(currency) + ' granted</span><input id="pack-' + tier.id + '-units" type="number" min="1" max="100000" step="1" value="' +
        pack.units + '" oninput="refreshEconomyPacksQuote()"></label></div>' +
        '<label class="design-option"><input type="checkbox" id="pack-' + tier.id + '-enabled"' + (pack.enabled ? ' checked' : '') +
        ' onchange="refreshEconomyPacksQuote()"><span class="design-option-body"><b>Offer this pack</b><span class="design-description">Disabled packs are excluded from future purchases.</span></span></label></div>';
    }).join('') + '</div></fieldset>' +
    '<section class="design-quote config-summary" aria-label="Shop offer preview"><h3>Shop preview</h3><p id="economy-pack-preview" class="mu">Changes affect future simulated purchases only.</p>' +
    '<p class="mu">Earned-only gacha does not sell packs. Ticket-only gacha converts the displayed currency amount into full tickets at the configured pull cost.</p>' +
    '<p id="economy-pack-error" class="bad" role="alert" hidden></p></section></div>';
  modal('Microtransaction packs', body,
    [['Save packs', saveEconomyPacks], ['Cancel', () => {}]], 'design-dialog config-dialog');
  refreshEconomyPacksQuote();
  return true;
}
function readEconomyPacks() {
  return PACK_TIERS.map(tier => {
    const price = document.querySelector('#pack-' + tier.id + '-price')?.value?.trim() || '',
      units = document.querySelector('#pack-' + tier.id + '-units')?.value?.trim() || '';
    const cents = /^\\d+(?:\\.\\d{1,2})?$/.test(price) ? Math.round(Number(price) * 100) : NaN;
    return { id: tier.id, priceCents: cents,
      units: /^\\d+$/.test(units) ? Number(units) : NaN,
      enabled: document.querySelector('#pack-' + tier.id + '-enabled')?.checked === true };
  });
}
function refreshEconomyPacksQuote() {
  const node = document.querySelector('#economy-pack-preview');
  if (!node) return;
  const state = runtime.S, packs = readEconomyPacks();
  const result = packs.every(pack => Number.isSafeInteger(pack.priceCents) && pack.priceCents >= 99 &&
    pack.priceCents <= 9999 && Number.isSafeInteger(pack.units) && pack.units >= 1 &&
    pack.units <= 100000) && packs.some(pack => pack.enabled);
  node.textContent = result ? packs.filter(pack => pack.enabled).length + ' enabled offers · ' +
    packs.filter(pack => pack.enabled).map(pack => PACK_TIERS.find(tier => tier.id === pack.id).name +
      ': ' + dollars(pack.priceCents / 100) + ' / ' + count(pack.units) + ' ' +
      (state.gacha?.currency || 'currency')).join(' · ') :
    'Enable at least one pack; prices must be $0.99–$99.99 and quantities 1–100,000.';
  node.className = result ? 'mu' : 'bad';
}
function saveEconomyPacks() {
  const result = configureEconomyPacks(runtime.S, readEconomyPacks());
  if (!result.ok) {
    const error = document.querySelector('#economy-pack-error');
    if (error) { error.textContent = result.error; error.hidden = false; }
    return false;
  }
  runtime.S.ui ||= {};
  runtime.S.ui.economyMessage = 'Shop packs saved. Only future purchases use the new offers.';
  runtime.S.ui.economyError = '';
  R(); hud();
  return true;
}

function profileCards(summary, currency) {
  return '<section class="c"><h3>Spending profiles</h3><p class="mu">These fixed shares, activity assumptions and spending allowances are simulation presets. Each profile uses ' + count(summary.sampleSize / summary.profiles.length) + ' representative wallets. '
    + 'Purchase allowance accrues daily, carries forward when unused and stops at seven days of that profile’s daily allowance.</p><div class="economy-profile-grid">' +
    summary.profiles.map(profile => '<article class="config-frame economy-profile"><h4>' + esc(profile.name) + '</h4><p class="mu">' + count(profile.share * 100, 1) +
      '% of the simulated population · ' + count(profile.sampleWallets) + ' sample wallets · ' + count(profile.representedPlayers, 1) + ' estimated players</p>' +
      '<div class="m">' + metric('Daily allowance / wallet', dollars(profile.dailyBudgetAccrual)) + metric('7-day allowance cap / wallet', dollars(profile.weeklyBudgetCap)) + '</div>' +
      '<h5>Estimated population wallet balances</h5><div class="m">' + metric('Earned ' + currency, count(profile.balances.earned, 1)) +
      metric('Purchased ' + currency, count(profile.balances.paid, 1)) + metric('Earned tickets', count(profile.balances.earnedTickets, 1)) +
      metric('Purchased tickets', count(profile.balances.paidTickets, 1)) + '</div><p class="mu">Estimated unspent purchase allowance: <b>' + dollars(profile.balances.budget) + '</b></p>' +
      '<div class="economy-profile-report"><span>Latest purchase revenue <b>' + dollars(profile.today?.revenue) + '</b></span><span>Estimated pulls <b>' + count(profile.today?.pulls, 1) +
      '</b></span><span>Sample pulls <b>' + count(profile.today?.samplePulls) + '</b></span></div></article>').join('') + '</div></section>';
}

function bannerReport(summary) {
  const report = summary.today;
  if (!report) return '<section class="c empty-state"><h3>No spending report yet</h3><p>Live simulation days will record login rewards, wallet purchases and funded pulls. Configure rewards now and review the results after launch.</p></section>';
  const rows = Array.isArray(report.byBanner) ? report.byBanner : [];
  return '<section class="c"><div class="workspace-header"><div><h3>Latest spending report</h3><p class="mu">' + gameDay(report.day) + ' · policy used: ' +
    esc(summary.policies.find(policy => policy.id === report.policy)?.name || report.policy) + '</p></div></div><div class="workspace-stats">' +
    metric('Purchase revenue (simulation)', dollars(report.revenue)) + metric('Estimated population pulls', count(report.pulls, 1)) + metric('Simulated sample pulls', count(report.samplePulls)) +
    metric('Estimated currency rewards', count(report.earnedCurrency, 1)) + metric('Estimated ticket rewards', count(report.earnedTickets, 1)) + '</div>' +
    (rows.length ? '<div class="economy-ledger-wrap"><table class="economy-ledger"><caption>Per-banner spending for the latest simulated day</caption><thead><tr><th scope="col">Banner</th><th scope="col">Type</th><th scope="col">Estimated pulls</th><th scope="col">Sample pulls</th><th scope="col">Purchase revenue</th><th scope="col">Currency bought (est.)</th><th scope="col">Tickets bought (est.)</th></tr></thead><tbody>' +
      rows.map(row => '<tr><th scope="row">' + esc(row.name || 'Banner #' + row.id) + '</th><td>' + esc(row.kind || 'Banner') + '</td><td>' + count(row.pulls, 1) + '</td><td>' +
        count(row.samplePulls) + '</td><td>' + dollars(row.revenue) + '</td><td>' + count(row.purchasedCurrency, 1) + '</td><td>' + count(row.purchasedTickets, 1) + '</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="mu">No banner spending was recorded for this day.</p>') +
    '<p class="mu">Sample pulls count actions performed by the representative wallets. Estimated population pulls and purchases apply profile weights; they are not separately simulated players.</p></section>';
}

function economyHistory(summary) {
  const history = [...summary.history].reverse();
  return '<section class="c"><h3>Spending history</h3><div class="workspace-stats">' + metric('Purchase revenue recorded', dollars(summary.totals.revenue)) +
    metric('Estimated pulls recorded', count(summary.totals.pulls, 1)) + metric('Sample pulls recorded', count(summary.totals.samplePulls)) + '</div>' +
    (history.length ? '<p class="mu">' + history.length + ' recorded day' + (history.length === 1 ? '' : 's') + ' shown, newest first. Up to 90 daily reports are retained; totals cover all recorded days.</p>' +
      '<div class="economy-ledger-wrap"><table class="economy-ledger"><caption>Saved daily economy reports</caption><thead><tr><th scope="col">Game day</th><th scope="col">Policy</th><th scope="col">Purchase revenue</th><th scope="col">Estimated pulls</th><th scope="col">Sample pulls</th><th scope="col">Earned currency / tickets (est.)</th><th scope="col">Purchased currency / tickets (est.)</th></tr></thead><tbody>' +
      history.map(day => '<tr><th scope="row">' + gameDay(day.day) + '</th><td>' + esc(summary.policies.find(policy => policy.id === day.policy)?.name || day.policy || 'Unrecorded') +
        '</td><td>' + dollars(day.revenue) + '</td><td>' + count(day.pulls, 1) + '</td><td>' + count(day.samplePulls) + '</td><td>' + count(day.earnedCurrency, 1) + ' / ' +
        count(day.earnedTickets, 1) + '</td><td>' + count(day.purchasedCurrency, 1) + ' / ' + count(day.purchasedTickets, 1) + '</td></tr>').join('') + '</tbody></table></div>' :
      '<p class="mu">No daily economy history has been recorded yet.</p>') + '</section>';
}

function economyScreen() {
  const state = runtime.S;
  if (!state?.g) return '<section class="c empty-state"><h3>Create a game to plan its economy</h3><p>Create your game to configure purchase packs and the Gacha pull system.</p><button class="bt" onclick="setup()">Create game</button></section>';
  const summary = playerEconomySummary(state), currency = state.gacha?.currency || 'currency';
  return '<header class="workspace-header"><div><h2>Player economy</h2><p class="mu">Two configuration areas: microtransaction packs and the shared Gacha pull cost and rates.</p></div></header>' +
    (state.ui?.economyError ? '<p class="bad" role="alert">' + esc(state.ui.economyError) + '</p>' : '') +
    (state.ui?.economyMessage ? '<p class="ok" role="status">' + esc(state.ui.economyMessage) + '</p>' : '') +
    packCards(state) + gachaPricingCard(state) +
    '<details class="c economy-reports" data-detail-key="economy:reports"><summary><b>Automatic player simulation and reports</b> <span class="mu">· read-only</span></summary>' +
    '<p class="mu">Rewards and player spending profiles are fixed simulation assumptions, not player-configurable settings. ' +
    'Legacy saves retain their previously selected reward policy (' + esc(summary.policy.name) + '). ' +
    'Reports use ' + summary.sampleSize + ' representative wallets weighted to the player population.</p>' +
    '<div class="workspace-stats">' + metric('Representative wallets', count(summary.sampleSize)) +
    metric('Game population represented', count(summary.population, 1)) +
    metric('Purchase revenue recorded', dollars(summary.totals.revenue)) +
    metric('Estimated pulls recorded', count(summary.totals.pulls, 1)) + '</div>' +
    '<section class="c"><h3>Estimated player wallet balances</h3><div class="workspace-stats">' +
    metric('Earned ' + currency, count(summary.balance.earned, 1)) +
    metric('Purchased ' + currency, count(summary.balance.paid, 1)) +
    metric('Earned tickets', count(summary.balance.earnedTickets, 1)) +
    metric('Purchased tickets', count(summary.balance.paidTickets, 1)) + '</div></section>' +
    bannerReport(summary) + gachaResultsScreen() + profileCards(summary, currency) + economyHistory(summary) + '</details>';
}
ts">' +
    metric('Currency / pull', count(g.cost) + ' ' + esc(g.currency)) +
    metric('5★ base rate', count(g.rate, 2) + '%') +
    metric('4★ base rate', count(g.mid, 2) + '%') +
    metric('Hard pity', g.pity ? count(g.pity) + ' pulls' : 'None') + '</div>' +
    '<p class="mu">Featured share: ' + count(g.featured, 1) + '%. Pull access: ' + esc(g.access) +
    '. These values are shared directly with the Gacha pipeline and live player wallets.</p>' :
    '<p class="mu">Choose currency, pull cost, rarity rates and guarantees together when designing the Gacha system.</p>';
  const action = production && !configured ?
    '<button class="bt on" onclick="gachaConfig()">Configure pull cost and rates in Gacha</button>' :
    '<button class="bt" onclick="selectDevelopmentTab(\'gacha\')">Open Gacha development</button>';
  const locking = configured ? '<p class="mu">Core gacha rules are locked after system approval, just like completed development stages. The shop packs remain editable.</p>' :
    state.ph === 0 ? '<p class="mu">Gacha design unlocks when production begins.</p>' : '';
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>2. Pull cost and rarity rates</h3>' +
    '<p class="mu">One source of truth: the Gacha design also controls Economy pricing and banner outcomes.</p></div>' +
    action + '</div>' + summary + locking + '</section>';
}

function openEconomyPacks() {
  if (!runtime.S?.g) return false;
  const packs = economyPacksOf(runtime.S).packs, currency = runtime.S.gacha?.currency || 'currency';
  const body = '<div class="config-form"><p class="design-brief">Set the purchase price and contents for each predefined pack. Existing paid currency is never repriced.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Pack offers</legend>' +
    '<p class="config-caption">Enable at least one pack. Prices are USD-equivalent amounts in the simulation. Players must have enough spending allowance to buy an offer.</p>' +
    '<div class="economy-pack-editor-grid">' + PACK_TIERS.map((tier, i) => {
      const pack = packs[i];
      return '<div class="config-frame economy-pack-editor"><h4>' + esc(tier.name) + '</h4>' +
        '<div class="config-fields">' +
        '<label class="config-field"><span>Price (USD)</span><input id="pack-' + tier.id + '-price" type="number" min="0.99" max="99.99" step="0.01" value="' +
        (pack.priceCents / 100).toFixed(2) + '" oninput="refreshEconomyPacksQuote()"></label>' +
        '<label class="config-field"><span>' + esc(currency) + ' granted</span><input id="pack-' + tier.id + '-units" type="number" min="1" max="100000" step="1" value="' +
        pack.units + '" oninput="refreshEconomyPacksQuote()"></label></div>' +
        '<label class="design-option"><input type="checkbox" id="pack-' + tier.id + '-enabled"' + (pack.enabled ? ' checked' : '') +
        ' onchange="refreshEconomyPacksQuote()"><span class="design-option-body"><b>Offer this pack</b><span class="design-description">Disabled packs are excluded from future purchases.</span></span></label></div>';
    }).join('') + '</div></fieldset>' +
    '<section class="design-quote config-summary" aria-label="Shop offer preview"><h3>Shop preview</h3><p id="economy-pack-preview" class="mu">Changes affect future simulated purchases only.</p>' +
    '<p class="mu">Earned-only gacha does not sell packs. Ticket-only gacha converts the displayed currency amount into full tickets at the configured pull cost.</p>' +
    '<p id="economy-pack-error" class="bad" role="alert" hidden></p></section></div>';
  modal('Microtransaction packs', body,
    [['Save packs', saveEconomyPacks], ['Cancel', () => {}]], 'design-dialog config-dialog');
  refreshEconomyPacksQuote();
  return true;
}
function readEconomyPacks() {
  return PACK_TIERS.map(tier => {
    const price = document.querySelector('#pack-' + tier.id + '-price')?.value?.trim() || '',
      units = document.querySelector('#pack-' + tier.id + '-units')?.value?.trim() || '';
    const cents = /^\\d+(?:\\.\\d{1,2})?$/.test(price) ? Math.round(Number(price) * 100) : NaN;
    return { id: tier.id, priceCents: cents,
      units: /^\\d+$/.test(units) ? Number(units) : NaN,
      enabled: document.querySelector('#pack-' + tier.id + '-enabled')?.checked === true };
  });
}
function refreshEconomyPacksQuote() {
  const node = document.querySelector('#economy-pack-preview');
  if (!node) return;
  const state = runtime.S, packs = readEconomyPacks();
  const result = packs.every(pack => Number.isSafeInteger(pack.priceCents) && pack.priceCents >= 99 &&
    pack.priceCents <= 9999 && Number.isSafeInteger(pack.units) && pack.units >= 1 &&
    pack.units <= 100000) && packs.some(pack => pack.enabled);
  node.textContent = result ? packs.filter(pack => pack.enabled).length + ' enabled offers · ' +
    packs.filter(pack => pack.enabled).map(pack => PACK_TIERS.find(tier => tier.id === pack.id).name +
      ': ' + dollars(pack.priceCents / 100) + ' / ' + count(pack.units) + ' ' +
      (state.gacha?.currency || 'currency')).join(' · ') :
    'Enable at least one pack; prices must be $0.99–$99.99 and quantities 1–100,000.';
  node.className = result ? 'mu' : 'bad';
}
function saveEconomyPacks() {
  const result = configureEconomyPacks(runtime.S, readEconomyPacks());
  if (!result.ok) {
    const error = document.querySelector('#economy-pack-error');
    if (error) { error.textContent = result.error; error.hidden = false; }
    return false;
  }
  runtime.S.ui ||= {};
  runtime.S.ui.economyMessage = 'Shop packs saved. Only future purchases use the new offers.';
  runtime.S.ui.economyError = '';
  R(); hud();
  return true;
}

function profileCards(summary, currency) {
  return '<section class="c"><h3>Spending profiles</h3><p class="mu">These fixed shares, activity assumptions and spending allowances are simulation presets. Each profile uses ' + count(summary.sampleSize / summary.profiles.length) + ' representative wallets. '
    + 'Purchase allowance accrues daily, carries forward when unused and stops at seven days of that profile’s daily allowance.</p><div class="economy-profile-grid">' +
    summary.profiles.map(profile => '<article class="config-frame economy-profile"><h4>' + esc(profile.name) + '</h4><p class="mu">' + count(profile.share * 100, 1) +
      '% of the simulated population · ' + count(profile.sampleWallets) + ' sample wallets · ' + count(profile.representedPlayers, 1) + ' estimated players</p>' +
      '<div class="m">' + metric('Daily allowance / wallet', dollars(profile.dailyBudgetAccrual)) + metric('7-day allowance cap / wallet', dollars(profile.weeklyBudgetCap)) + '</div>' +
      '<h5>Estimated population wallet balances</h5><div class="m">' + metric('Earned ' + currency, count(profile.balances.earned, 1)) +
      metric('Purchased ' + currency, count(profile.balances.paid, 1)) + metric('Earned tickets', count(profile.balances.earnedTickets, 1)) +
      metric('Purchased tickets', count(profile.balances.paidTickets, 1)) + '</div><p class="mu">Estimated unspent purchase allowance: <b>' + dollars(profile.balances.budget) + '</b></p>' +
      '<div class="economy-profile-report"><span>Latest purchase revenue <b>' + dollars(profile.today?.revenue) + '</b></span><span>Estimated pulls <b>' + count(profile.today?.pulls, 1) +
      '</b></span><span>Sample pulls <b>' + count(profile.today?.samplePulls) + '</b></span></div></article>').join('') + '</div></section>';
}

function bannerReport(summary) {
  const report = summary.today;
  if (!report) return '<section class="c empty-state"><h3>No spending report yet</h3><p>Live simulation days will record login rewards, wallet purchases and funded pulls. Configure rewards now and review the results after launch.</p></section>';
  const rows = Array.isArray(report.byBanner) ? report.byBanner : [];
  return '<section class="c"><div class="workspace-header"><div><h3>Latest spending report</h3><p class="mu">' + gameDay(report.day) + ' · policy used: ' +
    esc(summary.policies.find(policy => policy.id === report.policy)?.name || report.policy) + '</p></div></div><div class="workspace-stats">' +
    metric('Purchase revenue (simulation)', dollars(report.revenue)) + metric('Estimated population pulls', count(report.pulls, 1)) + metric('Simulated sample pulls', count(report.samplePulls)) +
    metric('Estimated currency rewards', count(report.earnedCurrency, 1)) + metric('Estimated ticket rewards', count(report.earnedTickets, 1)) + '</div>' +
    (rows.length ? '<div class="economy-ledger-wrap"><table class="economy-ledger"><caption>Per-banner spending for the latest simulated day</caption><thead><tr><th scope="col">Banner</th><th scope="col">Type</th><th scope="col">Estimated pulls</th><th scope="col">Sample pulls</th><th scope="col">Purchase revenue</th><th scope="col">Currency bought (est.)</th><th scope="col">Tickets bought (est.)</th></tr></thead><tbody>' +
      rows.map(row => '<tr><th scope="row">' + esc(row.name || 'Banner #' + row.id) + '</th><td>' + esc(row.kind || 'Banner') + '</td><td>' + count(row.pulls, 1) + '</td><td>' +
        count(row.samplePulls) + '</td><td>' + dollars(row.revenue) + '</td><td>' + count(row.purchasedCurrency, 1) + '</td><td>' + count(row.purchasedTickets, 1) + '</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="mu">No banner spending was recorded for this day.</p>') +
    '<p class="mu">Sample pulls count actions performed by the representative wallets. Estimated population pulls and purchases apply profile weights; they are not separately simulated players.</p></section>';
}

function economyHistory(summary) {
  const history = [...summary.history].reverse();
  return '<section class="c"><h3>Spending history</h3><div class="workspace-stats">' + metric('Purchase revenue recorded', dollars(summary.totals.revenue)) +
    metric('Estimated pulls recorded', count(summary.totals.pulls, 1)) + metric('Sample pulls recorded', count(summary.totals.samplePulls)) + '</div>' +
    (history.length ? '<p class="mu">' + history.length + ' recorded day' + (history.length === 1 ? '' : 's') + ' shown, newest first. Up to 90 daily reports are retained; totals cover all recorded days.</p>' +
      '<div class="economy-ledger-wrap"><table class="economy-ledger"><caption>Saved daily economy reports</caption><thead><tr><th scope="col">Game day</th><th scope="col">Policy</th><th scope="col">Purchase revenue</th><th scope="col">Estimated pulls</th><th scope="col">Sample pulls</th><th scope="col">Earned currency / tickets (est.)</th><th scope="col">Purchased currency / tickets (est.)</th></tr></thead><tbody>' +
      history.map(day => '<tr><th scope="row">' + gameDay(day.day) + '</th><td>' + esc(summary.policies.find(policy => policy.id === day.policy)?.name || day.policy || 'Unrecorded') +
        '</td><td>' + dollars(day.revenue) + '</td><td>' + count(day.pulls, 1) + '</td><td>' + count(day.samplePulls) + '</td><td>' + count(day.earnedCurrency, 1) + ' / ' +
        count(day.earnedTickets, 1) + '</td><td>' + count(day.purchasedCurrency, 1) + ' / ' + count(day.purchasedTickets, 1) + '</td></tr>').join('') + '</tbody></table></div>' :
      '<p class="mu">No daily economy history has been recorded yet.</p>') + '</section>';
}

function economyScreen() {
  const state = runtime.S;
  if (!state?.g) return '<section class="c empty-state"><h3>Create a game to plan its economy</h3><p>Choose a game, then set login rewards and review the simulation’s spending profiles.</p><button class="bt" onclick="setup()">Create game</button></section>';
  const summary = playerEconomySummary(state), currency = state.gacha?.currency || 'currency';
  const access = state.gacha?.access, pullCost = Number.isFinite(state.gacha?.cost) && state.gacha.cost > 0 ? state.gacha.cost : null;
  const accessText = access === 'Tickets only' ? 'One ticket funds one pull. A new purchased ticket costs ' + dollars(Math.ceil((pullCost || 0) * 100 / summary.currencyPerDollar) / 100) +
    ' under the configured pull cost.' : access === 'Earned only' ? 'Only earned currency funds pulls. This access model does not generate paid currency purchases.' :
      access === 'Earned and purchased' ? 'Earned currency is spent first. Wallets can purchase a shortfall within their available spending allowance.' :
        'Configure currency, access and pull costs in Development → Gacha during production.';
  return '<header class="workspace-header"><div><h2>Player economy</h2><p class="mu">Tune login rewards and inspect simulated wallets, purchases and pull demand.</p></div></header>' +
    '<section class="c"><h3>How this simulation is measured</h3><p>Results use <b>' + summary.sampleSize + ' representative player wallets</b>, weighted to the game’s population. '
    + 'Sample actions are tracked directly; population balances, pulls and spending are estimates from those samples. The profile shares and budgets are game presets.</p>' +
    '<div class="workspace-stats">' + metric('Representative wallets', count(summary.sampleSize)) + metric('Game population represented', count(summary.population, 1)) +
    metric('Currency per simulated $1', count(summary.currencyPerDollar)) + metric('Configured cost / pull', pullCost == null ? 'Not configured' : count(pullCost) + ' ' + currency) + '</div>' +
    '<div class="config-frame"><b>Access: ' + esc(access || 'Not configured') + '</b><p class="mu">' + accessText + '</p>' +
    (state.ph !== 3 ? '<p class="mu">Player rewards and spending begin after launch. You can choose the reward policy now.</p>' : '') + '</div>' +
    (state.ui?.economyError ? '<p class="bad" role="alert">' + esc(state.ui.economyError) + '</p>' : '') +
    (state.ui?.economyMessage ? '<p class="ok" role="status">' + esc(state.ui.economyMessage) + '</p>' : '') + '</section>' +
    policyCards(summary, currency) + '<section class="c"><h3>Estimated population wallet balances</h3><p class="mu">Earned rewards and paid purchases remain separate. Balances are weighted estimates across the represented population.</p><div class="workspace-stats">' +
    metric('Earned ' + currency, count(summary.balance.earned, 1)) + metric('Purchased ' + currency, count(summary.balance.paid, 1)) +
    metric('Earned tickets', count(summary.balance.earnedTickets, 1)) + metric('Purchased tickets', count(summary.balance.paidTickets, 1)) + '</div></section>' +
    bannerReport(summary) + gachaResultsScreen() + profileCards(summary, currency) + economyHistory(summary);
}

function setEconomyPolicy(id) {
  const result = setPlayerEconomyPolicy(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.economyError = result.ok ? '' : result.error || 'This reward policy could not be selected.';
  runtime.S.ui.economyMessage = result.ok ? result.policy.name + ' selected. Future player logins use this reward policy.' : '';
  R(); hud();
  return result.ok;
}

export { economyScreen, openEconomyPacks, refreshEconomyPacksQuote, saveEconomyPacks, setEconomyPolicy };
