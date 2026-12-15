import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  assert.doesNotMatch(html,/Apple-inspired/);
  assert.match(html,/Dark mode/);
  assert.doesNotMatch(html,/Current UI/);
  assert.doesNotMatch(html,/Bright surfaces, airy spacing/);
  assert.doesNotMatch(html,/Keep the existing Studio OS look/);
  assert.doesNotMatch(html,/appearance-choice-style/);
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

test('light release polish notices override dark colors with readable values', () => {
  const css = readFileSync(new URL('../src/apple-light.css', import.meta.url), 'utf8');
  for (const selector of ['.release-plan-polish strong','.release-plan-polish small',
    '.release-scope-overload strong','.release-scope-overload b']) {
    assert.ok(css.includes('html[data-appearance="light"] #main ' + selector),
      selector + ' needs a legible light appearance override');
  }
  assert.match(css,/color:#89500c/);
  assert.match(css,/color:#0066cc/);
});

test('appearance uses a whole-page crossfade without delaying the validated setting',async t=>{
  const {state}=gameFixture(t,3);
  globalThis.matchMedia=()=>({matches:false});
  const doc=globalThis.document;
  let started=0,skipped=0;
  doc.startViewTransition=callback=>{
    started++;
    const updateCallbackDone=Promise.resolve().then(callback);
    return {updateCallbackDone,finished:updateCallbackDone,
      skipTransition(){skipped++;}};
  };
  assert.equal(await changeAppearance('light'),true);
  assert.equal(started,1);
  assert.equal(state.settings.appearance,'light');
  assert.equal(await changeAppearance('dark'),true);
  assert.equal(started,2);
  assert.equal(state.settings.appearance,'dark');
  assert.equal(skipped,0);
  const css=readFileSync(new URL('../src/motion.css',import.meta.url),'utf8');
  assert.match(css,/::view-transition-old\(root\)/);
  assert.match(css,/::view-transition-new\(root\)/);
  assert.match(css,/340ms cubic-bezier\(\.4,0,\.2,1\)/);
});

test('rapid theme changes cannot apply a stale snapshot',async t=>{
  const {state}=gameFixture(t,3);
  globalThis.matchMedia=()=>({matches:false});
  let skipped=0;
  globalThis.document.startViewTransition=callback=>{
    const updateCallbackDone=Promise.resolve().then(callback);
    return {updateCallbackDone,finished:updateCallbackDone,
      skipTransition(){skipped++;}};
  };
  const first=changeAppearance('light');
  const last=changeAppearance('dark');
  assert.equal(await last,true);
  assert.equal(await first,false,'the cancelled request did not set light mode');
  assert.equal(state.settings.appearance,'dark');
  assert.equal(skipped,1);
});

test('reduced motion and browsers without snapshots update themes immediately',async t=>{
  const {state}=gameFixture(t,3);
  globalThis.matchMedia=()=>({matches:false});
  let starts=0;
  globalThis.document.startViewTransition=()=>{starts++;throw Error('should be bypassed');};
  state.settings.reducedMotion=true;
  assert.equal(await changeAppearance('light'),true);
  assert.equal(starts,0);
  assert.equal(state.settings.appearance,'light');
  state.settings.reducedMotion=false;
  globalThis.matchMedia=()=>({matches:true});
  assert.equal(await changeAppearance('dark'),true);
  assert.equal(starts,0);
  delete globalThis.document.startViewTransition;
  globalThis.matchMedia=()=>({matches:false});
  assert.equal(await changeAppearance('light'),true);
  assert.equal(state.settings.appearance,'light');
  assert.equal(starts,0);
});
