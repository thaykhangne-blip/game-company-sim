import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { init, runtime } from '../src/state.js';
import { R } from '../src/ui.js';
import { save, saveResetGame, load, startupLoad, loadSavedBackup, storedSaveText,
  hasStoredBackup, recoveryStatus } from '../src/storage.js';
import { settingsScreen, exportStoredSave, manualSave } from '../src/settings.js';

const SAVE_KEY = 'gachaTycoon080';
const BACKUP_KEY = 'gachaTycoon080:previous';
const RECOVERY_KEY = 'gachaTycoon080:unreadable';

test('an unreadable browser save never gets replaced by the empty startup game', t => {
  const { fields, stored } = gameFixture(t);
  const damaged = '{"ph":3,"g":{"n":"Previous game"},"jobs":';
  stored.set(SAVE_KEY,damaged);
  assert.equal(startupLoad(),false);
  assert.equal(recoveryStatus(),'unreadable');
  init();
  const before = stored.get(SAVE_KEY);
  assert.equal(save(),false);
  assert.equal(save({force:true}),false);
  assert.equal(save({ type: 'pagehide' }),false);
  assert.equal(manualSave(),false,'manual save must not silently bypass protection');
  R();
  assert.match(fields.get('#main').innerHTML,/Saved game recovery needed/);
  assert.match(fields.get('#main').innerHTML,/automatic saving is paused/);
  assert.equal(stored.get(SAVE_KEY),before,'on-screen rendering must not overwrite original bytes');
  assert.match(settingsScreen(),/Download original browser save/);
  assert.doesNotMatch(settingsScreen(),/Restore previous autosave/);
  assert.equal(exportStoredSave(),damaged,'players can copy the raw source for external recovery');
  assert.equal(stored.get(SAVE_KEY),damaged);
});

test('failed primary save falls back to the previous autosave read-only', t => {
  const { state, stored } = gameFixture(t);
  const valid = JSON.stringify(state);
  const damaged = '{"ph":3,"g":';
  stored.set(SAVE_KEY,damaged);
  stored.set(BACKUP_KEY,valid);
  init();
  assert.equal(startupLoad(),true,'last good autosave can be recovered');
  assert.equal(recoveryStatus(),'backup');
  assert.equal(runtime.S.g.n,state.g.n,'the game appears with recovered data intact');
  assert.equal(save(),false,'fallback is read-only until player confirms');
  assert.equal(stored.get(SAVE_KEY),damaged);
  assert.equal(hasStoredBackup(),true);
  assert.match(settingsScreen(),/Use recovered progress/);
  assert.equal(save({force:true,replace:true}),true,'explicit restoration can replace primary');
  assert.equal(recoveryStatus(),null);
  assert.equal(stored.get(RECOVERY_KEY),damaged,'original damaged bytes are archived first');
  assert.deepEqual(JSON.parse(stored.get(SAVE_KEY)).g,state.g);
  assert.equal(load(stored.get(SAVE_KEY)),true);
});

test('existing good saves are loaded normally and a previous state is rotated for recovery', t => {
  const { state, stored } = gameFixture(t);
  const original = JSON.stringify(state);
  stored.set(SAVE_KEY,original);
  init();
  assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),null);
  runtime.S.d++;
  assert.equal(save(),true);
  assert.equal(stored.get(BACKUP_KEY),original);
  assert.equal(JSON.parse(stored.get(SAVE_KEY)).d,state.d+1);
  assert.equal(loadSavedBackup(),true);
  assert.equal(runtime.S.d,state.d);
  assert.equal(storedSaveText('backup'),original);
});

test('a valid manual import can replace a blocked save only with an archived original', t => {
  const { state, stored } = gameFixture(t);
  const valid = JSON.stringify(state), damaged = '{"g": "old user game"';
  stored.set(SAVE_KEY,damaged);
  assert.equal(startupLoad(),false);
  init();
  assert.equal(load(valid),true);
  assert.equal(save({force:true}),false,'import alone never bypasses protection');
  assert.equal(stored.get(SAVE_KEY),damaged);
  assert.equal(save({force:true,replace:true}),true);
  assert.equal(recoveryStatus(),null);
  assert.equal(stored.get(RECOVERY_KEY),damaged);
  assert.equal(JSON.parse(stored.get(SAVE_KEY)).g.n,state.g.n);
});

test('backup rotation never changes the save schema or load support for pre-promotions games', t => {
  const { state, stored } = gameFixture(t);
  const prior = structuredClone(state);
  delete prior.livePromotions;
  delete prior.livePromotionId;
  const text = JSON.stringify(prior);
  stored.set(SAVE_KEY,text);
  assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),null);
  assert.deepEqual(runtime.S.livePromotions,[]);
  assert.equal(runtime.S.livePromotionId,0);
  assert.equal(save(),true);
  assert.equal(stored.get(BACKUP_KEY),text);
});

test('explicit reset clears an unreadable primary and backup and resumes autosave', t => {
  const { stored } = gameFixture(t);
  stored.set(SAVE_KEY, '{"broken":');
  stored.set(BACKUP_KEY, '{"also":"broken"');
  assert.equal(startupLoad(), false);
  assert.equal(recoveryStatus(), 'unreadable');
  init();
  assert.equal(save(), false, 'ordinary autosave stays protected');
  assert.equal(saveResetGame(), true, 'confirmed reset persists a new save');
  assert.equal(recoveryStatus(), null);
  assert.equal(stored.has(BACKUP_KEY), false, 'invalid fallback is removed');
  assert.equal(JSON.parse(stored.get(SAVE_KEY)).ph, 0);
  assert.equal(startupLoad(), true, 'fresh reset save loads on next startup');
  assert.equal(recoveryStatus(), null);
  runtime.S.d += 7;
  assert.equal(save(), true, 'normal autosave resumes');
});

test('storage quota failure during reset preserves the unreadable original and warning', t => {
  const { stored } = gameFixture(t);
  const unreadable = '{"broken":';
  stored.set(SAVE_KEY, unreadable);
  assert.equal(startupLoad(), false);
  init();
  const write = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key === SAVE_KEY && value !== unreadable) throw new Error('QuotaExceededError');
    return write(key, value);
  };
  assert.equal(saveResetGame(), false);
  assert.equal(stored.get(SAVE_KEY), unreadable);
  assert.equal(recoveryStatus(), 'unreadable');
  assert.equal(save(), false);
});
