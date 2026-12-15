import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { APPEARANCES, DEFAULT_SETTINGS, normalizeSettings, settingsScreen,
  changeSetting, changeAppearance } from '../src/settings.js';

test('appearance defaults to existing dark Studio OS for old saves',t=>{
  const {state}=gameFixture(t,3);
  assert.deepEqual(APPEARANCES,['dark','light']);
  assert.equal(DEFAULT_SETTINGS.appearance,'dark');
  delete state.settings.appearance;
  const older=JSON.stringify(state);
  assert.equal(load(older),true,'a pre-appearance save still loads');
  assert.equal(runtime.S.settings.appearance,'dark');
  assert.match(settingsScreen(),/data-appearance-choice="dark" aria-pressed="true"/);
  assert.match(settingsScreen(),/data-appearance-choice="light" aria-pressed="false"/);
});

test('appearance validation rejects invalid values without changing other settings',t=>{
  const {state}=gameFixture(t,3);
  const previous={...state.settings};
  assert.equal(changeSetting('appearance','system'),false);
  assert.equal(changeSetting('appearance',true),false);
  assert.equal(changeSetting('autoSave','light'),false);
  assert.deepEqual(state.settings,previous);
  state.settings={...previous,appearance:'injected',autoSave:true,reducedMotion:false};
  const normalized=normalizeSettings(state);
  assert.equal(normalized.appearance,'dark');
  assert.equal(normalized.autoSave,true);
  assert.equal(normalized.reducedMotion,false);
});

test('setting a light appearance is saved and supports a dark roundtrip without changing simulation',async t=>{
  const {state,fields}=gameFixture(t,3);
  const before={day:state.d,cash:state.cash,phase:state.ph,studio:JSON.stringify(state.g)};
  const html=settingsScreen();
  assert.match(html,/Light mode/);
  assert.match(html,/Apple-inspired/);
  assert.match(html,/Dark mode/);
  assert.match(html,/Current UI/);
  assert.match(html,/onclick="changeAppearance\('light'\)"/);
  assert.equal(await changeAppearance('light'),true);
  assert.equal(state.settings.appearance,'light');
  assert.equal(JSON.parse(JSON.stringify(state)).settings.appearance,'light');
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.settings.appearance,'light');
  assert.match(settingsScreen(),/data-appearance-choice="light" aria-pressed="true"/);
  assert.equal(await changeAppearance('dark'),true);
  assert.equal(runtime.S.settings.appearance,'dark');
  assert.deepEqual({day:runtime.S.d,cash:runtime.S.cash,phase:runtime.S.ph,
    studio:JSON.stringify(runtime.S.g)},before);
  assert.match(settingsScreen(),/data-appearance-choice="dark" aria-pressed="true"/);
});
