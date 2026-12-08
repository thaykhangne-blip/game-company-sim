import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { liveRosterSnapshot } from '../src/live-roster-snapshot.js';
import { liveRosterCompositionCard, rosterCompositionCard } from '../src/quality-ui.js';
import { liveRosterScreen } from '../src/ui.js';

function populate(state) {
  state.framework = {
    roles: ['Main DPS', 'Healer', 'Support'],
    elements: ['Flame', 'Tide', 'Gale'],
    types: ['Sword', 'Bow', 'Spear'],
    functions: ['Damage', 'Energy']
  };
  state.items = [
    { id:1,t:'4c',r:4,n:'Nova',e:'✦',done:1,role:'Main DPS',element:'Flame',type:'Sword' },
    { id:2,t:'5c',r:5,n:'Tidekeeper',e:'✦',done:1,role:'Healer',element:'Tide',type:'Bow' },
    { id:3,t:'4w',r:4,n:'Vanguard',e:'⚔',done:1,role:'Damage',type:'Sword' },
    { id:4,t:'5w',r:5,n:'Recharge',e:'⚔',done:1,releasePending:true,role:'Energy',type:'Bow' },
    { id:5,t:'4c',r:4,n:'Galehunter',e:'✦',done:0,role:'Support',element:'Gale',type:'Sword' },
    { id:6,t:'5c',r:5,n:'Tempest',e:'✦',done:1,releasePending:true,role:'Support',element:'Gale',type:'Bow' },
    { id:7,t:'4w',r:4,n:'Pulse',e:'⚔',done:0,role:'Energy',type:'Bow' },
    { id:8,t:'5c',r:5,n:'Flare',e:'✦',done:1,role:'Main DPS',element:'Flame',type:'Sword' }
  ];
  state.iid=8;
}

function dimension(snapshot,id) {
  const found=snapshot.dimensions.find(entry=>entry.id===id);
  assert.ok(found,'missing '+id);
  return found;
}
function countOf(snapshot,id,name) {
  const found=dimension(snapshot,id).counts.find(entry=>entry.name===name);
  assert.ok(found,'missing '+id+'/'+name);
  return [found.released,found.queued];
}

test('Live roster snapshot counts all released members to date, keeping pending units separate',t=>{
  const {state}=gameFixture(t,3);
  populate(state);
  const saved=JSON.stringify(state);
  const snapshot=liveRosterSnapshot(state);
  assert.equal(snapshot.releasedCharacters,3);
  assert.equal(snapshot.releasedWeapons,1);
  assert.equal(snapshot.queuedCharacters,2);
  assert.equal(snapshot.queuedWeapons,2);
  assert.deepEqual(snapshot.rarities.map(item=>[item.id,item.released,item.queued]),
    [['4c',1,1],['5c',2,1],['4w',1,1],['5w',0,1]]);
  assert.deepEqual(countOf(snapshot,'character-roles','Main DPS'),[2,0]);
  assert.deepEqual(countOf(snapshot,'character-roles','Support'),[0,2]);
  assert.deepEqual(countOf(snapshot,'character-elements','Gale'),[0,2]);
  assert.deepEqual(countOf(snapshot,'character-elements','Flame'),[2,0]);
  assert.deepEqual(countOf(snapshot,'character-types','Spear'),[0,0]);
  assert.deepEqual(countOf(snapshot,'character-types','Bow'),[1,1]);
  assert.deepEqual(countOf(snapshot,'weapon-types','Bow'),[0,2]);
  assert.deepEqual(countOf(snapshot,'weapon-functions','Energy'),[0,2]);
  assert.deepEqual(countOf(snapshot,'weapon-functions','Damage'),[1,0]);
  assert.ok(snapshot.gaps.some(entry=>entry.name==='Spear' && entry.queued===0));
  assert.equal(JSON.stringify(state),saved,'snapshot is read-only and must not change game data');
});

test('Live roster UI displays category count circles, pending counts and specific gaps',t=>{
  const {state}=gameFixture(t,3);
  populate(state);
  const html=liveRosterCompositionCard();
  assert.match(html,/data-live-roster-composition="current"/);
  for(const id of ['4c','5c','4w','5w'])
    assert.match(html,new RegExp('data-live-roster-rarity="'+id+'"'));
  for(const id of ['character-roles','character-elements','character-types',
    'weapon-functions','weapon-types'])
    assert.match(html,new RegExp('data-live-roster-dimension="'+id+'"'));
  assert.match(html,/data-live-roster-category="character-elements" data-live-roster-value="Gale"/);
  assert.match(html,/data-live-roster-category="character-roles" data-live-roster-value="Support"/);
  assert.match(html,/data-live-roster-category="weapon-functions" data-live-roster-value="Energy"/);
  assert.match(html,/data-live-roster-category="weapon-types" data-live-roster-value="Spear"/);
  assert.match(html,/aria-label="Support: 0 released, 2 in development or awaiting release"/);
  assert.match(html,/\+2 upcoming/);
  assert.match(html,/Not represented/);
  assert.match(html,/What to develop next/);
  assert.match(html,/Unrepresented categories without a commission underway/);
  assert.match(html,/Counts in circles include only released characters and weapons/);
  assert.doesNotMatch(html,/data-roster-missing-count/,'Live uses its own count-based presentation');
});

test('Live roster screen uses full-width circle dashboard; prelaunch retains detailed coverage view',t=>{
  const {state}=gameFixture(t,3);
  state.ui.liveTab='roster';
  const html=liveRosterScreen();
  assert.match(html,/class="c live-roster-composition"/);
  assert.match(html,/data-live-roster-composition="current"/);
  assert.match(html,/class="c development-roster-list"/);
  assert.match(html,/Create roster/);
  assert.doesNotMatch(html,/roster-composition-details/);
  const prelaunch=rosterCompositionCard();
  assert.match(prelaunch,/roster-coverage-row/);
  assert.match(prelaunch,/roster-composition-details/);
  assert.doesNotMatch(prelaunch,/live-roster-count-circle/);
});

test('Released and held members switch counts only when they are published',t=>{
  const {state}=gameFixture(t,3);
  populate(state);
  const before=liveRosterSnapshot(state);
  const held=state.items.find(item=>item.id===4);
  held.releasePending=false;
  const after=liveRosterSnapshot(state);
  assert.equal(after.releasedWeapons,before.releasedWeapons+1);
  assert.equal(after.queuedWeapons,before.queuedWeapons-1);
  assert.deepEqual(countOf(before,'weapon-functions','Energy'),[0,2]);
  assert.deepEqual(countOf(after,'weapon-functions','Energy'),[1,1]);
  assert.equal(after.rarities.find(entry=>entry.id==='5w').released,1);
  assert.equal(state.items[3].id,4);
});

test('Roster composition escapes custom framework labels and handles empty category sets',t=>{
  const {state}=gameFixture(t,3);
  state.framework={roles:['Support & Heal','<script>alert(1)</script>'],
    elements:[],types:['Sword'],functions:[]};
  const html=liveRosterCompositionCard();
  assert.match(html,/Support &amp; Heal/);
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/No categories defined in the combat framework/);
  assert.equal(liveRosterSnapshot(state).dimensions.find(d=>d.id==='character-elements').total,0);
});
