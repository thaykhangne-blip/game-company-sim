import { runtime } from './state.js';
import { esc } from './utils.js';
import { playerEconomySummary, setPlayerEconomyPolicy } from './player-economy.js';
import { R, hud } from './ui.js';
import { gachaResultsScreen } from './gacha-results-ui.js';

const number = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const count = (value, digits = 0) => number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
const dollars = value => '$' + number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = value => (value > 0 ? '+' : '') + value;
const gameDay = day => 'Week ' + (Math.floor(number(day) / 7) + 1) + ', day ' + (Math.floor(number(day)) % 7 + 1);
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';

function policyCards(summary, currency) {
  return '<section class="c"><div class="workspace-header"><div><h3>Login reward policy</h3><p class="mu">Predefined simulation policies. Changes apply to future player logins.</p></div></div>' +
    '<div class="economy-policy-grid">' + summary.policies.map(policy => {
      const active = summary.policy.id === policy.id;
      const ticketReward = policy.dailyTickets === .5 ? '1 ticket every 2 logins' : count(policy.dailyTickets, 1) + ' ticket' + (policy.dailyTickets === 1 ? '' : 's') + ' per login';
      return '<article class="config-frame economy-policy' + (active ? ' is-active' : '') + '"><div class="workspace-header"><h4>' + esc(policy.name) + '</h4>' +
        (active ? '<span class="research-status ok">Selected</span>' : '') + '</div><p class="mu">' + esc(policy.description) + '</p>' +
        '<div class="m"><div><span class="mu">Currency access</span><b>' + count(policy.dailyCurrency) + '</b><small class="mu">' + esc(currency) + ' per login</small></div>' +
        '<div><span class="mu">Tickets only</span><b>' + (policy.dailyTickets === .5 ? '1 / 2' : count(policy.dailyTickets, 1)) + '</b><small class="mu">' + ticketReward + '</small></div></div>' +
        '<p class="' + (policy.satisfaction > 0 ? 'ok' : policy.satisfaction < 0 ? 'bad' : 'mu') + '">Reward satisfaction modifier: ' + signed(policy.satisfaction) + ' pts</p>' +
        '<button type="button" class="bt' + (active ? ' on' : '') + '" aria-pressed="' + active + '" onclick="setEconomyPolicy(\'' + policy.id + '\')">' +
        (active ? 'Selected: ' : 'Use ') + esc(policy.name.toLowerCase()) + '</button></article>';
    }).join('') + '</div><p class="mu">Currency and ticket rewards follow the current access model. Fractional ticket progress accumulates until a whole ticket can be granted.</p></section>';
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

export { economyScreen, setEconomyPolicy };
