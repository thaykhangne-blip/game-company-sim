import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { init, runtime } from '../src/state.js';
import { save, saveResetGame, startupLoad, load, recoveryStatus, storedSaveText } from '../src/storage.js';
import { importSave, restoreStoredBackup, confirmResetGame, settingsScreen, exportStoredSave } from '../src/settings.js';

const PRIMARY = 'gachaTycoon080';
const BACKUP = PRIMARY + ':previous';
const ARCHIVE = PRIMARY + ':unreadable';
function fixture(t, phase = 3) {
  const f = gameFixture(t,phase);
  runtime.mem = null; runtime.saveProtection = null;
  f.fields.set('#settings-save',{value:'',focus(){},select(){}});
  f.fields.set('#settings-status',{textContent:'',className:''});
  return f;
}
function injectStorageFailure(method, predicate, message = 'QuotaExceededError') {
  const original = localStorage[method];
  localStorage[method] = (...args) => {
    if (predicate(...args)) throw new Error(message);
    return original(...args);
  };
  return () => { localStorage[method] = original; };
}

test('save recovery exposes technical details for quota and security failures',t=>{
  const {state,stored}=fixture(t);
  const good=JSON.stringify(state);
  stored.set(PRIMARY,good);
  init();
  const denyRead=injectStorageFailure('getItem',key=>key===PRIMARY,'SecurityError: denied');
  try {
    assert.equal(startupLoad(),false);
    assert.equal(runtime.saveProtection.kind,'storage');
    assert.match(runtime.saveProtection.detail.message,/SecurityError: denied/);
    assert.match(settingsScreen(),/Technical save error details/);
    assert.match(settingsScreen(),/Read startup localStorage save/);
    assert.match(settingsScreen(),/Stack trace/);
    assert.equal(stored.get(PRIMARY),good,'recovery does not alter saved bytes');
  } finally {denyRead();}
  assert.equal(startupLoad(),true);
  const denyWrite=injectStorageFailure('setItem',key=>key===PRIMARY,'QuotaExceededError: storage full');
  runtime.S.d++;
  try {
    assert.equal(save(),false);
    assert.equal(recoveryStatus(),'storage');
    assert.match(runtime.saveProtection.detail.message,/QuotaExceededError/);
    assert.match(runtime.saveProtection.detail.operation,/Write or verify localStorage save/);
    assert.equal(stored.get(PRIMARY),good);
  } finally {denyWrite();}
});

test('malformed startup saves preserve their bytes and identify validation failure',t=>{
  const {stored}=fixture(t);
  const broken='{"ph":3,"jobs":';
  stored.set(PRIMARY,broken);
  init();
  assert.equal(startupLoad(),false);
  assert.equal(recoveryStatus(),'unreadable');
  assert.match(runtime.saveProtection.detail.message,/JSON|Unexpected|parse|position|end/i);
  assert.match(settingsScreen(),/Technical save error details/);
  assert.equal(stored.get(PRIMARY),broken);
});

test('read access denied at startup is NOT a missing game; no autosave can overwrite it',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state);
  stored.set(PRIMARY,primary);
  init();
  const restore=injectStorageFailure('getItem',key=>key===PRIMARY,'SecurityError');
  try {
    assert.equal(startupLoad(),false);
    assert.equal(recoveryStatus(),'storage');
    assert.equal(save(),false,'initial empty game must never replace inaccessible progress');
    assert.equal(save({force:true}),false);
    assert.equal(saveResetGame(),false,'confirmed reset cannot delete unknown storage bytes');
    assert.equal(stored.get(PRIMARY),primary);
    assert.match(settingsScreen(),/Browser storage could not be read/);
  } finally {restore();}
  assert.equal(startupLoad(),true,'later reload can use saved progress again');
  assert.equal(recoveryStatus(),null);
  assert.equal(runtime.S.g.n,state.g.n);
  assert.equal(stored.get(PRIMARY),primary);
});

test('failure to read previous-autosave also protects startup until storage is accessible',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state);
  stored.set(PRIMARY,primary);
  stored.set(BACKUP,primary);
  init();
  const restore=injectStorageFailure('getItem',key=>key===BACKUP,'SecurityError');
  try {
    assert.equal(startupLoad(),false);
    assert.equal(recoveryStatus(),'storage');
    assert.equal(save({force:true}),false);
  } finally {restore();}
  assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),null);
  assert.equal(runtime.S.cash,state.cash);
});

test('corruption introduced mid-session cannot rotate over the only healthy backup',t=>{
  const {state,stored}=fixture(t);
  const healthy=JSON.stringify(state),damaged='{"g":"half loaded"';
  stored.set(PRIMARY,healthy);stored.set(BACKUP,healthy);
  init();assert.equal(startupLoad(),true);
  runtime.S.cash += 4200;
  stored.set(PRIMARY,damaged);
  assert.equal(save(),false,'detect corrupted persisted source before backup rotation');
  assert.equal(recoveryStatus(),'unreadable');
  assert.equal(stored.get(PRIMARY),damaged);
  assert.equal(stored.get(BACKUP),healthy);
  init();assert.equal(startupLoad(),true,'fallback always wins over unverified pending memory');
  assert.equal(recoveryStatus(),'backup');
  assert.equal(runtime.S.cash,state.cash,'original verified backup, not unsafe memory');
  assert.equal(save(),false,'recovery remains read-only');
  assert.equal(save({force:true,replace:true}),true,'only explicit choice can replace original');
  assert.equal(stored.get(ARCHIVE),damaged);
  assert.equal(recoveryStatus(),null);
});

test('truncated, structurally invalid and partially damaged saves are rejected without changing game',t=>{
  const {state,stored}=fixture(t);
  const original=structuredClone(state),originalTab=runtime.tab;
  const invalid=[
    '{','null','[]','{}','{"ph":3,"g":{"n":"Studio"}}',
    JSON.stringify({...state,jobs:null}),
    JSON.stringify({...state,st:{...state.st,eng:-9}}),
    JSON.stringify({...state,posts:123}),
    JSON.stringify({...state,q:{...state.q,gameplay:'five'}}),
    JSON.stringify({...state,d:-7}),
    JSON.stringify({...state,items:[{id:1,t:'invalid',n:'bad'}]})
  ];
  for (const value of invalid) {
    assert.equal(load(value),false,'invalid save must be rejected: '+value.slice(0,60));
    assert.deepEqual(runtime.S,original,'a failed load must not partially migrate game');
    assert.equal(runtime.tab,originalTab,'a failed load must not alter navigation');
  }
  stored.set(PRIMARY,invalid[4]);
  stored.set(BACKUP,invalid[5]);
  init();
  assert.equal(startupLoad(),false);
  assert.equal(recoveryStatus(),'unreadable');
  const beforePrimary=stored.get(PRIMARY),beforeBackup=stored.get(BACKUP);
  assert.equal(save({force:true}),false);
  assert.equal(stored.get(PRIMARY),beforePrimary);
  assert.equal(stored.get(BACKUP),beforeBackup);
});

test('older optional feature buckets migrate without a silent reset',t=>{
  const {state}=fixture(t);
  const oldCases=[
    ['pre-promotions',['livePromotions','livePromotionId']],
    ['pre-social-publicity',['socialPublicity']],
    ['pre-live-health',['liveHealth']],
    ['pre-market',['market']],
    ['pre-finance',['finance']],
    ['pre-shop-packs',['economyPacks']]
  ];
  for (const [label,keys] of oldCases) {
    const older=structuredClone(state);
    for (const key of keys) delete older[key];
    init();
    assert.equal(load(JSON.stringify(older)),true,label+' saved state loads');
    assert.equal(runtime.S.g.n,state.g.n);
    for (const key of keys)
      assert.ok(runtime.S[key]!=null,label+' migrates '+key);
    assert.equal(runtime.S.cash,state.cash);
    assert.equal(runtime.S.ph,state.ph);
  }
});

test('backup quota failures do not damage an existing recovery snapshot',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state),older=JSON.stringify({...state,d:state.d-7});
  stored.set(PRIMARY,primary);stored.set(BACKUP,older);
  init();assert.equal(startupLoad(),true);
  runtime.S.cash += 100;
  const restore=injectStorageFailure('setItem',key=>key===BACKUP);
  try {assert.equal(save(),true,'primary may still save with last good backup retained');}
  finally {restore();}
  assert.equal(stored.get(BACKUP),older);
  assert.equal(JSON.parse(stored.get(PRIMARY)).cash,state.cash+100);
  init();assert.equal(startupLoad(),true);
  assert.equal(runtime.S.cash,state.cash+100);
});

test('primary write failure leaves the previous primary and recovery copy unchanged',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state);
  stored.set(PRIMARY,primary);stored.set(BACKUP,primary);
  init();assert.equal(startupLoad(),true);runtime.S.d+=7;
  const restore=injectStorageFailure('setItem',key=>key===PRIMARY);
  try {assert.equal(save(),false);}
  finally {restore();}
  assert.equal(stored.get(PRIMARY),primary);
  assert.equal(stored.get(BACKUP),primary);
  init();assert.equal(startupLoad(),true);
  assert.equal(runtime.S.d,state.d);
});

test('explicit import refuses archive failure without losing the current running game',t=>{
  const {state,stored,fields}=fixture(t);
  const current=JSON.stringify(state),previousState=runtime.S;
  stored.set(PRIMARY,current);
  const imported=structuredClone(state);imported.cash+=54321;
  fields.get('#settings-save').value=JSON.stringify(imported);
  const restore=injectStorageFailure('setItem',key=>key===ARCHIVE);
  try {
    assert.equal(importSave(),false);
    assert.strictEqual(runtime.S,previousState,'failed import restores same in-memory session');
    assert.equal(runtime.S.cash,state.cash);
    assert.match(runtime.S.ui.settingsMessage,/Import failed/);
    assert.equal(runtime.S.ui.settingsError,true);
  } finally {restore();}
  assert.equal(stored.get(PRIMARY),current);
  assert.equal(stored.has(ARCHIVE),false);
  assert.equal(importSave(),true,'same backup can be retried');
  assert.equal(runtime.S.cash,imported.cash);
  assert.equal(JSON.parse(stored.get(PRIMARY)).cash,imported.cash);
  assert.equal(stored.get(ARCHIVE),current);
  assert.equal(exportStoredSave('unreadable'),current);
  assert.match(settingsScreen(),/Export archived original/);
});

test('previous autosave restore rolls back its in-memory changes on archive failure',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state),backup=JSON.stringify({...state,d:state.d-7});
  stored.set(PRIMARY,primary);stored.set(BACKUP,backup);
  const old=runtime.S;
  const restore=injectStorageFailure('setItem',key=>key===ARCHIVE);
  try {
    assert.equal(restoreStoredBackup(),true);
    const result=runtime.MB[1]();
    assert.equal(result,false);
    assert.strictEqual(runtime.S,old);
    assert.equal(stored.get(PRIMARY),primary);
    assert.equal(stored.get(BACKUP),backup);
    assert.match(runtime.S.ui.settingsMessage,/could not be written safely/);
  } finally {restore();}
});

test('failed confirmed reset restores previous session, backup and autosave safety',t=>{
  const {state,stored}=fixture(t);
  const primary=JSON.stringify(state),backup=JSON.stringify({...state,d:state.d-7});
  stored.set(PRIMARY,primary);stored.set(BACKUP,backup);
  const old=runtime.S;
  const restore=injectStorageFailure('setItem',(key,value)=>key===PRIMARY&&value!==primary);
  try {
    confirmResetGame();
    runtime.MB[1]();
    assert.strictEqual(runtime.S,old);
    assert.equal(runtime.S.g.n,state.g.n);
    assert.equal(runtime.tab,'settings');
    assert.equal(stored.get(PRIMARY),primary);
    assert.equal(stored.get(BACKUP),backup);
    assert.match(runtime.S.ui.settingsMessage,/Reset could not be saved safely/);
  } finally {restore();}
});

test('repeated reloads keep evolving in-progress production, cash, and fallback snapshots',t=>{
  const {state,stored}=fixture(t);
  state.jobs['u:42']={need:36,prog:4,roles:['eng'],releaseManaged:true};
  const original=JSON.stringify(state);
  stored.set(PRIMARY,original);
  init();assert.equal(startupLoad(),true);
  const cash=runtime.S.cash;
  for(let i=1;i<=7;i++){
    runtime.S.d+=7;
    runtime.S.cash+=1000;
    runtime.S.jobs['u:42'].prog+=3;
    assert.equal(save(),true,'reload '+i+' persisted');
    const after=JSON.stringify(runtime.S);
    assert.equal(stored.get(PRIMARY),after);
    assert.equal(JSON.parse(stored.get(BACKUP)).d,runtime.S.d-7);
    init();
    assert.equal(startupLoad(),true,'reload '+i+' recovered valid save');
    assert.equal(runtime.S.cash,cash+1000*i);
    assert.equal(runtime.S.jobs['u:42'].prog,4+3*i);
    assert.equal(recoveryStatus(),null);
  }
  assert.equal(stored.has(ARCHIVE),false,'routine autosaves never destroy recovery archives');
});

test('a failed backup acceptance keeps recovery selectable and retryable',t=>{
  const {state,stored}=fixture(t);
  const healthy=JSON.stringify(state),damaged='{"ph":3,"g":';
  stored.set(PRIMARY,damaged);stored.set(BACKUP,healthy);
  init();assert.equal(startupLoad(),true);
  assert.equal(recoveryStatus(),'backup');
  const restore=injectStorageFailure('setItem',key=>key===ARCHIVE);
  try {
    assert.equal(save({force:true,replace:true}),false);
    assert.equal(recoveryStatus(),'backup','a failed archive must not hide Use recovered progress');
    assert.match(settingsScreen(),/Use recovered progress/);
    assert.equal(stored.get(PRIMARY),damaged);
  } finally {restore();}
  assert.equal(save({force:true,replace:true}),true,'explicit retry succeeds once storage is available');
  assert.equal(recoveryStatus(),null);
  assert.equal(stored.get(ARCHIVE),damaged);
  assert.equal(JSON.parse(stored.get(PRIMARY)).cash,state.cash);
});
