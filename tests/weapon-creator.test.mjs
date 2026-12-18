import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { rosterProfilePlan, weaponFit, weaponAudience } from '../src/roster-profile-balance.js';
import { managerRosterBlueprint } from '../src/manager-roster-blueprint.js';
import { autoCommissionRosterModel } from '../src/roster-auto.js';
import { PACKAGES } from '../src/config.js';

test('weapon coverage includes unreleased work, separates heroes and ignores future headliners',t=>{
  const {state}=gameFixture(t,1);
  state.framework=structuredClone(PACKAGES.genshin);
  state.items=[
    {id:1,t:'5c',n:'Zara',type:'Sword',role:'Main DPS',done:1},
    {id:2,t:'4c',n:'Neve',type:'Catalyst',role:'Healer',done:0},
    {id:3,t:'5w',n:'Snow',type:'Sword',role:'Damage',done:1},
    {id:4,t:'4w',n:'Sun',type:'Sword',role:'Energy recharge',done:1,releasePending:true}
  ];
  state.iid=4;
  state.bans=[{id:1,item:3,kind:'weapon',s:3},{id:2,item:4,kind:'weapon',s:30}];
  const before=structuredClone(state);
  const plan=rosterProfilePlan(state,'4w');
  assert.deepEqual(plan.profile,{type:'Catalyst',role:'Healing'});
  assert.deepEqual(weaponAudience(plan,plan.profile).matches.map(hero=>hero.n),['Neve']);
  assert.match(weaponFit(plan,plan.profile).message,/Neve/);
  const sword=plan.fields.find(field=>field.group==='types').rows.find(row=>row.value==='Sword');
  assert.deepEqual([sword.ready,sword.planned],[1,1]);
  assert.match(weaponFit(plan,state.items[2]).message,/last weapon banner.*Snow/);
  assert.match(weaponFit(plan,state.items[3]).message,/Sun.*planned/);
  assert.match(weaponFit(plan,{type:'Bow',role:'Damage'}).message,/No current or planned hero/);
  assert.deepEqual(state,before);
  for(const rarity of ['4w','5w','4w','5w']){
    const pick=rosterProfilePlan(state,rarity).profile;
    const result=autoCommissionRosterModel(state,rarity);
    assert.ok(result.ok,result.error);
    assert.deepEqual({type:result.item.type,role:result.item.role},pick);
    assert.ok(['Catalyst','Sword'].includes(pick.type));
    assert.equal(result.item.weaponTier,'standard');
  }
});

test('one usable type beats an unusable banner rotation and a signature keeps the matching function',()=>{
  const hero={id:1,t:'5c',n:'Aris',role:'Healer',type:'Staff'};
  const state={framework:{types:['Bow','Staff'],functions:['Healing']},
    items:[hero,{id:2,t:'5w',n:'Echo',type:'Staff',role:'Healing',done:1}],
    bans:[{id:1,kind:'weapon',item:2,s:1}]};
  assert.deepEqual(rosterProfilePlan(state,'5w').profile,{type:'Staff',role:'Healing'});
  state.framework.functions.push('Energy');
  assert.equal(rosterProfilePlan(state,'4w').profile.role,'Energy');
  const pair=rosterProfilePlan(state,'5w',{signatureHero:hero});
  assert.deepEqual(pair.profile,{type:'Staff',role:'Healing'});
  assert.equal(weaponFit(pair,pair.profile).overlap,true);
});

test('manager optional weapon matches the creator after the proposed pair and four-star hero are queued',t=>{
  const {state}=gameFixture(t);
  state.framework=structuredClone(PACKAGES.genshin);
  const plan={id:4,name:'Wind',contentKeys:[],executive:{directives:{
    targets:{characters:1,weapons:1},rosterExtras:{characters4:true,weapons4:true}}}};
  const before=structuredClone(state);
  const proposal=managerRosterBlueprint(state,plan);
  assert.equal(proposal.valid,true);
  assert.deepEqual(state,before);
  const [hero,signature,extra,weapon]=proposal.entries.map(row=>row.item);
  assert.equal(signature.signatureCharacterId,hero.id);
  assert.equal(signature.type,hero.type);
  assert.ok([hero.type,extra.type].includes(weapon.type));
  const queued={...state,items:[hero,signature,extra],iid:extra.id};
  const suggestion=rosterProfilePlan(queued,'4w',{planId:plan.id});
  assert.deepEqual(suggestion.profile,{type:weapon.type,role:weapon.role});
  assert.deepEqual(weaponFit(suggestion,suggestion.profile),proposal.entries.at(-1).fit);
});
