import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { gameWeek, minimumUpdateWeek, releasePolish } from '../src/update-timing.js';
import { createUpdatePlan, saveReleasePlan, validReleasePlanningState } from '../src/release-planning.js';
import { releaseSatisfaction } from '../src/release-satisfaction.js';
import { eventCalendarScreen } from '../src/live-events-ui.js';
import { eventWorkspace, liveOverviewCalendar } from '../src/live-ui.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { bannerTimeline } from '../src/banner-calendar.js';
import { bannerScreen, jumpToNextBanner } from '../src/banner-ui.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

test('newly scheduled updates require at least six weeks and preserve their original minimum after edits', t => {
  const { state } = gameFixture(t, 3);
  const now = gameWeek(state), before = JSON.stringify(state);
  assert.equal(createUpdatePlan(state, 'Too fast', 'major', 'minor', now + 5).ok, false);
  assert.equal(createUpdatePlan(state, 'Unreasonably distant', 'major', 'minor', now + 53).ok, false);
  assert.equal(JSON.stringify(state), before, 'invalid dates must not mutate resources');
  const result = createUpdatePlan(state, 'Six-week release', 'major', 'minor', now + 6);
  assert.equal(result.ok, true, result.error);
  const plan = result.plan;
  assert.equal(plan.targetWeek, now + 6);
  assert.equal(plan.minimumReleaseWeek, now + 6);
  assert.equal(plan.createdWeek, now);
  assert.equal(plan.autoPublish, true, 'releases auto-publish at their chosen week');
  assert.equal(validReleasePlanningState(state), true);
  assert.equal(saveReleasePlan(state, { name: plan.name, notes: '', contentKeys: [],
    targetWeek: now + 5 }, plan.id).ok, false, 'later edits cannot shorten the minimum');
  assert.equal(saveReleasePlan(state, { name: 'Renamed', notes: '', contentKeys: [] }, plan.id).ok, true);
  assert.equal(plan.targetWeek, now + 6);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.releasePlans[0].minimumReleaseWeek, now + 6);
});

test('longer planned windows improve Polish score instead of postponing publication', t => {
  const { state } = gameFixture(t, 3);
  const now = gameWeek(state);
  const short = { updateKind:'major', minimumReleaseWeek:now+6, createdWeek:now, targetWeek:now+6 };
  const long = { ...short, targetWeek:now+16 };
  const quick = releasePolish(state,short);
  const polished = releasePolish(state,long);
  assert.ok(polished.score > quick.score);
  assert.ok(polished.salesMultiplier > quick.salesMultiplier);
  assert.ok(polished.satisfaction > quick.satisfaction);
});

test('Events is scoped to the current version; previously published commissions stay on Overview only', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  state.releasePlanId = 1;
  state.releasePlans = [{ id: 1, status: 'published', name: 'Prior version',
    contentKeys: ['u:1'], targetWeek: now - 1, publishedWeek: now - 1 }];
  state.updates = [
    { id: 1, type: 'event', name: 'Previous Festival', done: true,
      commissionPlanId: 1, eventStartWeek: now },
    { id: 3, type: 'event', name: 'Previous unfinished event', done: false,
      ready: true, commissionPlanId: 1, eventStartWeek: now + 1 }
  ];
  const current = createUpdatePlan(state, 'Next season', 'major', 'minor', now + 6).plan;
  state.updates.push({ id: 2, type: 'event', name: 'Next Festival', done: false,
    commissionPlanId: current.id });
  state.jobs['u:2'] = { need: 12, prog: 4, roles: ['des'], lb: 'Next Festival',
    releaseManaged: true };
  const earlier = eventCalendarScreen(state, 'overview');
  assert.match(earlier, /Previous Festival/);
  assert.doesNotMatch(earlier, /Next Festival|Previous unfinished event/);
  assert.doesNotMatch(earlier, /event-calendar-place|Event to place|event-unschedule/);
  const version = eventCalendarScreen(state);
  assert.doesNotMatch(version, /Next Festival/);
  assert.match(eventCalendarScreen(state,'schedule'),/Next Festival/);
  assert.doesNotMatch(version, /Previous Festival|Previous unfinished event/);
  assert.equal(setEventWeek(state,2,now+5).ok,false);
  assert.equal(setEventWeek(state,2,now+6).ok,true);
  assert.match(eventWorkspace(state), /Next Festival/);
  assert.doesNotMatch(eventWorkspace(state), /Previous Festival|Previous unfinished event/);
  assert.match(liveOverviewCalendar(state), /Previous Festival/);
});

test('Banners displays only the active version while Overview keeps existing live lineups', t => {
  const { state } = gameFixture(t, 3), now = gameWeek(state);
  state.releasePlanId = 1;
  state.releasePlans = [{ id: 1, status: 'published', name: 'Earlier release',
    contentKeys: [], targetWeek: now - 2, publishedWeek: now - 2 }];
  state.items = [{ id: 1, n: 'Test hero', t: '5c', r: 5, done: 1, e: '✦' }];
  state.bans = [{ id: 1, kind: 'limited', name: 'Old Banner',
    pool: [1], item: 1, s: now - 1, w: 4, rate: .8, releasePlanId: 1 }];
  const plan = createUpdatePlan(state, 'New banners', 'major', 'minor', now+6).plan;
  state.bans.push({ id: 2, kind: 'limited', name: 'Version Banner',
    pool: [1], item: 1, s: now + 6, w: 3, rate: .8, planningPlanId: plan.id });
  const all = bannerTimeline(state);
  const version = bannerTimeline(state, undefined, 'version');
  assert.deepEqual(all.current.map(item=>item.banner.id), [1,2]);
  assert.deepEqual(version.current.map(item=>item.banner.id), [2]);
  state.ui.liveTab = 'banners';
  const html = bannerScreen();
  assert.doesNotMatch(html, /Old Banner/);
  assert.equal(version.startWeek, plan.targetWeek);
  assert.match(html, /Version Banner/);
  assert.equal(jumpToNextBanner(), false, 'the release banner is already on the first page');
  state.ui.liveTab = 'overview';
  const overview = liveOverviewCalendar(state);
  assert.match(overview, /Old Banner/);
});

test('past events use actual run dates and exclude unfinished and still active content',t=>{
  const {state}=gameFixture(t,3);
  const now=gameWeek(state);
  state.launchPublishedWeek=now-7;
  state.releasePlans=[{id:1,status:'published',name:'First update',publishedWeek:now-3,contentKeys:['u:2','u:3','u:4']}];
  state.updates=[
    {id:1,type:'event',name:'First <login>',launchEvent:true,done:true,eventStartWeek:now-7,completed:now-6},
    {id:2,type:'event',name:'Festival',done:true,eventStartWeek:now-4},
    {id:3,type:'event',name:'Unfinished',done:false,eventStartWeek:now-3},
    {id:4,type:'event',name:'Current run',done:true,eventStartWeek:now-1}
  ];
  const before=JSON.stringify(state);
  const html=eventWorkspace(state);
  const past=html.split('Past events')[1];
  assert.match(past,/2 finished/);
  assert.match(past,/Festival.*First &lt;login&gt;/);
  assert.ok(past.includes('Weeks '+(now-6)+'–'+(now-5)));
  assert.doesNotMatch(past,/Unfinished|Current run|onclick=|draggable=/);
  assert.match(html,/Current run/);
  assert.equal(JSON.stringify(state),before);
});
