import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { save, savePersisted } from '../src/storage.js';
import { bootAccountMode } from '../src/account-ui.js';
import { activateCloudSession, clearCloudSession, cloudSyncState,
  getCloudRevision, retryCloudSave, flushCloudSave, CLOUD_API, apiRequest } from '../src/cloud-save.js';

const TOKEN='Z'.repeat(43);
const USER={id:'507f1f77bcf86cd799439011',email:'player@example.com',name:'Player'};
function fakeBrowser(t) {
  const oldFetch=Object.getOwnPropertyDescriptor(globalThis,'fetch');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const memory=new Map(), calls=[];
  globalThis.sessionStorage={
    getItem:key=>memory.get(key)??null,
    setItem:(key,value)=>memory.set(key,String(value)),
    removeItem:key=>memory.delete(key)
  };
  t.after(()=>{
    clearCloudSession();
    if(oldFetch)Object.defineProperty(globalThis,'fetch',oldFetch);else delete globalThis.fetch;
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else delete globalThis.sessionStorage;
  });
  return {memory,calls};
}

test('cloud mode writes revisions only to the authenticated API, not guest localStorage',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  let revision=0;
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    assert.match(url,/\/api\/save$/);
    assert.equal(options.method,'PUT');
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    const payload=JSON.parse(options.body);
    assert.equal(payload.revision,revision);
    assert.equal(JSON.parse(payload.snapshot).g.n,state.g.n);
    revision++;
    return Response.json({ok:true,revision,updatedAt:new Date().toISOString()});
  };
  assert.equal(activateCloudSession(TOKEN,USER,0),true);
  const before=new Map(stored);
  assert.equal(await savePersisted({force:true}),true);
  assert.equal(getCloudRevision(),1);
  assert.equal(cloudSyncState().status,'saved');
  assert.deepEqual([...stored],[...before],'MongoDB account saves never touch the guest browser primary');
  assert.equal(calls.length,1);
  assert.equal(runtime.storageMode,'cloud');
});

test('an existing cloud account restores its own save, not guest browser progress',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {memory,calls}=fakeBrowser(t);
  const remoteState=structuredClone(state);
  remoteState.d=345;
  remoteState.g.n='Cloud Company';
  stored.set('gachaTycoon080',JSON.stringify(state));
  memory.set('gcs-cloud-session-v1',TOKEN);
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    if(url.endsWith('/api/session'))return Response.json({user:USER});
    if(new URL(url).pathname==='/api/save' && options.method==='GET')
      return Response.json({revision:3,snapshot:JSON.stringify(remoteState)});
    throw Error('Unexpected request: '+url);
  };
  assert.equal(await bootAccountMode(),'cloud');
  assert.equal(runtime.storageMode,'cloud');
  assert.equal(runtime.S.g.n,'Cloud Company');
  assert.equal(runtime.S.d,345);
  assert.equal(getCloudRevision(),3);
  assert.equal(JSON.parse(stored.get('gachaTycoon080')).g.n,state.g.n,
    'cloud restoration does not overwrite guest progress');
  assert.deepEqual(calls.map(row=>new URL(row.url).pathname),
    ['/api/session','/api/save']);
});

test('concurrent-cloud revision conflicts pause simulation and preserve guest storage',async t=>{
  const {state,stored}=gameFixture(t,3);
  fakeBrowser(t);
  globalThis.fetch=async()=>Response.json({error:'Cloud save changed on another device.'},{status:409});
  assert.equal(activateCloudSession(TOKEN,USER,12),true);
  const before=new Map(stored);
  assert.equal(await savePersisted({force:true}),false);
  assert.equal(cloudSyncState().status,'conflict');
  assert.equal(getCloudRevision(),12);
  assert.equal(runtime.speed,0);
  assert.deepEqual([...stored],[...before]);
  assert.equal(await retryCloudSave(JSON.stringify(state)),false,
    'new writes must not overwrite another device without explicit reload');
});


test('continuous simulation ticks still upload the latest snapshot at bounded intervals',async t=>{
  const {state}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return Response.json({ok:true,revision:calls.length,updatedAt:new Date().toISOString()});
  };
  assert.equal(activateCloudSession(TOKEN,USER,0),true);
  for(let tick=0;tick<12;tick++){
    state.d+=1;
    assert.equal(save(),true);
  }
  await new Promise(resolve=>setTimeout(resolve,1580));
  assert.equal(calls.length,1,
    'autosave cannot be postponed indefinitely by frequent game ticks');
  const snapshot=JSON.parse(JSON.parse(calls[0].options.body).snapshot);
  assert.equal(snapshot.d,state.d,'the newest progress is sent');
});

test('login API uses the canonical non-redirecting Vercel domain',async t=>{
  const {calls}=fakeBrowser(t);
  assert.equal(CLOUD_API,'https://gachasim.vercel.app');
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return Response.json({ok:true});
  };
  assert.deepEqual(await apiRequest('/api/login','POST',{
    email:'player@example.com',password:'a long password'
  },null),{ok:true});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://gachasim.vercel.app/api/login');
  assert.equal(calls[0].options.method,'POST');
  assert.equal(calls[0].options.mode,'cors');
  assert.equal(calls[0].options.headers['Content-Type'],'application/json');
});

test('forced import succeeds after an older upload fails and autosave continues',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  const priorStored=new Map(stored);
  let releaseFirst;
  let serverRevision=0;
  globalThis.fetch=(url,options)=>{
    calls.push({url,options});
    if(calls.length===1)
      return new Promise(resolve=>{releaseFirst=resolve;});
    const payload=JSON.parse(options.body);
    assert.equal(payload.revision,serverRevision,
      'successful uploads continue from the last accepted revision');
    serverRevision++;
    return Promise.resolve(Response.json({ok:true,revision:serverRevision}));
  };
  assert.equal(activateCloudSession(TOKEN,USER,0),true);
  const first=savePersisted({force:true});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof releaseFirst,'function');
  state.cash+=5000;
  const imported=savePersisted({force:true,replace:true});
  releaseFirst(Response.json({error:'Temporary service outage.'},{status:503}));
  assert.equal(await first,false);
  assert.equal(await imported,true);
  assert.equal(getCloudRevision(),1);
  assert.equal(cloudSyncState().status,'saved');
  // Earlier failed requests must not keep the autosave latch closed after a
  // later import has been safely acknowledged by the server.
  state.cash+=300;
  assert.equal(save(),true,'autosave remains enabled after a successful import');
  assert.equal(await flushCloudSave(),true);
  assert.equal(getCloudRevision(),2);
  assert.equal(cloudSyncState().status,'saved');
  assert.equal(runtime.saveValidationError,null);
  assert.deepEqual([...stored],[...priorStored],'account retries never modify guest data');
});

test('invalid imported account state blocks both autosave and manual upload until repaired',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return Response.json({ok:true,revision:calls.length});
  };
  assert.equal(activateCloudSession(TOKEN,USER,0),true);
  const guestSnapshot=new Map(stored);
  state.st.eng=-1;
  assert.equal(save(),false);
  assert.equal(cloudSyncState().status,'error');
  assert.match(cloudSyncState().error,/Core game-state structure failed validation/);
  assert.equal(calls.length,0);
  assert.equal(await savePersisted({force:true}),false,
    'manually retrying invalid state must not bypass save validation');
  assert.equal(calls.length,0,'no invalid snapshot is sent to the server');
  state.st.eng=5;
  assert.equal(await savePersisted({force:true}),true,
    'repairing the game state allows a safe, validated upload');
  assert.equal(cloudSyncState().status,'saved');
  assert.equal(runtime.saveValidationError,null);
  assert.equal(calls.length,1);
  assert.deepEqual([...stored],[...guestSnapshot]);
});
