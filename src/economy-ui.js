import { runtime } from './state.js';
import { esc } from './utils.js';
import { playerEconomySummary, setPlayerEconomyPolicy } from './player-economy.js';
import { PACK_TIERS, MAX_PACKS, MAX_PACK_NAME, economyPacksOf, availablePacks, configureEconomyPacks } from './economy-packs.js';
import { gachaCard } from './gacha.js';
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
    (state.ph === 3 ?
      '<button class="bt on" onclick="selectLiveTab(\'promotions\')">Open Live Shop</button>' :
      '<button class="bt on" onclick="openEconomyPacks()">Configure packs</button>') + '</div>' +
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
    '<p class="mu">' + (state.ph === 3 ?
      'Original Development packs are locked after launch. Discount them, or create and edit new Live packs in Live Operations → Promotion.' :
      'Add, remove, rename or disable offers (up to ' + MAX_PACKS + ' packs) before launch. Existing receipts always keep their historical price.') +
      '</p></section>';
}

function gachaPricingCard(state) {
  return '<section class="c workspace-panel economy-gacha"><div class="workspace-header"><div>' +
    '<h3>2. Gacha pull cost, rates and development</h3><p class="mu">Configure currency, single-pull cost, 4★ and 5★ rates, pity and featured guarantees here. ' +
    'Each subsequent Gacha production stage is configured and tracked here too.</p></div></div>' +
    (state.ph === 0 ? '<p class="mu">Begin production in Overview to approve the Gacha design.</p>' : '') +
    gachaCard(true) +
    (state.gacha ? '<p class="mu">Approved core rules are locked. Development pack designs lock at launch; Live packs are managed separately under Promotion.</p>' : '') +
    '</section>';
}

// The editor uses an unsaved draft, so adding/removing fields never touches cash,
// prior receipts, or saved packs until the user explicitly saves the whole list.
let packEditorSession = null;
const centsInput = value => /^[0-9]+(?:[.][0-9]{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : NaN;
const unitsInput = value => /^[0-9]+$/.test(value) ? Number(value) : NaN;

function capturePackDraft() {
  if (!packEditorSession) return [];
  packEditorSession.packs = packEditorSession.packs.map(pack => {
    const field = suffix => document.querySelector('#pack-' + pack.id + '-' + suffix);
    return { ...pack, name: field('name')?.value ?? pack.name,
      price: field('price')?.value ?? pack.price, units: field('units')?.value ?? pack.units,
      enabled: field('enabled')?.checked ?? pack.enabled };
  });
  return packEditorSession.packs;
}
function packDraftValues() {
  return capturePackDraft().map(pack => ({
    id: pack.id, name: pack.name.trim(), priceCents: centsInput(pack.price.trim()),
    units: unitsInput(pack.units.trim()), enabled: pack.enabled
  }));
}
function packPreviewError(packs) {
  if (!packs.length) return 'Keep at least one pack.';
  if (packs.length > MAX_PACKS) return 'A maximum of ' + MAX_PACKS + ' packs is allowed.';
  if (!packs.some(pack => pack.enabled)) return 'Enable at least one pack.';
  if (new Set(packs.map(pack => pack.id)).size !== packs.length ||
      new Set(packs.map(pack => pack.name.toLowerCase())).size !== packs.length)
    return 'Each pack needs a unique name and identity.';
  if (packs.some(pack => !pack.name || pack.name.length > MAX_PACK_NAME ||
      !Number.isSafeInteger(pack.priceCents) || pack.priceCents < 99 || pack.priceCents > 9999 ||
      !Number.isSafeInteger(pack.units) || pack.units < 1 || pack.units > 100000))
    return 'Names must be 1–40 characters, prices $0.99–$99.99 and quantities 1–100,000.';
  return '';
}
function economyPackEditorCard(pack, currency, removable = true) {
  return '<article class="config-frame economy-pack-editor" data-pack-id="' + esc(pack.id) + '">' +
    '<div class="workspace-header"><h4>' + esc(pack.name || 'New pack') + '</h4>' +
    '<button type="button" class="bt economy-pack-remove" onclick="removeEconomyPack(\'' +
    pack.id + '\')"' + (removable ? '' : ' disabled') +
    ' aria-label="Remove ' + esc(pack.name || 'pack') + '">Remove</button></div>' +
    '<label class="config-field"><span>Pack name</span><input id="pack-' + pack.id +
    '-name" maxlength="' + MAX_PACK_NAME + '" value="' + esc(pack.name) +
    '" oninput="refreshEconomyPacksQuote()"></label>' +
    '<div class="config-fields">' +
    '<label class="config-field"><span>Price (USD)</span><input id="pack-' + pack.id +
    '-price" type="number" min="0.99" max="99.99" step="0.01" value="' +
    esc(pack.price) + '" oninput="refreshEconomyPacksQuote()"></label>' +
    '<label class="config-field"><span>' + esc(currency) +
    ' granted</span><input id="pack-' + pack.id +
    '-units" type="number" min="1" max="100000" step="1" value="' +
    esc(pack.units) + '" oninput="refreshEconomyPacksQuote()"></label></div>' +
    '<label class="design-option"><input type="checkbox" id="pack-' + pack.id +
    '-enabled"' + (pack.enabled ? ' checked' : '') +
    ' onchange="refreshEconomyPacksQuote()"><span class="design-option-body">' +
    '<b>Offer this pack</b></span></label></article>';
}
function updateEconomyPackControls() {
  if (!packEditorSession) return;
  const count = document.querySelector('#economy-pack-count');
  if (count) count.textContent = String(packEditorSession.packs.length);
  const add = document.querySelector('#economy-pack-add');
  if (add) add.disabled = packEditorSession.packs.length >= MAX_PACKS;
  for (const remove of document.querySelectorAll('.economy-pack-remove') || [])
    remove.disabled = packEditorSession.packs.length <= 1;
}
function renderEconomyPacksEditor() {
  if (!packEditorSession) return false;
  const packs = packEditorSession.packs, currency = runtime.S.gacha?.currency || 'currency';
  const body = '<div class="config-form economy-pack-form">' +
    '<p class="design-brief">Customize the name, price, amount and availability of each microtransaction pack. ' +
    'Shop changes apply to future player purchases only.</p>' +
    '<fieldset class="config-frame economy-packs-fieldset">' +
    '<legend><span class="config-step">1</span> Shop packs (' +
    '<span id="economy-pack-count">' + packs.length + '</span> / ' + MAX_PACKS + ')</legend>' +
    '<p class="config-caption">Enable at least one offer. Pack prices use USD-equivalent amounts; existing player wallets keep their unspent purchases.</p>' +
    '<div id="economy-pack-editor-grid" class="economy-pack-editor-grid">' +
      packs.map(pack => economyPackEditorCard(pack, currency, packs.length > 1)).join('') +
    '</div><div class="workspace-actions economy-pack-editor-actions">' +
      '<button type="button" id="economy-pack-add" class="bt on" onclick="addEconomyPack()"' +
      (packs.length >= MAX_PACKS ? ' disabled' : '') + '>+ Add microtransaction pack</button>' +
      '<span class="mu">Up to ' + MAX_PACKS + ' offers</span></div></fieldset>' +
    '<section class="design-quote config-summary"><h3>Shop preview</h3>' +
    '<p id="economy-pack-preview" class="mu">Changes affect future purchases only.</p>' +
    '<p class="mu">Earned-only Gacha does not sell packs. Ticket-only Gacha converts whole pack quantities into tickets at the approved pull cost.</p>' +
    '<p id="economy-pack-error" class="bad" role="alert" hidden></p></section></div>';
  modal('Microtransaction packs', body, [['Save packs', saveEconomyPacks],
    ['Cancel', () => { packEditorSession = null; }]], 'design-dialog config-dialog economy-pack-dialog');
  refreshEconomyPacksQuote();
  return true;
}
function openEconomyPacks() {
  if (!runtime.S?.g || runtime.S.ph === 3) return false;
  const shop = economyPacksOf(runtime.S);
  packEditorSession = { nextId: shop.nextId, packs: shop.packs.map(pack => ({
    id: pack.id, name: pack.name, price: (pack.priceCents / 100).toFixed(2),
    units: String(pack.units), enabled: pack.enabled
  })) };
  return renderEconomyPacksEditor();
}
function addEconomyPack() {
  if (!packEditorSession || packEditorSession.packs.length >= MAX_PACKS) return false;
  capturePackDraft();
  const next = packEditorSession.nextId++, id = 'custom-' + next;
  const existing = new Set(packEditorSession.packs.map(pack => pack.name.trim().toLowerCase()));
  let number = next;
  while (existing.has(('New pack ' + number).toLowerCase())) number++;
  const pack = { id, name: 'New pack ' + number,
    price: '0.99', units: '160', enabled: true };
  packEditorSession.packs.push(pack);
  const grid = document.querySelector('#economy-pack-editor-grid');
  if (!grid?.insertAdjacentHTML) {
    // Non-browser test and legacy environments keep a working full renderer.
    renderEconomyPacksEditor();
    return true;
  }
  // Append one card without rebuilding the entire modal: preserve editing
  // focus, scroll position, text selection and unsaved changes in other packs.
  grid.insertAdjacentHTML('beforeend',
    economyPackEditorCard(pack, runtime.S.gacha?.currency || 'currency', true));
  updateEconomyPackControls();
  refreshEconomyPacksQuote();
  const card = document.querySelector('#pack-' + id + '-name')?.closest?.('.economy-pack-editor');
  card?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
  document.querySelector('#pack-' + id + '-name')?.focus?.({ preventScroll: true });
  return true;
}
function removeEconomyPack(id) {
  if (!packEditorSession || packEditorSession.packs.length <= 1 ||
      !packEditorSession.packs.some(pack => pack.id === id)) return false;
  capturePackDraft();
  packEditorSession.packs = packEditorSession.packs.filter(pack => pack.id !== id);
  const grid = document.querySelector('#economy-pack-editor-grid');
  if (!grid?.querySelector) {
    renderEconomyPacksEditor();
    return true;
  }
  // Only remove the targeted card; other inputs and the dialog scroll stay put.
  const card = [...grid.querySelectorAll('.economy-pack-editor')].find(element =>
    element.dataset.packId === id);
  if (card) card.remove();
  else {
    renderEconomyPacksEditor();
    return true;
  }
  updateEconomyPackControls();
  refreshEconomyPacksQuote();
  document.querySelector('#economy-pack-add')?.focus?.({ preventScroll: true });
  return true;
}
function refreshEconomyPacksQuote() {
  const packs = packDraftValues(), errorText = packPreviewError(packs);
  const node = document.querySelector('#economy-pack-preview');
  if (!node) return;
  node.textContent = errorText || packs.filter(pack => pack.enabled).length + ' enabled offers · ' +
    packs.filter(pack => pack.enabled).map(pack => pack.name + ': ' +
      dollars(pack.priceCents / 100) + ' / ' + count(pack.units) + ' ' +
      (runtime.S.gacha?.currency || 'currency')).join(' · ');
  node.className = errorText ? 'bad' : 'mu';
  const error = document.querySelector('#economy-pack-error');
  if (error && !errorText) { error.textContent = ''; error.hidden = true; }
}
function saveEconomyPacks() {
  if (!packEditorSession) return false;
  const packs = packDraftValues();
  const errorText = packPreviewError(packs);
  const result = errorText ? { ok: false, error: errorText } : configureEconomyPacks(runtime.S, packs);
  if (!result.ok) {
    const error = document.querySelector('#economy-pack-error');
    if (error) { error.textContent = result.error; error.hidden = false; }
    return false;
  }
  packEditorSession = null;
  runtime.S.ui ||= {};
  runtime.S.ui.economyMessage = 'Shop packs saved. Future purchases use the current lineup.';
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

function shopSalesReport(summary) {
  const rows = summary.today?.packSales || [];
  if (!rows.length) return '';
  return '<section class="c"><h3>Latest microtransaction pack sales</h3><div class="economy-ledger-wrap">' +
    '<table class="economy-ledger"><caption>Estimated population purchases; wallet sample sales are weighted to actual players</caption>' +
    '<thead><tr><th scope="col">Pack</th><th scope="col">Estimated purchases</th><th scope="col">Revenue</th><th scope="col">Currency granted</th><th scope="col">Tickets granted</th></tr></thead><tbody>' +
    rows.map(row => '<tr><th scope="row">' + esc(row.name || PACK_TIERS.find(tier => tier.id === row.id)?.name || row.id) +
      '</th><td>' + count(row.purchases, 1) + '</td><td>' + dollars(row.revenue) +
      '</td><td>' + count(row.units, 1) + '</td><td>' + count(row.tickets, 1) + '</td></tr>').join('') +
    '</tbody></table></div></section>';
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
    'Reports use ' + summary.sampleSize + ' representative player wallets weighted to the population.</p>' +
    '<div class="workspace-stats">' + metric('Representative wallets', count(summary.sampleSize)) +
    metric('Game population represented', count(summary.population, 1)) +
    metric('Purchase revenue recorded', dollars(summary.totals.revenue)) +
    metric('Estimated pulls recorded', count(summary.totals.pulls, 1)) + '</div>' +
    '<section class="c"><h3>Estimated player wallet balances</h3><div class="workspace-stats">' +
    metric('Earned ' + currency, count(summary.balance.earned, 1)) +
    metric('Purchased ' + currency, count(summary.balance.paid, 1)) +
    metric('Earned tickets', count(summary.balance.earnedTickets, 1)) +
    metric('Purchased tickets', count(summary.balance.paidTickets, 1)) + '</div></section>' +
    bannerReport(summary) + shopSalesReport(summary) + gachaResultsScreen() + profileCards(summary, currency) + economyHistory(summary) + '</details>';
}

function setEconomyPolicy(id) {
  const result = setPlayerEconomyPolicy(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.economyError = result.ok ? '' : result.error || 'This reward policy could not be selected.';
  runtime.S.ui.economyMessage = result.ok ? result.policy.name + ' selected. Future player logins use this reward policy.' : '';
  R(); hud();
  return result.ok;
}

export { economyScreen, openEconomyPacks, addEconomyPack, removeEconomyPack, refreshEconomyPacksQuote, saveEconomyPacks, setEconomyPolicy };
