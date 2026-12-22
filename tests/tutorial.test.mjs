import test from 'node:test';
import assert from 'node:assert/strict';
import { settingsScreen, replayTutorial } from '../src/settings.js';
import { selectTab, selectSocialTab, tabBeforeSettings } from '../src/navigation.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime, init } from '../src/state.js';
import { parseGameSave, startupLoad, save, savePersisted, saveResetGame, autosaveAfterSimulation, hasStoredSnapshot, storedSaveText } from '../src/storage.js';
import { beginPractice, clockPace, guidedStudio, guideChapter, nextRecruit, queuedHeroes } from '../src/tutorial-model.js';
import { initialLaunchRelease, RELEASE_REWARDS } from '../src/releases.js';
import { unlockResearch } from '../src/research.js';
import { RESEARCH_COST_STEP } from '../src/research-pricing.js';

test('practice runs from day one and cannot read or overwrite guest slots', async t => {
  const {state,stored}=gameFixture(t);
  const snapshot=JSON.stringify(state);
  stored.set('gachaTycoon080',snapshot);
  init();
  assert.equal(guidedStudio(runtime.S),false);
  beginPractice(runtime);
  assert.equal(runtime.accountMode,'practice');
  assert.equal(runtime.storageMode,'practice');
  assert.equal(runtime.S.settings.autoSave,false);
  assert.equal(guideChapter(runtime.S),0);
  assert.equal(clockPace(runtime.S),5);
  assert.equal(await startupLoad(),false);
  assert.equal(runtime.S.d,0);
  assert.equal(hasStoredSnapshot(),false);
  assert.ok(!storedSaveText());
  runtime.S.settings.autoSave=true;
  assert.equal(autosaveAfterSimulation(),null);
  assert.equal(save({force:true}),false);
  assert.equal(await savePersisted({force:true,replace:true}),false);
  assert.equal(await saveResetGame(),false);
  assert.deepEqual([...stored],[['gachaTycoon080',snapshot]]);
});

test('a legacy guided save keeps its studio, purchases and normal clock', t => {
  const {state}=gameFixture(t);
  state.firstGameGuide={version:1,intro:3};
  const saved=parseGameSave(JSON.stringify(state));
  assert.equal(saved.firstGameGuide,undefined);
  assert.equal(clockPace(saved),1);
  assert.equal(saved.g.n,state.g.n);
  assert.equal(saved.cash,state.cash);
  assert.equal(saved.d,state.d);
  assert.equal(saved.ph,state.ph);
});

test('the walkthrough resumes with the missing employee and includes commissioned heroes', () => {
  const staff={employees:[{role:'des'}],candidates:[{role:'art',skill:1},{role:'art',skill:3}]};
  const state={staff,items:[{t:'5c',done:0},{t:'5w',done:1},{t:'4c',done:1}]};
  assert.equal(nextRecruit(state).candidate.skill,3);
  assert.equal(staff.candidates[0].skill,1);
  staff.employees.push({role:'art'});
  assert.equal(nextRecruit(state).role,'eng');
  assert.deepEqual(queuedHeroes(state),{four:1,five:1});
});

test('the practice launch funds the required unlocks once, including older saved bonuses', t => {
  const {state}=gameFixture(t);
  state.firstGameGuide={version:1,intro:3};
  const launch=initialLaunchRelease(state);
  assert.equal(launch.guideBonus,RESEARCH_COST_STEP);
  assert.equal(launch.researchPoints,RELEASE_REWARDS.launch+RESEARCH_COST_STEP);
  assert.equal(unlockResearch(state,'roster-expansion').ok,true);
  const saved=parseGameSave(JSON.stringify(state));
  assert.equal(initialLaunchRelease(saved),null);
  assert.equal(unlockResearch(saved,'events').ok,true);
  assert.equal(saved.research.points,0);
  assert.equal(saved.research.earned,launch.researchPoints);
});

test('ordinary saves keep their normal launch reward', t => {
  const {state}=gameFixture(t);
  assert.equal(initialLaunchRelease(state).researchPoints, RELEASE_REWARDS.launch);
  assert.equal(state.releases[0].guideBonus,undefined);
});

test('Settings practice pauses time and returns unsaved work to the same game and tab',async t=>{
  const {state,stored}=gameFixture(t);
  state.settings.autoSave=false;
  runtime.accountMode='guest';
  selectSocialTab('watch');
  selectTab('settings');
  selectTab('settings');
  assert.match(settingsScreen(),/onclick="replayTutorial\(\)">Replay tutorial/);
  assert.equal(tabBeforeSettings(state),'department');
  assert.equal(tabBeforeSettings(structuredClone(state)),'ceo','a new save must not reuse the old tab');
  assert.equal(tabBeforeSettings({ui:{}}),'dev');
  const snapshots=[...stored];
  const day=state.d;
  let frame;
  const loading={querySelector:()=>({})};
  document.body={append(){}};
  document.createElement=tag=>tag==='dialog' ? {
    firstElementChild:loading, showModal(){this.open=true;}, close(){this.open=false;},
    setAttribute(){},remove(){},addEventListener(){},append(child){frame=child;}
  } : Object.assign(new EventTarget(),{dataset:{},remove(){},focus(){}});
  runtime.speed=2;
  runtime.timer=setInterval(()=>assert.fail('Clock ran during practice'),1000);
  const pending=replayTutorial();
  assert.equal(runtime.speed,0);
  assert.equal(runtime.timer,null);
  assert.equal(frame.dataset.studioPractice,'current');
  const first=frame;
  const send=detail=>frame.dispatchEvent(new CustomEvent('practice-action',{detail}));
  send('replay');
  assert.notEqual(frame,first);
  assert.equal(frame.dataset.studioPractice,'current');
  send('ready');
  assert.equal(await pending,true);
  assert.equal(runtime.S,state);
  assert.equal(runtime.tab,'department');
  assert.equal(state.ui.socialTab,'watch');
  assert.equal(state.ui.departmentTab,'watch');
  assert.equal(runtime.speed,0);
  assert.equal(state.d,day);
  assert.deepEqual([...stored],snapshots);
});
