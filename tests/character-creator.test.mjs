import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { PACKAGES } from '../src/config.js';
import { rosterProfilePlan, characterFit, signatureFunction } from '../src/roster-profile-balance.js';
import { managerRosterBlueprint } from '../src/manager-roster-blueprint.js';
import { autoCommissionRosterModel } from '../src/roster-auto.js';
import { quoteRosterScope } from '../src/roster-commission-plan.js';
import { rosterCtl } from '../src/ui.js';
import { $f } from '../src/utils.js';

const profile = ({role,element,type})=>({role,element,type});

test('ready, in-production and unreleased characters count once, weapons do not count',t=>{
  const {state}=gameFixture(t);
  state.framework=structuredClone(PACKAGES.genshin);
  state.items=[
    {id:1,t:'5c',n:'Opal',role:'Healer',element:'Hydro',type:'Bow',done:1},
    {id:2,t:'4c',n:'Jade',role:'Healer',element:'Pyro',type:'Sword',done:0},
    {id:3,t:'4c',n:'Dawn',role:'Support',element:'Geo',type:'Bow',done:1,releasePending:true},
    {id:4,t:'5w',role:'Healing',type:'Bow',done:1}
  ];
  state.bans=[{id:1,kind:'limited',s:5,item:1},{id:2,kind:'limited',s:15,item:2}];
  const before=structuredClone(state);
  const plan=rosterProfilePlan(state,'5c');
  const counts=plan.fields.map(field=>field.rows.map(row=>[row.ready,row.planned]));
  assert.deepEqual(counts[0][3],[1,1]);
  assert.deepEqual(counts[0][2],[0,1]);
  assert.deepEqual(counts[2][3],[1,1]);
  assert.match(characterFit(plan,state.items[0]).message,/last banner.*Opal/);
  assert.match(characterFit(plan,state.items[1]).message,/Jade.*planned/);
  assert.ok(!['Healer','Support'].includes(plan.profile.role));
  assert.deepEqual(state,before);
});

test('the launch pick and Auto agree at each rarity as the queue grows',t=>{
  const {state}=gameFixture(t,1);
  state.framework=structuredClone(PACKAGES.wuthering);
  for(const type of ['4c','5c','4c','5c','4c','4c','5c','4c']){
    const pick=rosterProfilePlan(state,type).profile;
    const result=autoCommissionRosterModel(state,type);
    assert.ok(result.ok,result.error);
    assert.deepEqual(profile(result.item),pick);
    assert.ok(result.item.lore.includes(pick.role));
    assert.equal(result.item.bannerTier,'standard');
  }
  assert.equal(new Set(state.items.map(item=>item.role)).size,4);
  assert.equal(new Set(state.items.map(item=>item.element)).size,6);
});

test('similar usage favors a new role and element pairing or a gap at this rarity',t=>{
  const {state}=gameFixture(t);
  state.framework={roles:['A','B'],elements:['Day','Night'],types:['Staff'],functions:['Power']};
  state.items=[{t:'5c',role:'A',element:'Day',type:'Staff'},
    {t:'4c',role:'B',element:'Night',type:'Staff'}];
  const pick=rosterProfilePlan(state,'5c',{random:()=>0}).profile;
  assert.deepEqual(pick,{role:'A',element:'Night',type:'Staff'});
  state.framework.elements=['Day'];
  state.items[1].element='Day';
  assert.equal(rosterProfilePlan(state,'5c').profile.role,'B');
  assert.equal(rosterProfilePlan(state,'4c').profile.role,'A');
});

test('a manager previews the same first pick and complements it with a compatible signature',t=>{
  const {state}=gameFixture(t);
  state.framework=structuredClone(PACKAGES.genshin);
  const plan={id:7,name:'Winter',contentKeys:[],executive:{directives:{
    targets:{characters:2,weapons:2},rosterExtras:{characters4:true}}}};
  const before=structuredClone(state);
  const blueprint=managerRosterBlueprint(state,plan);
  assert.ok(blueprint.valid);
  const [first,second,weapon]=blueprint.entries.map(row=>row.item);
  assert.deepEqual(profile(first),rosterProfilePlan(state,'5c',{planId:plan.id}).profile);
  assert.equal(first.role,'Main DPS');
  assert.notEqual(first.role,second.role);
  assert.equal(weapon.type,first.type);
  assert.equal(weapon.role,'Damage');
  assert.equal(weapon.signatureCharacterId,first.id);
  assert.ok(blueprint.entries.at(-1).fit.message);
  assert.deepEqual(managerRosterBlueprint(state,plan),blueprint);
  assert.deepEqual(state,before);
});

test('signature functions respect roles and use the actual custom weapon pool',t=>{
  const {state}=gameFixture(t);
  state.framework=structuredClone(PACKAGES.starrail);
  for(const [role,expected] of [['Preservation','Protection'],['Abundance','Healing'],
    ['Harmony','Buffing'],['Nihility','Debuffing'],['Hunt','Damage']])
    assert.equal(signatureFunction(state,{role,type:'Light Cone'}),expected);
  state.framework.functions=['Pulse','Ward'];
  state.items=[{id:1,t:'5w',role:'Pulse',type:'Staff'}];
  assert.equal(signatureFunction(state,{role:'Oracle',type:'Staff'}),'Ward');
  assert.equal(signatureFunction(state,{role:'Oracle',type:'Bow'}),'Pulse');
});

test('live entry price includes the required weapon and research savings',t=>{
  const {state}=gameFixture(t);
  state.research.unlocked['asset-library']=true;
  const combined=quoteRosterScope(state,'5c').cost+quoteRosterScope(state,'5w').cost;
  const card=rosterCtl().split('data-roster-choice="5c"')[1].split('</article>')[0];
  assert.ok(card.includes('Includes signature weapon'));
  assert.ok(card.includes($f(combined)));
});
