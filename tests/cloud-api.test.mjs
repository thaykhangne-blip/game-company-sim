import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, OPTIONS, jsonBody } from '../api/_lib/http.js';
import { emailAddress, passwordValid, passwordHash, passwordMatches } from '../api/_lib/auth.js';
import { GET as getSave, PUT as putSave } from '../api/save.js';
import { POST as register } from '../api/register.js';

test('passwords use a salted non-reversible hash with timing-safe verification', async()=>{
  assert.equal(emailAddress(' Mixed@Example.COM '),'mixed@example.com');
  assert.equal(emailAddress('invalid'),null);
  assert.equal(passwordValid('short'),false);
  assert.equal(passwordValid('1234567'),false);
  assert.equal(passwordValid('12345678'),true,'eight characters are accepted');
  assert.equal(passwordValid('a secure password!'),true);
  const first=await passwordHash('a secure password!');
  const second=await passwordHash('a secure password!');
  assert.notEqual(first,second,'random per-password salts');
  assert.equal(await passwordMatches('a secure password!',first),true);
  assert.equal(await passwordMatches('wrong password',first),false);
});

test('the API blocks unknown browser origins before any MongoDB operation',async()=>{
  const wrong=new Request('https://game-company-sim-vercel.vercel.app/api/health',{
    method:'GET',headers:{Origin:'https://untrusted.example'}});
  const response=await handle(wrong,'GET',async()=>({shouldNotRun:true}));
  assert.equal(response.status,403);
  const valid=new Request('https://game-company-sim-vercel.vercel.app/api/save',{
    method:'OPTIONS',headers:{Origin:'https://thaykhangne-blip.github.io'}});
  const preflight=OPTIONS(valid);
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),
    'https://thaykhangne-blip.github.io');
});

test('cloud save endpoints reject unauthenticated access and weak registration',async()=>{
  const base='https://game-company-sim-vercel.vercel.app';
  const get=await getSave(new Request(base+'/api/save'));
  assert.equal(get.status,401);
  const put=await putSave(new Request(base+'/api/save',{method:'PUT',headers:{
    'Content-Type':'application/json'},body:JSON.stringify({revision:0,snapshot:'{}'})}));
  assert.equal(put.status,401);
  const result=await register(new Request(base+'/api/register',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({
      name:'A',email:'not-an-email',password:'tiny'
    })}));
  assert.equal(result.status,400);
  const tooShort=await register(new Request(base+'/api/register',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({
      name:'Player',email:'player@example.com',password:'1234567'
    })}));
  assert.equal(tooShort.status,400);
  assert.match((await tooShort.json()).error,/at least 8 characters/);
});

test('JSON input rejects oversized and invalid payloads',async()=>{
  await assert.rejects(jsonBody(new Request('https://example.com',{method:'POST',
    headers:{'Content-Type':'application/json'},
    body:'{invalid'})),error=>error.status===400);
  await assert.rejects(jsonBody(new Request('https://example.com',{method:'POST',
    headers:{'Content-Type':'text/plain'},body:'{}'})),
  error=>error.status===415);
});

test('the public Vercel production origin is allowed on API responses',async()=>{
  const url='https://gachasim.vercel.app/api/login';
  const request=new Request(url,{method:'OPTIONS',
    headers:{Origin:'https://gachasim.vercel.app'}});
  const preflight=OPTIONS(request);
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),
    'https://gachasim.vercel.app');
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'),/POST/);
});

test('combined restore authenticates once and excludes credentials and recovery data', async t=>{
  const {MongoClient}=await import('mongodb');
  const previous=process.env.MONGODB_URI;
  process.env.MONGODB_URI='mongodb://localhost:27017/test';
  t.after(()=>{
    if(previous===undefined)delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI=previous;
  });
  const reads=[];
  t.mock.method(MongoClient.prototype,'connect',async()=>{});
  t.mock.method(MongoClient.prototype,'db',()=>({
    collection:name=>({
      createIndex:async()=>{},
      findOne:async(query,options)=>{
        reads.push([name,query,options?.projection]);
        if(name==='sessions')return {userId:'studio'};
        if(name==='users')return {_id:'studio',name:'Owner',email:'owner@example.com',passwordHash:'hidden'};
        return {revision:7,snapshotGzip:'current',previousSnapshot:'recovery'};
      }
    })
  }));
  const response=await getSave(new Request('https://gachasim.vercel.app/api/save?format=gzip&account=1',
    {headers:{Authorization:'Bearer '+'x'.repeat(43)}}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{revision:7,snapshotGzip:'current',
    user:{id:'studio',name:'Owner',email:'owner@example.com'}});
  assert.deepEqual(reads.map(([name])=>name),['sessions','users','saves']);
  assert.deepEqual(reads[2][1],{userId:'studio'});
  assert.equal(reads[1][2].passwordHash,undefined);
  assert.deepEqual(reads[2][2],{_id:0,revision:1,updatedAt:1,snapshot:1,snapshotGzip:1,hybrid:1});
});
