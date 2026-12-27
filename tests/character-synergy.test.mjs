import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerSynergy, characterSynergy, proposeCharacterSynergy, synergyLabel } from '../src/character-synergy.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runPlayerEconomyDay } from '../src/player-economy.js';
import { bannerScheduleContent } from '../src/banner-ui.js';

const hero={id:1,n:'Nia',t:'5c',r:5,role:'Damage',element:'Fire',done:1,bannerTier:'limited',pw:75};
const support={id:2,n:'Noa',t:'4c',r:4,role:'Support',element:'Water',done:1,pw:55};
test('a returning character can complement a new headliner without modifying the old roster',()=>{
  const fresh={...hero}, old={...support};
  const s={items:[old]};
  proposeCharacterSynergy(s,{id:1},[{item:fresh}]);
  assert.equal(fresh.synergyPartnerId,undefined);
  proposeCharacterSynergy(s,{id:2},[{item:fresh}]);
  assert.equal(fresh.synergyPartnerId,2);
  assert.deepEqual(old,support);
  assert.match(synergyLabel([old,fresh],old),/Coordinated strike with Nia/);
  assert.equal(characterSynergy(fresh,{...old,role:'Damage',element:'Fire'}).bonus,6);
  assert.equal(characterSynergy(fresh,{...old,role:'Damage'}).bonus,4);
  assert.equal(bannerSynergy([fresh]),null);
  assert.equal(bannerSynergy([fresh,old,{...old,id:3,synergyPartnerId:1}]).bonus,8);
});
test('only featuring the linked pair increases limited banner attraction, preserving the exact gacha rules',t=>{
  const {state}=gameFixture(t,3);
  state.items=[hero,support,{...support,id:3},{...support,id:4}];
  state.bans=[{id:1,name:'Team',kind:'limited',item:1,pool:[1,2,3,4],s:11,w:3,rate:.8}];
  const linked=structuredClone(state);
  linked.items[1].synergyPartnerId=1;
  const base=runPlayerEconomyDay(state).banners[0];
  const pair=runPlayerEconomyDay(linked).banners[0];
  assert.ok(base && pair);
  assert.deepEqual(pair.rules,base.rules);
  assert.ok(Math.abs(pair.attraction/base.attraction-1.08)<1e-8);
});

const second={...hero,id:5,n:'Luna & Sol',role:'Support',bannerTier:'special',synergyPartnerId:hero.id};
test('one link works both ways, with only the strongest eligible bonus per lead',()=>{
  assert.deepEqual(characterSynergy(hero,second),characterSynergy(second,hero));
  assert.match(synergyLabel([hero,second],hero),/Luna & Sol · \+8% banner interest while their limited banners overlap/);
  assert.match(synergyLabel([hero,second],second),/with Nia/);
  const weak={...support,role:'Damage',synergyPartnerId:1};
  assert.equal(bannerSynergy([hero,weak]).bonus,4);
  assert.equal(bannerSynergy([hero,weak],[second]).bonus,8);
  assert.equal(bannerSynergy([hero,{...support,synergyPartnerId:1}],[{...second,role:'Damage'}]).bonus,8);
  assert.equal(bannerSynergy([hero,second]),null,'a second five-star is never a support');
  assert.equal(characterSynergy(hero,{...second,t:'5w'}),null);
  assert.equal(characterSynergy(support,{...support,id:3,synergyPartnerId:2}),null);
});

test('linked limited leads boost both separate pools only on overlapping days, including reruns',t=>{
  const {state}=gameFixture(t,3);
  state.items=[hero,support,{...support,id:3},{...support,id:4},second];
  const first={id:1,name:'Team',kind:'limited',item:1,pool:[1,2,3,4],s:11,w:2,rate:.8};
  const other={...first,id:2,name:'Return',item:5,pool:[5,2,3,4],s:12,rerun:true,slot:1};
  state.bans=[first,other,{...other,id:3,s:1,rerun:false},{...other,id:4,kind:'standard',s:1,w:null}];
  assert.match(bannerScheduleContent(state),/W12 · Coordinated strike with Luna &amp; Sol · \+8% banner interest/);
  const compare=(day,bonus)=>{
    const plain=structuredClone(state), linked=structuredClone(state);
    delete plain.items[4].synergyPartnerId;
    plain.d=linked.d=day;
    const base=runPlayerEconomyDay(plain).banners;
    const pair=runPlayerEconomyDay(linked).banners;
    assert.equal(pair.filter(row=>row.kind==='limited').length,bonus?2:1);
    for(const [i,row] of pair.entries()){
      const multiplier=row.kind==='limited'?1+bonus/100:1;
      assert.ok(Math.abs(row.attraction/base[i].attraction-multiplier)<1e-8);
      assert.deepEqual({...row,attraction:base[i].attraction},base[i]);
    }
  };
  compare(76,0);
  compare(77,8);
  compare(83,8);
  compare(84,0);
  other.releasePlanId=9;
  state.releasePlans=[{id:9,status:'ready'}];
  compare(77,0);
  delete other.releasePlanId;
  state.releasePlans=[];
  other.s=13;
  assert.doesNotMatch(bannerScheduleContent(state),/banner interest/);
});
