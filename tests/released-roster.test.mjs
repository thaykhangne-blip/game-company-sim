import test from 'node:test';
import assert from 'node:assert/strict';
import { releasedRosterIndex, releasedGroups, collectionPageSize } from '../src/released-roster.js';

function collection() {
  return {
    g:{n:'Astra'}, gameId:1, ph:3,
    releases:[
      {id:8,week:22,version:'1.2.0',type:'character',itemId:3},
      {id:9,week:40,version:'1.3.0',contentKeys:['r:1','u:2','r:4','r:6']}
    ],
    items:[
      {id:1,t:'5c',n:'Étoile',done:1,element:'Fire',type:'Sword',role:'Damage',bannerTier:'limited',pw:91},
      {id:2,t:'4c',n:'Mira',done:1,element:'Ice',type:'Bow',role:'Support',pw:82},
      {id:3,t:'5c',n:'Mira',done:1,element:'Wind',type:'Sword',role:'Healer',bannerTier:'special',pw:95},
      {id:4,t:'5w',n:'Ember & Ash',done:1,type:'Sword',role:'Power',weaponTier:'limited',signatureCharacterId:1},
      {id:5,t:'4c',n:'In production',done:0}, {id:6,t:'4w',n:'Moon',done:1,type:'Sword',signatureCharacterId:3},
      {id:7,t:'5w',n:'Held',done:1,releasePending:true,type:'Sword',signatureCharacterId:2},
      {id:8,t:'5c',n:'Awaiting release',done:1,releasePending:true},
      {id:9,t:'4w',n:'Mist',done:1,type:'Bow',releasedWeek:19}
    ]
  };
}
const ids = result => result.groups.flatMap(group => group.entries.map(row => row.item.id));

test('smart groups show newly released members once and keep pending work out', () => {
  const state=collection(), before=structuredClone(state);
  const {characters,weapons,entries}=releasedRosterIndex(state);
  const result=releasedGroups(characters);
  assert.deepEqual(result.groups.map(group=>group.name),['Latest additions · v1.3.0','5★ Featured','4★']);
  assert.deepEqual(ids(result),[1,3,2]);
  assert.deepEqual(ids(releasedGroups(weapons)),[6,4,9]);
  assert.equal(entries.get(9).version,'Week 19');
  assert.equal(entries.get(2).version,'');
  assert.equal(entries.get(2).pending,1);
  assert.equal(entries.get(2).links.length,0);
  assert.deepEqual(state,before);
});

test('release links match exact IDs in both directions, including multiple and legacy signatures', () => {
  const state=collection();
  state.items.push({id:10,t:'4w',n:'Ember',done:1,signatureCharacterId:1});
  const {entries}=releasedRosterIndex(state);
  assert.deepEqual(entries.get(1).links.map(item=>item.id),[4,10]);
  assert.deepEqual(entries.get(4).links.map(item=>item.id),[1]);
  assert.deepEqual(entries.get(6).links.map(item=>item.id),[3]);
  assert.deepEqual(entries.get(9).links,[]);
  state.items.find(item=>item.id===7).releasePending=false;
  assert.equal(releasedRosterIndex(state).entries.get(2).links[0].id,7);
});

test('multi-word search matches accents, roles, versions and signatures without disclosing held weapons', () => {
  const {characters,weapons}=releasedRosterIndex(collection());
  const search=(list,query)=>ids(releasedGroups(list,{query}));
  assert.deepEqual(search(characters,'  ETOILE   ash  '),[1]);
  assert.deepEqual(search(weapons,'étoile sword'),[4]);
  assert.deepEqual(search(characters,'v1.2.0 Healer'),[3]);
  assert.deepEqual(search(characters,'Held'),[]);
  assert.equal(releasedGroups(characters,{query:'Mira'}).groups[0].name,'5★ Featured');
});

test('rarity, tier, category and signature filters combine independently of grouping and sorting', () => {
  const {characters,weapons}=releasedRosterIndex(collection());
  assert.deepEqual(ids(releasedGroups(characters,{query:'Mira',element:'Wind',rarity:'5',type:'Sword',
    role:'Healer',tier:'Special',signature:'paired'})),[3]);
  assert.deepEqual(ids(releasedGroups(weapons,{signature:'unpaired',tier:'Standard'})),[9]);
  assert.deepEqual(ids(releasedGroups(characters,{group:'none',sort:'power'})),[3,1,2]);
  assert.deepEqual(ids(releasedGroups(weapons,{group:'none',sort:'name'})),[4,9,6]);
  assert.deepEqual(ids(releasedGroups(characters,{rarity:'4',signature:'paired'})),[]);
  for(const group of ['element','role','type','tier','release','rarity','none'])
    assert.deepEqual(ids(releasedGroups(characters,{group})).sort(),[1,2,3]);
});

test('large collections limit rendered cards without losing matches or duplicating them across groups', () => {
  const items=Array.from({length:112},(_,i)=>({id:i+1,t:i%2?'4c':'5c',n:'Hero '+(i+1),done:1}));
  const {characters}=releasedRosterIndex({items});
  assert.equal(releasedGroups(characters).shown,collectionPageSize);
  const more=releasedGroups(characters,{limit:72});
  assert.equal(more.count,112);
  assert.equal(new Set(ids(more)).size,72);
  assert.deepEqual(ids(releasedGroups(characters,{query:'hero 112'})),[112]);
  assert.equal(releasedGroups([]).count,0);
});
