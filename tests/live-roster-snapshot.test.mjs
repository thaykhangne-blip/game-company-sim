import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { liveRosterSnapshot, gapTargets } from '../src/live-roster-snapshot.js';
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

test('composition starts with characters and separates open gaps from work underway',t=>{
  const {state}=gameFixture(t,3);
  populate(state);
  const html=liveRosterCompositionCard();
  assert.match(html,/data-live-roster-composition="current"/);
  for (const kind of ['character','weapon']) assert.ok(html.includes('data-composition-action="kind:'+kind+'"'));
  for (const id of ['4c','5c']) assert.ok(html.includes('data-live-roster-rarity="'+id+'"'));
  for (const id of ['character-roles','character-elements','character-types'])
    assert.ok(html.includes('data-live-roster-dimension="'+id+'"'));
  assert.doesNotMatch(html,/data-live-roster-dimension="weapon-/);
  assert.match(html,/data-live-roster-category="character-elements" data-live-roster-value="Gale"/);
  assert.match(html,/data-live-roster-category="character-roles" data-live-roster-value="Support"/);
  assert.match(html,/aria-label="Support, 0 released · \+2 upcoming"/);
  assert.match(html,/data-missing-category="Spear"/);
  assert.doesNotMatch(html,/data-missing-category="Support"/);
  assert.match(html,/with upcoming/);
  assert.match(html,/Released characters and weapons count toward coverage/);
  assert.doesNotMatch(html,/data-composition-action="draft:/,'no approved update');
});

test('launch and live group the same dimensions and retain their own roster workspaces',t=>{
  const {state}=gameFixture(t,3);
  state.ui.liveTab='roster';
  const html=liveRosterScreen();
  assert.match(html,/class="c live-roster-composition"/);
  assert.match(html,/class="c development-roster-list"/);
  assert.match(html,/Create roster/);
  assert.match(html,/data-composition="live"/);
  assert.match(html,/roster-composition-details/);
  state.ph=1;
  const prelaunch=rosterCompositionCard();
  assert.match(prelaunch,/data-composition="launch"/);
  assert.match(prelaunch,/roster-coverage-row/);
  assert.match(prelaunch,/roster-composition-details/);
  assert.match(prelaunch,/data-composition-action="draft:5c"/);
  state.ph=2;
  assert.doesNotMatch(rosterCompositionCard(),/data-composition-action="draft:/);
});

test('forecast gives each group equal weight and counts overlapping pending categories once',t=>{
  const {state}=gameFixture(t,3);
  populate(state);
  const saved=JSON.stringify(state);
  const snapshot=liveRosterSnapshot(state);
  assert.equal(snapshot.coverage,(2/3 + 2/3 + 2/3 + 1/2 + 1/3)/5);
  assert.equal(snapshot.projectedCoverage,(1 + 1 + 2/3 + 1 + 2/3)/5);
  assert.deepEqual(dimension(snapshot,'character-elements').counts[2].members.map(item=>item.id),[5,6]);
  assert.deepEqual(gapTargets(snapshot,'character'),{fields:{type:'Spear'}});
  assert.deepEqual(gapTargets(snapshot,'weapon'),{needsUser:'Spear'});
  assert.equal(JSON.stringify(state),saved);
  for(const item of state.items) { item.done=1; item.releasePending=false; }
  assert.equal(liveRosterSnapshot(state).coverage,snapshot.projectedCoverage);
});

test('a gap pick combines dimensions, pins the selected category and respects weapon users',t=>{
  const {state}=gameFixture(t,1);
  populate(state);
  state.items=state.items.filter(item=>item.id===1 || item.id===4);
  let snapshot=liveRosterSnapshot(state);
  assert.deepEqual(gapTargets(snapshot,'character',{id:'character-roles',name:'Support'}),
    {fields:{role:'Support',element:'Tide',type:'Bow'}},'a planned bow can serve the new character');
  assert.deepEqual(gapTargets(snapshot,'weapon'),{fields:{role:'Damage',type:'Sword'}});
  assert.deepEqual(gapTargets(snapshot,'weapon',{id:'weapon-types',name:'Spear'}),{needsUser:'Spear'});
  state.items.push({id:9,t:'4c',done:0,type:'Spear',role:'Healer',element:'Tide'});
  snapshot=liveRosterSnapshot(state);
  assert.deepEqual(gapTargets(snapshot,'weapon',{id:'weapon-types',name:'Spear'}),
    {fields:{role:'Damage',type:'Spear'}});
  assert.deepEqual(gapTargets(snapshot,'character'),{fields:{role:'Support',element:'Gale',type:'Bow'}});
});

test('empty and complete frameworks never offer a redundant plan',t=>{
  const {state}=gameFixture(t,1);
  state.framework={};
  const blank=liveRosterSnapshot(state);
  assert.equal(blank.coverage,null);
  assert.equal(blank.projectedCoverage,null);
  assert.equal(gapTargets(blank,'character'),null);
  state.framework={roles:['A'],elements:['B'],types:['C'],functions:['D']};
  state.items=[{id:1,t:'5c',role:'A',element:'B',type:'C',done:1},
    {id:2,t:'4w',role:'D',type:'C',done:0}];
  const filled=liveRosterSnapshot(state);
  assert.equal(filled.projectedCoverage,1);
  assert.equal(gapTargets(filled,'character'),null);
  assert.equal(gapTargets(filled,'weapon'),null);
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
