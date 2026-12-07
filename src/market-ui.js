import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { dayYear, gameDate } from './finance-model.js';
import { MARKET_STUDIOS, marketTrend, studioRankings, competitorCalendar, marketPeriod } from './market-model.js';
import { currentGameVersion } from './releases.js';

const MARKET_TABS = [['ranking', 'Ranking'], ['releases', 'Releases / updates'], ['trends', 'Consumer trends']];
const VIEW_OPTIONS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year']];
const themeName = name => ({
  fantasy: 'Fantasy', space: 'Space', urban: 'Urban', 'dark-fantasy': 'Dark fantasy'
})[name] || name || 'Not chosen';
function marketRanking(state) {
  const currentYear = dayYear(state.d);
  const year = Number.isSafeInteger(state.ui?.marketRankingYear) && state.ui.marketRankingYear > 0 ?
    Math.min(currentYear, state.ui.marketRankingYear) : currentYear;
  const rankings = studioRankings(state, year);
  const own = rankings.find(studio => studio.player);
  const top = Math.max(1, ...rankings.map(studio => studio.revenue));
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Yearly studio ranking</h3>' +
    '<p class="mu">Which game studios earned the most from game sales this year?</p></div>' +
    '<div class="market-period-navigation"><button type="button" class="bt" onclick="setMarketRankingYear(' +
      (year - 1) + ')"' + (year <= 1 ? ' disabled' : '') + ' aria-label="Previous year">‹</button>' +
    '<b>Year ' + year + '</b><button type="button" class="bt" onclick="setMarketRankingYear(' +
      (year + 1) + ')"' + (year >= currentYear ? ' disabled' : '') +
    ' aria-label="Next year">›</button></div></div>' +
    '<div class="market-headline-stats">' +
      '<div><small>Your studio</small><strong>' + (own ? '#' + own.rank : '—') +
      '</strong><span>out of ' + rankings.length + ' studios</span></div>' +
      '<div><small>Your annual sales</small><strong>' + $f(own?.revenue || 0) +
      '</strong><span>Excludes savings interest</span></div>' +
      '<div><small>Year status</small><strong>' + (year === currentYear ? 'In progress' : 'Completed') +
      '</strong><span>12 months per game year</span></div></div>' +
    '<div class="market-ranking-list" role="list" aria-label="Studio ranking by annual revenue">' +
    rankings.map(row => '<article role="listitem" class="market-ranking-row ' + (row.player ? 'is-player' : '') +
      '"><span class="market-rank-number">' + row.rank + '</span><div class="market-rank-info"><b>' +
        esc(row.name) + (row.player ? ' · You' : '') + '</b><small>' + esc(row.game) + ' · ' +
        esc(themeName(row.theme)) + '</small><div class="market-revenue-bar"><i data-motion-chart="market:rank:' +
        year + ':' + esc(row.name) + '" data-motion-axis="width" style="width:' +
        Math.round(100 * row.revenue / top) + '%"></i></div></div><strong>' +
        $f(row.revenue) + '</strong></article>').join('') + '</div>' +
    '<p class="market-footnote">Competitor revenue is generated inside this fictional simulation. ' +
    'The leaderboard uses sales booked during each in-game year; future years remain hidden until they begin.' +
    (year === currentYear ? ' This year is not finished yet.' : '') + '</p></section>';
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
  return '<section class="c workspace-panel market-calendar"><div class="workspace-header"><div><h3>Competitor releases &amp; updates</h3>' +
    '<p class="mu">See what rival studios released and what they plan next.</p></div>' +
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
    '<p class="market-footnote">This is a simulated release calendar generated from each competitor’s stable schedule. ' +
    'Releases shown in the future are forecasts within the game, not real-world announcements.</p></section>';
}
function marketTrends(state) {
  const trend = marketTrend(state.d);
  const chosenTheme = state.g?.theme, chosenMechanics = state.g?.mechanics;
  const themeFit = chosenTheme === trend.theme, mechanicsFit = chosenMechanics === trend.mechanics;
  const audienceScore = (themeFit ? 50 : 20) + (mechanicsFit ? 50 : 20);
  return '<section class="c workspace-panel"><div class="workspace-header"><div><h3>What players want right now</h3>' +
    '<p class="mu">Use current player interests to decide what to build for the next update.</p></div>' +
    '<span class="research-status">Month ' + trend.month + ' · Year ' + trend.year + '</span></div>' +
    '<div class="market-trend-feature"><div class="market-trend-icon">✦</div><div>' +
      '<small>Most requested content</small><h3>' + esc(trend.contentLabel) + '</h3><p>' +
        esc(trend.contentReason) + '</p>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'projects\')">Plan a ' +
        esc(trend.content === 'patch' ? 'quality patch' : trend.content === 'event' ?
          'seasonal event' : trend.content === 'chapter' ? 'story chapter' : 'new feature') +
        '</button></div></div>' +
    '<div class="market-trend-grid"><article class="market-trend-card"><small>Popular setting</small>' +
      '<h4>' + esc(trend.themeLabel) + '</h4><p>' + esc(trend.themeReason) +
      '</p><span>' + (chosenTheme ? themeFit ? '✓ Matches your game theme' :
        'Different from your game’s theme' : 'Choose a theme in Story') + '</span></article>' +
      '<article class="market-trend-card"><small>Popular RPG playstyle</small><h4>' +
        esc(trend.mechanicsLabel) + '</h4><p>' + esc(trend.mechanicsReason) +
        '</p><span>' + (chosenMechanics ? mechanicsFit ? '✓ Matches your game mechanics' :
          'Different from your game’s mechanics' : 'Choose RPG mechanics in Gameplay') +
        '</span></article></div>' +
    '<div class="market-trend-bottom"><div><h4>Audience fit of your game</h4>' +
      '<strong>' + audienceScore + ' / 100</strong>' +
      '<div class="market-revenue-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        audienceScore + '" aria-label="Game fit with current consumer interests"><i data-motion-chart="market:audience-fit" data-motion-axis="width" style="width:' +
        audienceScore + '%"></i></div><p class="mu">A planning guide only. Your game’s theme and mechanics stay locked after production; use events, chapters, features, and polish to react to shifting tastes.</p></div>' +
      '<div><h4>Looking ahead</h4><p>Next month’s likely request: <b>' +
      esc(trend.nextContentLabel) + '</b>.</p><button class="bt" onclick="selectLiveTab(\'releases\')">' +
      'Open release planner</button></div></div>' +
    '<p class="market-footnote">' + esc(trend.confidence) +
    '. Trends change each in-game month and do not guarantee revenue or success.</p></section>';
}
function marketScreen() {
  const state = runtime.S, selected = MARKET_TABS.some(([id]) => id === state.ui?.marketTab) ?
    state.ui.marketTab : 'ranking';
  return '<header class="workspace-header"><div><h2>🌐 Market</h2>' +
    '<p class="mu">Track fictional competitors, upcoming releases and changing player interests.</p></div>' +
    '<span class="workspace-phase">' + esc(gameDate(state.d)) + '</span></header>' +
    '<nav class="subnav" aria-label="Market sections">' +
    MARKET_TABS.map(([id, name]) => '<button type="button" class="bt subnav-button ' +
      (selected === id ? 'on' : '') + '" ' + (selected === id ? 'aria-current="page" ' : '') +
      'onclick="selectMarketTab(\'' + id + '\')">' + esc(name) + '</button>').join('') +
    '</nav><div class="market-screen">' +
    (selected === 'releases' ? marketCalendar(state) :
      selected === 'trends' ? marketTrends(state) : marketRanking(state)) + '</div>';
}
export { MARKET_TABS, marketScreen, marketRanking, marketCalendar, marketTrends };
