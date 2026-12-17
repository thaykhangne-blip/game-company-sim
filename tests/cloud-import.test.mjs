import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { importSave, settingsScreen } from '../src/settings.js';
import { save, savePersisted } from '../src/storage.js';
import { activateCloudSession, clearCloudSession, cloudSyncState,
  getCloudRevision, remoteSaveFor, flushCloudSave } from '../src/cloud-save.js';
import { prepareCloudSnapshot, unpackCloudSnapshot } from '../src/cloud-save-payload.js';
import { checkedSavePayload, cloudSaveResponse } from '../api/_lib/save-payload.js';

const TOKEN='Z'.repeat(43);
const USER={id:'507f1f77bcf86cd799439011',name:'Player',email:'player@example.com'};
const GUEST_KEY='gachaTycoon080';

function cloudFixture(t) {
  const {state,fields,stored}=gameFixture(t,3);
  const oldFetch=Object.getOwnPropertyDescriptor(globalThis,'fetch');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const tokens=new Map();
  globalThis.sessionStorage={
    getItem:key=>tokens.get(key)??null,
    setItem:(key,value)=>tokens.set(key,String(value)),
    removeItem:key=>tokens.delete(key)
  };
  t.after(()=>{
    clearCloudSession();
    if(oldFetch)Object.defineProperty(globalThis,'fetch',oldFetch);else delete globalThis.fetch;
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);
    else delete globalThis.sessionStorage;
  });
  activateCloudSession(TOKEN,USER,2);
  return {state,fields,stored};
}

test('large browser exports compress for transfer and round-trip without losing data',async t=>{
  const {state}=gameFixture(t,3);
  const sample=structuredClone(state);
  sample.d=901;
  sample.hist=Array.from({length:76000},(_,i)=>({d:i,rev:5000+i%70,
    label:'Long-running company update '+i%45,notes:'Test update sales and history'}));
  const snapshot=JSON.stringify(sample);
  assert.ok(Buffer.byteLength(snapshot,'utf8')>3*1024*1024,
    'regression covers an exported save larger than the former upload cap');
  const transport=await prepareCloudSnapshot(snapshot);
  assert.ok(transport.snapshotGzip && !transport.snapshot);
  assert.ok(transport.snapshotGzip.length < 3*1024*1024);
  const stored=checkedSavePayload(transport);
  assert.equal(stored.snapshot,null);
  assert.equal(stored.snapshotGzip,transport.snapshotGzip);
  assert.equal(await unpackCloudSnapshot(stored.snapshotGzip),snapshot);
  const response=cloudSaveResponse({
    revision:8,updatedAt:new Date('2026-12-15T00:00:00Z'),...stored
  },true);
  assert.equal(response.revision,8);
  assert.equal(await unpackCloudSnapshot(response.snapshotGzip),snapshot);
  assert.throws(()=>cloudSaveResponse({revision:8,...stored},false),
    error=>error.status===409 && /newer game version/.test(error.message));
});

test('old uncompressed cloud snapshots remain readable and invalid compressed data is refused',()=>{
  const snapshot=JSON.stringify({d:0,ph:0,cash:2500000,g:null,items:[],bans:[]});
  assert.deepEqual(checkedSavePayload({snapshot}),{snapshot,snapshotGzip:null});
  assert.equal(cloudSaveResponse({revision:3,snapshot},false).snapshot,snapshot);
  assert.throws(()=>checkedSavePayload({snapshotGzip:'bad'}),error=>error.status===422);
  const invalid=gzipSync(Buffer.from('{}')).toString('base64');
  assert.throws(()=>checkedSavePayload({snapshotGzip:invalid}),error=>error.status===422);
});

test('incompatible files never prompt for account replacement or upload anything',async t=>{
  const {state}=cloudFixture(t);
  let requests=0;
  globalThis.fetch=async()=>{requests++;throw Error('Unexpected upload');};
  const oldModal=runtime.MB;
  for(const file of [new File(['{}'],'invalid.txt'),new File([''],'empty.txt'),
      new File([JSON.stringify(state)],'save.json'), {name:'big.txt',size:25*1024*1024},
      {name:'unreadable.txt',text:async()=>{throw Error('Read failed');}}]){
    assert.equal(await importSave(file),false);
    assert.equal(runtime.S,state);
    assert.equal(runtime.MB,oldModal);
  }
  assert.equal(requests,0);
  assert.equal(getCloudRevision(),2);
});

test('account import confirms replacement, uploads large browser backup and preserves guest data',async t=>{
  const {state,fields,stored}=cloudFixture(t);
  const guest=structuredClone(state);
  guest.d=1007;
  guest.g.n='Old Browser Company';
  guest.hist=Array.from({length:39000},(_,i)=>({d:i,rev:250000+i%700,
    name:'Legacy activity from company '+i%25}));
  const oldBrowserSave=JSON.stringify(guest);
  assert.ok(oldBrowserSave.length>2*1024*1024);
  stored.set(GUEST_KEY,oldBrowserSave);
  const originalStored=new Map(stored),accountOriginal=runtime.S;
  let serverVersion=2,uploaded,requestCount=0;
  globalThis.fetch=async(url,options)=>{
    assert.ok(url.endsWith('/api/save'));
    assert.equal(options.method,'PUT');
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    const body=JSON.parse(options.body);
    requestCount++;
    assert.equal(body.revision,serverVersion);
    uploaded=checkedSavePayload(body);
    serverVersion++;
    return Response.json({ok:true,revision:serverVersion});
  };
  const file=new File([oldBrowserSave],'studio.txt');
  assert.equal(await importSave(file),true);
  assert.match(fields.get('#md').innerHTML,/Import save into your account/);
  assert.equal(runtime.S,accountOriginal,'opening confirmation never changes current progress');
  assert.equal(requestCount,0);
  const cancel=runtime.MB[0];
  cancel();
  assert.equal(runtime.S,accountOriginal,'cancel leaves current company untouched');
  assert.equal(requestCount,0);
  assert.equal(await importSave(file),true);
  const confirm=runtime.MB[1];
  assert.equal(typeof confirm,'function');
  assert.equal(await confirm(),true);
  assert.equal(requestCount,1);
  assert.ok(uploaded.snapshotGzip || uploaded.snapshot);
  assert.equal(runtime.S.g.n,'Old Browser Company');
  assert.equal(runtime.S.d,1007);
  assert.equal(getCloudRevision(),3);
  assert.deepEqual([...stored],[...originalStored],'guest saves stay exactly as they were');
  assert.match(fields.get('#main').innerHTML,/Save imported to your account/);
});

test('failed account import restores previous state and shows the actual account error',async t=>{
  const {state,fields,stored}=cloudFixture(t);
  runtime.tab=state.ui.tab='settings';
  const previous=runtime.S;
  const guest=structuredClone(state);
  guest.d=215;
  guest.g.n='Old Browser Company';
  const browserSave=JSON.stringify(guest);
  stored.set(GUEST_KEY,browserSave);
  globalThis.fetch=async(url,options)=>{
    assert.ok(url.endsWith('/api/save'));
    assert.equal(options.method,'PUT');
    return Response.json({error:'This backup exceeds your account save limit.'},{status:413});
  };
  const file=new File([browserSave],'studio.txt');
  assert.equal(await importSave(file),true);
  const confirmed=runtime.MB[1];
  assert.equal(await confirmed(),false);
  assert.equal(runtime.S,previous,'failed account upload rolls back the in-memory import');
  assert.equal(runtime.storageMode,'cloud');
  assert.equal(getCloudRevision(),2);
  assert.equal(stored.get(GUEST_KEY),browserSave);
  assert.equal(cloudSyncState().status,'error');
  assert.equal(save(),true,'unprompted game renders never attempt a failed upload');
  assert.equal(cloudSyncState().status,'error','failed imports retain the original error');
  assert.equal(runtime.tab,'settings','failed imports stay on the save screen');
  assert.equal(runtime.S.ui.tab,'settings');
  const html=fields.get('#main').innerHTML;
  assert.match(html,/Could not import this save to your account/);
  assert.match(html,/exceeds your account save limit/);
  assert.doesNotMatch(html,/browser storage could not safely preserve/);
});

test('compressed snapshots returned by the API restore through the existing save loader',async t=>{
  const {state}=cloudFixture(t);
  const prior=structuredClone(state);
  prior.d=287;
  prior.g.n='Restored cloud company';
  prior.hist=Array.from({length:25000},(_,i)=>({d:i,notes:'Long company history'}));
  const text=JSON.stringify(prior);
  const encoded=(await prepareCloudSnapshot(text)).snapshotGzip;
  assert.ok(encoded);
  globalThis.fetch=async url=>{
    assert.match(url,/\/api\/save\?format=gzip$/);
    return Response.json({snapshotGzip:encoded,revision:17});
  };
  const restored=await remoteSaveFor(TOKEN);
  assert.equal(restored.snapshot,text);
  assert.equal(restored.revision,17);
});

test('guest imports keep the existing browser-only save path',async t=>{
  const {state,stored}=gameFixture(t,3);
  runtime.storageMode='localStorage';
  const imported=structuredClone(state);
  imported.d=201;
  imported.g.n='Original Guest';
  const file=new File([JSON.stringify(imported)],'studio.txt');
  assert.equal(await importSave(file),true);
  assert.equal(runtime.S.g.n,'Original Guest');
  assert.equal(JSON.parse(stored.get(GUEST_KEY)).d,201);
  assert.equal(runtime.storageMode,'localStorage');
});

test('an imported older game remains valid through subsequent account autosaves',async t=>{
  const {state,stored}=cloudFixture(t);
  const oldGuest=structuredClone(state);
  oldGuest.d=555;
  oldGuest.g.n='Original company';
  // Compatibility fields that early local exports did not include.
  for(const key of ['socialPublicity','marketingActivities','liveHealth',
    'liveAnalytics','market','salesReports','finance','economyPacks'])delete oldGuest[key];
  const beforeGuest=new Map(stored);
  let revision=2, uploads=0;
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method,'PUT');
    assert.match(url,/\/api\/save$/);
    const body=JSON.parse(options.body);
    assert.equal(body.revision,revision);
    const validated=checkedSavePayload(body);
    assert.ok(validated.snapshot || validated.snapshotGzip);
    revision++;
    uploads++;
    return Response.json({ok:true,revision});
  };
  const file=new File([JSON.stringify(oldGuest)],'studio.txt');
  assert.equal(await importSave(file),true);
  assert.equal(await runtime.MB[1](),true);
  assert.equal(runtime.S.g.n,'Original company');
  assert.equal(runtime.saveValidationError,null);
  assert.equal(await flushCloudSave(),true,
    'the first automatic save after import also succeeds');
  runtime.S.d++;
  runtime.S.cash+=1250;
  assert.equal(await savePersisted({force:true}),true,
    'later account autosaves work with migrated legacy state');
  assert.equal(runtime.saveValidationError,null);
  assert.equal(cloudSyncState().status,'saved');
  assert.equal(getCloudRevision(),revision);
  assert.ok(uploads>=2);
  assert.doesNotMatch(settingsScreen(),/Autosave paused because/);
  assert.deepEqual([...stored],[...beforeGuest]);
});

test('cloud autosave warnings identify the invalid subsystem, not browser storage',t=>{
  cloudFixture(t);
  runtime.saveValidationError={
    operation:'Validate pending cloud save',
    name:'Error',
    message:'Live Analytics data failed validation.'
  };
  const html=settingsScreen();
  assert.match(html,/Autosave paused: Live Analytics data failed validation/);
  assert.match(html,/Your last saved account progress remains available/);
  assert.doesNotMatch(html,/previous browser snapshot is unchanged/i);
});
