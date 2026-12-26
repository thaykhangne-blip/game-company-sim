import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { setDepartmentAutomationPolicy, validDepartmentAutomationState } from '../src/department-automation.js';
import { initializeNewExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { beginProd, toPost } from '../src/development.js';
import { GACHA_STAGES } from '../src/config.js';
import { saveGacha } from '../src/gacha.js';
import { approveDesign } from '../src/design.js';
import { strategyDesignChoices, pendingDesignStages } from '../src/design-plan.js';
import { pendingDesignTabs } from '../src/navigation.js';
import { work, setSpeed } from '../src/simulation.js';
import { recordRelease } from '../src/releases.js';
import { startSecondGame } from '../src/game-portfolio.js';
import { swapTitles, otherTitle } from '../src/portfolio-state.js';
import { load, parseGameSave } from '../src/storage.js';

function setup(t) {
  const {state:s, fields}=gameFixture(t,0);
  s.gacha=null;
  migrateStaffState(s);
  migrateOrganizationState(s);
  migrateEmployeeWellbeing(s);
  initializeNewExecutivePlanning(s);
  assert.ok(setLaunchSelection(s,['bosses','journal','portraits','sound-effects','cloud-sync','help']));
  return {s,fields};
}
function appoint(s,dept='development') {
  const employee=s.staff.employees.find(e=>e.role===(dept==='qa'?'eng':'des'));
  s.organization.assignments[employee.id]=dept;
  const result=appointManager(s,dept,employee.id);
  assert.ok(result.ok,result.error);
  return employee;
}
function permit(s,mode='autonomous',dept='development',permissions=['commission-content']) {
  const result=setDepartmentAutomationPolicy(s,dept,{mode,permissions});
  assert.ok(result.ok,result.error);
  return result;
}
function start(s) {
  const result=approveExecutivePlan(s);
  assert.ok(result.ok,result.error);
  assert.equal(beginProd(),true);
}
function queueGacha(s) {
  s.gacha={currency:'Gems',access:'Earned and purchased',cost:160,rate:.8,mid:5.1,pity:90,featured:50,carry:true};
  s.jobs.gacha={need:30,prog:0,lb:'Gacha system',roles:[],qualityManaged:true,
    stages:GACHA_STAGES.map(([name,role,pct])=>({name,role,need:30*pct/100,baseNeed:30*pct/100}))};
}
function checkStages(s,key,count=5) {
  const job=s.jobs[key];
  assert.equal(job.stages.length,count);
  assert.deepEqual(pendingDesignStages(s,key),[]);
  for (const [i,stage] of job.stages.entries()) {
    assert.equal(stage.approved,true,key+' stage '+i);
    const record=s.designChoices?.[key+':'+i];
    if(key.startsWith('a:')){
      assert.ok(job.featureProduction && job.autoConfigured);
      assert.equal(record,undefined);
      assert.equal(stage.need,stage.baseNeed);
      continue;
    }
    assert.equal(stage.design.catalogKey,record.catalogKey);
    assert.equal(stage.design.optionId,record.optionId);
    assert.equal(stage.design.priorityId,record.priorityId);
    assert.equal(stage.need,record.need);
  }
}
test('authorized Development covers every launch feature and the later gacha job without skipping work',t=>{
  const {s,fields}=setup(t);
  appoint(s);
  permit(s);
  assert.equal(beginProd(),false,'CEO still approves the scope');
  start(s);
  const aspects=Object.keys(s.jobs).filter(key=>key.startsWith('a:'));
  assert.equal(aspects.length,6);
  assert.equal(s.items.length,16);
  assert.equal(Object.keys(s.jobs).length,22);
  for (const key of aspects) {
    assert.equal(s.jobs[key].prog,0);
    checkStages(s,key);
  }
  assert.deepEqual(pendingDesignTabs(s),{economy:1});
  for (const [id,value] of Object.entries({gc:'Gems',ga:'Earned and purchased',gp:160,gr:0.8,
    gm:5.1,gh:90,gf:50,gy:true,gg:false})) fields.set('#'+id,{value,checked:value});
  saveGacha();
  assert.equal(s.gacha.currency,'Gems');
  checkStages(s,'gacha');
  assert.deepEqual(pendingDesignTabs(s),{});
  assert.equal(Object.keys(s.designChoices).length,5);
  assert.equal(validDepartmentAutomationState(s),true);
  work();
  assert.ok(Object.values(s.jobs).some(job=>job.prog>0));
  assert.equal(s.ph,1);
  for (let i=0;i<100 && Object.keys(s.jobs).length;i++) {
    assert.deepEqual(pendingDesignTabs(s),{});
    work();
  }
  assert.deepEqual(s.jobs,{});
  assert.equal(Object.keys(s.designDelivered).length,5);
  assert.equal(load(JSON.stringify(s)),true,runtime.lastLoadError?.message);
});
test('late delegation preserves completed and manually designed stages, charges once and survives reload',t=>{
  const {s}=setup(t);
  appoint(s);
  s.executivePlanning.launch.directives.quality='polish';
  start(s);
  queueGacha(s);
  const key='gacha',job=s.jobs[key];
  const [first,second]=strategyDesignChoices(s,key,'fast');
  assert.ok(approveDesign(s,key,0,first.optionId,first.priorityId).ok);
  for (let i=0;i<30 && job.stages[0].qualityTest?.status!=='passed';i++) work();
  assert.equal(job.stages[0].qualityTest?.status,'passed');
  assert.ok(approveDesign(s,key,1,second.optionId,second.priorityId).ok);
  const existing=structuredClone(job.stages.slice(0,2)), before=s.cash;
  permit(s,'supervised');
  assert.deepEqual(job.stages.slice(0,2),existing);
  assert.equal(job.stages[2].design?.priorityId,'player-care');
  assert.equal(Object.keys(s.designChoices).length,5);
  assert.ok(s.cash<before);
  const cash=s.cash, audit=s.departmentAutomation.audit.length;
  permit(s,'supervised');
  assert.equal(load(JSON.stringify(s)),true,runtime.lastLoadError?.message);
  assert.equal(runtime.S.cash,cash);
  assert.equal(runtime.S.departmentAutomation.audit.length,audit);
  assert.deepEqual(runtime.S.jobs[key].stages.slice(0,2),existing);
});
test('manager availability, mode and explicit content permission are all required',t=>{
  const {s}=setup(t);
  permit(s);
  start(s);
  queueGacha(s);
  assert.equal(pendingDesignStages(s,'gacha').length,5);
  permit(s,'manual');
  const manager=appoint(s);
  permit(s,'assisted');
  permit(s,'autonomous','development',['work-recovery']);
  assert.equal(pendingDesignStages(s,'gacha').length,5);
  manager.training={weeks:1};
  permit(s);
  assert.equal(pendingDesignStages(s,'gacha').length,5);
  manager.training=null;
  setSpeed(1);
  setSpeed(0);
  checkStages(s,'gacha');
  assert.deepEqual(pendingDesignTabs(s),{});
});
test('opening a pre-fix save fills missing stages within the original budget, without changing the preview',t=>{
  const {s}=setup(t);
  appoint(s);
  permit(s);
  const auth=s.executivePlanning.launch;
  auth.directives.quality='polish';
  auth.directives.budget=launchQuote(s).cost;
  s.departmentAutomation.policies.development.mode='manual';
  start(s);
  s.departmentAutomation.policies.development.mode='autonomous';
  for(const job of Object.values(s.jobs)){
    delete job.featureProduction;
    delete job.autoConfigured;
    for(const stage of job.stages)delete stage.approved;
  }
  const text=JSON.stringify(s);
  assert.equal(pendingDesignStages(parseGameSave(text),'a:art').length,0);
  assert.equal(load(text),true,runtime.lastLoadError?.message);
  assert.equal(runtime.S.cash,s.cash);
  for (const key of Object.keys(s.jobs)) checkStages(runtime.S,key);
});
test('appointing a manager after setting policy covers only selected features and QA retains its own handoff',t=>{
  const {s}=setup(t);
  delete s.framework; // The CEO can choose the framework later.
  assert.ok(setLaunchSelection(s,['bosses']));
  permit(s);
  start(s);
  appoint(s);
  assert.deepEqual(Object.keys(s.jobs),['a:gameplay']);
  checkStages(s,'a:gameplay');
  delete s.jobs['a:gameplay'];
  s.gacha={currency:'Gems'};
  s.items=Array.from({length:8},(_,i)=>({t:i<3?'5c':'4c',done:true}));
  assert.equal(toPost(),true);
  assert.equal(pendingDesignStages(s,'qa').length,1);
  appoint(s,'qa');
  permit(s,'autonomous','qa');
  checkStages(s,'qa',1);
  assert.equal(s.jobs.qa.prog,0);
  assert.ok(!s.qa);
});
test('a launch in the background uses only its own manager and unreserved funds',t=>{
  const {state:s}=gameFixture(t);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,{n:'Nova',logo:'⭐',col:'#147af0'},true),'');
  runtime.tab=s.ui.tab;
  s.g.theme='fantasy';
  s.g.mechanics='action-rpg';
  assert.ok(setLaunchSelection(s,['journal','help']));
  appoint(s);
  permit(s,'manual');
  s.executivePlanning.launch.directives.quality='polish';
  start(s);
  s.departmentAutomation.policies.development={mode:'autonomous',permissions:['commission-content']};
  s.studioResources[1].cash=s.cash;
  swapTitles(s);
  const cash=s.cash;
  assert.equal(load(JSON.stringify(s)),true,runtime.lastLoadError?.message);
  const current=runtime.S, other=otherTitle(current);
  assert.equal(current.gameId,1);
  assert.equal(current.cash,cash);
  assert.equal(current.studioResources[1].cash,cash);
  assert.deepEqual(current.jobs,{});
  checkStages(other,'a:story');
  checkStages(other,'a:comm');
  assert.equal(load(JSON.stringify(current)),true,runtime.lastLoadError?.message);
});
test('the tutorial and live updates stay outside launch delegation',t=>{
  const {s}=setup(t);
  appoint(s);
  s.firstGameGuide={version:1,intro:0};
  permit(s);
  start(s);
  assert.equal(pendingDesignStages(s,'a:art').length,0);
  delete s.firstGameGuide;
  s.ph=3;
  s.jobs={'i:art':s.jobs['a:art']};
  permit(s);
  assert.equal(pendingDesignStages(s,'i:art').length,0);
});
test('a speed brief uses fast delivery and automatic QA still needs a passing result',t=>{
  const {s}=setup(t);
  appoint(s);
  appoint(s,'qa');
  permit(s);
  permit(s,'autonomous','qa');
  s.executivePlanning.launch.directives.quality='speed';
  start(s);
  checkStages(s,'a:story');
  for (let i=0;i<100 && Object.keys(s.jobs).length;i++) work();
  s.gacha={currency:'Gems'};
  assert.equal(s.items.filter(row=>row.done).length,16);
  assert.equal(toPost(),true);
  checkStages(s,'qa',1);
  assert.equal(s.jobs.qa.stages[0].design.priorityId,'fast-delivery');
  assert.equal(s.jobs.qa.prog,0);
  assert.ok(!s.qa);
  for (let i=0;i<100 && s.jobs.qa;i++) work();
  assert.ok(s.qa);
  assert.equal(s.ph,2);
});
test('optional high polish leaves enough cash for the required gacha setup',t=>{
  const {s}=setup(t);
  appoint(s);
  permit(s);
  s.executivePlanning.launch.directives.quality='polish';
  s.cash=launchQuote(s).cost+15000;
  start(s);
  for (const key of Object.keys(s.jobs)) checkStages(s,key);
  assert.equal(s.cash,15000);
});
test('legacy launches need autonomous permission and only use free designs',t=>{
  const {s}=setup(t);
  appoint(s);
  start(s);
  queueGacha(s);
  s.executivePlanning.launch.status='legacy';
  s.executivePlanning.launch.approvedReport=null;
  s.executivePlanning.launch.directives.quality='polish';
  const before=s.cash;
  permit(s,'supervised');
  assert.equal(pendingDesignStages(s,'gacha').length,5);
  permit(s);
  checkStages(s,'gacha');
  assert.equal(s.cash,before);
});
