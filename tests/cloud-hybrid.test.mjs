import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { BSON, MongoClient } from 'mongodb';
import { GET, PUT } from '../api/save.js';
import { prepareSave, readHybrid, saveStage, hybridResponse } from '../api/_lib/hybrid-save.js';
import { decodeAccountSave } from '../src/cloud-transport.js';
import { runCloudCodec } from '../src/cloud-codec.js';
import { diffSave, splitSave, applySaveDelta } from '../src/cloud-sections.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { activateCloudSession, clearCloudSession, cloudSyncState } from '../src/cloud-save.js';
import { parseGameSave, savePersisted } from '../src/storage.js';

const gzip=text=>gzipSync(text).toString('base64');
const encode=(snapshot,base)=>runCloudCodec({type:'encode',snapshot,base});
const roundTrip=value=>BSON.deserialize(BSON.serialize(value));
function studio() {
  return {d:415,ph:3,cash:92000.42,mau:1100.9,g:{n:'Sun ☀️'},items:[],bans:[],
    settings:{autoSave:true},posts:[],finance:{
      entries:Array.from({length:256},(_,i)=>({id:256-i,amount:100-i,note:'test purchase'}))},
    playerEconomy:{history:Array.from({length:90},(_,i)=>({day:326+i,total:i+7}))},
    gachaPulls:{wallets:{first:{owned:{one:12,two:3}}},history:[]},
    releasePlans:Array.from({length:350},(_,id)=>({id,notes:'Synthetic history '.repeat(26)}))};
}
function advance(state) {
  state.d++;
  state.cash-=25;
  state.finance.entries.unshift({id:state.d,amount:-25,note:'$literal'});
  state.finance.entries.pop();
  state.playerEconomy.history.shift();
  state.playerEconomy.history.push({day:state.d,total:42});
  const owned=state.gachaPulls.wallets.first.owned;
  delete owned.one;
  owned[state.d]=1;
  state.optional=null;
  return state;
}

test('section edits preserve record order, additions, removals, nulls and unusual legacy data',()=>{
  const old=studio();
  const next=advance(structuredClone(old));
  next.posts=[{id:82},{id:1},{id:81}];
  next.reviews=[{id:1},{text:'Legacy review'}];
  next.g.n='月';
  delete next.settings;
  const base=splitSave(old);
  const patch=JSON.parse(JSON.stringify(diffSave(old,next)));
  assert.ok(!Object.hasOwn(patch.set,'releasePlans'));
  assert.equal(JSON.stringify(applySaveDelta(base,patch)),JSON.stringify(next));
  assert.equal(JSON.stringify(old),JSON.stringify(studio()));
  assert.throws(()=>applySaveDelta(base,{set:{cash:{bad:[1]}},remove:[]}));
  assert.throws(()=>applySaveDelta(base,{set:{},remove:['releasePlans']}));
  const fallback=prepareSave({snapshot:JSON.stringify({...old,'old.key':12})});
  assert.equal(fallback.payload.hybrid,null);
  assert.equal(JSON.parse(fallback.payload.snapshot)['old.key'],12);
});

test('both legacy formats migrate on a change, restore in new and cached clients, and retain the exact previous save',async()=>{
  const state=studio(),before=JSON.stringify(state),next=JSON.stringify(advance(state));
  const patch=await encode(next,before);
  assert.ok(patch.deltaGzip);
  assert.ok(patch.deltaGzip.length<gzip(next).length);
  for(const previous of [{snapshot:before},{snapshotGzip:gzip(before)}]){
    const first=prepareSave(patch,previous);
    const slot=roundTrip(first.payload.hybrid);
    assert.equal(slot.fields.cash,state.cash);
    assert.ok(slot.chunks.releasePlans);
    assert.equal(readHybrid(slot).snapshot,next);
    const data=hybridResponse(slot,true,true);
    assert.equal((await decodeAccountSave({revision:9,hybridVersion:1,...data})).snapshot,next);
    assert.equal((await decodeAccountSave({revision:9,...hybridResponse(slot,false,true)})).snapshot,next);
    const changed=JSON.stringify({...state,d:state.d+1,posts:[{id:60}]});
    const second=prepareSave(await encode(changed,next),{hybrid:slot});
    assert.ok(second.reused.has('releasePlans'));
    assert.equal(readHybrid(roundTrip(second.payload.hybrid)).snapshot,changed);
    assert.equal(readHybrid(slot).snapshot,next);
    assert.equal(previous.snapshot??previous.snapshotGzip,previous.snapshot?before:gzip(before));
  }
});

test('a missing, mixed or corrupted section never restores or commits a partial studio',async()=>{
  const state=studio(),before=JSON.stringify(state),next=JSON.stringify(advance(state));
  const slot=prepareSave({snapshot:before}).payload.hybrid;
  const source={hybrid:slot};
  const patch=await encode(next,before);
  for(const bad of [{hash:'0'.repeat(64)},{deltaGzip:'invalid'},{version:42},
    {snapshot:next},{deltaGzip:gzip('{"remove":["@layout"],"set":{}}')}]){
    assert.throws(()=>prepareSave({...patch,...bad},source),e=>e.status===422);
  }
  const wire=hybridResponse(slot,true,true);
  wire.sections.fieldsGzip=gzip(JSON.stringify({...slot.fields,cash:0}));
  await assert.rejects(decodeAccountSave({revision:2,hybridVersion:1,...wire}),/verify/);
  delete slot.chunks.releasePlans;
  await assert.rejects(decodeAccountSave({revision:2,hybridVersion:1,...hybridResponse(slot,true,true)}));
  assert.throws(()=>prepareSave(patch,source),e=>e.status===422);
});

test('local game migrations use the pre-migration base, imports replace it, and failed changes never advance it',async t=>{
  const {state}=gameFixture(t,3);
  const raw=structuredClone(state);
  delete raw.finance;
  delete raw.liveAnalytics;
  const snapshot=JSON.stringify(raw),remote={snapshot,hybridVersion:1,revision:12};
  runtime.S=parseGameSave(snapshot);
  activateCloudSession('test',{id:'test'},12,JSON.stringify(runtime.S),remote);
  t.after(clearCloudSession);
  const uploads=[];
  let saved=remote,fail=true;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const body=JSON.parse(options.body);
    uploads.push(body);
    if(fail){fail=false;return Response.json({error:'Temporarily unavailable'},{status:503});}
    if(saved.revision!==body.revision)return Response.json({error:'Conflict'},{status:409});
    const computed=prepareSave(body,saved);
    saved={...computed.payload,revision:saved.revision+1,hybridVersion:1};
    return Response.json({revision:saved.revision,hybridVersion:1});
  });
  assert.equal(await savePersisted({force:true}),true);
  assert.equal(uploads.length,0);
  runtime.S.cash++;
  assert.equal(await savePersisted({force:true}),false);
  runtime.S.cash++;
  assert.equal(await savePersisted({force:true}),true);
  assert.equal(cloudSyncState().revision,13);
  assert.equal(readHybrid(saved.hybrid).snapshot,JSON.stringify(runtime.S));
  runtime.S.cash++;
  assert.equal(await savePersisted({force:true,replace:true}),true);
  assert.ok(uploads.at(-1).snapshot||uploads.at(-1).snapshotGzip);
  runtime.S.cash++;
  assert.equal(await savePersisted({force:true}),true);
  assert.ok(uploads.at(-1).deltaGzip);
  assert.equal(readHybrid(saved.hybrid).snapshot,JSON.stringify(runtime.S));
});

// A BSON-backed stand-in for the single update pipeline used by this endpoint.
// The optional MongoDB integration check below executes the real pipeline too.
function stageValue(expr,doc) {
  if(typeof expr==='string' && expr.startsWith('$')) return expr.slice(1).split('.').reduce((s,k)=>s?.[k],doc);
  if(!expr || typeof expr!=='object')return expr;
  if(Object.hasOwn(expr,'$literal'))return expr.$literal;
  if(expr.$ifNull)return stageValue(expr.$ifNull[0],doc)??expr.$ifNull[1];
  if(expr.$add)return stageValue(expr.$add[0],doc)+expr.$add[1];
  if(expr.$mergeObjects)return Object.assign({},...expr.$mergeObjects.map(v=>stageValue(v,doc)));
  if(expr instanceof Date)return expr;
  return Object.fromEntries(Object.entries(expr).map(([k,v])=>[k,stageValue(v,doc)]));
}

test('authenticated account GET stays read-only and PUT rotates one recovery copy with a revision guard',async t=>{
  const userId='studio';
  const original=JSON.stringify(studio());
  let doc={userId,snapshotGzip:gzip(original),revision:7},writes=0,race=false;
  const oldURI=process.env.MONGODB_URI;
  process.env.MONGODB_URI='mongodb://127.0.0.1:27017';
  t.after(()=>{if(oldURI===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=oldURI;});
  t.mock.method(MongoClient.prototype,'connect',async()=>{});
  t.mock.method(MongoClient.prototype,'db',()=>({
    collection:name=>({
      createIndex:async()=>{},
      findOne:async query=>{
        if(name==='sessions')return {userId};
        if(name==='users')return {_id:userId};
        return query.userId===userId && (!query.revision || query.revision===doc.revision)?roundTrip(doc):null;
      },
      findOneAndUpdate:async(query,[stage])=>{
        if(race)doc.revision++;
        if(query.userId!==userId || query.revision!==doc.revision)return null;
        doc=roundTrip({...doc,...stageValue(stage.$set,doc)});
        writes++;
        return {revision:doc.revision};
      }
    })
  }));
  const request=body=>new Request('https://gachasim.vercel.app/api/save?format=gzip&sections=1',{
    method:body?'PUT':'GET',headers:{Authorization:'Bearer '+'x'.repeat(43),'Content-Type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{})});
  const restore=async()=>decodeAccountSave(await (await GET(request())).json());
  const first=await restore();
  assert.equal(first.snapshot,original);
  assert.equal(first.hybridVersion,1);
  assert.equal(writes,0);
  const state=advance(studio()),next=JSON.stringify(state);
  const patch={revision:7,...await encode(next,original)};
  assert.equal((await PUT(request({...patch,hash:'0'.repeat(64)}))).status,422);
  assert.equal(writes,0);
  assert.equal((await PUT(request(patch))).status,200);
  assert.equal(doc.previousSnapshotGzip,gzip(original));
  assert.equal(doc.snapshotGzip,null);
  assert.equal((await restore()).snapshot,next);
  assert.equal((await PUT(request(patch))).status,409);
  const third=JSON.stringify(advance(state));
  assert.equal((await PUT(request({revision:8,...await encode(third,next)}))).status,200);
  assert.equal(readHybrid(doc.previousHybrid).snapshot,next);
  assert.equal(doc.previousSnapshotGzip,null);
  assert.equal((await restore()).snapshot,third);
  race=true;
  assert.equal((await PUT(request({revision:9,...await encode(next,third)}))).status,409);
  assert.equal(writes,2);
  assert.equal((await restore()).snapshot,third);
});

test('MongoDB keeps a full previous version, removes old groups and rejects simultaneous writes',
  {skip:process.env.GCS_TEST_MONGO!=='1'}, async t=>{
    // Always local and disposable. Never read a deployment's connection URI.
    const client=new MongoClient('mongodb://127.0.0.1:27017',{serverSelectionTimeoutMS:15000});
    const saves=client.db('gcs_test').collection('hybrid_'+process.pid+'_'+Date.now());
    await client.connect();
    const state=studio(),text=JSON.stringify(state);
    await saves.insertOne({userId:'test',revision:1,snapshotGzip:gzip(text)});
    t.after(async()=>{try{await saves.drop();}finally{await client.close();}});
    const initial=await saves.findOne({userId:'test'});
    const retained=JSON.stringify(advance(state));
    const first=prepareSave(await encode(retained,text),initial);
    const submit=(revision,change)=>saves.findOneAndUpdate({userId:'test',revision},
      [saveStage(change,new Date())],{returnDocument:'after'});
    const migrated=await submit(1,first);
    assert.equal(readHybrid(migrated.hybrid).snapshot,retained);
    assert.equal(migrated.previousSnapshotGzip,initial.snapshotGzip);
    state.finance.entries=[];
    delete state.optional;
    state.g.n='$previousHybrid';
    const next=JSON.stringify(state);
    const patch=prepareSave(await encode(next,retained),migrated);
    const results=await Promise.all([submit(2,patch),submit(2,patch)]);
    assert.equal(results.filter(Boolean).length,1);
    const saved=results.find(Boolean);
    assert.equal(saved.revision,3);
    assert.equal(readHybrid(saved.hybrid).snapshot,next);
    assert.equal(readHybrid(saved.previousHybrid).snapshot,retained);
    assert.equal(saved.previousSnapshotGzip,null);
    const restored=await submit(3,prepareSave({snapshot:text}));
    assert.equal(readHybrid(restored.hybrid).snapshot,text);
    assert.equal(readHybrid(restored.previousHybrid).snapshot,next);
  });
