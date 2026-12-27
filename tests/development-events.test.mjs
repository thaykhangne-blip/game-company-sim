import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { developmentScreen, developmentNav, R } from '../src/ui.js';
import { postProductionAttention } from '../src/post-production-attention.js';
import { eventCalendarScreen,openEventSchedule,selectLiveEvent,placeLiveEvent,clearLiveEvent } from '../src/live-events-ui.js';
import { mc } from '../src/ui.js';
import { liveScreen, eventCreateContent, openEventCreate, createStudioEvent } from '../src/live-ui.js';
import { commissionUpdate, work } from '../src/simulation.js';
import { launchEventPlan, eventPlanningPlan, eventRows, eventSchedule,
  assignedFlagships, setEventWeek, clearEventWeek, proposeAdvisorEventSchedule,
  applyAdvisorEventSchedule, activeLiveEvents, eventAcquisitionBonus,
  validateEventCalendarState } from '../src/live-event-calendar.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { load } from '../src/storage.js';

function prelaunch(t, phase = 1) {
  const fixture = gameFixture(t,phase);
  fixture.state.ui.devTab = 'events';
  fixture.state.ui.tab = 'dev';
  return fixture;
}

test('Development Events uses the shared Live calendar, categories, advisor and stage pipeline', t => {
  const { state } = prelaunch(t,1);
  const html = developmentScreen();
  assert.match(developmentNav(), /selectDevelopmentTab\('events'\)/);
  assert.match(html, /data-development-events="launch"/);
  assert.match(html, /data-live-category="events"/);
  assert.match(html, /Event calendar/);
  assert.match(html, /data-event-calendar-week="/);
  assert.match(html,/openEventCreate\(\)/);
  assert.match(html,/openEventSchedule\(\)/);
  assert.match(html,/Past events/);
  assert.doesNotMatch(html,/ondrop=|draggable=|advisorArrangeLiveEvents|data-event-category|event-backlog-row/);
  const create=eventCreateContent(state);
  assert.match(create, /data-event-category="flagship"/);
  assert.match(create, /data-event-category="general"/);
  assert.match(create, /createStudioEvent\('headline-story'\)/);
  assert.match(create, /createStudioEvent\('login'\)/);
  assert.doesNotMatch(create,/event-calendar-grid/);
  assert.equal(state.updates?.length || 0, 0,'rendering must not commission anything');
});

test('Event tab shows a production lock before initial development starts', t => {
  prelaunch(t,0);
  const html = developmentScreen();
  assert.match(html, /data-development-events="locked"/);
  assert.match(html, /Begin game production/);
  assert.doesNotMatch(html, /commissionUpdate\('event'/);
  assert.equal(commissionUpdate('event','login'),false);
});

test('Launch Event commissions cost real money and use managed approved stages without an update plan', t => {
  const { state } = prelaunch(t,1);
  const cash=state.cash;
  assert.equal(commissionUpdate('event','headline-story'),true,state.ui.updateError);
  assert.equal(state.releasePlans.length,0);
  const update=state.updates[0], job=state.jobs['u:'+update.id];
  assert.equal(update.launchEvent,true);
  assert.equal(update.type,'event');
  assert.equal(update.eventCategory,'flagship');
  assert.equal(update.commissionPlanId,undefined);
  assert.equal(update.done,false);
  assert.equal(job.releaseManaged,false);
  assert.equal(job.launchEvent,true);
  assert.equal(job.qualityManaged,true);
  assert.equal(job.stages.length,4);
  assert.ok(job.stages.every(stage=>stage.approved === true));
  assert.equal(job.prog,0);
  assert.ok(cash > state.cash,'commission charges studio budget');
  assert.equal(state.finance.entries.filter(entry=>entry.category==='Content development').length,1);
  assert.equal(assignedFlagships(state,0).length,1);
  assert.equal(eventRows(state).length,1);
  assert.equal(eventPlanningPlan(state).id,0);
  assert.equal(eventSchedule(state,update.id).locked,false);
  assert.equal(validateEventCalendarState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'pre-launch event pipeline survives save/reload');
});

test('Production flagship limit blocks duplicate spending while General events remain unlimited', t => {
  const { state } = prelaunch(t,1);
  assert.equal(commissionUpdate('event','headline-story'),true);
  const before=state.cash;
  assert.equal(commissionUpdate('event','world-festival'),false);
  assert.match(state.ui.updateError,/one flagship/i);
  assert.equal(state.cash,before,'rejected flagship costs nothing');
  assert.equal(state.updates.length,1);
  assert.equal(commissionUpdate('event','casual'),true);
  assert.equal(commissionUpdate('event','puzzle'),true);
  assert.equal(state.updates.length,3);
  const tampered=structuredClone(state);
  tampered.updates.push({id:999,type:'event',name:'Second flagship',eventCategory:'flagship',launchEvent:true});
  assert.equal(validateEventCalendarState(tampered),false);
});

test('Event date controls are locked during Production and until a launch date is chosen in Post-production', t => {
  const {state} = prelaunch(t,1);
  assert.equal(commissionUpdate('event','login'),true);
  const id=state.updates[0].id, week=Math.floor(state.d/7)+3;
  let html=eventCalendarScreen(state,'schedule');
  assert.match(html,/event-scheduling-lock/);
  assert.match(html,/only during Post-production/);
  assert.doesNotMatch(html,/draggable=/);
  assert.doesNotMatch(html,/event-calendar-place|event-calendar-selection|Event to place/);
  assert.doesNotMatch(html,/aria-label="Schedule selected event in week/,
    'keyboard placement remains unavailable before scheduling unlocks');
  assert.equal(setEventWeek(state,id,week).ok,false);
  assert.equal(clearEventWeek(state,id).ok,false);
  assert.equal(proposeAdvisorEventSchedule(state,0,5),null);
  state.lw=week;
  assert.equal(setEventWeek(state,id,week).ok,false,
    'even a chosen date cannot enable event dragging during Production');
  state.ph=2;
  state.lw=null;
  html=eventCalendarScreen(state,'schedule');
  assert.match(html,/Set a launch date in Launch-a-Game → Release Planner/);
  assert.doesNotMatch(html,/draggable=/);
  assert.equal(setEventWeek(state,id,week).ok,false);
  assert.equal(proposeAdvisorEventSchedule(state,0,5),null);
  state.lw=week;
  html=eventCalendarScreen(state,'schedule');
  assert.match(html,/draggable="true"/);
  assert.equal(setEventWeek(state,id,week).ok,true);
  assert.equal(eventSchedule(state,id).start,week);
  state.ph=1;
  assert.equal(clearEventWeek(state,id).ok,false,'locked state cannot unschedule a date');
  state.ph=2;
  assert.equal(clearEventWeek(state,id).ok,true);
});

test('Prelaunch manual week placement, removal and advisor schedule use the shared saved calendar', t => {
  const { state } = prelaunch(t,1);
  assert.equal(commissionUpdate('event','headline-story'),true);
  assert.equal(commissionUpdate('event','combat'),true);
  assert.equal(commissionUpdate('event','login'),true);
  state.ph=2;
  state.lw=15; // commissioning is frozen but previously created events can be scheduled
  const ids=state.updates.map(item=>item.id);
  assert.equal(setEventWeek(state,ids[0],14).ok,false,'must wait for launch');
  assert.equal(setEventWeek(state,ids[0],15).ok,true);
  assert.equal(eventSchedule(state,ids[0]).start,15);
  assert.equal(clearEventWeek(state,ids[0]).ok,true);
  assert.equal(eventSchedule(state,ids[0]).start,null);
  const proposal=proposeAdvisorEventSchedule(state,0,5);
  assert.ok(proposal);
  assert.equal(proposal.planId,0);
  assert.equal(proposal.proposal.length,3);
  assert.equal(applyAdvisorEventSchedule(state,proposal).ok,true);
  assert.equal(new Set(state.updates.map(update=>update.eventStartWeek)).size,3);
  const before=state.updates.map(update=>update.eventStartWeek);
  const invalid=structuredClone(proposal);
  invalid.proposal[1].week=1;
  assert.equal(applyAdvisorEventSchedule(state,invalid).ok,false);
  assert.deepEqual(state.updates.map(update=>update.eventStartWeek),before);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(runtime.S.updates.map(update=>update.eventStartWeek),before);
});

test('launch activities remain inactive before publication and shift with delayed launch', t => {
  const { state }=prelaunch(t,1);
  assert.equal(commissionUpdate('event','headline-story'),true);
  state.ph=2;
  state.lw=14;
  const update=state.updates[0], id=update.id;
  assert.equal(setEventWeek(state,id,14).ok,true);
  // Production finishes before the game ships; no audience or update is created yet.
  update.done=true;update.completed=12;
  assert.equal(eventAcquisitionBonus(state),0);
  assert.deepEqual(activeLiveEvents(state),[]);
  assert.equal(state.releases.length,0);
  state.d=112; // Week 17: release has slipped past its planned week
  state.ph=3;state.lw=17;state.launchPublishedWeek=17;
  assert.equal(eventSchedule(state,id).start,17);
  assert.equal(eventAcquisitionBonus(state),.04);
  assert.equal(activeLiveEvents(state).length,1);
  assert.equal(eventSchedule(state,id).locked,true);
  assert.equal(setEventWeek(state,id,18).ok,false,'active event cannot be moved');
  state.d+=28;
  assert.equal(eventAcquisitionBonus(state),0,'flagship benefit ends after four weeks');
  assert.equal(validateEventCalendarState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
});

test('a launch event completes real production and QA without releasing before game launch', t => {
  const { state } = prelaunch(t,1);
  assert.equal(commissionUpdate('event','login'),true);
  const originalCash=state.cash, originalSat=state.sat, originalReleaseCount=state.releases.length;
  const event=state.updates[0];
  for (let i=0;i<140 && !event.done;i++) work();
  assert.equal(event.done,true,'approved stages and normal quality tests must eventually complete');
  assert.equal(state.jobs['u:'+event.id],undefined,'finished launch production job is cleared');
  assert.equal(event.production?.stages.length,3);
  assert.ok(event.production.stages.every(stage=>stage.qualityTest?.status==='passed'),
    'every stage still has a passing quality test');
  assert.equal(state.sat,originalSat,'prelaunch event development cannot award live satisfaction');
  assert.equal(state.releases.length,originalReleaseCount,'prelaunch event completion cannot publish a live update');
  assert.equal(state.cash,originalCash,'finishing already-paid work does not charge again');
  assert.equal(eventAcquisitionBonus(state),0,'no acquisition effects until the game is live');
  assert.equal(load(JSON.stringify(state)),true,'complete prelaunch event saves validate');
});

test('unfinished launch events continue production after launch without entering release planner', t => {
  const { state }=prelaunch(t,1);
  assert.equal(commissionUpdate('event','login'),true);
  const job=state.jobs['u:1'];
  const before=job.prog;
  work();
  assert.ok(job.prog >= before,'production supports launch events before game publication');
  state.ph=3;state.launchPublishedWeek=Math.floor(state.d/7)+1;state.lw=state.launchPublishedWeek;
  assert.equal(liveProjectReadiness(state).groups.events.length,0,
    'unfinished initial events are not part of the next-version readiness rings');
  assert.equal(work() === undefined,true);
  assert.ok(job.prog >= before,'launch event work is not frozen when the game transitions to live');
  assert.equal(state.releaseContent['u:1'],undefined);
  assert.equal(liveProjectReadiness(state).groups.events.length,0);
  state.ui.liveTab='events';state.ui.tab='live';
  const html=liveScreen();
  assert.match(html, /Event calendar/);
  assert.doesNotMatch(html, /Login celebration/,'unfinished events are not past or published runs');
});

test('postlaunch event commissioning continues to need research and a release plan', t => {
  const { state }=gameFixture(t,3);
  assert.equal(commissionUpdate('event','login'),false);
  assert.equal(state.updates?.length || 0,0);
  state.research.unlocked.events=true;
  assert.equal(commissionUpdate('event','login'),false,'an active version is still required');
  const p=createUpdatePlan(state,'Patch with events','major');
  assert.equal(p.ok,true);
  assert.equal(commissionUpdate('event','login'),true);
  assert.equal(state.updates[0].launchEvent,undefined);
  assert.equal(state.updates[0].commissionPlanId,p.plan.id);
  assert.equal(eventRows(state)[0].plan.id,p.plan.id);
  assert.equal(validateEventCalendarState(state),true);
});


test('post-production flags only commissioned launch events lacking scheduled dates', t => {
  const { state, fields } = prelaunch(t,1);
  assert.equal(commissionUpdate('event','login'), true);
  assert.equal(commissionUpdate('event','casual'), true);
  state.ph=2;
  state.lw = 14;
  assert.match(postProductionAttention(state).events, /2 commissioned launch events/);
  assert.match(developmentNav(), /Events<span class="pending-design-mark"/);
  assert.match(postProductionAttention(state).events, /2 commissioned launch events/);
  state.ui.devTab = 'overview';
  R();
  assert.match(developmentNav(), /Events<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  assert.match(fields.get('#nav').innerHTML, /commissioned launch events/);
  assert.match(developmentScreen(), /data-readiness-tab="events"[^>]*2 commissioned launch events/);
  assert.match(developmentScreen(), /data-readiness-tab="events"/);
  assert.equal(setEventWeek(state,state.updates[0].id,14).ok,true);
  assert.match(postProductionAttention(state).events, /1 commissioned launch event/);
  assert.equal(setEventWeek(state,state.updates[1].id,15).ok,true);
  assert.equal(postProductionAttention(state).events, '');
  R();
  assert.doesNotMatch(developmentNav(), /Events<span class="pending-design-mark"/);
  assert.doesNotMatch(fields.get('#nav').innerHTML, /commissioned launch events/);
  const current = developmentScreen();
  const eventRing = current.match(/<button[^>]*data-readiness-tab="events"[\s\S]*?<\/button>/)?.[0];
  assert.match(eventRing, /data-completion="100"/);
  assert.doesNotMatch(eventRing, /readiness-circle-alert/);
  state.ph=3;
  assert.deepEqual(postProductionAttention(state), {}, 'launch warnings disappear after release');
});

test('create, schedule and return a launch event to the queue only from the appropriate dialogs',t=>{
  const {state}=prelaunch(t);
  assert.equal(createStudioEvent('login'),false);
  openEventCreate();
  assert.equal(createStudioEvent('login'),true);
  const id=state.updates.at(-1).id;
  assert.match(eventCreateContent(state),/data-live-project-detail=/);
  mc(0);
  state.ph=2;
  state.lw=14;
  assert.equal(selectLiveEvent(id),false);
  openEventSchedule();
  assert.equal(placeLiveEvent(14),false);
  assert.ok(selectLiveEvent(id));
  assert.ok(placeLiveEvent(14));
  assert.equal(eventSchedule(state,id).start,14);
  mc(0);
  const html=developmentScreen();
  assert.match(html,/Login celebration/);
  assert.doesNotMatch(html,/draggable=|clearLiveEvent|placeLiveEvent|event-backlog-row/);
  assert.equal(clearLiveEvent(id),false);
  openEventSchedule();
  assert.ok(clearLiveEvent(id));
  assert.match(eventCalendarScreen(state,'schedule'),/event-backlog-row/);
  assert.doesNotMatch(developmentScreen(),/Login celebration/);
  mc(0);
});
