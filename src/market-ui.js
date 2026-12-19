import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { dayYear, gameDate } from './finance-model.js';
import { MARKET_STUDIOS, marketTrend, studioRankings, gameRankings, competitorCalendar, marketPeriod } from './market-model.js';
import { currentGameVersion } from './releases.js';
import { rivalBanners, marketCompetition } from './market-competition.js';

const MARKET_TABS = [['ranking', 'Studio Ranking'], ['games', 'Game Ranking'], ['releases', 'Releases / updates'],
  ['banners', 'Rival banners'], ['trends', 'Consumer trends']];
const VIEW_OPTIONS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year']];
// Keep the simulation caveat accessible without making it compete with data.
const marketContextNote = (label, explanation) =>
  '<details class="market-context-note"><summary>' + esc(label) +
  '</summary><p>' + esc(explanation) + '</p></details>';
const themeName = name => ({
  fantasy: 'Fantasy', space: 'Space', urban: 'Urban', 'dark-fantasy': 'Dark fantasy'
})[name] || name || 'Not chosen';
function marketSharePanel(state) {
  const model = marketCompetition(state);
  const history = (state.market?.shareHistory || []).slice(-56);
  const peak = Math.max(1, model.sharePercent, ...history.map(point => point.share));
  const coordinates = history.map((point, index) =>
    [Math.round(12 + (history.length > 1 ? index / (history.length - 1) : .5) * 456),
      Math.round(98 - 83 * point.share / peak)]);
  const line = coordinates.map(([x,y],i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  return '<section class="c workspace-panel market-share-panel"><div class="workspace-header"><div>' +
    '<h3>Your market position' + (state.otherGame ? ' · ' + esc(state.g.n) : '') + '</h3></div>' +
    '<button type="button" class="bt" onclick="selectMarketTab(\'banners\')">View rival banners</button></div>' +
    '<div class="market-share-stats"><div><small>Audience share</small><strong>' +
      model.sharePercent.toFixed(2) + '%</strong></div>' +
      '<div><small>Audience rank</small><strong>#' + model.rank + ' of ' + model.rankTotal + '</strong></div>' +
      '<div><small>Competitive pressure</small><strong>' + model.level.toFixed(1) + ' / 8</strong></div></div>' +
    '<p class="market-footnote">Market maturity: ' + model.yearsLive.toFixed(1) + ' years live · ' +
    model.offensives.length + ' active rival offensives. ' +
    (model.releaseQuality?.impressive ? 'Your recent polished, substantial release is helping defend sales.' :
      'Rivals get tougher over time; small or rushed updates provide little sales protection.') +
    '</p>' +
    (coordinates.length > 1 ? '<div class="market-share-chart"><svg role="img" viewBox="0 0 480 120" ' +
      'aria-label="Market audience share over the last ' + history.length + ' recorded game days">' +
      '<path class="market-share-guide" d="M12 98 H468"/>' +
      '<path class="market-share-line" d="' + line + '" fill="none" stroke-width="2.7" ' +
      'stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<div class="market-share-chart-labels"><small>Day ' + (history[0].day + 1) +
      '</small><small>Day ' + (history.at(-1).day + 1) + '</small></div></div>' :
      '<p class="mu">The daily market share trend appears after your game has been live for two days.</p>') +
    '</section>';
}
function marketBanners(state) {
  const view = VIEW_OPTIONS.some(([id]) => state.ui?.marketView === id) ? state.ui.marketView : 'month';
  const today = state.d;
  const focus = Number.isSafeInteger(state.ui?.marketFocusDay) && state.ui.marketFocusDay >= 0 ?
    state.ui.marketFocusDay : today;
  const period = marketPeriod(view, focus), all = rivalBanners(period.from, period.to, today);
  const position = marketCompetition(state);
  const ownTheme = state.g?.theme;
  const limit = view === 'year' ? 30 : 100;
  const list = all.slice(0, limit);
  return '<section class="c workspace-panel market-calendar market-rival-banners"><div class="workspace-header">' +
    '<div><h3>Competing banner schedules</h3>' +
    '<p class="mu">Rival banners and reruns.</p></div>' +
    '<button type="button" class="bt" onclick="resetMarketPeriod()">Jump to today</button></div>' +
    '<div class="market-calendar-toolbar"><div class="market-view-switch" role="group" aria-label="Rival banner calendar view">' +
    VIEW_OPTIONS.map(([id,label]) => '<button type="button" class="bt ' + (id === view ? 'on' : '') +
      '" aria-pressed="' + (id === view) + '" onclick="setMarketView(\'' + id + '\')">' + label + '</button>').join('') +
    '</div><div class="market-period-navigation"><button type="button" class="bt" onclick="moveMarketPeriod(-1)"' +
    (period.from === 0 ? ' disabled' : '') + ' aria-label="Previous ' + view + '">‹</button>' +
    '<strong>' + esc(period.label) + '</strong>' +
    '<button type="button" class="bt" onclick="moveMarketPeriod(1)"' +
    (period.from > today + 2 * 336 ? ' disabled' : '') + ' aria-label="Next ' + view + '">›</button>' +
    '</div></div>' +
    '<div class="market-calendar-stats"><span>' + all.length + ' campaigns</span>' +
    '<span>' + all.filter(event => event.status === 'active').length + ' active</span>' +
    '<span>' + all.filter(event => ownTheme && event.theme === ownTheme).length +
      ' in your setting</span></div>' +
    (list.length ? '<div class="market-event-list">' + list.map(event =>
      '<article class="market-event market-rival-banner is-' + event.status + '">' +
      '<div class="market-event-date"><b>' + esc(gameDate(event.startDay)) + '</b>' +
        '<span>Through ' + esc(gameDate(event.endDay)) + '</span></div>' +
      '<div><h4>' + esc(event.title) + '</h4><p>' + esc(event.studio) + ' · ' + esc(event.game) +
      (ownTheme && event.theme === ownTheme ? ' · Competes for your setting' : '') + '</p></div>' +
      '<span class="market-event-kind">' + (event.status === 'active' ? '● Active · ' : '') +
      esc(event.kind === 'weapon' ? 'Weapon' : event.kind === 'special' ? 'Special' :
        event.kind === 'rerun' ? 'Rerun' : 'Limited') + '</span></article>').join('') + '</div>' :
      '<div class="empty-state"><p>No rival banner overlaps this period.</p></div>') +
    (all.length > limit ? '<p class="mu">Showing the first ' + limit + ' of ' + all.length +
      ' campaigns. Switch to Month for the full schedule.</p>' : '') +
    '<div class="market-competition-response"><h4>Suggested response</h4><p>' +
      esc(position.recommendation) + '</p>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'' +
      ((state.releasePlans || []).some(plan => plan.status === 'planning') ? 'releases' : 'overview') +
      '\')">Open Live Operations</button></div>' +
    '<p class="market-footnote">Rivals also run advertising, discount and exclusive-content offensives. ' +
      'See Consumer trends for current effects.</p></section>';
}
function marketCompetitionDetails(state) {
  const info = marketCompetition(state);
  const percentage = fraction => Math.round((1 - fraction) * 100);
  const threats = [...info.offensives].sort((a, b) => b.weight - a.weight).slice(0, 4);
  return '<section class="c workspace-panel market-competition-panel"><div class="workspace-header">' +
    '<div><h3>Competitive pressure</h3></div>' +
    '<span class="research-status">' + info.level.toFixed(1) + ' / 8 pressure</span></div>' +
    '<div class="market-share-stats"><div><small>Rival updates (14 days)</small><strong>' + info.launches.length + '</strong></div>' +
    '<div><small>Active rival banners</small><strong>' + info.banners.length + '</strong></div>' +
    '<div><small>Rival offensives</small><strong>' + info.offensives.length + '</strong></div>' +
    '<div><small>Defensive response</small><strong>' + Math.round(info.response * 100) + '%</strong></div></div>' +
    '<p class="mu">Estimated impact: <strong>' + percentage(info.acquisitionMultiplier) +
      '% fewer new players</strong>, <strong>' + Math.round((info.churnMultiplier - 1) * 100) +
      '% more churn</strong> and <strong>' + percentage(info.demandMultiplier) +
      '% weaker purchase demand</strong> from competition alone.</p>' +
    (threats.length ? '<div class="market-offensive-list" aria-label="Active rival moves">' +
      threats.map(row => '<span><b>' + esc(row.studio) + '</b> · ' +
        esc(row.title) + '</span>').join('') + '</div>' : '') +
    (info.nextOffensive ? '<p class="mu">Next rival move: <b>' + esc(info.nextOffensive.studio) +
      '</b> · ' + esc(info.nextOffensive.title) + ' · ' +
      esc(gameDate(info.nextOffensive.startDay)) + '</p>' : '') +
    (info.retaliation > 0 ? '<p class="mu">Rival counter-campaigns have intensified as your audience share has grown.</p>' : '') +
    (info.strongest ? '<p class="mu">Largest current competitor: <b>' +
      esc(info.strongest.studio) + '</b> · ' +
      esc(info.strongest.title) + ' · Estimated sales momentum ' +
      Math.round(info.strongest.momentum * 100) + '% of normal rival sales</p>' : '') +
    '<div class="market-competition-response"><h4>Suggested response</h4>' +
      '<p>' + esc(info.recommendation) + '</p>' +
      '<button type="button" class="bt" onclick="selectLiveTab(\'' +
      ((state.releasePlans || []).some(plan => plan.status === 'planning') ? 'releases' : 'overview') +
      '\')">Go to Live Operations</button></div></section>';
}
function marketRanking(state) {
  const currentYear = dayYear(state.d);
  const year = Number.isSafeInteger(state.ui?.marketRankingYear) && state.ui.marketRankingYear > 0 ?
    Math.min(currentYear, state.ui.marketRankingYear) : currentYear;
  const games = state.ui?.marketTab === 'games';
  const unit = games ? 'game' : 'studio';
  const rankings = games ? gameRankings(state,year) : studioRankings(state,year);
  const own = rankings.filter(row => row.player);
  const top = Math.max(1, ...rankings.map(row => row.revenue));
  const partial = own.some(row => row.partial);
  const positions = own.map(row => '#' + row.rank).join(' · ') || '—';
  const summary = games ? own.map(row =>
    '<div><small>' + esc(row.name) + '</small><strong>' + (partial ? '≥ ' : '') + $f(row.revenue) +
    '</strong><span>Rank #' + row.rank + '</span></div>').join('') :
    '<div><small>Your annual sales</small><strong>' + $f(own[0]?.revenue || 0) +
    '</strong><span>All released games</span></div>';
  return '<section class="c workspace-panel market-leaderboard"><div class="workspace-header"><div><h3>Yearly ' +
    unit + ' ranking</h3></div>' +
    '<div class="market-period-navigation"><button type="button" class="bt" onclick="setMarketRankingYear(' +
      (year - 1) + ')"' + (year <= 1 ? ' disabled' : '') + ' aria-label="Previous year">‹</button>' +
    '<b>Year ' + year + '</b><button type="button" class="bt" onclick="setMarketRankingYear(' +
      (year + 1) + ')"' + (year >= currentYear ? ' disabled' : '') +
    ' aria-label="Next year">›</button></div></div>' +
    '<div class="market-headline-stats">' +
      '<div><small>Your ' + (games ? 'games' : 'studio') + '</small><strong>' + positions +
      '</strong><span>' + (own.length ? 'out of ' + rankings.length + ' ' + unit + 's' : 'No releases yet') +
      '</span></div>' + summary +
      (!games || own.length < 2 ? '<div><small>Year status</small><strong>' +
        (year === currentYear ? 'In progress' : 'Completed') +
        '</strong><span>12 months per game year</span></div>' : '') + '</div>' +
    (partial ? '<p class="mu">Some older sales are only recorded for the studio. Game ranks use confirmed sales.</p>' : '') +
    '<div class="market-ranking-list" role="list" aria-label="' + (games ? 'Game' : 'Studio') + ' ranking by annual revenue">' +
    rankings.map(row => {
      const subtitle = games ? row.studio + ' · ' + themeName(row.theme) :
        row.player ? row.game || 'No releases yet' : row.game + ' · ' + themeName(row.theme);
      return '<article role="listitem" class="market-ranking-row ' + (row.player ? 'is-player' : '') +
        '"><span class="market-rank-number">' + row.rank + '</span><div class="market-rank-info"><b>' +
        esc(row.name) + (row.player ? ' · You' : '') + '</b><small>' + esc(subtitle) +
        '</small><div class="market-revenue-bar"><i data-motion-chart="market:rank:' +
        unit + ':' + year + ':' + esc(row.id) + '" data-motion-axis="width" style="width:' +
        Math.round(100 * row.revenue / top) + '%"></i></div></div><strong>' +
        (row.partial ? '≥ ' : '') + $f(row.revenue) + '</strong></article>';
    }).join('') + '</div>' +
    marketContextNote('About the simulated ranking',
      'Competitor revenue is generated inside this fictional simulation. ' +
      'Rankings use annual game sales before expenses. Studio totals combine all titles.') + '</section>' +
    (games ? '' : marketSharePanel(state));
}
function marketCalendar(state) {
  const view = VIEW_OPTIONS.some(([id]) => id === state.ui?.marketView) ? state.ui.marketView : 'month';
  const currentDay = state.d;
  const focus = Number.isSafeInteger(state.ui?.marketFocusDay) &&
    state.ui.marketFocusDay >= 0 ? state.ui.marketFocusDay : currentDay;
  const period = marketPeriod(view, focus);
  const events = competitorCalendar(period.from, period.to, currentDay);
  const past = events.filter(event => event.status === 'past').length;
  const today = events.filter(event => event.status === 'today').length;
  const upcoming = events.filter(event => event.status === 'upcoming').length;
  return '<section class="c workspace-panel market-calendar"><div class="workspace-header"><div><h3>Competitor releases &amp; updates ' + '' + '</h3>' +
    '</div>' +
    '<button type="button" class="bt" onclick="resetMarketPeriod()">Jump to today</button></div>' +
    '<div class="market-calendar-toolbar"><div class="market-view-switch" role="group" aria-label="Calendar view">' +
    VIEW_OPTIONS.map(([id, name]) => '<button type="button" class="bt ' + (view === id ? 'on' : '') +
      '" aria-pressed="' + (view === id) + '" onclick="setMarketView(\'' + id + '\')">' +
      name + '</button>').join('') +
    '</div><div class="market-period-navigation"><button type="button" class="bt" aria-label="Previous ' +
      view + '" onclick="moveMarketPeriod(-1)"' + (period.from === 0 ? ' disabled' : '') +
      '>‹</button><strong>' + esc(period.label) + '</strong>' +
    '<button type="button" class="bt" aria-label="Next ' + view +
      '" onclick="moveMarketPeriod(1)"' + (period.from > state.d + 2 * 336 ? ' disabled' : '') +
      '>›</button></div></div>' +
    '<div class="market-calendar-stats"><span>' + past + ' past</span><span>' +
      today + ' today</span><span>' + upcoming + ' upcoming</span></div>' +
    (events.length ? '<div class="market-event-list">' +
      events.map(event => '<article class="market-event is-' + event.status +
        '"><div class="market-event-date"><b>' + esc(gameDate(event.day)) +
        '</b><span>' + (event.status === 'today' ? 'Today' :
          event.status === 'past' ? 'Released' : 'Upcoming') +
        '</span></div><div><h4>' + esc(event.title) + '</h4><p>' +
        esc(event.studio) + ' · ' + esc(event.game) +
        '</p></div><span class="market-event-kind">' + esc(event.kind === 'major' ?
          'Expansion' : event.kind === 'story' ? 'Chapter' : event.kind === 'patch' ?
          'Patch' : event.kind === 'event' ? 'Event' : 'Feature') + '</span></article>').join('') +
      '</div>' : '<div class="empty-state"><p>No competitor updates are scheduled in this view. ' +
      'Try a different month or switch to Year.</p></div>') +
    '<p class="market-footnote">Rival updates are estimates.</p></section>';
}
function marketTrends(state) {
  const trend = marketTrend(state.d);
  const chosenTheme = state.g?.theme, chosenMechanics = state.g?.mechanics;
  const themeFit = chosenTheme === trend.theme, mechanicsFit = chosenMechanics === trend.mechanics;
  const audienceScore = (themeFit ? 50 : 20) + (mechanicsFit ? 50 : 20);
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>What players want right now ' + '' + '</h3>' +
    '</div>' +
    '<span class="research-status">Month ' + trend.month + ' · Year ' + trend.year + '</span></div>' +
    '<div class="market-trend-feature"><div class="market-trend-icon">✦</div><div>' +
      '<small>Most requested content</small><h3>' + esc(trend.contentLabel) + '</h3><p>' +
        esc(trend.contentReason) + '</p>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'' +
      ((state.releasePlans || []).some(plan => plan.status === 'planning') ? 'releases' : 'overview') +
      '\')">Plan a ' +
        esc(trend.content === 'patch' ? 'quality patch' : trend.content === 'event' ?
          'seasonal event' : trend.content === 'chapter' ? 'story chapter' : 'new feature') +
        '</button></div></div>' +
    '<div class="market-trend-grid"><article class="market-trend-card"><small>Popular setting</small>' +
      '<h4>' + esc(trend.themeLabel) + '</h4><p>' + esc(trend.themeReason) +
      '</p><span>' + (chosenTheme ? themeFit ? '✓ Matches your game theme' :
        'Different from your game’s theme' : 'Choose a theme in CEO Brief') + '</span></article>' +
      '<article class="market-trend-card"><small>Popular RPG playstyle</small><h4>' +
        esc(trend.mechanicsLabel) + '</h4><p>' + esc(trend.mechanicsReason) +
        '</p><span>' + (chosenMechanics ? mechanicsFit ? '✓ Matches your game mechanics' :
          'Different from your game’s mechanics' : 'Choose RPG mechanics in CEO Brief') +
        '</span></article></div>' +
    '<div class="market-trend-bottom"><div><h4>Audience fit of your game</h4>' +
      '<strong>' + audienceScore + ' / 100</strong>' +
      '<div class="market-revenue-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        audienceScore + '" aria-label="Game fit with current consumer interests"><i data-motion-chart="market:audience-fit" data-motion-axis="width" style="width:' +
        audienceScore + '%"></i></div><p class="mu">The game theme and combat style cannot change after production. Use new content to follow player trends.</p></div>' +
      '<div><h4>Looking ahead</h4><p>Next month’s likely request: <b>' +
      esc(trend.nextContentLabel) + '</b>.</p><button class="bt" onclick="selectLiveTab(\'releases\')">' +
      'Open release planner</button></div></div>' +
    marketContextNote('About these forecasts',
      trend.confidence + '. Trends change monthly and do not guarantee sales.') +
    '</section>' +
    marketCompetitionDetails(state);
}
function marketScreen(embedded=false) {
  const state = runtime.S, selected = MARKET_TABS.some(([id]) => id === state.ui?.marketTab) ?
    state.ui.marketTab : 'ranking';
  return (embedded ? '' : '<header class="workspace-header"><div><h2>🌐 Market</h2>' +
    '</div>' +
    '<span class="workspace-phase">' + esc(gameDate(state.d)) + '</span></header>') +
    (embedded ? '' : '<nav class="subnav" aria-label="Market sections">' +
    MARKET_TABS.map(([id, name]) => '<button type="button" class="bt subnav-button ' +
      (selected === id ? 'on' : '') + '" ' + (selected === id ? 'aria-current="page" ' : '') +
      'onclick="selectMarketTab(\'' + id + '\')">' + esc(name) + '</button>').join('') +
    '</nav>') + '<div class="market-screen">' +
    (selected === 'releases' ? marketCalendar(state) :
      selected === 'banners' ? marketBanners(state) :
      selected === 'trends' ? marketTrends(state) : marketRanking(state)) + '</div>';
}
export { MARKET_TABS, marketScreen, marketRanking, marketCalendar, marketBanners, marketTrends, marketSharePanel, marketCompetitionDetails };
