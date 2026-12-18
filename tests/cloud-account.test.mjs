import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { save, savePersisted, autosaveAfterSimulation } from '../src/storage.js';
import { bootAccountMode, updateAccountIndicator } from '../src/account-ui.js';
import { activateCloudSession, clearCloudSession, cloudSyncState,
  getCloudRevision, retryCloudSave, flushCloudSave, CLOUD_API,
  CLOUD_AUTOSAVE_INTERVAL_MS, apiRequest } from '../src/cloud-save.js';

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
  assert.equal(await savePersisted({force:true}),true,
    'unchanged restored progress must never create another server revision');
  assert.equal(JSON.parse(stored.get('gachaTycoon080')).g.n,state.g.n,
    'cloud restoration does not overwrite guest progress');
  assert.deepEqual(calls.map(row=>new URL(row.url).pathname),
    ['/api/save','/api/session'],'older servers without inline identity still work');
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


test('idle time never saves; completed simulation ticks may save at most every 90 seconds',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  const before=new Map(stored),realNow=Date.now;
  let now=1_000_000;
  Date.now=()=>now;
  t.after(()=>{Date.now=realNow;});
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return Response.json({ok:true,revision:2+calls.length});
  };
  assert.equal(CLOUD_AUTOSAVE_INTERVAL_MS,90_000);
  const original=JSON.stringify(state);
  assert.equal(activateCloudSession(TOKEN,USER,2,original),true);
  // Even when several UI screens call save(), idle time alone cannot start
  // a request or create an autosave timer.
  for(let idle=0;idle<30;idle++) assert.equal(save(),true);
  now+=10*CLOUD_AUTOSAVE_INTERVAL_MS;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,0,'no requests merely because real time passed');
  assert.equal(cloudSyncState().status,'saved');
  state.d++; // completed simulation step
  const first=autosaveAfterSimulation();
  assert.equal(await first,true);
  assert.equal(calls.length,1);
  assert.equal(JSON.parse(JSON.parse(calls[0].options.body).snapshot).d,state.d);
  assert.equal(getCloudRevision(),3); // account started at revision 2
  assert.deepEqual([...stored],[...before],'guest saves stay separate');

  state.d++;
  assert.equal(autosaveAfterSimulation(),null,'completed steps inside the cooldown are coalesced');
  assert.equal(cloudSyncState().status,'queued',
    'account status shows unsaved simulation progress without a request');
  now+=CLOUD_AUTOSAVE_INTERVAL_MS-1;
  assert.equal(autosaveAfterSimulation(),null,'time boundary is enforced exactly');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);
  now++;
  const second=autosaveAfterSimulation();
  assert.equal(await second,true);
  assert.equal(calls.length,2);
  assert.equal(JSON.parse(JSON.parse(calls[1].options.body).snapshot).d,state.d);

  now+=CLOUD_AUTOSAVE_INTERVAL_MS;
  assert.equal(await autosaveAfterSimulation(),true,
    'unchanged state safely completes without another upload');
  assert.equal(calls.length,2,'identical snapshots do not consume revisions');
  state.d++;
  assert.equal(save(),true);
  assert.equal(await savePersisted({force:true}),true,
    'Save now bypasses time and requires no further sim tick');
  assert.equal(calls.length,3);
  assert.equal(getCloudRevision(),5);
  assert.equal(cloudSyncState().status,'saved');
});

test('simulation invokes autosave only after a completed tick',()=>{
  const source=readFileSync(new URL('../src/simulation.js',import.meta.url),'utf8');
  const position=source.indexOf('if(runningAtStart>0)void autosaveAfterSimulation();');
  assert.ok(position>source.indexOf('presentPendingSalesReports();',source.indexOf('function tick()')),
    'periodic save follows all simulation operations, not early returns');
  assert.equal(position>0,true);
  const transport=readFileSync(new URL('../src/cloud-save.js',import.meta.url),'utf8');
  assert.doesNotMatch(transport,/setTimeout\(dispatchSave,CLOUD_AUTOSAVE_INTERVAL_MS\)/);
});


test('simulation changes during an active upload remain marked unsaved',async t=>{
  const {state}=gameFixture(t,3);
  fakeBrowser(t);
  const realNow=Date.now;
  let now=1_000_000,release,calls=0;
  Date.now=()=>now;
  t.after(()=>{Date.now=realNow;});
  globalThis.fetch=async()=>{
    calls++;
    if(calls===1)return new Promise(resolve=>{release=resolve;});
    return Response.json({ok:true,revision:calls});
  };
  activateCloudSession(TOKEN,USER,0,JSON.stringify(state));
  now+=CLOUD_AUTOSAVE_INTERVAL_MS;
  state.d++;
  const first=autosaveAfterSimulation();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(cloudSyncState().status,'syncing');
  state.d++;
  assert.equal(autosaveAfterSimulation(),null);
  assert.equal(calls,1);
  release(Response.json({ok:true,revision:1}));
  assert.equal(await first,true);
  assert.equal(cloudSyncState().status,'queued',
    'first request did not include newer simulation changes');
  now+=CLOUD_AUTOSAVE_INTERVAL_MS;
  assert.equal(await autosaveAfterSimulation(),true);
  assert.equal(calls,2);
  assert.equal(cloudSyncState().status,'saved');
});

test('disabled autosave never uploads during completed simulation steps',async t=>{
  const {state}=gameFixture(t,3);
  const {calls}=fakeBrowser(t);
  const realNow=Date.now;
  let now=1_000_000;
  Date.now=()=>now;
  t.after(()=>{Date.now=realNow;});
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return Response.json({ok:true,revision:calls.length});
  };
  activateCloudSession(TOKEN,USER,0,JSON.stringify(state));
  state.settings.autoSave=false;
  now+=CLOUD_AUTOSAVE_INTERVAL_MS*3;
  state.d++;
  assert.equal(autosaveAfterSimulation(),null);
  assert.equal(calls.length,0);
  assert.equal(cloudSyncState().status,'saved');
  assert.equal(await savePersisted({force:true}),true,
    'manual Save now still works with automatic saving disabled');
  assert.equal(calls.length,1);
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
  assert.equal(save(),true,'idle UI saves do not upload new progress');
  assert.equal(await flushCloudSave(),true);
  assert.equal(getCloudRevision(),1,'idle time does not create a new revision');
  assert.equal(await savePersisted({force:true}),true,
    'manual save after a completed import still works');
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
  assert.equal(save(),true,'an idle render never tries to upload');
  assert.equal(await savePersisted({force:true}),false);
  assert.equal(cloudSyncState().status,'error');
  assert.match(cloudSyncState().error,/Staff data failed validation/);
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

test('account button rotates sync arrows only during an actual upload',async t=>{
  gameFixture(t,3);
  fakeBrowser(t);
  let release;
  const attrs=new Map(),styles=new Map();
  const classes=new Set();
  const button={
    innerHTML:'',
    textContent:'',
    setAttribute:(key,value)=>attrs.set(key,String(value)),
    removeAttribute:key=>attrs.delete(key),
    classList:{toggle:(key,value)=>value?classes.add(key):classes.delete(key)},
    style:{
      setProperty:(key,value)=>styles.set(key,String(value)),
      removeProperty:key=>styles.delete(key)
    }
  };
  document.getElementById=id=>id==='account-indicator'?button:null;
  activateCloudSession(TOKEN,USER,0);
  updateAccountIndicator();
  assert.match(button.innerHTML,/account-button-icon/);
  assert.doesNotMatch(button.innerHTML,/account-button-sync-icon/);
  assert.match(button.innerHTML,/Player/);
  assert.equal(attrs.get('aria-busy'),'false');
  globalThis.fetch=()=>new Promise(resolve=>{release=resolve;});
  // Rendering an idle account never starts a request or spinner.
  assert.equal(save(),true);
  updateAccountIndicator();
  assert.equal(cloudSyncState().status,'saved');
  assert.doesNotMatch(button.innerHTML,/account-button-sync-icon/);
  const forced=savePersisted({force:true});
  await new Promise(resolve=>setImmediate(resolve));
  updateAccountIndicator();
  assert.equal(cloudSyncState().status,'syncing');
  assert.match(button.innerHTML,/account-button-sync-icon/);
  assert.equal(attrs.get('aria-busy'),'true');
  assert.equal(classes.has('is-syncing'),true);
  assert.match(styles.get('--account-spin-offset'),/^-\d+ms$/);
  release(Response.json({ok:true,revision:1}));
  assert.equal(await forced,true);
  updateAccountIndicator();
  assert.equal(cloudSyncState().status,'saved');
  assert.doesNotMatch(button.innerHTML,/account-button-sync-icon/);
  assert.equal(attrs.get('aria-busy'),'false');
  const css=(await import('node:fs')).readFileSync(
    new URL('../src/account.css',import.meta.url),'utf8');
  assert.match(css,/@keyframes account-sync-rolling/);
  assert.match(css,/account-button-sync-icon\{[^}]*animation:/s);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test('returning accounts reuse the early save request with inline identity',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {memory,calls}=fakeBrowser(t);
  const {preloadAccount}=await import('../src/cloud-transport.js');
  memory.set('gcs-cloud-session-v1',TOKEN);
  const original=[...stored];
  globalThis.fetch=async(url,options)=>{
    calls.push(url);
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    assert.equal(new URL(url).searchParams.get('account'),'1');
    return Response.json({user:USER,revision:8,snapshot:JSON.stringify(state)});
  };
  preloadAccount(TOKEN);
  assert.equal(calls.length,1);
  assert.equal(await bootAccountMode(),'cloud');
  assert.equal(calls.length,1);
  assert.equal(getCloudRevision(),8);
  assert.deepEqual([...stored],original);
});

test('a partial cloud response cannot replace progress with a blank studio',async t=>{
  const {stored}=gameFixture(t,3);
  const {memory,calls}=fakeBrowser(t);
  memory.set('gcs-cloud-session-v1',TOKEN);
  const before=[...stored];
  globalThis.fetch=async(url,options)=>{
    calls.push(options.method);
    return Response.json({user:USER,revision:3,snapshot:null});
  };
  assert.equal(await bootAccountMode(),'blocked');
  assert.deepEqual(calls,['GET']);
  assert.deepEqual([...stored],before);
  assert.equal(runtime.storageMode,'account-choice');
});

test('a timed-out large upload that reached the server is verified without another write',async t=>{
  const {state}=gameFixture(t,3);
  fakeBrowser(t);
  state.hist=Array.from({length:5000},(_,d)=>({d,notes:'Studio sales and release history'}));
  activateCloudSession(TOKEN,USER,7);
  const calls=[];
  let uploaded;
  globalThis.fetch=async (url,options)=>{
    calls.push(options.method);
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    if(options.method==='PUT'){
      uploaded=JSON.parse(options.body);
      assert.ok(uploaded.snapshotGzip);
      throw new DOMException('Delayed reply','AbortError');
    }
    assert.match(url,/save\?format=gzip$/);
    return Response.json({revision:8,snapshotGzip:uploaded.snapshotGzip});
  };
  assert.equal(await savePersisted({force:true}),true);
  assert.equal(getCloudRevision(),8);
  assert.equal(cloudSyncState().status,'saved');
  assert.equal(await savePersisted({force:true}),true);
  assert.deepEqual(calls,['PUT','GET']);
});

test('a dropped upload retries the same revision once after checking the account',async t=>{
  const {state}=gameFixture(t,3);
  fakeBrowser(t);
  activateCloudSession(TOKEN,USER,5);
  const calls=[];
  const before=JSON.stringify(state);
  state.cash+=100;
  globalThis.fetch=async (url,options)=>{
    calls.push(options);
    if(calls.length===1)throw new DOMException('Timeout','AbortError');
    if(options.method==='GET')return Response.json({revision:5,snapshot:before});
    return Response.json({revision:6});
  };
  assert.equal(await savePersisted({force:true}),true);
  assert.deepEqual(calls.map(call=>call.method),['PUT','GET','PUT']);
  assert.equal(calls[0].body,calls[2].body);
  assert.equal(JSON.parse(calls[2].body).revision,5);
  assert.equal(getCloudRevision(),6);
});

test('a delayed first write can win the retry race without causing a false conflict',async t=>{
  const {state}=gameFixture(t,3);
  fakeBrowser(t);
  activateCloudSession(TOKEN,USER,0);
  const calls=[];
  globalThis.fetch=async (url,options)=>{
    calls.push(options.method);
    if(calls.length===1)return Response.json({},{status:504});
    if(calls.length===2)return Response.json({revision:0,snapshot:null});
    if(calls.length===3)return Response.json({},{status:409});
    return Response.json({revision:1,snapshot:JSON.stringify(state)});
  };
  assert.equal(await savePersisted({force:true}),true);
  assert.deepEqual(calls,['PUT','GET','PUT','GET']);
  assert.equal(getCloudRevision(),1);
  assert.equal(cloudSyncState().conflict,false);
});

test('different progress after a timeout blocks retries without replacing either copy',async t=>{
  const {state}=gameFixture(t,3);
  fakeBrowser(t);
  activateCloudSession(TOKEN,USER,7);
  const before=JSON.stringify(state),calls=[];
  globalThis.fetch=async(url,options)=>{
    calls.push(options.method);
    if(options.method==='PUT')throw new DOMException('Timeout','AbortError');
    return Response.json({revision:8,snapshot:JSON.stringify({...state,cash:state.cash+1})});
  };
  assert.equal(await savePersisted({force:true}),false);
  assert.equal(cloudSyncState().status,'conflict');
  assert.equal(await savePersisted({force:true}),false);
  assert.equal(JSON.stringify(runtime.S),before);
  assert.equal(getCloudRevision(),7);
  assert.deepEqual(calls,['PUT','GET']);
});

test('persistent upload timeouts stop after one retry and pause simulation',async t=>{
  gameFixture(t,3);
  fakeBrowser(t);
  activateCloudSession(TOKEN,USER,0);
  runtime.speed=3;
  const calls=[];
  globalThis.fetch=async(url,options)=>{
    calls.push(options.method);
    if(options.method==='PUT')throw new DOMException('Timeout','AbortError');
    return Response.json({revision:0,snapshot:null});
  };
  assert.equal(await savePersisted({force:true}),false);
  assert.equal(runtime.speed,0);
  assert.equal(cloudSyncState().status,'error');
  assert.match(cloudSyncState().error,/took too long/);
  assert.deepEqual(calls,['PUT','GET','PUT','GET']);
});

test('switching accounts during verification cancels the old retry',async t=>{
  gameFixture(t,3);
  fakeBrowser(t);
  activateCloudSession(TOKEN,USER,0);
  const calls=[];
  globalThis.fetch=async(url,options)=>{
    calls.push(options.method);
    if(options.method==='PUT')throw new DOMException('Timeout','AbortError');
    activateCloudSession('N'.repeat(43),{id:'different',name:'New studio'},15);
    return Response.json({revision:0,snapshot:null});
  };
  assert.equal(await savePersisted({force:true}),false);
  assert.deepEqual(calls,['PUT','GET']);
  assert.equal(getCloudRevision(),15);
  assert.equal(cloudSyncState().status,'saved');
});

test('save transfers can outlast a 12-second request but still have a deadline',async t=>{
  gameFixture(t,3);
  fakeBrowser(t);
  t.mock.timers.enable({apis:['setTimeout']});
  let signal;
  globalThis.fetch=async(url,options)=>{
    signal=options.signal;
    return new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    });
  };
  const upload=apiRequest('/api/save','PUT',{revision:1,snapshot:'{}'},TOKEN);
  t.mock.timers.tick(13000);
  assert.equal(signal.aborted,false);
  t.mock.timers.tick(32000);
  await assert.rejects(upload,/took too long/);
  const session=apiRequest('/api/session','GET',null,TOKEN);
  t.mock.timers.tick(12000);
  await assert.rejects(session,/took too long/);
});
