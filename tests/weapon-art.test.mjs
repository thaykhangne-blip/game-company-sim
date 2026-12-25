import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { GAME_THEMES } from '../src/game-concept.js';
import { itemArt, portraitPacks, validWeaponArt, weaponArtwork, weaponPackSize } from '../src/gacha-art.js';
import { releasedRosterIndex } from '../src/released-roster.js';
import { releasedProfile } from '../src/released-profile.js';
import { portraitPicker } from '../src/portrait-picker.js';
import { splitSave, diffSave, applySaveDelta } from '../src/cloud-sections.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

const sword = {id:2,t:'5w',n:'Northstar',type:'Sword',r:5,done:1};

test('both weapon rarities can use all 73 designs in every setting', () => {
  const css = readFileSync(new URL('../src/gacha-art.css',import.meta.url),'utf8');
  for (const {id:theme} of GAME_THEMES) {
    const path = './art/weapons-' + theme + '.webp';
    assert.ok(css.includes('url("' + path + '")'));
    const sheet = readFileSync(new URL('../src/' + path,import.meta.url));
    assert.equal(sheet.toString('ascii',8,12),'WEBP');
    for (const t of ['4w','5w']) {
      const designs = new Set();
      for (const {id} of portraitPacks) {
        const count = id === 'classic' ? 9 : 16;
        assert.equal(weaponPackSize(id),count);
        for (let index=0; index<count; index++) {
          const weaponArtId = id + ':' + index;
          const item = {...sword,t,weaponArtId};
          assert.equal(weaponArtwork(item),weaponArtId);
          const art = itemArt({g:{theme}},item);
          assert.equal(art,itemArt({gameId:2},{...item,type:'Custom',n:'Renamed'}));
          designs.add(art);
        }
      }
      assert.equal(designs.size,73);
    }
  }
});

test('automatic keeps the old type-based mapping, invalid artwork cannot supply CSS or markup', () => {
  assert.equal(weaponArtwork(sword),'classic:0');
  assert.equal(weaponArtwork({...sword,type:'longbow'}),'classic:2');
  assert.equal(weaponArtwork({...sword,type:'Unique'}),'classic:5');
  assert.equal(weaponArtwork({...sword,type:'Wand'}),'classic:8');
  for (const key of ['classic:9','urban:16','space:02','unknown:3','"><img>',null,{},42]) {
    assert.equal(validWeaponArt(key),false);
    assert.equal(itemArt({}, {...sword,weaponArtId:key}),itemArt({},sword));
  }
  assert.match(portraitPicker({}, {...sword,weaponArtId:'urban:13'}),/Weapon artwork.*Urban Chakram/);
  assert.doesNotMatch(itemArt({}, {t:'5c',id:1,weaponArtId:'urban:1'}),/data-art-pack/);
});

test('a paired weapon survives incremental cloud save, reload and reset independently of its hero', t => {
  const {state} = gameFixture(t,3);
  state.iid=2;
  state.items=[{id:1,t:'5c',r:5,n:'Snow',type:'Sword',done:1,portraitId:'space:9'},
    {...sword,signatureCharacterId:1}];
  const original=JSON.parse(JSON.stringify(state)), edited=structuredClone(original);
  edited.items[1].weaponArtId='dark-fantasy:4';
  const roundTrip=(a,b)=>JSON.stringify(applySaveDelta(splitSave(a),JSON.parse(JSON.stringify(diffSave(a,b)))));
  assert.equal(load(roundTrip(original,edited)),true);
  const current=runtime.S;
  assert.equal(current.items[1].type,'Sword');
  assert.equal(current.items[1].weaponArtId,'dark-fantasy:4');
  assert.equal(current.items[0].portraitId,'space:9');
  assert.equal(current.items[1].signatureCharacterId,1);
  const index=releasedRosterIndex(current);
  const profile = id => releasedProfile(current,index.entries.get(id),index,'','');
  assert.match(profile(1),/data-profile-link="2".*data-art-pack="dark-fantasy"/);
  assert.match(profile(2),/data-profile-link="1".*data-art-pack="space"/);
  assert.equal(load(roundTrip(edited,original)),true);
  assert.equal(weaponArtwork(runtime.S.items[1]),'classic:0');
  assert.equal(runtime.S.cash,original.cash);
});
