import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { PREFIX, compressJson, decodeJson } from '../src/save-codec.js';
import { load, save, storedSaveText, startupLoad, recoveryStatus } from '../src/storage.js';
import { runtime, init } from '../src/state.js';

test('large legacy JSON and international text remain exactly lossless', t => {
  const { state, stored } = gameFixture(t,3);
  state.ui.note = 'Release and characters, 🎮 🌸 VIỆT NAM '.repeat(10_000);
  const source = JSON.stringify(state);
  const compressed = compressJson(source);
  assert.ok(source.length > 120000);
  assert.ok(compressed.startsWith(PREFIX));
  assert.ok(compressed.length < source.length * .9);
  assert.equal(decodeJson(compressed), source);
  stored.set('gachaTycoon080',compressed);
  init();
  assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),null);
  assert.equal(runtime.S.ui.note,state.ui.note);
  assert.equal(storedSaveText('current'),source,'export provides ordinary JSON');
  runtime.S.cash += 25;
  assert.equal(save(),true);
  assert.equal(load(stored.get('gachaTycoon080:previous')),true);
  assert.equal(runtime.S.cash,state.cash,'previous snapshot stays valid');
});

test('broken compressed legacy save cannot overwrite original or healthy backup', t => {
  const { state, stored } = gameFixture(t,3);
  const backup=JSON.stringify(state);
  stored.set('gachaTycoon080:previous',backup);
  stored.set('gachaTycoon080',PREFIX+'invalid*');
  init();
  assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),'backup');
  assert.equal(save({force:true}),false);
  assert.equal(stored.get('gachaTycoon080'),PREFIX+'invalid*');
  assert.equal(stored.get('gachaTycoon080:previous'),backup);
});
