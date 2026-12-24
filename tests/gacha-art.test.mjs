import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { itemArt, worldArt } from '../src/gacha-art.js';
import { GAME_THEMES } from '../src/game-concept.js';

test('the four selectable worlds have local artwork and old saves fall back to the studio', () => {
  const css = readFileSync(new URL('../src/gacha-art.css', import.meta.url), 'utf8');
  assert.equal(GAME_THEMES.length, 4);
  for (const { id } of GAME_THEMES) {
    assert.ok(worldArt(id).includes('data-world-art="' + id + '"'));
    assert.ok(css.includes('url("./art/' + id + '.webp")'));
  }
  assert.equal(worldArt('"><script>'), worldArt(undefined));
  assert.match(worldArt(null), /data-world-art="studio"/);
});

test('a portrait follows its permanent character through sorting, renaming, variants and save reloads', () => {
  const items = Array.from({ length:16 }, (_, i) => Object.freeze({ id:i + 1, t:'5c', n:'Character ' + i }));
  const state = Object.freeze({ gameId:1, rs:1293, items:Object.freeze(items) });
  const before = JSON.stringify(state);
  const faces = items.map(item => itemArt(state,item));
  assert.equal(new Set(faces).size, 16);
  const copy = JSON.parse(before);
  copy.items.reverse();
  const hero = copy.items.pop();
  hero.n = 'New name';
  assert.equal(itemArt(copy,hero), faces[0]);
  assert.equal(itemArt(copy,{ ...hero,id:19,baseCharacterId:1 }), faces[0]);
  assert.notEqual(itemArt({ ...copy,gameId:2 },hero), faces[0]);
  assert.equal(JSON.stringify(state), before);
});

test('weapon illustrations use the type, preserve custom icons and escape player text', () => {
  const art = type => itemArt({}, { t:'4w',type });
  assert.match(art('bow'), /art-weapon art-r4/);
  assert.equal(art(' BOW '),art('longbow'));
  assert.notEqual(art('bow'),art('sword'));
  assert.equal(art('__proto__'),art('Custom'));
  const custom = itemArt({}, { t:'5w',type:'<svg>' }, { icon:'✺<img>', title:'"><img>' });
  assert.match(custom,/art-weapon art-r5/);
  assert.match(custom,/✺&lt;img&gt;/);
  assert.doesNotMatch(custom, /<img|<svg/);
  assert.equal(itemArt({}, { t:'other' }), '');
  assert.equal(itemArt({}, null), '');
});
