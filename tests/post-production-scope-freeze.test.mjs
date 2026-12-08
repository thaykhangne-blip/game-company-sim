import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { prodDone, toPost } from '../src/development.js';
import { canCommissionForRelease } from '../src/release-planning.js';
import { launchRosterStatus } from '../src/launch-roster.js';
import { commissionUpdate } from '../src/simulation.js';
import { addItem, commission, frameworkEditor } from '../src/roster.js';
import { autoCommissionRosterModel, quoteAutoRoster } from '../src/roster-auto.js';
import { rosterCreationPanel } from '../src/ui.js';
import { eventWorkspace } from '../src/live-ui.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { saveBanner } from '../src/banners.js';

const characters = () => [
  ...Array.from({length:3},(_,i)=>({id:i+1,t:'5c',r:5,done:1,n:'Five '+i,pw:70})),
  ...Array.from({length:5},(_,i)=>({id:i+4,t:'4c',r:4,done:1,n:'Four '+i,pw:70}))
];

test('cannot enter post-production until all launch roster requirements are finished', t => {
  const { state }=gameFixture(t,1);
  state.items=[{id:1,t:'5c',r:5,done:1,n:'First'}];
  assert.equal(prodDone(),true,'base pipelines are complete');
  assert.equal(launchRosterStatus(state).ready,false);
  const cash=state.cash;
  assert.equal(toPost(),false);
  assert.equal(state.ph,1);
  assert.equal(state.jobs.qa,undefined);
  assert.equal(state.cash,cash);
  state.items=characters();
  assert.equal(launchRosterStatus(state).ready,true);
  assert.equal(toPost(),true);
  assert.equal(state.ph,2);
  assert.ok(state.jobs.qa,'final QA remains a post-production task');
  assert.equal(toPost(),false,'cannot repeat transition');
});

test('post-production refuses fresh events, manual and automatic roster commissions and framework resets', t => {
  const { state }=gameFixture(t,1);
  state.items=characters();
  assert.equal(commissionUpdate('event','login'),true);
  const prior=state.updates[0].id;
  assert.equal(toPost(),true);
  const before={cash:state.cash,items:state.items.length,updates:state.updates.length,
    jobs:Object.keys(state.jobs).sort(),framework:structuredClone(state.framework)};
  assert.equal(canCommissionForRelease(state),false);
  assert.equal(commissionUpdate('event','casual'),false);
  assert.match(state.ui.updateError,/locked in post-production/);
  assert.equal(addItem('4c'),false);
  assert.equal(commission('5c'),false);
  assert.equal(quoteAutoRoster(state,'4c').ok,false);
  assert.equal(autoCommissionRosterModel(state,'4c').ok,false);
  assert.equal(frameworkEditor(),false);
  assert.deepEqual({cash:state.cash,items:state.items.length,updates:state.updates.length,
    jobs:Object.keys(state.jobs).sort(),framework:state.framework},before,
    'blocked actions cannot spend money or add work');
  assert.doesNotMatch(rosterCreationPanel(),/Auto-create|Customize ·/);
  assert.match(rosterCreationPanel(),/Roster scope locked/);
  const event=eventWorkspace(state);
  assert.doesNotMatch(event,/dev:new-events|Commission event|commissionUpdate\('event'/);
  assert.match(event,/Event calendar/);
  state.lw=15;
  assert.equal(setEventWeek(state,prior,15).ok,true,'existing commissions remain schedulable');
  const banner=saveBanner(state,{kind:'standard',name:'Launch Standard',pool:[1,2],
    s:state.lw,w:null,rate:.8});
  assert.equal(banner.ok,true,banner.error);
  assert.ok(state.jobs['u:'+prior],'existing event production is not cancelled');
});

test('live operations commissions remain possible with an active release plan', t => {
  const { state }=gameFixture(t,3);
  state.research.unlocked.events=true;
  assert.equal(canCommissionForRelease(state),false);
  state.releasePlans=[{id:1,status:'draft',contentKeys:[],name:'New version'}];
  assert.equal(canCommissionForRelease(state),true);
});
