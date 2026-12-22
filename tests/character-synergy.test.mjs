import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerSynergy, characterSynergy, proposeCharacterSynergy, synergyLabel } from '../src/character-synergy.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runPlayerEconomyDay } from '../src/player-economy.js';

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
