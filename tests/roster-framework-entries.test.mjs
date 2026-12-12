import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { validFrameworkEntries, frameworkEntryOptions } from '../src/roster-framework-entries.js';
import { frameworkEditor, addFrameworkEntry, updateFrameworkEntry, removeFrameworkEntry, saveFramework,
  loadFrameworkPackage } from '../src/roster.js';
import { mc } from '../src/ui.js';
import { load } from '../src/storage.js';

const base=()=>({roles:['Damage','Healer'],elements:['Flame','Tide'],types:['Sword','Bow'],
  functions:['Damage','Healing']});
test('custom character and weapon entries validate category references and preserve names',()=>{
 const framework={...base(),entries:[
  {kind:'character',name:'Fire attacker',role:'Damage',element:'Flame'},
  {kind:'weapon',name:'Longbow',type:'Bow'}
 ]};
 assert.equal(validFrameworkEntries(framework),true);
 assert.deepEqual(frameworkEntryOptions(framework,'character').map(x=>x.name),['Fire attacker']);
 assert.deepEqual(frameworkEntryOptions(framework,'weapon').map(x=>x.name),['Longbow']);
 assert.equal(validFrameworkEntries({...framework,entries:[{kind:'character',name:'Invalid',role:'Unavailable',element:'Flame'}]}),false);
 assert.equal(validFrameworkEntries({...framework,entries:[{kind:'weapon',name:'Invalid',type:'Unavailable'}]}),false);
 assert.equal(validFrameworkEntries({...framework,entries:[framework.entries[0],framework.entries[0]]}),false);
 assert.equal(validFrameworkEntries({...framework,entries:[]}),true);
 assert.equal(validFrameworkEntries(base()),true);
});
function mockEditor(t) {
 const previousDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
 const previousMatch=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
 const old={modalOpen:runtime.modalOpen,MB:runtime.MB,tab:runtime.tab};
 const selectors=new Map(['#md','#framework-error','#main','#top','#side','#wrap','#nav','#feed','#hint']
  .map(key=>[key,{innerHTML:'',hidden:false,style:{},textContent:''}]));
 for(const [key,values] of Object.entries(base()))selectors.set('#fw-'+key,{value:values.join(', ')});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
   hidden:false,querySelector:key=>selectors.get(key)||null,querySelectorAll:()=>[],
   documentElement:{style:{setProperty(){}}}
 }});
 Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})});
 runtime.tab='ros';runtime.modalOpen=false;
 t.after(()=>{
   if(previousDocument)Object.defineProperty(globalThis,'document',previousDocument);
   else delete globalThis.document;
   if(previousMatch)Object.defineProperty(globalThis,'matchMedia',previousMatch);
   else delete globalThis.matchMedia;
   Object.assign(runtime,old);
 });
 return selectors;
}
test('custom entries can be added, assigned, removed, then saved with the framework',t=>{
 const dom=mockEditor(t);
 init();
 const state=runtime.S;state.ph=1;state.g={n:'Test',mon:1,logo:'⭐',col:'#fff'};
 frameworkEditor();
 assert.match(dom.get('#md').innerHTML,/Add character/);
 assert.match(dom.get('#md').innerHTML,/Add weapon/);
 assert.equal(addFrameworkEntry('character'),true);
 assert.equal(updateFrameworkEntry(0,'name','Flame mage'),true);
 assert.equal(updateFrameworkEntry(0,'role','Damage'),true);
 assert.equal(updateFrameworkEntry(0,'element','Flame'),true);
 assert.equal(addFrameworkEntry('weapon'),true);
 assert.equal(updateFrameworkEntry(1,'name','Bow template'),true);
 assert.equal(updateFrameworkEntry(1,'type','Bow'),true);
 mc(0);
 assert.deepEqual(state.framework.entries,[
  {kind:'character',name:'Flame mage',role:'Damage',element:'Flame'},
  {kind:'weapon',name:'Bow template',type:'Bow'}
 ]);
 assert.equal(state.framework.roles[0],'Damage');
 assert.equal(state.framework.iconEditUsed,true);
 assert.equal(load(JSON.stringify(state)),true);
 assert.deepEqual(runtime.S.framework.entries,state.framework.entries);
});
test('incomplete entries cannot be saved; removing one does not create game items',t=>{
 const dom=mockEditor(t);
 init();const state=runtime.S;state.ph=1;state.g={n:'Test',mon:1,logo:'⭐',col:'#fff'};
 frameworkEditor();
 assert.equal(addFrameworkEntry('character'),true);
 assert.equal(updateFrameworkEntry(0,'name','Unfinished'),true);
 mc(0);
 assert.equal(runtime.modalOpen,true);
 assert.match(dom.get('#framework-error').textContent,/Each character entry needs/);
 assert.equal(state.framework,undefined);
 assert.equal(removeFrameworkEntry(0),true);
 mc(0);
 assert.deepEqual(state.framework.entries,[]);
 assert.deepEqual(state.items,[]);
});
