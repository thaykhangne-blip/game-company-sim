import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { bannerTimeline, TIMELINE_WEEKS } from '../src/banner-calendar.js';
import { bannerCalendarScreen, bannerScreen, moveBannerCalendar,
  resetBannerCalendar, jumpToNextBanner, focusBannerCalendar } from '../src/banner-ui.js';

function makeSchedule(state) {
  state.d = 14 * 7; // In-game week 15
  state.items = [
    { id: 1, t: '5c', r: 5, done: 1, e: '✦', n: 'Solar <img onerror="bad()">' },
    { id: 2, t: '5w', r: 5, done: 1, e: '⚔️', n: 'Moonlight blade' },
    { id: 3, t: '4c', r: 4, done: 1, e: '🔥', n: 'Flame scout' }
  ];
  state.bans = [
    { id: 1, kind: 'limited', name: 'Archived <past> festival', pool: [1],
      item: 1, s: 3, w: 3, rate: .8 },
    { id: 2, kind: 'standard', name: 'Standard eternal roster', pool: [1, 2],
      item: 1, s: 2, w: null, rate: .8 },
    { id: 3, kind: 'limited', name: 'Current feature', pool: [1],
      item: 1, s: 14, w: 4, rate: .8 },
    { id: 4, kind: 'weapon', name: 'Blade debut', pool: [2],
      item: 2, s: 16, w: 3, rate: .8 },
    { id: 5, kind: 'weapon', name: 'Second blade', pool: [2],
      item: 2, s: 19, w: 2, rate: .8 },
    { id: 6, kind: 'beginner', name: 'Far future', pool: [3],
      item: 3, s: 40, w: 3, rate: .8 }
  ];
}

test('six columns show current and future only; finished banners move to history', t => {
  const { state } = gameFixture(t, 3);
  makeSchedule(state);
  const before = JSON.stringify(state);
  const view = bannerTimeline(state);
  assert.equal(TIMELINE_WEEKS, 6);
  assert.deepEqual(view.weekNumbers, [15, 16, 17, 18, 19, 20]);
  assert.equal(view.currentWeek, 15);
  assert.deepEqual(view.history.map(item => item.banner.id), [1]);
  assert.deepEqual(view.current.map(item => item.banner.id), [2, 3, 4, 5, 6]);
  assert.deepEqual(view.rows.map(row => row.type.id), ['standard', 'limited', 'weapon', 'beginner']);
  assert.deepEqual(view.rows[0].entries.map(item => [item.banner.id, item.startColumn, item.span, item.continuesBefore, item.continuesAfter]),
    [[2, 2, 6, true, true]]);
  assert.deepEqual(view.rows[1].entries.map(item => [item.banner.id, item.startColumn, item.span]),
    [[3, 2, 3]]);
  assert.deepEqual(view.rows[2].entries.map(item => [item.banner.id, item.startColumn, item.span]),
    [[4, 3, 3], [5, 6, 2]]);
  assert.equal(view.rows[3].entries.length, 0, 'far future banners appear on subsequent pages');
  assert.equal(view.hasPrevious, false);
  assert.equal(view.hasNext, true);
  assert.equal(view.nextScheduledWeek, 40);
  assert.equal(JSON.stringify(state), before, 'calendar projection must not change sales, time or pools');
});

test('backward navigation stops at the current week and future weeks remain reachable', t => {
  const { state } = gameFixture(t, 3);
  makeSchedule(state);
  const view = bannerTimeline(state, 5);
  assert.equal(view.startWeek, 15, 'never render a historic week in the current/upcoming calendar');
  const later = bannerTimeline(state, 21);
  assert.equal(later.startWeek, 21);
  assert.equal(later.hasPrevious, true);
  assert.equal(later.nextScheduledWeek, 40);
  const future = bannerTimeline(state, 40);
  assert.deepEqual(future.rows[3].entries.map(entry => [entry.banner.id, entry.startColumn, entry.span]),
    [[6, 2, 3]]);
  assert.equal(future.history.length, 1);
  state.d = 50 * 7;
  const aged = bannerTimeline(state, 15);
  assert.equal(aged.currentWeek, 51);
  assert.deepEqual(aged.current.map(item => item.banner.id), [2],
    'persistent standard banners continue running even after their start week');
  assert.deepEqual(aged.history.map(item => item.banner.id), [6, 5, 4, 3, 1]);
});

test('rendered calendar uses week headers and type lanes but no ended banners outside expandable history', t => {
  const { state } = gameFixture(t, 3);
  makeSchedule(state);
  const html = bannerCalendarScreen(state);
  const beforeHistory = html.slice(0, html.indexOf('<details class="c banner-history"'));
  const timeline = html.slice(0, html.indexOf('id="banner-current-details"'));
  assert.match(timeline, /WEEK 15/);
  assert.match(timeline, /WEEK 20/);
  assert.equal((timeline.match(/class="banner-timeline-lane /g) || []).length, 4);
  assert.match(timeline, /data-banner-timeline-id="2"/);
  assert.match(timeline, /data-banner-timeline-id="4"/);
  assert.match(timeline, /style="grid-column:3 \/ span 3"/);
  assert.doesNotMatch(timeline, /data-banner-timeline-id="1"/);
  assert.doesNotMatch(beforeHistory, /Archived &lt;past&gt; festival/);
  assert.match(html, /Past banner history/);
  assert.match(html, /data-banner-history-id="1"/);
  assert.match(html, /Archived &lt;past&gt; festival/);
  assert.doesNotMatch(html, /<img onerror="bad\(\)">/);
  assert.match(html, /id="banner-current-details"/);
  assert.match(html, /aria-label="Banner types by week"/);
  assert.match(html, /onclick="focusBannerCalendar\(4\)"/);
  assert.match(bannerScreen(), /1\. Create a banner/);
});

test('pagination, skip-to-next and current-week actions replace only the timeline markup', t => {
  const { state, fields } = gameFixture(t, 3);
  makeSchedule(state);
  const node = { innerHTML: '' };
  fields.set('#banner-timeline-view', node);
  const before = JSON.stringify(state);
  assert.equal(moveBannerCalendar(-1), false);
  assert.equal(moveBannerCalendar(1), true);
  assert.match(node.innerHTML, /Weeks 21–26/);
  assert.equal(jumpToNextBanner(), true);
  assert.match(node.innerHTML, /Weeks 40–45/);
  assert.match(node.innerHTML, /data-banner-timeline-id="6"/);
  assert.equal(moveBannerCalendar(-1), true);
  assert.match(node.innerHTML, /Weeks 34–39/);
  assert.equal(resetBannerCalendar(), true);
  assert.match(node.innerHTML, /Weeks 15–20/);
  assert.equal(resetBannerCalendar(), false);
  assert.equal(moveBannerCalendar(2), false);
  assert.equal(JSON.stringify(state), before, 'time and cash must not change when moving calendar weeks');
});

test('clicking an active or future timeline banner reveals its details without editing its schedule', t => {
  const { state, fields } = gameFixture(t, 3);
  makeSchedule(state);
  const panel = { open: false }, focus = { count: 0, scroll: null,
    focus() { this.count++; }, scrollIntoView(options) { this.scroll = options; } };
  fields.set('#banner-current-details', panel);
  fields.set('[data-banner-detail-id="4"]', focus);
  const before = JSON.stringify(state);
  assert.equal(focusBannerCalendar(4), true);
  assert.equal(panel.open, true);
  assert.equal(focus.count, 1);
  assert.equal(focus.scroll.behavior, 'smooth');
  state.settings.reducedMotion = true;
  assert.equal(focusBannerCalendar(4), true);
  assert.equal(focus.scroll.behavior, 'auto');
  assert.equal(focusBannerCalendar(1), false, 'past banners are not clickable on the active calendar');
  assert.equal(focusBannerCalendar(99), false);
  assert.equal(focusBannerCalendar(-1), false);
  assert.deepEqual(JSON.parse(JSON.stringify(state)).bans, JSON.parse(before).bans);
});

test('an empty live schedule keeps four labeled lanes and expandable history with no old cards in current details', t => {
  const { state } = gameFixture(t, 3);
  state.bans = [];
  const html = bannerCalendarScreen(state);
  assert.equal((html.match(/class="banner-timeline-lane /g) || []).length, 4);
  assert.match(html, /Nothing is running or scheduled yet/);
  assert.match(html, /No banners have ended yet/);
  assert.match(html, /Past banner history/);
});

test('Banner Studio leads the page and lineup metrics and creation are separate sections', t => {
  const { state } = gameFixture(t, 2);
  state.lw = 4;
  const check = html => {
    const studio = html.indexOf('<header id="banner-studio"');
    const lineup = html.indexOf('<section class="c banner-lineup-panel">');
    const lineupEnd = html.indexOf('</section>', lineup);
    const planner = html.indexOf('<section id="banner-create" class="c banner-new-planner"');
    const plannerEnd = html.indexOf('</section>', planner);
    const queue = html.indexOf('id="banner-queue"');
    const calendar = html.indexOf('class="c banner-calendar"');
    const history = html.indexOf('class="c banner-history"');
    assert.ok(studio >= 0 && studio < lineup, 'Banner Studio appears before all content cards');
    assert.ok(lineup > studio && lineupEnd < planner, 'Banner lineup metrics have their own card');
    assert.ok(planner > lineupEnd && plannerEnd < queue, 'Banner creation is a separate card before the queue');
    assert.ok(calendar > queue && history > calendar, 'the queue, calendar and history preserve their order');
    assert.match(html, /<h2>Banner lineup<\/h2>/);
    assert.match(html, /<h3>1\. Create a banner<\/h3>/);
    assert.equal((html.slice(planner,queue).match(/onclick="openBannerDraftEditor\(/g) || []).length,
      state.ph === 3 ? 5 : 4, 'creation offers every banner type');
    assert.match(html, /WEEK /, 'the calendar stays available');
  };
  const before = JSON.stringify(state);
  check(bannerScreen());
  assert.equal(JSON.stringify(state), before);
  state.ph = 3;
  const liveBefore = JSON.stringify(state);
  check(bannerScreen());
  assert.equal(JSON.stringify(state), liveBefore);
});
