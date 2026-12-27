import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { setDepartmentAutomationPolicy, managerLaunchRosterStatus, resumeLaunchStages } from '../src/department-automation.js';
import { initializeNewExecutivePlanning, approveExecutivePlan, saveExecutiveDirectives } from '../src/executive-planning.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { bannerDrafts } from '../src/banner-drafts.js';
import { prepareManagerBanners } from '../src/manager-banners.js';
import { launchStandardBannerStatus } from '../src/banners.js';
import { beginProd, setLaunch } from '../src/development.js';
import { autoCommissionRosterModel } from '../src/roster-auto.js';
import { resetRosterForFramework } from '../src/roster-framework.js';
import { frameworkCard, saveFramework, frameworkEditor } from '../src/roster.js';
import { validSignatureWeapons } from '../src/signature-weapons.js';
import { runtime } from '../src/state.js';
import { load, parseGameSave } from '../src/storage.js';
import { splitSave, assembleSave } from '../src/cloud-sections.js';

function setup(t) {
  const {state:s,fields}=gameFixture(t,0);
  s.gacha=null;
  s.framework={roles:['Damage','Healer','Defender'],elements:['Fog','Fire','Cloud'],
    types:['Chime','Cards','Brush'],functions:['Healing','Attack','Shield'],
    entries:[{kind:'character',name:'Saffron',role:'Healer',element:'Fog'},
      {kind:'weapon',name:'Wandering Ink',type:'Brush'}]};
  migrateStaffState(s);
  migrateOrganizationState(s);
  migrateEmployeeWellbeing(s);
  initializeNewExecutivePlanning(s);
  assert.ok(setLaunchSelection(s,['journal']));
  const result=appointManager(s,'development',s.staff.employees.find(e=>e.role==='des').id);
  assert.ok(result.ok,result.error);
  return {s,fields};
}
function delegate(s,mode='autonomous') {
  const result=setDepartmentAutomationPolicy(s,'development',{mode,permissions:['commission-content']});
  assert.ok(result.ok,result.error);
  return result;
}
function start(s) {
  assert.equal(approveExecutivePlan(s).ok,true);
  assert.equal(beginProd(),true);
}
function counts(s) {
  return ['5c','4c','5w','4w'].map(t=>s.items.filter(row=>row.t===t).length);
}
test('a saved custom framework drives Standard commissions, usable weapon types and signatures',t=>{
  const {s}=setup(t);
  delegate(s,'supervised');
  const order=managerLaunchRosterStatus(s);
  assert.equal(s.items.length,0);
  assert.equal(order.cost,166500);
  const before=s.cash-launchQuote(s).cost;
  start(s);
  assert.equal(s.cash,before-order.cost);
  assert.deepEqual(counts(s),[3,5,3,5]);
  const characters=s.items.filter(i=>i.t.endsWith('c'));
  const weapons=s.items.filter(i=>i.t.endsWith('w'));
  for(const [key,values] of [['type',s.framework.types],['role',s.framework.roles],['element',s.framework.elements]])
    assert.deepEqual(new Set(characters.map(i=>i[key])),new Set(values));
  assert.equal(characters.find(row=>row.n==='Saffron').role,'Healer');
  assert.equal(characters.find(row=>row.n==='Saffron').element,'Fog');
  assert.equal(weapons.find(row=>row.n==='Wandering Ink').type,'Brush');
  assert.ok(validSignatureWeapons(s));
  assert.deepEqual(new Set(weapons.filter(i=>i.t==='5w').map(i=>i.signatureCharacterId)),
    new Set(characters.filter(i=>i.t==='5c').map(i=>i.id)));
  assert.ok(weapons.every(i=>i.weaponTier==='standard' && s.framework.functions.includes(i.role) &&
    characters.some(hero=>hero.type===i.type)));
  assert.ok(characters.every(i=>i.bannerTier==='standard'));
  assert.equal(new Set(s.items.map(i=>i.n)).size,16);
  for (const item of s.items) {
    assert.ok(item.lore.includes(item.n));
    const job=s.jobs['r:'+item.id];
    assert.ok(!item.done && job.qualityManaged && job.prog===0);
    assert.ok(job.stages.every(x=>x.approved && x.design));
  }
  assert.equal(s.departmentAutomation.audit.filter(a=>a.action==='launch-roster').length,1);
  const saved=JSON.stringify(s);
  frameworkCard();
  assert.equal(JSON.stringify(s),saved,'render is read-only');
  assert.equal(load(JSON.stringify(assembleSave(splitSave(s)))),true,runtime.lastLoadError?.message);
  assert.equal(resumeLaunchStages(runtime.S),false);
  assert.equal(runtime.S.cash,s.cash);
  assert.deepEqual(runtime.S.items.map(item=>item.n),s.items.map(item=>item.n));
});
test('manager fills only remaining slots, keeps CEO targets and manually commissioned work',t=>{
  const {s}=setup(t);
  Object.assign(s.executivePlanning.launch.directives.targets,{characters:4,weapons:1});
  start(s);
  const manual=autoCommissionRosterModel(s,'4c',()=>.3);
  assert.ok(manual.ok,manual.error);
  manual.item.n=manual.job.lb='Saffron';
  manual.job.prog=0.05;
  const before=structuredClone(manual);
  delegate(s,'assisted');
  assert.equal(s.items.length,1);
  assert.equal(delegate(s).roster,14);
  assert.deepEqual(counts(s),[4,5,1,5]);
  assert.equal(s.items.filter(item=>item.n==='Saffron').length,1);
  assert.deepEqual(manual,before);
  assert.equal(delegate(s).changed,false);
});
test('saving the framework during production queues work and a cancelled reset cannot rebuy it',t=>{
  const {s,fields}=setup(t);
  const framework=s.framework;
  delete s.framework;
  delegate(s);
  start(s);
  assert.equal(s.items.length,0);
  frameworkEditor();
  for(const key of ['elements','types','roles','functions']) fields.set('#fw-'+key,{value:framework[key].join(',')});
  saveFramework();
  assert.equal(s.items.length,16);
  const cash=s.cash;
  resetRosterForFramework(s);
  assert.equal(resumeLaunchStages(s),false);
  assert.equal(load(JSON.stringify(s)),true,runtime.lastLoadError?.message);
  assert.equal(runtime.S.cash,cash);
  assert.equal(runtime.S.items.length,0);
});
test('an incomplete framework or too little budget leaves the whole order unpaid',t=>{
  const {s}=setup(t);
  delegate(s);
  s.executivePlanning.launch.directives.budget=launchQuote(s).cost+managerLaunchRosterStatus(s).cost-1;
  const before=s.cash-launchQuote(s).cost;
  start(s);
  assert.equal(s.items.length,0);
  assert.equal(s.cash,before);
  assert.match(frameworkCard(),/Order on hold/);
  s.framework.functions=[];
  assert.equal(managerLaunchRosterStatus(s).ready,false);
  assert.equal(resumeLaunchStages(s),false);
  assert.equal(s.cash,before);
});
test('existing paid orders are counted on load and old zero five-star weapon targets are respected',t=>{
  const {s}=setup(t);
  s.executivePlanning.launch.directives.targets.weapons=0;
  start(s);
  assert.ok(autoCommissionRosterModel(s,'4w').ok);
  delegate(s,'manual');
  s.departmentAutomation.policies.development.mode='autonomous';
  const text=JSON.stringify(s);
  assert.equal(parseGameSave(text).items.length,1);
  assert.equal(load(text),true,runtime.lastLoadError?.message);
  assert.deepEqual(counts(runtime.S),[3,5,0,5]);
  const cash=runtime.S.cash;
  assert.equal(load(JSON.stringify(runtime.S)),true,runtime.lastLoadError?.message);
  assert.equal(runtime.S.cash,cash);
});

test('launch managers wait for QA and a date, leave drafts unscheduled and keep the standard gate',t=>{
  const {s,fields}=setup(t);
  s.ph=2;
  s.gacha={rate:.8};
  s.items=[
    {id:1,n:'Sun',t:'5c',r:5,done:1,bannerTier:'limited'},
    {id:2,n:'Rain',t:'5c',r:5,done:1,bannerTier:'standard'},
    {id:3,n:'Aurora',t:'5w',r:5,done:1,weaponTier:'limited'},
    ...[4,5,6].map(id=>({id,n:'Star '+id,t:'4c',r:4,done:1,bannerTier:'standard'}))
  ];
  const cash=s.cash;
  s.lw=15;
  assert.deepEqual(prepareManagerBanners(s).created,[]);
  s.lw=0;
  s.qa=1;
  assert.deepEqual(prepareManagerBanners(s).created,[]);
  fields.set('#launch-week',{value:'15'});
  assert.equal(setLaunch(),true);
  assert.deepEqual(bannerDrafts(s).map(row=>row.pool),[[1,4,5,6],[3]]);
  assert.deepEqual(prepareManagerBanners(s).created,[]);
  fields.set('#launch-week',{value:'16'});
  assert.equal(setLaunch(),true);
  assert.equal(bannerDrafts(s).length,2);
  assert.equal(s.cash,cash);
  assert.equal(s.bans.length,0);
  assert.equal(launchStandardBannerStatus(s).ready,false);
});

test('launch banner counts obey the version limit and need enough five-star weapons',t=>{
  const {s}=setup(t);
  const d=s.executivePlanning.launch.directives;
  const change=(limited,weapon)=>saveExecutiveDirectives(s,{...d,targets:{...d.targets,weapons:1},
    launchBanners:{limited,weapon}});
  assert.ok(!change(3,0).ok);
  assert.ok(!change(1,-1).ok);
  assert.ok(change(1,2).ok);
  assert.match(approveExecutivePlan(s).error,/5★ weapon/);
  assert.ok(change(1,1).ok);
  assert.ok(approveExecutivePlan(s).ok);
});

test('the launch brief orders two Limited characters and one weapon, leaving only calendar placement after QA',async t=>{
  const {s,fields}=setup(t);
  const {approveCEOReport,executiveWorkspace}=await import('../src/executive-directives-ui.js');
  const {work}=await import('../src/simulation.js');
  const {toPost,launchGame}=await import('../src/development.js');
  const {scheduleBannerDraft}=await import('../src/banner-drafts.js');
  const {postProductionAttention}=await import('../src/post-production-attention.js');
  const {pendingDecision}=await import('../src/pending-decision.js');
  const {launchPlannerSnapshot}=await import('../src/readiness-dashboard.js');
  const {C}=await import('../src/config.js');
  delegate(s);
  const d=s.executivePlanning.launch.directives;
  assert.match(executiveWorkspace(s),/id="ceo-launch-limited"[^]*id="ceo-launch-weapon"/);
  fields.set('[data-proposal-editor]',{dataset:{editing:'true'}});
  for(const [key,value] of Object.entries({strategy:d.strategy,quality:d.quality,workforce:d.workforce,
    budget:d.budget,'launch-limited':2,'launch-weapon':1}))
    fields.set('#ceo-'+key,{value:String(value)});
  assert.ok(approveCEOReport(),s.ui.executiveError);
  assert.deepEqual(s.executivePlanning.launch.approvedReport.directives.launchBanners,{limited:2,weapon:1});
  assert.ok(beginProd());
  assert.deepEqual(counts(s),[3,5,3,5]);
  const heroes=s.items.filter(i=>i.t==='5c' && i.bannerTier==='limited');
  const weapons=s.items.filter(i=>i.t==='5w' && i.weaponTier==='limited');
  assert.equal(heroes.length,2);
  assert.equal(weapons.length,1);
  assert.ok(heroes.some(hero=>hero.id===weapons[0].signatureCharacterId));
  s.gacha={currency:'Crystals',access:'Earned and purchased',cost:160,rate:.8,mid:5.1,pity:90,featured:50,carry:true};
  for(let i=0;i<120 && Object.keys(s.jobs).length;i++)work();
  assert.ok(toPost());
  assert.deepEqual(prepareManagerBanners(s).created,[]);
  const before=s.cash;
  s.jobs.qa.stages[0].approved=true;
  // A week selected before QA makes only the Standard draft available.
  const early=structuredClone(s);
  early.lw=12;
  assert.deepEqual(prepareManagerBanners(early).created.map(row=>row.kind),['standard']);
  assert.equal(pendingDecision(early).area,'banners','a draft alone cannot start the clock');
  assert.ok(scheduleBannerDraft(early,bannerDrafts(early)[0].id,12).ok);
  assert.equal(pendingDecision(early),null,'the Limited order waits until QA passes');
  early.qa=1;
  assert.deepEqual(prepareManagerBanners(early).created.map(row=>row.kind),['limited','limited','weapon']);
  for(let i=0;i<20 && !s.qa;i++)work();
  assert.ok(s.qa);
  assert.equal(s.bans.length,0);
  assert.equal(s.cash,before);
  const drafts=bannerDrafts(s);
  assert.deepEqual(drafts.map(x=>x.kind),['standard','limited','limited','weapon']);
  assert.ok(drafts.every(x=>x.managerId));
  assert.ok([...heroes,...weapons].every(i=>!drafts[0].pool.includes(i.id)));
  assert.ok(drafts.filter(d=>d.kind==='limited').every(d=>d.pool.length===4 && new Set(d.pool).size===4));
  assert.equal(scheduleBannerDraft(s,drafts[0].id,12).ok,false);
  assert.ok(load(JSON.stringify(assembleSave(splitSave(s)))),runtime.lastLoadError?.message);
  const restored=runtime.S;
  assert.equal(bannerDrafts(restored).length,4);
  fields.set('#launch-week',{value:'12'});
  assert.ok(setLaunch());
  assert.equal(bannerDrafts(restored).length,4);
  assert.equal(restored.cash,before);
  restored.mk=0;
  const place=(index,slot=0)=>{
    const result=scheduleBannerDraft(restored,drafts[index].id,12,slot);
    assert.ok(result.ok,result.error);
  };
  place(0);
  assert.equal(pendingDecision(restored).area,'banners');
  assert.match(postProductionAttention(restored).banners,/Limited characters 0\/2/);
  assert.equal(launchPlannerSnapshot(restored).tiles.find(t=>t.id==='banners').percent,25);
  place(1);place(2,1);
  assert.match(postProductionAttention(restored).banners,/Limited weapons 0\/1/);
  assert.deepEqual(prepareManagerBanners(restored).created,[]);
  restored.d=77;
  assert.equal(launchGame(),false);
  place(3);
  assert.equal(bannerDrafts(restored).length,0);
  assert.equal(restored.cash,before-4*C.bannerCost);
  assert.equal(postProductionAttention(restored).banners,'');
  assert.ok(launchGame());
});

test('opting out suppresses Limited drafts even with available headliners and respects manual drafts',async t=>{
  const {s}=setup(t);
  const {createBannerDraft}=await import('../src/banner-drafts.js');
  start(s);
  s.ph=2;s.lw=12;s.qa=1;s.gacha={rate:.8};
  s.items=[{id:1,n:'Moon',t:'5c',r:5,done:1,bannerTier:'limited'},
    {id:2,n:'Wand',t:'5w',r:5,done:1,weaponTier:'limited'},
    ...[3,4,5].map(id=>({id,n:'Star '+id,t:'4c',r:4,done:1,bannerTier:'standard'}))];
  assert.ok(createBannerDraft(s,{kind:'standard',name:'First',pool:[3]}).ok);
  assert.deepEqual(prepareManagerBanners(s).created,[]);
  assert.deepEqual(bannerDrafts(s).map(row=>row.name),['First']);
});
