import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beginTopLoading, trackTopLoading, pulseTopLoading } from '../src/top-loading.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function mockBar(t){
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  const classes=new Set();
  const attributes=new Map();
  const bar={
    hidden:true,
    style:{setProperty:(key,value)=>attributes.set(key,value)},
    classList:{
      add:key=>classes.add(key),
      remove:key=>classes.delete(key),
      contains:key=>classes.has(key)
    }
  };
  globalThis.document={getElementById:id=>id==='top-loading'?bar:null};
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original);
    else delete globalThis.document;
  });
  return{bar,classes,attributes};
}

test('top loading bar appears for real requests and finishes without changing layout',async t=>{
  const {bar,attributes}=mockBar(t);
  const done=beginTopLoading({delay:0});
  assert.equal(bar.hidden,false);
  assert.equal(attributes.get('--top-loading-progress'),'0.1');
  done();
  await wait(560);
  assert.equal(bar.hidden,true);
  assert.equal(attributes.get('--top-loading-progress'),'1');
  const css=readFileSync(new URL('../src/top-loading.css',import.meta.url),'utf8');
  assert.match(css,/#top-loading\{/);
  assert.match(css,/position:fixed/);
  assert.match(css,/pointer-events:none/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test('overlapping tasks finish only after both requests end',async t=>{
  const {bar}=mockBar(t);
  const a=beginTopLoading({delay:0});
  const b=beginTopLoading({delay:0});
  a();
  await wait(120);
  assert.equal(bar.hidden,false);
  b();
  await wait(480);
  assert.equal(bar.hidden,true);
});

test('loading a rejected task clears the indicator, and navigation pulses',async t=>{
  const {bar}=mockBar(t);
  await assert.rejects(trackTopLoading(Promise.reject(new Error('network failed')),{delay:0}),/network failed/);
  await wait(560);
  assert.equal(bar.hidden,true);
  pulseTopLoading();
  assert.equal(bar.hidden,false);
  await wait(560);
  assert.equal(bar.hidden,true);
});

test('startup immediately shows the shared bar during a delayed request',t=>{
  const {bar,attributes}=mockBar(t);
  const request=beginTopLoading({delay:1000});
  assert.equal(bar.hidden,true);
  const startup=beginTopLoading({delay:0});
  assert.equal(bar.hidden,false);
  startup();
  assert.notEqual(attributes.get('--top-loading-progress'),'1');
  request();
  assert.equal(attributes.get('--top-loading-progress'),'1');
});
