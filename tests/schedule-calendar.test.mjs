import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { createUpdatePlan } from '../src/release-planning.js';
import { bannerCalendarScreen, moveBannerCalendar, resetBannerCalendar } from '../src/banner-ui.js';
import { bannerTimeline } from '../src/banner-calendar.js';
import { eventCalendarScreen, moveLiveEventCalendar } from '../src/live-events-ui.js';
import { selectDevelopmentTab, selectLiveTab } from '../src/navigation.js';

const columns = (html, attr) => [...html.matchAll(new RegExp(attr + '="(\\d+)"', 'g'))].map(m => +m[1]);
const weeks = (first, length) => Array.from({length}, (_, i) => first + i);

for (const [label, phase] of [['Launch', 2], ['Release', 3]]) {
  test(label + ' week is the first banner and event column, including after moving the date', t => {
    const {state,fields} = gameFixture(t, phase);
    const live = phase === 3, mode = live ? 'version' : 'all';
    const plan = live ? createUpdatePlan(state, 'Summer', 'major', 'minor', 28).plan : null;
    const date = week => { if (live) plan.targetWeek = week; else state.lw = week; };
    date(28);
    const navigate = live ? selectLiveTab : selectDevelopmentTab;
    state.bans = [{id: 7, name:'Finale', kind:'limited', s:47, w:3, pool:[], planningPlanId:plan?.id}];
    const banners = () => bannerCalendarScreen(state, undefined, mode);
    const events = () => eventCalendarScreen(state);
    const firstBanner = () => columns(banners(), 'data-banner-drop-week').slice(0,6);
    const eventWeeks = () => columns(events(), 'data-event-calendar-week');
    navigate('banners');
    assert.deepEqual(firstBanner(), weeks(28,6));
    assert.ok(banners().includes('WEEK 28</b><small>' + label + ' week'));
    assert.equal(bannerTimeline(state, 11, mode).startWeek,28);
    assert.equal(moveBannerCalendar(-1),false);
    assert.ok(moveBannerCalendar(1));
    assert.deepEqual(firstBanner(), weeks(34,6));
    assert.ok(resetBannerCalendar());
    assert.deepEqual(firstBanner(), weeks(28,6));
    assert.ok(moveBannerCalendar(1));
    date(24);
    assert.deepEqual(firstBanner(), weeks(24,6));
    assert.ok(moveBannerCalendar(1));
    navigate('events');
    assert.deepEqual(eventWeeks(), weeks(24,8));
    assert.ok(events().includes('small class="is-release">' + label + ' week'));
    assert.equal(moveLiveEventCalendar(-8),false);
    assert.ok(moveLiveEventCalendar(8));
    assert.deepEqual(eventWeeks(), weeks(32,8));
    assert.ok(moveLiveEventCalendar(0));
    assert.deepEqual(eventWeeks(), weeks(24,8));
    assert.ok(moveLiveEventCalendar(8));
    date(26);
    assert.deepEqual(eventWeeks(), weeks(26,8));
    assert.ok(moveLiveEventCalendar(8));
    navigate('banners');
    assert.deepEqual(firstBanner(), weeks(26,6));
    navigate('events');
    assert.deepEqual(eventWeeks(), weeks(26,8));
    assert.equal(state.bans[0].s,47);
    assert.ok(fields.get('#main').innerHTML);
  });
}

test('undated calendars and read-only live activity still start at the current week', t => {
  const {state} = gameFixture(t, 2);
  state.lw = null;
  assert.equal(bannerTimeline(state).startWeek,11);
  assert.equal(columns(eventCalendarScreen(state),'data-event-calendar-week')[0],11);
  state.ph = 3;
  state.lw = 4;
  const {plan} = createUpdatePlan(state, 'Summer', 'major', 'minor', 31);
  assert.equal(bannerTimeline(state).startWeek,11);
  assert.equal(columns(eventCalendarScreen(state,'overview'),'data-event-calendar-week')[0],11);
  assert.equal(bannerTimeline(state, undefined, 'version').startWeek,31);
  assert.equal(columns(eventCalendarScreen(state),'data-event-calendar-week')[0],31);
  assert.ok(moveLiveEventCalendar(8));
  plan.status = 'cancelled';
  assert.ok(createUpdatePlan(state, 'Autumn', 'major', 'minor', 31).ok);
  assert.equal(columns(eventCalendarScreen(state),'data-event-calendar-week')[0],31);
});
