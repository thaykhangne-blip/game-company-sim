import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { frameworkIcon, frameworkIconLabel, migrateFrameworkIcons,
  applyLegacyFrameworkIcons, validFrameworkIcons, buildFrameworkIconMap } from '../src/roster-framework-icons.js';
import { frameworkEditor, frameworkCard, editLegacyFrameworkIcons, saveLegacyFrameworkIcons } from '../src/roster.js';
import { load } from '../src/storage.js';
import { mc } from '../src/ui.js';

const framework = () => ({
  elements: ['Pyro','Hydro'],roles:['Main DPS','Healer'],
  types:['Sword','Bow'],functions:['Damage','Healing']
});
test('custom category icons preserve category names, function names and gameplay identity', () => {
  const original = framework();
  const icons = buildFrameworkIconMap(original,{
    elements:{Pyro:'🌋',Hydro:'🌊'},roles:{'Main DPS':'🦁',Healer:'🩹'},
    types:{Sword:'🗡️',Bow:'🎯'}
  });
  assert.equal(icons.elements.Pyro,'🌋');
  assert.equal(icons.roles.Healer,'🩹');
  assert.equal(icons.types.Bow,'🎯');
  assert.deepEqual(original.elements,['Pyro','Hydro']);
  assert.equal(frameworkIcon({ ...original, icons },'types','Sword'),'🗡️');
  assert.equal(frameworkIconLabel({ ...original, icons },'roles','Healer'),'🩹 Healer');
  assert.equal(frameworkIcon(original,'elements','Pyro'),'🔥');
  assert.equal(frameworkIcon(original,'roles','Healer'),'💚');
  assert.equal(frameworkIcon(original,'types','Bow'),'🏹');
  assert.equal(validFrameworkIcons({ ...original, icons, iconEditUsed:true }),true);
  assert.equal(buildFrameworkIconMap(original,{types:{Bow:'x'.repeat(17)}}),null);
  assert.equal(validFrameworkIcons({...original,iconEditUsed:'false'}),false);
});

test('legacy cosmetic edit is one-time and never clears roster, banners, jobs or finances', () => {
  const state = {
    framework:framework(),
    items:[{id:2,t:'5c',element:'Pyro',type:'Sword',e:'🔥'},
      {id:3,t:'5w',type:'Bow',e:'⚔️'}],
    bans:[{id:7,item:2}],jobs:{'r:2':{prog:1}},cash:12345,
    finance:{balance:12345}
  };
  const before = structuredClone(state);
  assert.equal(migrateFrameworkIcons(state),true);
  assert.equal(state.framework.iconEditUsed,false);
  assert.equal(applyLegacyFrameworkIcons(state,{
    elements:{Pyro:'🌋'},roles:{Healer:'🩺'},types:{Bow:'🎯'}
  }),true);
  assert.equal(state.framework.icons.elements.Pyro,'🌋');
  assert.equal(state.framework.icons.roles.Healer,'🩺');
  assert.equal(state.framework.icons.types.Bow,'🎯');
  assert.equal(state.items[0].e,'🌋');
  assert.equal(state.items[1].e,'🎯');
  for(const key of ['bans','jobs','cash','finance'])
    assert.deepEqual(state[key],before[key],key);
  assert.deepEqual(state.framework.elements,before.framework.elements);
  assert.equal(applyLegacyFrameworkIcons(state,{elements:{Pyro:'🔥'}}),false);
  assert.equal(state.framework.icons.elements.Pyro,'🌋');
  migrateFrameworkIcons(state);
  assert.equal(state.framework.iconEditUsed,true);
});
test('legacy edit validates icon text before spending the one-time entitlement', () => {
  const state={framework:framework(),items:[]};
  migrateFrameworkIcons(state);
  assert.equal(applyLegacyFrameworkIcons(state,{elements:{Pyro:'x'.repeat(17)}}),false);
  assert.equal(state.framework.iconEditUsed,false);
});
test('newly configured framework stays locked for legacy icon edits', t => {
  init();
  const state = runtime.S;
  state.ph = 3;
  state.g = {n:'Test',mon:1,logo:'⭐',col:'#fff'};
  state.framework={...framework(),icons:buildFrameworkIconMap(framework()),iconEditUsed:true};
  assert.equal(editLegacyFrameworkIcons(),false);
  assert.doesNotMatch(frameworkCard(),/Edit category icons · one time/);
});
test('legacy framework exposes an icon-only edit even after launch', t => {
  init();
  const state=runtime.S;
  state.ph=3;
  state.g={n:'Test',mon:1,logo:'⭐',col:'#fff'};
  state.framework=framework();
  migrateFrameworkIcons(state);
  assert.match(frameworkCard(),/Edit category icons · one time/);
});
