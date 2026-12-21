import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { bannerTimeline, TIMELINE_WEEKS } from '../src/banner-calendar.js';
import { bannerScheduleConflicts } from '../src/banners.js';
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

test('two different limited characters may overlap for one update, never three', t => {
  const { state } = gameFixture(t, 3);
  state.items = [
    {id:1,t:'5c',done:1,n:'Solar'}, {id:2,t:'5c',done:1,n:'Lunar'},
    {id:3,t:'5c',done:1,n:'Stellar'}
  ];
  const one={id:1,kind:'limited',pool:[1],item:1,s:15,w:4,planningPlanId:7};
  const two={id:2,kind:'limited',pool:[2],item:2,s:16,w:4,planningPlanId:7};
  const three={id:3,kind:'limited',pool:[3],item:3,s:17,w:3,planningPlanId:7};
  state.bans=[one];
  assert.equal(bannerScheduleConflicts(state,two),false,'second limited banner can be concurrent');
  assert.equal(bannerScheduleConflicts(state,{...two,id:4,planningPlanId:8}),false,
    'an outgoing update can share a free Limited row with a different headliner');
  state.bans.push(two);
  assert.equal(bannerScheduleConflicts(state,three),true,'third overlapping banner is blocked');
  assert.equal(bannerScheduleConflicts(state,{...two,id:4,pool:[1],item:1}),true,
    'one featured character cannot occupy two concurrent limited banners');
  assert.equal(bannerScheduleConflicts(state,{...two,id:4,planningPlanId:8}),true,
    'a third banner or repeated headliner stays blocked even across versions');
  assert.equal(bannerScheduleConflicts(state,{...three,id:4,s:21}),false,
    'a subsequent non-overlapping window remains valid');
});

test('concurrent limited characters render in distinct calendar rows', t => {
  const { state } = gameFixture(t, 2);
  makeSchedule(state);
  state.items.push({id:7,t:'5c',done:1,r:5,n:'Moon hero',e:'🌙'});
  state.bans.push({id:7,kind:'limited',name:'Moon debut',pool:[7],item:7,
    s:15,w:3,rate:.8});
  const view=bannerTimeline(state);
  const limited=view.rows.filter(row=>row.type.id==='limited');
  assert.equal(limited.length,2);
  assert.deepEqual(limited.map(row=>row.entries.map(entry=>entry.banner.id)),[[3],[7]]);
  const html=bannerCalendarScreen(state);
  assert.match(html,/data-banner-lane="limited" data-banner-slot="0"/);
  assert.match(html,/data-banner-lane="limited" data-banner-slot="1"/);
  assert.match(html,/Optional second banner/);
  assert.match(html,/data-banner-timeline-id="3"/);
  assert.match(html,/data-banner-timeline-id="7"/);
});

test('second Limited lane stays visible and accepts slot-specific placement even when empty',t=>{
  const {state}=gameFixture(t,2);
  makeSchedule(state);
  const view=bannerTimeline(state);
  const limited=view.rows.filter(row=>row.type.id==='limited');
  assert.equal(limited.length,2);
  assert.equal(limited[1].slot,1);
  assert.equal(limited[1].entries.length,0);
  const html=bannerCalendarScreen(state);
  assert.match(html,/data-banner-lane="limited" data-banner-slot="1"/);
  assert.match(html,/data-banner-lane="weapon" data-banner-slot="1"/);
  assert.match(html,/placeBannerDraft\('weapon',\d+,null,1\)/);
  assert.match(html,/placeBannerDraft\('limited',\d+,null,1\)/);
  assert.match(html,/dropBannerDraft\(event,'limited',\d+,1\)/);
});

test('six columns default to the current week; finished banners move to history', t => {
  const { state } = gameFixture(t, 3);
  makeSchedule(state);
  const before = JSON.stringify(state);
  const view = bannerTimeline(state);
  assert.equal(TIMELINE_WEEKS, 6);
  assert.deepEqual(view.weekNumbers, [15, 16, 17, 18, 19, 20]);
  assert.equal(view.currentWeek, 15);
  assert.deepEqual(view.history.map(item => item.banner.id), [1]);
  assert.deepEqual(view.current.map(item => item.banner.id), [2, 3, 4, 5, 6]);
  assert.deepEqual(view.rows.map(row => row.type.id), ['standard', 'limited', 'limited', 'weapon', 'weapon', 'beginner']);
  assert.deepEqual(view.rows[0].entries.map(item => [item.banner.id, item.startColumn, item.span, item.continuesBefore, item.continuesAfter]),
    [[2, 2, 6, true, true]]);
  assert.deepEqual(view.rows[1].entries.map(item => [item.banner.id, item.startColumn, item.span]),
    [[3, 2, 3]]);
  assert.deepEqual(view.rows[3].entries.map(item => [item.banner.id, item.startColumn, item.span]),
    [[4, 3, 3], [5, 6, 2]]);
  assert.equal(view.rows[4].entries.length,0,'second weapon row remains available');
  assert.equal(view.rows[5].entries.length, 0, 'far future banners appear on subsequent pages');
  assert.equal(view.hasPrevious, true);
  assert.equal(view.hasNext, true);
  assert.equal(view.nextScheduledWeek, 40);
  assert.equal(JSON.stringify(state), before, 'calendar projection must not change sales, time or pools');
});

test('backward navigation reaches prior weeks and stops at week one; future weeks remain reachable', t => {
  const { state } = gameFixture(t, 3);
  makeSchedule(state);
  const view = bannerTimeline(state, 5);
  assert.equal(view.startWeek, 5, 'past weeks remain reachable');
  assert.equal(bannerTimeline(state, -5).startWeek, 1);
  assert.equal(bannerTimeline(state, 1).hasPrevious, false);
  const later = bannerTimeline(state, 21);
  assert.equal(later.startWeek, 21);
  assert.equal(later.hasPrevious, true);
  assert.equal(later.nextScheduledWeek, 40);
  const future = bannerTimeline(state, 40);
  assert.deepEqual(future.rows[5].entries.map(entry => [entry.banner.id, entry.startColumn, entry.span]),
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
  const timeline = html.slice(0, html.indexOf('<details class="c banner-history"'));
  assert.match(timeline, /WEEK 15/);
  assert.match(timeline, /WEEK 20/);
  assert.equal((timeline.match(/class="banner-timeline-lane /g) || []).length, 6);
  assert.match(timeline, /data-banner-timeline-id="2"/);
  assert.match(timeline, /data-banner-timeline-id="4"/);
  assert.match(timeline, /style="grid-column:3 \/ span 3"/);
  assert.doesNotMatch(timeline, /data-banner-timeline-id="1"/);
  assert.doesNotMatch(beforeHistory, /Archived &lt;past&gt; festival/);
  assert.match(html, /Past banner history/);
  assert.match(html, /data-banner-history-id="1"/);
  assert.match(html, /Archived &lt;past&gt; festival/);
  assert.doesNotMatch(html, /<img onerror="bad\(\)">/);
  assert.doesNotMatch(html, /id="banner-current-details"|Current &amp; upcoming banner details/);
  assert.match(timeline, /character-banner-tier is-standard/);
  assert.match(timeline, /onclick="event.stopPropagation\(\);openBannerEditor\(4\)"/);
  assert.doesNotMatch(timeline, /onclick="event.stopPropagation\(\);deleteBanner\(4\)"/, 'removal is hidden outside an editable planning window');
  assert.match(html, /aria-label="Banner types by week"/);
  assert.match(html, /onclick="focusBannerCalendar\(4\)"/);
  assert.match(bannerScreen(), /<h3>Create a banner<\/h3>/);
});

test('pagination, skip-to-next and current-week actions replace only the timeline markup', t => {
  const { state, fields } = gameFixture(t, 3);
  makeSchedule(state);
  const node = { innerHTML: '' };
  fields.set('#banner-timeline-view', node);
  const before = JSON.stringify(state);
  assert.equal(moveBannerCalendar(-1), true);
  assert.match(node.innerHTML, /Weeks 14–19/);
  assert.equal(moveBannerCalendar(1), true);
  assert.match(node.innerHTML, /Weeks 15–20/);
  assert.equal(moveBannerCalendar(1), true);
  assert.match(node.innerHTML, /Weeks 16–21/);
  assert.equal(jumpToNextBanner(), true);
  assert.match(node.innerHTML, /Weeks 40–45/);
  assert.match(node.innerHTML, /data-banner-timeline-id="6"/);
  assert.equal(moveBannerCalendar(-1), true);
  assert.match(node.innerHTML, /Weeks 39–44/);
  assert.equal(resetBannerCalendar(), true);
  assert.match(node.innerHTML, /Weeks 15–20/);
  assert.equal(resetBannerCalendar(), false);
  assert.equal(moveBannerCalendar(2), false);
  assert.equal(JSON.stringify(state), before, 'time and cash must not change when moving calendar weeks');
});

test('calendar cards can be focused directly without opening a duplicate details panel', t => {
  const { state, fields } = gameFixture(t, 3);
  makeSchedule(state);
  const focus = { count: 0, scroll: null,
    focus() { this.count++; }, scrollIntoView(options) { this.scroll = options; } };
  fields.set('[data-banner-timeline-id="4"]', focus);
  const before = JSON.stringify(state);
  assert.equal(focusBannerCalendar(4), true);
  assert.equal(focus.count, 1);
  assert.equal(focus.scroll.behavior, 'smooth');
  state.settings.reducedMotion = true;
  assert.equal(focusBannerCalendar(4), true);
  assert.equal(focus.scroll.behavior, 'auto');
  assert.equal(focusBannerCalendar(1), false);
  assert.equal(focusBannerCalendar(99), false);
  assert.equal(focusBannerCalendar(-1), false);
  assert.deepEqual(JSON.parse(JSON.stringify(state)).bans, JSON.parse(before).bans);
});

test('an empty live schedule keeps four labeled lanes and expandable history', t => {
  const { state } = gameFixture(t, 3);
  state.bans = [];
  const html = bannerCalendarScreen(state);
  assert.equal((html.match(/class="banner-timeline-lane /g) || []).length, 6);
  assert.match(html, /No banners are currently running or scheduled/);
  assert.match(html, /No banners have ended yet/);
  assert.match(html, /Past banner history/);
});

test('Banner Studio opens directly into creation without setup or lineup overview', t => {
  const { state } = gameFixture(t, 2);
  state.lw = 4;
  const check = html => {
    const studio = html.indexOf('<header id="banner-studio"');
    const creation = html.indexOf('<section id="banner-create" class="c banner-new-planner"');
    const queue = html.indexOf('id="banner-queue"');
    const calendar = html.indexOf('class="c banner-calendar"');
    const history = html.indexOf('class="c banner-history"');
    assert.ok(studio >= 0 && studio < creation);
    assert.ok(creation > studio && calendar > creation && queue > calendar && history > queue);
    assert.match(html, /<h3>(?:Version banner calendar|Banner calendar)<\/h3>/);
    assert.match(html, /<h3>Unscheduled banners<\/h3>/);
    assert.doesNotMatch(html, /class="c banner-lineup-panel"|class="c release-banner-checklist"/);
    assert.doesNotMatch(html, /Release #\d+ · Banner setup|<h2>Banner lineup<\/h2>/);
    assert.match(html, /<h3>Create a banner<\/h3>/);
    assert.doesNotMatch(html, /<h3>[123]\. |<b>0[123]<\/b>/);
    assert.equal((html.slice(creation, calendar).match(/onclick="openBannerDraftEditor\(/g) || []).length,
      state.ph === 3 ? 6 : 4,
      'live Banner Studio shows four core banners and separate character/weapon rerun buttons');
    assert.match(html, /WEEK /);
  };
  const snapshot = JSON.stringify(state);
  check(bannerScreen());
  assert.equal(JSON.stringify(state), snapshot);
  state.ph = 3;
  const liveSnapshot = JSON.stringify(state);
  check(bannerScreen());
  assert.equal(JSON.stringify(state), liveSnapshot);
});

test('future banner calendar cards expose direct Edit and Remove when planning is open', t => {
  const { state } = gameFixture(t, 2);
  makeSchedule(state);
  state.lw = 16;
  const html = bannerCalendarScreen(state);
  const card = html.match(/<div class="banner-timeline-block[^>]*data-banner-timeline-id="4"[\s\S]*?<\/span><\/div>/)?.[0] || html;
  assert.match(card, /onclick="event.stopPropagation\(\);openBannerEditor\(4\)"/);
  assert.match(card, /onclick="event.stopPropagation\(\);deleteBanner\(4\)"/);
  assert.doesNotMatch(card, /id="banner-current-details"/);
});

test('two simultaneous weapon banners render in independent optional rows',t=>{
  const {state}=gameFixture(t,2);
  state.lw=16;
  state.items=[
    {id:21,t:'5w',r:5,done:1,n:'First blade'},
    {id:22,t:'5w',r:5,done:1,n:'Second blade'}
  ];
  state.bans=[
    {id:41,kind:'weapon',name:'First weapon',pool:[21],item:21,s:16,w:3,rate:.8,slot:0},
    {id:42,kind:'weapon',name:'Second weapon',pool:[22],item:22,s:16,w:3,rate:.8,slot:1}
  ];
  const rows=bannerTimeline(state,16).rows.filter(row=>row.type.id==='weapon');
  assert.deepEqual(rows.map(row=>row.entries.map(entry=>entry.banner.id)),[[41],[42]]);
  const html=bannerCalendarScreen(state);
  assert.match(html,/data-banner-lane="weapon" data-banner-slot="0"/);
  assert.match(html,/data-banner-lane="weapon" data-banner-slot="1"/);
  assert.match(html,/dropBannerDraft\(event,'weapon',\d+,1\)/);
});

test('weapon banner overlaps permit a second distinct headline in the same version, not a third',t=>{
  const {state}=gameFixture(t,3);
  const one={id:1,kind:'weapon',pool:[41],item:41,s:20,w:3,slot:0,planningPlanId:9};
  const two={id:2,kind:'weapon',pool:[42],item:42,s:20,w:3,slot:1,planningPlanId:9};
  state.bans=[one];
  assert.equal(bannerScheduleConflicts(state,two),false);
  assert.equal(bannerScheduleConflicts(state,{...two,id:9,planningPlanId:10}),false,
    'a different version may use the free second Weapon lane');
  state.bans.push(two);
  assert.equal(bannerScheduleConflicts(state,{...two,id:3,pool:[43],item:43}),true);
  assert.equal(bannerScheduleConflicts(state,{...two,id:3,pool:[41],item:41}),true);
  assert.equal(bannerScheduleConflicts(state,{...two,id:3,planningPlanId:10}),true);
  assert.equal(bannerScheduleConflicts(state,{...two,id:3,s:23}),false);
});
