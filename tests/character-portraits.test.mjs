import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { GAME_THEMES } from '../src/game-concept.js';
import { itemArt, characterPortrait, portraitPacks, portraitsPerPack, validPortrait } from '../src/gacha-art.js';
import { characterPoster } from '../src/banner-art.js';
import { portraitPicker } from '../src/portrait-picker.js';
import { splitSave, diffSave, applySaveDelta } from '../src/cloud-sections.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

const hero = { id:1, n:'Sylvia', t:'5c', r:5, done:1 };
const four = { id:2, n:'Orion', t:'4c', r:4, done:1 };
test('every game can select all 80 local portraits for either rarity', () => {
  assert.equal(portraitPacks.length,5);
  assert.equal(portraitsPerPack,16);
  const sheets = new Set();
  const css = readFileSync(new URL('../src/gacha-art.css',import.meta.url),'utf8');
  for (const {id} of GAME_THEMES) {
    assert.ok(css.includes('data-art-pack="' + id + '"'));
    assert.ok(css.includes('url("./art/portraits-' + id + '.webp")'));
    const file = readFileSync(new URL('../src/art/portraits-' + id + '.webp',import.meta.url));
    assert.equal(file.toString('ascii',8,12),'WEBP');
    sheets.add(file.toString('base64'));
  }
  assert.equal(sheets.size,4);
  for (const {id:theme} of GAME_THEMES) {
    for (const item of [hero,four]) {
      const art = new Set();
      for (const {id} of portraitPacks) for (let i = 0; i < portraitsPerPack; i++) {
        const portraitId = id + ':' + i;
        const state = { g:{ theme }, gameId:2 };
        const member = { ...item, portraitId };
        assert.equal(characterPortrait(state,member),portraitId);
        assert.equal(itemArt(state,member),itemArt({gameId:42},member));
        art.add(itemArt(state,member));
      }
      assert.equal(art.size,80);
    }
  }
});

test('a specific choice follows the character into banners and variants can override it', () => {
  const lead = {...hero,portraitId:'urban:6'};
  const support = {...four,portraitId:'space:10'};
  const state = { g:{theme:'fantasy'}, items:[lead,support] };
  const variant = { ...hero,id:3,baseCharacterId:1 };
  assert.equal(characterPortrait(state,variant),'urban:6');
  assert.equal(characterPortrait(state,{...variant,portraitId:'classic:1'}),'classic:1');
  for (const compact of [false,true]) {
    const html = characterPoster(state,{kind:'limited',rerun:true},[support,lead],{compact});
    assert.match(html,/banner-key-art.*data-art-pack="urban".*data-art-pack="space"/);
  }
  assert.match(portraitPicker(state,lead),/Urban 07/);
  assert.match(portraitPicker(state,support),/Space 11/);
});

test('unknown choices fall back safely to legacy art and weapons ignore portraits', () => {
  const weapon = {t:'5w', type:'bow'};
  for (const key of ['urban:16','urban:-1','classic:01','space:3" onclick="oops','data:whatever',{},42]) {
    assert.equal(validPortrait(key),false);
    assert.equal(itemArt({}, {...hero,portraitId:key}),itemArt({},hero));
  }
  assert.match(portraitPicker({},weapon),/Weapon artwork/);
  assert.doesNotMatch(portraitPicker({},weapon),/Character portrait/);
  assert.equal(itemArt({}, {...weapon,portraitId:'fantasy:9'}),itemArt({},weapon));
});

test('an optional portrait survives incremental cloud encoding, save load and reset to automatic', t => {
  const { state } = gameFixture(t,3);
  state.iid = 2;
  state.items = [hero,four];
  const original = JSON.parse(JSON.stringify(state));
  const changed = structuredClone(original);
  changed.items[0].portraitId = 'dark-fantasy:15';
  const roundTrip = (a,b) => JSON.stringify(applySaveDelta(splitSave(a),JSON.parse(JSON.stringify(diffSave(a,b)))));
  assert.equal(load(roundTrip(original,changed)),true);
  assert.equal(runtime.S.items[0].portraitId,'dark-fantasy:15');
  assert.equal(itemArt(runtime.S,runtime.S.items[1]),itemArt(state,four));
  assert.equal(runtime.S.cash,state.cash);
  assert.equal(load(roundTrip(changed,original)),true);
  assert.equal(runtime.S.items[0].portraitId,undefined);
  assert.equal(itemArt(runtime.S,runtime.S.items[0]),itemArt(state,hero));
});
