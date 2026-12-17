import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { developmentScreen, developmentNav } from '../src/ui.js';
import { liveScreen } from '../src/live-ui.js';
import { selectDevelopmentTab, normalizeNavigation } from '../src/navigation.js';
import { initializeNewExecutivePlanning } from '../src/executive-planning.js';
import { launchPlannerSnapshot } from '../src/readiness-dashboard.js';
import { pendingDecision } from '../src/pending-decision.js';
import { launchGame } from '../src/development.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { saveBanner, launchStandardBannerStatus } from '../src/banners.js';
import { load } from '../src/storage.js';

const find = (state, id) => launchPlannerSnapshot(state).tiles.find(tile => tile.id === id);
const characters = () => Array.from({length:8}, (_,i) => ({
  id:i+1, t:i<3?'5c':'4c', r:i<3?5:4, n:'Hero '+i, done:1, pw:70, bannerTier:'standard'
}));

test('launch and live projects share brief, planner, then three grouped production menus', t => {
  const {state}=gameFixture(t,0);
  state.ui.devTab='overview';
  const launch=developmentNav();
  state.ph=3; state.ui.liveTab='releases';
  const live=liveScreen().match(/<nav class="subnav grouped-subnav[^>]*>[\s\S]*?<\/nav>/)[0];
  for (const nav of [launch,live]) {
    const indices=['>CEO Brief','>Release Planner','aria-label="Production sections"','aria-label="Content sections"','aria-label="Engagement sections"'].map(label=>nav.indexOf(label));
    assert.ok(indices.every((v,i)=>v>=0 && (i===0||v>indices[i-1])));
    assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
    assert.doesNotMatch(nav,/aria-label="Release sections"/);
  }
  assert.doesNotMatch(launch,/>Updates<|>Bug Fixing<|>Improvements<|>Cosmetics</);
  assert.match(launch,/>Features<|>Features<span/);
});

test('launch brief connects to the planner and feature details remain accessible', t => {
  const {state,fields}=gameFixture(t,0);
  state.g.theme=null; state.g.mechanics=null;
  initializeNewExecutivePlanning(state);
  selectDevelopmentTab('brief');
  assert.match(fields.get('#main').innerHTML,/World theme/);
  assert.match(fields.get('#main').innerHTML,/RPG mechanics/);
  selectDevelopmentTab('releases');
  assert.equal(state.ui.devTab,'overview');
  assert.match(fields.get('#main').innerHTML,/Release Planner · v1\.0\.0/);
  assert.match(fields.get('#main').innerHTML,/Review CEO Brief/);
  assert.match(fields.get('#main').innerHTML,/Before production/);
  selectDevelopmentTab('features');
  assert.match(fields.get('#main').innerHTML,/Feature catalog/);
  selectDevelopmentTab('story');
  assert.match(fields.get('#main').innerHTML,/Choose your world theme/);
});

test('old launch Overview, Updates and new planner deep links preserve save state', t=>{
  const {state}=gameFixture(t,1);
  const before=structuredClone(state.jobs);
  for (const old of ['overview','updates','releases']) {
    state.ui.devTab=old;
    assert.equal(normalizeNavigation(state).devTab,'overview');
  }
  state.ui.devTab='features';
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.ui.devTab,'features');
  assert.deepEqual(runtime.S.jobs,before);
  runtime.S.ph=3;
  selectDevelopmentTab('updates');
  assert.equal(runtime.S.ui.liveTab,'features');
});

test('engagement readiness marks only actual launch requirements, without mutating the save', t=>{
  const {state}=gameFixture(t,1);
  const before=JSON.stringify(state);
  assert.equal(find(state,'events').required,false);
  assert.equal(find(state,'marketing').required,false);
  assert.equal(JSON.stringify(state),before);
  state.ph=2; state.mk=null; state.lw=null; state.qa=1; state.jobs={};
  assert.equal(find(state,'marketing').alert,true);
  assert.equal(find(state,'marketing').required,true);
  assert.equal(find(state,'events').alert,false);
  assert.match(developmentNav(),/Marketing<span class="pending-design-mark"/);
  state.mk=0;
  assert.equal(find(state,'marketing').percent,100);
  assert.doesNotMatch(developmentNav(),/Marketing<span class="pending-design-mark"/);
});

test('post-QA launch setup pauses for Standard banner and a commissioned event date',t=>{
  const {state}=gameFixture(t,2);
  state.items=characters(); state.qa=1; state.mk=0; state.lw=12; state.jobs={};
  assert.equal(pendingDecision(state)?.area,'banners');
  const result=saveBanner(state,{name:'Standard',kind:'standard',pool:[1,2],s:12,w:null});
  assert.equal(result.ok,true,result.error);
  assert.equal(launchStandardBannerStatus(state).ready,true);
  (state.updates ||= []).push({id:1,type:'event',name:'Launch celebration',launchEvent:true,done:true,eventCategory:'general'});
  assert.equal(pendingDecision(state)?.area,'events');
  assert.equal(find(state,'events').alert,true);
  state.d=77;
  assert.equal(launchGame(),false,'direct publication cannot skip the event date');
  assert.equal(setEventWeek(state,1,12).ok,true);
  assert.equal(pendingDecision(state),null);
  assert.equal(find(state,'events').percent,100);
  assert.match(developmentScreen(),/Release Planner/);
  assert.equal(launchGame(),true,'all launch checkpoints allow publication');
  assert.equal(state.ph,3);
});
