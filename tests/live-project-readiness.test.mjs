import {eventCreateContent} from '../src/live-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveProjectDashboard, liveScreen, openLiveProject } from '../src/live-ui.js';
import { createUpdatePlan } from '../src/release-planning.js';

const CATEGORIES = ['features','roster','cosmetics','endgame','events','promotions','bugfix','qa','banners','marketing'];

test('ten release readiness circles are in Release Planner, not Overview', t => {
  const { state } = gameFixture(t, 3);
  assert.deepEqual(liveProjectReadiness(state).tiles.map(tile => tile.id), CATEGORIES);
  const empty = liveProjectDashboard(state);
  assert.equal((empty.match(/class="readiness-circle-tile/g) || []).length, 10,
    'readiness remains visible without a release plan');
  assert.deepEqual([...empty.matchAll(/data-live-readiness="([^"]+)"/g)].map(entry => entry[1]), CATEGORIES);
  assert.doesNotMatch(empty, /readiness-circle-inner"><b>\d+%/);
  const plan = createUpdatePlan(state, 'Named major version', 'major');
  assert.equal(plan.ok, true, plan.error);
  state.ui.liveTab = 'releases';
  const html = liveScreen();
  assert.equal((html.match(/class="readiness-circle-tile/g) || []).length, 10);
  assert.deepEqual([...html.matchAll(/data-live-readiness="([^"]+)"/g)].map(entry => entry[1]), CATEGORIES);
  assert.match(html, /Features &amp; Patches/);
  assert.match(html, /New Characters &amp; Weapons/);
  assert.match(html, /Release QA/);
  assert.match(html, /data-live-readiness="qa"[^>]*onclick="openLiveProject\('qa'\)"/);
  assert.doesNotMatch(html, /onclick="selectLiveTab\('qa'\)"/);
  assert.match(html, /Production readiness · v1\.1\.0/);
  assert.doesNotMatch(html, /readiness-circle-inner"><b>\d+%/);
  assert.match(html, /--readiness-progress:0%/);
  assert.match(html, /data-live-readiness="promotions"[^>]*onclick="selectLiveTab\('promotions'\)"/);
  assert.match(html, /data-live-readiness="banners"/);
  assert.match(html, /data-live-readiness="marketing"/);
  assert.match(html, /readiness-circle-pct/);
  state.ui.liveTab = 'overview';
  assert.doesNotMatch(liveScreen(), /data-live-readiness=/);
});

test('feature and event pipelines get independent readiness percentages', t => {
  const { state } = gameFixture(t, 3);
  state.updates = [
    { id: 1, type: 'patch', name: 'Reliability pass', done: false },
    { id: 2, type: 'event', name: 'Holiday event', done: false },
    { id: 3, type: 'chapter', name: 'Published chapter', done: true },
    { id: 4, type: 'feature', name: 'Ready feature', done: false, ready: true }
  ];
  state.jobs['u:1'] = { need: 20, prog: 5, stages:
    [{ need: 10, name: 'Triage', approved: true }, { need: 10, name: 'Repair', approved: false }] };
  state.jobs['u:2'] = { need: 10, prog: 4, stages:
    [{ need: 10, name: 'Event pitch', approved: false }] };
  const board = liveProjectReadiness(state);
  assert.equal(board.active, 3);
  assert.equal(board.pending, 1);
  assert.deepEqual(board.groups.features.map(item => item.percent), [25,100]);
  assert.deepEqual(board.groups.events.map(item => item.percent), [40]);
  assert.equal(board.tiles[0].percent, 63);
  assert.equal(board.tiles[4].percent, 40);
  assert.deepEqual(board.tiles.map(tile => tile.count), [2,0,0,0,1,0,0,0,0,0]);
  const html = liveProjectDashboard(state);
  assert.match(html, /data-live-readiness="features"/);
  assert.match(html, /readiness-circle-inner"><b>2<\/b>/);
  assert.match(html, /readiness-circle-inner"><b>1<\/b>/);
  assert.doesNotMatch(html, /% complete/);
  state.ui.liveTab = 'features';
  assert.match(liveScreen(), /Reliability pass/);
  assert.doesNotMatch(liveScreen(), /Holiday event/);
  const version = createUpdatePlan(state, 'Current festival version', 'major').plan;
  state.updates.find(item => item.id === 2).commissionPlanId = version.id;
  state.ui.liveTab = 'events';
  assert.doesNotMatch(liveScreen(), /Holiday event/);
  assert.match(eventCreateContent(state), /Holiday event/);
  assert.doesNotMatch(liveScreen(), /Reliability pass/);
  assert.doesNotMatch(liveScreen(), /Published chapter/);
});

test('characters and weapons share Roster readiness; Banners stay separate from Events', t => {
  const { state } = gameFixture(t, 3);
  state.items = [
    { id: 9, n: 'Solar Scout', t: '4c', done: 0 },
    { id: 10, n: 'Released Hero', t: '5c', done: 1 },
    { id: 11, n: 'Dawn Lance', t: '5w', done: 0 }
  ];
  state.jobs['r:9'] = { need: 20, prog: 10,
    stages: [{ need: 20, name: 'Build', approved: true }] };
  state.jobs['r:11'] = { need: 30, prog: 9,
    stages: [{ need: 30, name: 'Forge', approved: true }] };
  state.jobs['i:gameplay'] = { need: 12, prog: 3,
    stages: [{ need: 12, name: 'Mechanics', approved: true }] };
  state.bans = [{ id: 4, kind: 'limited', name: 'Solar banner', pool: [10],
    item: 10, s: 12, w: 2, rate: .8 }];
  const before = JSON.stringify(state);
  const board = liveProjectReadiness(state);
  assert.deepEqual(board.groups.roster.map(item => item.name), ['Solar Scout', 'Dawn Lance']);
  assert.equal(board.tiles[1].percent, 40);
  assert.equal(board.tiles[0].percent, 25);
  assert.deepEqual(board.groups.events, [], 'an active/scheduled banner is not an Event commission');
  assert.deepEqual(board.groups.bugfix, [], 'unpackaged bug reports are not production');
  assert.equal(board.tiles[4].percent, 0);
  assert.equal(board.tiles[3].status, 'No active work');
  assert.equal(JSON.stringify(state), before);
});

test('Promotions ring follows Events and counts only offers and shop packs for the current release', t => {
  const { state } = gameFixture(t,3);
  const first=createUpdatePlan(state,'Offer version','major');
  assert.equal(first.ok,true,first.error);
  const plan=first.plan;
  state.livePromotions=[
    {id:31,planId:plan.id,presetId:'discount'},
    {id:32,planId:999,presetId:'combo'}
  ];
  const standardPack=state.economyPacks.packs.find(pack=>pack.enabled);
  state.economyPacks.packs.push({...standardPack,id:'custom-41',
    name:'New launch pack',source:'live',rewards:{},createdPlanId:plan.id});
  state.economyPacks.packs.push({...standardPack,id:'custom-42',
    name:'Old launch pack',source:'live',rewards:{},createdPlanId:999});
  state.economyPacks.nextId=43;
  const before=JSON.stringify(state);
  const board=liveProjectReadiness(state);
  assert.equal(board.tiles[4].id,'events');
  assert.equal(board.tiles[5].id,'promotions');
  const ring=board.tiles[5];
  assert.equal(ring.count,2);
  assert.equal(ring.percent,100);
  assert.equal(ring.pending,0);
  assert.match(ring.status,/2 packaged offers/);
  assert.deepEqual(board.groups.promotions.map(row=>row.key),
    ['promotion:31','promotion-pack:custom-41']);
  assert.equal(JSON.stringify(state),before,'readiness is view-only');
  const html=liveProjectDashboard(state);
  assert.match(html,/data-live-readiness="promotions"[^>]*onclick="selectLiveTab\('promotions'\)"/);
  state.livePromotions=state.livePromotions.filter(row=>row.id!==31);
  assert.equal(liveProjectReadiness(state).tiles[5].count,1);
  state.releasePlans[0].status='published';
  assert.equal(liveProjectReadiness(state).tiles[5].count,0,
    'prior release offers cannot leak into the next update');
});

test('Bug Fixing ring counts only packaged bugs and reflects Engineering progress', t => {
  const { state } = gameFixture(t, 3);
  state.liveHealth = { version:1, lastDay:state.d, nextId:3, issues: [
    { id:1, type:'crashes', severity:3, introducedDay:2, observedDay:3 },
    { id:2, type:'interface', severity:1, introducedDay:4, observedDay:5 }
  ] };
  const plan = createUpdatePlan(state, 'Repair update', 'hotfix').plan;
  state.ui.bugFixCandidates = [1,2];
  assert.equal(liveProjectReadiness(state).tiles.find(tile => tile.id === 'bugfix').count, 0);
  plan.bugFixIds = [1,2];
  state.jobs['bugfix:1'] = { need:40, prog:20 };
  state.jobs['bugfix:2'] = { need:20, prog:20 };
  const board = liveProjectReadiness(state);
  const ring = board.tiles.find(tile => tile.id === 'bugfix');
  assert.equal(ring.count, 2);
  assert.equal(ring.percent, 75);
  assert.match(ring.status, /1 fixed/);
  assert.deepEqual(board.groups.bugfix.map(entry => entry.percent), [50,100]);
  assert.match(liveProjectDashboard(state), /data-live-readiness="bugfix"/);
});

test('readiness rings and progress links route to dedicated Live tabs', t => {
  const { state } = gameFixture(t, 3);
  let lastSelector;
  const prior = globalThis.document;
  globalThis.document = { ...prior,
    querySelector(selector) {
      if (['[data-live-project-detail="3"]', '[data-live-project-type="patch"]',
           '[data-live-roster-id="9"]', '[data-live-improvement="gameplay"]',
           '.roster-commission-list'].includes(selector))
        return { open: false, scrollIntoView() { lastSelector = selector; } };
      return prior.querySelector(selector);
    }
  };
  for (const target of CATEGORIES) {
    assert.equal(openLiveProject('category', 0, target), true);
    assert.equal(state.ui.liveTab, target === 'qa' ? 'releases' : target);
  }
  state.updates = [{ id: 3, type: 'event', name: 'Summer', done: false }];
  assert.equal(openLiveProject('update', 3), true, 'event pipeline opens from its dedicated tab');
  assert.equal(lastSelector, '[data-live-project-detail="3"]');
  assert.equal(state.ui.liveTab, 'events');
  assert.equal(openLiveProject('aspect', 0, 'gameplay'), true);
  assert.equal(lastSelector, '[data-live-improvement="gameplay"]');
  assert.equal(state.ui.liveTab, 'features');
  assert.equal(openLiveProject('roster', 9), true);
  assert.equal(lastSelector, '[data-live-roster-id="9"]');
  assert.equal(state.ui.liveTab, 'roster');
  assert.equal(openLiveProject('category', 0, 'unknown'), false);
});

test('only launch-ready Live games can access version readiness', t => {
  const { state } = gameFixture(t, 2);
  assert.equal(liveProjectReadiness(state).active, 0);
  assert.doesNotMatch(liveScreen(), /data-live-readiness=/);
});

test('Marketing ring keeps tracking live campaigns without a release and never adds pending actions', t => {
  const { state } = gameFixture(t, 3);
  const history = state.marketingActivities.history;
  history.push({id:1,type:'dev-diary',phase:3,day:65,endDay:75,cost:100,gain:5,delivered:1});
  history.push({id:2,type:'studio-reveal',phase:3,day:35,endDay:60,cost:100,gain:5,delivered:5});
  const before = JSON.stringify(state);
  const board = liveProjectReadiness(state);
  const ring = board.tiles.find(tile => tile.id === 'marketing');
  assert.equal(ring.count,1,'only ongoing campaigns appear');
  assert.equal(ring.percent,50);
  assert.equal(ring.pending,0);
  assert.equal(ring.optional,true);
  assert.match(ring.status,/ongoing campaign/);
  assert.equal(board.actions,0);
  state.d=76;
  const idle=liveProjectReadiness(state).tiles.find(tile => tile.id === 'marketing');
  assert.equal(idle.count,0);
  assert.equal(idle.percent,0);
  assert.match(idle.status,/Optional/);
  assert.notEqual(JSON.stringify(state),before,'only the test clock changed');
});
