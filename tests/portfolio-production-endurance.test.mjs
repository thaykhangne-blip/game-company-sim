import { bannerDrafts, scheduleBannerDraft } from '../src/banner-drafts.js';
import { makeNegotiation } from '../src/cross-department-coordination.js';
import test from 'node:test';
import { chooseGameTheme, chooseGameMechanics } from '../src/game-concept.js';
import { setLaunchSelection } from '../src/launch-features.js';
import { prepareAutoRoster, commitAutoRoster } from '../src/roster-auto.js';
import { saveFramework } from '../src/roster.js';
import { setDepartmentAutomationPolicy } from '../src/department-automation.js';
import { saveGacha } from '../src/gacha.js';
import { beginProd, toPost, setLaunch } from '../src/development.js';
import { commitMarketingCampaign } from '../src/marketing.js';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { BSON, MongoClient } from 'mongodb';
import { prepareSave, readHybrid, saveStage, hybridResponse } from '../api/_lib/hybrid-save.js';
import { runCloudCodec } from '../src/cloud-codec.js';
import { decodeAccountSave } from '../src/cloud-transport.js';
import { runtime } from '../src/state.js';
import { startSecondGame, moveEmployee } from '../src/game-portfolio.js';
import { swapTitles } from '../src/portfolio-state.js';
import { recordRelease } from '../src/releases.js';
import { tick, commissionUpdate } from '../src/simulation.js';
import { approveDesign, stageCatalog } from '../src/design.js';
import { currentStage } from '../src/development.js';
import { createUpdatePlan, saveReleasePlan, startReleaseQA, releaseReadiness, acknowledgeReleaseDelay } from '../src/release-planning.js';
import { appointManager } from '../src/department-managers.js';
import { unlockResearch } from '../src/research.js';
import { saveBanner } from '../src/banners.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { approveExecutivePlan,saveExecutiveDirectives } from '../src/executive-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
import { pendingCEOEvent, ceoTemplate, resolveCEOEvent } from '../src/ceo-events.js';
import { currentProfile, resolveEmployeeCase } from '../src/employee-wellbeing.js';
import { hireBaselineEmployee, companyStaff } from '../src/studio-staff.js';
import { setReservations } from '../src/company-resources.js';
import { validFinanceState, initialFinance, YEAR_DAYS } from '../src/finance-model.js';
import { splitSave, diffSave, applySaveDelta } from '../src/cloud-sections.js';
import { parseGameSave } from '../src/storage.js';
import { mc } from '../src/ui.js';

const copy = state => JSON.parse(JSON.stringify(state));
const week = state => Math.floor(state.d/7)+1;
function both(s,fn) {
  const selected=s.gameId;
  try {
    if (s.gameId===2) swapTitles(s);
    fn(s); swapTitles(s); fn(s);
  } finally { if (s.gameId!==selected) swapTitles(s); }
}
function ok(result) { assert.equal(result.ok,true,result.error); }
function begin(s,cycle) {
  const result=createUpdatePlan(s,'Maintenance '+cycle,'hotfix','minor',week(s)+8);
  ok(result);
  const p=result.plan;
  if(p.executive) ok(approveExecutivePlan(s,p.id));
  assert.equal(commissionUpdate('patch'),true,s.ui.updateError);
  const key='u:'+s.updates.at(-1).id;
  const saved=saveReleasePlan(s,{name:p.name,notes:'',contentKeys:[key],targetWeek:p.targetWeek,bannerChoice:false,autoPublish:true},p.id);
  ok(saved);
  if(p.executive && p.executive.status!=='approved') ok(approveExecutivePlan(s,p.id));
}
function handle(s, pairedBanners=false) {
  const choice=pendingDecision(s);
  if(!choice) return;
  switch(choice.kind) {
    case 'ceo-event': {
      const event=pendingCEOEvent(s);
      ok(resolveCEOEvent(s,event.id,ceoTemplate(event.templateId).choices.find(c=>!c.cost).id));
      break;
    }
    case 'hr-case':
      for(const item of s.employeeWellbeing.cases.filter(c=>c.status==='open')) ok(resolveEmployeeCase(s,item.id,'rebalance'));
      break;
    case 'design':
      for(const [key,job] of Object.entries(s.jobs)) {
        const active=job.stages ? currentStage(job) : null;
        if(!active || active.stage.approved) continue;
        const option=stageCatalog(key,job,active.index)?.options.find(o=>o.cost===0);
        if(option) ok(approveDesign(s,key,active.index,option.id,'balanced'));
      }
      break;
    case 'release-qa': ok(startReleaseQA(s,s.releasePlans.find(p=>p.status==='draft' && releaseReadiness(s,p).contentReady).id)); break;
    case 'release-extension': ok(acknowledgeReleaseDelay(s,choice.planId)); break;
    case 'release-setup': {
      const plan=s.releasePlans.find(p=>p.status==='ready');
      const date=Math.max(week(s),plan.targetWeek);
      const readiness=releaseReadiness(s,plan);
      if(!readiness.bannersReady) {
        const weapon=s.items.find(i=>plan.contentKeys.includes('r:'+i.id)&&i.t==='5w'&&i.weaponTier==='limited');
        const drafts=bannerDrafts(s);
        if(pairedBanners){
          const limited=drafts.find(row=>row.kind==='limited' && row.pool[0]===weapon.signatureCharacterId);
          assert.ok(limited,'manager queued this version’s character after QA');
          assert.equal(new Set(limited.pool).size,4);
          const support=s.items.find(i=>plan.contentKeys.includes('r:'+i.id)&&i.t==='4c');
          if(support){
            assert.equal(support.synergyPartnerId,weapon.signatureCharacterId);
            assert.ok(limited.pool.includes(support.id));
          }
          ok(scheduleBannerDraft(s,limited.id,date));
        }
        const signature=drafts.find(row=>row.kind==='weapon' && row.pool[0]===weapon.id);
        assert.ok(signature,'manager queued the signature for CEO scheduling');
        ok(scheduleBannerDraft(s,signature.id,date));
        assert.equal(releaseReadiness(s,plan).bannersReady,true);
      }
      for(const event of s.updates.filter(u=>u.type==='event'&&plan.contentKeys.includes('u:'+u.id)&&!u.eventStartWeek))
        ok(setEventWeek(s,event.id,date));
      break;
    }
    default: assert.fail('Unhandled real CEO decision: '+JSON.stringify(choice));
  }
}

test('two live titles share one clock through overlapping real production, QA, releases and incremental reloads',async t=>{
  t.mock.method(Date,'now',()=>123456789);
  let {state:s}=gameFixture(t);
  const q=copy(s.q), gacha=copy(s.gacha), framework=copy(s.framework);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,{n:'Second title',logo:'🌊',col:'#147af0'},true),'');
  // Start from two already-live games to isolate recurrent update production,
  // not the second game's launch pipeline.
  Object.assign(s,{ph:3,q,gacha,framework,mau:8000,sat:65,rs:5678});
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  for(let i=0;i<3;i++) ok(hireBaselineEmployee(s,'eng'));
  const totalStaff=companyStaff(s).headcount;
  const limits=structuredClone(s.studioResources);
  limits[1].qa=50; limits[2].qa=50;
  assert.equal(setReservations(s,limits),'');
  s=parseGameSave(JSON.stringify(s));runtime.S=s;
  let previous=copy(s), parts=splitSave(previous), syncs=0, simultaneousQA=0, productionWeeks=0, reports=0, results=0;
  const start=s.d;
  // The same production snapshots exercise the real browser codec and server
  // hybrid encoder, with a real disposable Mongo collection on CI.
  let doc={revision:1,...prepareSave({snapshot:JSON.stringify(previous)}).payload};
  const roundTrip=value=>BSON.deserialize(BSON.serialize(value));
  let collection=null, client=null, incremental=0;
  if(process.env.GCS_TEST_MONGO==='1') {
    client=new MongoClient('mongodb://127.0.0.1:27017',{serverSelectionTimeoutMS:15000});
    await client.connect();
    collection=client.db('gcs_test').collection('portfolio_'+process.pid+'_'+Date.now());
    t.after(async()=>{try{await collection.drop();}finally{await client.close();}});
    await collection.insertOne(doc);
  }
  doc=roundTrip(doc);
  for(let cycle=1;cycle<=3;cycle++) {
    both(s,g=>begin(g,cycle));
    let attempts=0;
    while([s,s.otherGame].some(g=>g.pendingResultId || g.releasePlans.some(p=>p.status!=='published')) || s.salesReports.pending.length || runtime.modalOpen) {
      assert.ok(++attempts<350,'Both updates must publish without deadlock');
      if(!runtime.modalOpen && (s.pendingResultId || s.otherGame.pendingResultId || s.salesReports.pending.length)) { tick(); continue; }
      if(runtime.modalOpen) {
        if(s.pendingResultId) results++;
        else if(s.salesReports.pending.length) reports++;
        mc(0);continue;
      }
      both(s,g=>handle(g));
      let blocked=false;
      both(s,g=>{if(pendingDecision(g))blocked=true;});
      if(blocked) continue;
      const old=s.d, opening=s.cash, prior=s.finance.entries[0]?.id||0;
      const inQA=[s,s.otherGame].every(g=>Object.keys(g.jobs).some(k=>k.startsWith('releaseqa:')));
      const producing=[s,s.otherGame].every(g=>Object.keys(g.jobs).some(k=>k.startsWith('u:')&&!g.jobs[k].releaseReady));
      runtime.speed=1; tick();
      assert.equal(s.d,old+1,'one studio day per tick');
      assert.ok(!s.over,'studio remains solvent');
      assert.equal(companyStaff(s).headcount,totalStaff);
      assert.ok(validFinanceState(s));
      const booked=s.finance.entries.filter(e=>e.id>prior && e.kind!=='interest').reduce((n,e)=>n+e.amount,0);
      assert.ok(Math.abs(s.cash-opening-booked)<.05,'daily cash reconciles: '+s.d+' '+(s.cash-opening-booked));
      if(s.d%7===0){
        assert.equal(s.lastProcessedWeek,week(s));assert.equal(s.otherGame.lastProcessedWeek,week(s));
        if(inQA) simultaneousQA++;if(producing) productionWeeks++;
        const before=copy(s), assembled=applySaveDelta(parts,diffSave(previous,before));
        assert.deepEqual(assembled,before);
        const snapshot=JSON.stringify(assembled), base=JSON.stringify(previous);
        const encoded=await runCloudCodec({type:'encode',snapshot,base});
        if(encoded.deltaGzip) {
          incremental++;
          assert.throws(()=>prepareSave({...encoded,hash:'0'.repeat(64)},doc),e=>e.status===422);
        }
        const prepared=prepareSave(encoded,doc);
        assert.ok(prepared.payload.hybrid,'ordinary production saves retain the hybrid format');
        const revision=doc.revision;
        if(collection) {
          const submit=()=>collection.findOneAndUpdate({revision},[saveStage(prepared,new Date())],{returnDocument:'after'});
          // A stale duplicate upload cannot replace a newly committed revision.
          const winners=await Promise.all([submit(),submit()]);
          assert.equal(winners.filter(Boolean).length,1);
          doc=winners.find(Boolean);
        } else {
          doc=roundTrip({...doc,...prepared.payload,previousHybrid:doc.hybrid,revision:revision+1});
        }
        assert.equal(doc.revision,revision+1);
        assert.equal(readHybrid(doc.previousHybrid).snapshot,base,'previous version remains recoverable');
        assert.equal(readHybrid(doc.hybrid).snapshot,snapshot);
        const restored=await decodeAccountSave({revision:doc.revision,hybridVersion:1,...hybridResponse(doc.hybrid,true,true)});
        assert.equal(restored.snapshot,snapshot);
        parts=splitSave(assembled);previous=before;
        // Durable pending results and report state survive reloading the
        // cloud response. The UI is reconstructed on the next tick.
        const saved=parseGameSave(restored.snapshot);
        assert.equal(saved.gameId,s.gameId);
        runtime.S=s=saved;runtime.modalOpen=false;runtime.speed=0;runtime.MB=[];
        syncs++;
      }
    }
    while(runtime.modalOpen) mc(0);
    both(s,g=>assert.equal(g.releases.filter(r=>r.planId).length,cycle));
  }
  assert.ok(simultaneousQA>0,'both titles must actually contend for QA');
  assert.ok(productionWeeks>0,'both titles must produce in the same week');
  assert.ok(syncs>=24);
  assert.equal(doc.revision,1+syncs);
  assert.equal(results,6);
  assert.equal(reports,syncs);
  assert.ok(incremental>0,'at least one actual cloud delta must be used');
  t.diagnostic(JSON.stringify({days:s.d-start,syncs,incremental,simultaneousQA,productionWeeks,reports,results,cash:s.cash,mongo:!!collection}));
});


test('manager-led feature and major releases share production time without crossing project boundaries',t=>{
  t.mock.method(Date,'now',()=>987654321);
  let {state:s}=gameFixture(t);
  const {q,gacha,framework}=copy(s);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,{n:'Second title',logo:'🌊',col:'#147af0'},true),'');
  Object.assign(s,{ph:3,q,gacha,framework,mau:8000,sat:65,rs:5678});
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  // Give both games actual assigned production staff, not pooled capacity.
  for(const role of ['des','des','art','art','eng','eng','eng','cm','tester'])ok(hireBaselineEmployee(s,role));
  s.research.points=s.research.earned=300;
  for(const id of ['events','feature-lab','roster-expansion','signature-weapons','cosmetic-design'])ok(unlockResearch(s,id));
  s=parseGameSave(JSON.stringify(s));runtime.S=s;
  const initial=s.cash;
  both(s,g=>{
    const development=g.staff.employees.find(e=>e.role==='des');
    const operations=g.staff.employees.find(e=>e.role==='cm');
    g.organization.assignments[operations.id]='operations';
    ok(appointManager(g,'development',development.id));
    ok(appointManager(g,'operations',operations.id));
    const major=g.gameId===1;
    const created=createUpdatePlan(g,major?'Next generation':'Feature season','major',major?'major':'minor',week(g)+30);
    ok(created);
    const p=created.plan;
    assert.ok(p.executive.managerPlan.entries.length);
    const targets=major?{features:5,patches:0,characters:2,weapons:2,events:7,improvements:0}:
      {features:1,patches:0,characters:1,weapons:1,events:1,improvements:0};
    ok(saveExecutiveDirectives(g,{...p.executive.directives,targets,
      goals:{cosmetics:major?1:0,promotions:major?1:0,marketing:0,endgame:0,livestream:0,bugfix:0}},p.id));
    const opening=g.cash;
    const approved=approveExecutivePlan(g,p.id);ok(approved);
    assert.ok(Math.abs(opening-g.cash-approved.delegated.spent)<.01);
    const r=releaseReadiness(g,p);
    assert.ok(r.scopeReady,JSON.stringify({reason:r.reason,gaps:p.delegatedScope.gaps,scope:r.majorScope,flagship:r.flagship,roster:r.limitedRoster}));
    assert.equal(r.limitedRoster.pairs.length,major?2:1);
    assert.equal(r.flagship.count,1);
    assert.ok(r.content.length>= (major?17:4));
    assert.equal(r.contentReady,false);
    assert.equal(approveExecutivePlan(g,p.id).ok,false);
  });
  const start=s.d;let attempts=0,productionWeeks=0,results=0;
  while([s,s.otherGame].some(g=>g.pendingResultId || g.releasePlans.some(p=>p.status!=='published')) || s.salesReports.pending.length || runtime.modalOpen){
    assert.ok(++attempts<600,'overlapping releases must eventually publish');
    if(!runtime.modalOpen&&(s.pendingResultId||s.otherGame.pendingResultId||s.salesReports.pending.length)){tick();continue;}
    if(runtime.modalOpen){if(s.pendingResultId)results++;mc(0);continue;}
    both(s,g=>handle(g));
    let blocked=false;both(s,g=>{if(pendingDecision(g))blocked=true;});
    if(blocked)continue;
    const day=s.d,opening=s.cash,previous=s.finance.id;
    const working=[s,s.otherGame].every(g=>Object.values(g.jobs).some(j=>j.releaseManaged&&!j.releaseReady));
    runtime.speed=1;tick();
    assert.equal(s.d,day+1);
    assert.ok(!s.over,'studio remains solvent');
    assert.ok(Math.abs(s.cash-opening-s.finance.entries.filter(e=>e.id>previous&&e.kind!=='interest').reduce((sum,e)=>sum+e.amount,0))<.05);
    if(s.d%7===0) {
      if(working)productionWeeks++;
      // A real save must remain valid while either title is producing or in QA.
      runtime.S=s=parseGameSave(JSON.stringify(s));
      runtime.modalOpen=false;runtime.speed=0;runtime.MB=[];
    }
  }
  both(s,g=>{
    const p=g.releasePlans[0],r=g.releases.find(r=>r.planId===p.id);
    assert.equal(p.status,'published');
    assert.equal(r.version,g.gameId===1?'2.0.0':'1.1.0');
    assert.equal(p.qa.status,'passed');
    assert.equal(p.bannerIds.length,1);
    assert.ok(g.bans.some(b=>b.releasePlanId===p.id));
    assert.ok(g.items.filter(i=>i.commissionPlanId===p.id).every(i=>i.done&&!i.releasePending));
    assert.ok(g.updates.filter(u=>u.commissionPlanId===p.id).every(u=>u.done));
  });
  assert.ok(productionWeeks>0);
  assert.equal(results,2);
  t.diagnostic(JSON.stringify({days:s.d-start,productionWeeks,results,cash:s.cash,initial}));
});

for(const mode of ['founder','mixed','delegated']) test('a real second-game launch ('+mode+') advances alongside the first live game and preserves studio finances',t=>{
  t.mock.method(Date,'now',()=>246813579);
  let {state:s,fields}=gameFixture(t);
  const originalName=s.g.n;
  recordRelease(s,{type:'launch',key:'launch',name:originalName});
  assert.equal(startSecondGame(s,{n:'New Horizon',logo:'🌊',col:'#147af0'},true),'');
  assert.equal(s.ph,0);
  assert.equal(s.otherGame.ph,3);
  assert.ok(chooseGameTheme(s,'fantasy'));
  assert.ok(chooseGameMechanics(s,'action-rpg'));
  assert.ok(setLaunchSelection(s,['bosses','journal','portraits','sound-effects','cloud-sync','help']));
  // The same form used in the game sets the combat framework and gacha rules.
  for(const [key,value] of Object.entries({elements:'Flame, Frost',roles:'Damage, Support',types:'Sword, Staff',functions:'Attack, Healing'}))
    fields.set('#fw-'+key,{value});
  saveFramework();
  assert.deepEqual(s.framework.elements,["Flame","Frost"]);
  for(const role of ['des','art','eng','eng','cm','tester'])ok(hireBaselineEmployee(s,role));
  for(const role of ['des','des','art','art','eng','eng','cm']) {
    const employee=s.otherGame.staff.employees.find(e=>e.role===role);
    assert.equal(moveEmployee(s,1,employee.id),'');
  }
  if(mode!=='founder'){
    const manager=s.staff.employees.find(e=>e.role==='des');
    ok(appointManager(s,'development',manager.id));
    ok(setDepartmentAutomationPolicy(s,'development',{mode:'autonomous',permissions:['commission-content']}));
  }
  if(mode==='delegated'){
    const qaManager=s.staff.employees.find(e=>e.role==='eng');
    s.organization.assignments[qaManager.id]='qa';
    ok(appointManager(s,'qa',qaManager.id));
    ok(setDepartmentAutomationPolicy(s,'qa',{mode:'autonomous',permissions:['commission-content']}));
  }
  assert.equal(beginProd(),false,'CEO authorization remains required');
  ok(approveExecutivePlan(s));
  assert.equal(beginProd(),true);
  if(mode==='founder'){
    // Choose the same 16-member scope, using the actual founder commission
    // model (the same one-click Standard creation used by the roster UI).
    const add=(kind,options={})=>{const order=prepareAutoRoster(s,kind,undefined,options);ok(order);commitAutoRoster(s,order);return order.item;};
    for(let i=0;i<3;i++){const hero=add('5c');add('5w',{hero});}
    for(let i=0;i<5;i++){add('4c');add('4w');}
  }
  assert.equal(s.items.length,16);
  for(const [id,value] of Object.entries({gc:'Gems',ga:'Earned and purchased',gp:160,gr:0.8,gm:5.1,gh:90,gf:50,gy:true,gg:false}))
    fields.set('#'+id,{value,checked:value});
  saveGacha();
  assert.ok(s.jobs.gacha);
  assert.equal(s.qa,0);
  const start=s.d, totalStaff=companyStaff(s).headcount;
  let attempts=0, syncs=0, reportCount=0, firstIncome=0, launchResults=0, approvals=0;
  let previous=copy(s),parts=splitSave(previous);
  // Keep the existing title selected; background launch decisions must
  // halt the shared clock and require a real CEO action on title two.
  swapTitles(s);
  while(s.otherGame.ph!==3 || s.otherGame.pendingResultId || s.pendingResultId || s.salesReports.pending.length || runtime.modalOpen) {
    assert.ok(++attempts<650,'second launch stalled: '+JSON.stringify({day:s.d,ph:s.otherGame.ph,decision:pendingDecision(s.otherGame),jobs:Object.fromEntries(Object.entries(s.otherGame.jobs).map(([k,j])=>[k,[j.prog,j.need]])),qa:s.otherGame.qa,lw:s.otherGame.lw,cash:s.cash}));
    if(!runtime.modalOpen&&(s.pendingResultId||s.otherGame.pendingResultId||s.salesReports.pending.length)) {tick();continue;}
    if(runtime.modalOpen){if(s.pendingResultId)launchResults++; else if(s.salesReports.pending.length)reportCount++;mc(0);if(s.gameId!==1)swapTitles(s);continue;}
    both(s,g=>{
      const choice=pendingDecision(g);
      if(!choice)return;
      if(g.gameId===2 && choice.kind==='milestone') {
        assert.equal(toPost(),true); return;
      }
      if(g.gameId===2 && choice.kind==='launch') {
        if(choice.area==='marketing')ok(commitMarketingCampaign(g,'community'));
        else if(choice.area==='overview'){
          fields.set('#launch-week',{value:week(g)+1});
          assert.equal(setLaunch(),true);
        } else if(choice.area==='banners') {
          const pool=g.items.filter(i=>i.done).map(i=>i.id);
          ok(saveBanner(g,{kind:'standard',name:'Standard',pool,s:g.lw,w:null}));
        } else assert.fail(JSON.stringify(choice));
        return;
      }
      if(g.gameId===2 && choice.kind==='design')approvals++;
      handle(g);
    });
    let blocked=false;both(s,g=>{if(pendingDecision(g))blocked=true;});
    if(blocked)continue;
    const old=s.d,opening=s.cash, prior=s.finance.entries[0]?.id||0;
    assert.equal(s.gameId,1);
    runtime.speed=1;tick();
    assert.equal(s.d,old+1);
    assert.ok(!s.over);
    assert.equal(companyStaff(s).headcount,totalStaff);
    const entries=s.finance.entries.filter(e=>e.id>prior && e.kind!=='interest');
    assert.ok(Math.abs(s.cash-opening-entries.reduce((n,e)=>n+e.amount,0))<.05,'shared ledger '+s.d);
    firstIncome+=entries.filter(e=>e.amount>0&&e.gameId===1).reduce((n,e)=>n+e.amount,0);
    if(s.d%7===0){
      const snapshot=copy(s),assembled=applySaveDelta(parts,diffSave(previous,snapshot));
      assert.deepEqual(assembled,snapshot);
      const selected=s.gameId;
      runtime.S=s=parseGameSave(JSON.stringify(assembled));
      assert.equal(s.gameId,selected,'reload preserves title selected by the result dialog');
      parts=splitSave(snapshot);previous=snapshot;syncs++;
      runtime.modalOpen=false;runtime.speed=0;runtime.MB=[];
    }
  }
  assert.equal(s.gameId,1);
  assert.equal(s.g.n,originalName);
  assert.equal(s.otherGame.g.n,'New Horizon');
  assert.equal(s.releases.length,1);
  assert.equal(s.otherGame.releases.length,1);
  assert.equal(s.otherGame.releases[0].type,'launch');
  assert.ok(s.otherGame.items.every(i=>i.done));
  assert.ok(s.otherGame.qa);
  if(mode==='delegated')assert.equal(approvals,0,'authorized managers cover the remaining production and QA designs');
  else if(mode==='mixed')assert.equal(approvals,1,'manual final QA remained a CEO decision');
  else assert.ok(approvals>1,'founder handles design and final QA decisions');
  assert.ok(firstIncome>0,'title one earned actual sales during construction');
  assert.equal(launchResults,1);
  assert.ok(syncs>0);
  t.diagnostic(JSON.stringify({mode,days:s.d-start,syncs,reportCount,firstIncome,launchResults,approvals,cash:s.cash}));
});

// Mature studio stress case. A large opening reserve deliberately isolates
// multi-year continuity from the separate new-studio balance benchmarks.
test('three years of two live games, delegated campaigns, HR and finance survive monthly reloads',
  t=>studioSeasons(t,24));
for (const lead of [8,12]) test('two live games target '+lead+'-week updates with permanent and limited banners',
  t=>studioSeasons(t,lead));

function studioSeasons(t,lead){
  t.mock.method(Date,'now',()=>987654321);
  let {state:s}=gameFixture(t);
  const {q,gacha,framework}=copy(s);
  const regular=lead!==24;
  const cycles=regular?4:6;
  s.cash=regular?2500000:12000000;
  s.finance=initialFinance(s,s.cash);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,{n:'Second title',logo:'🌊',col:'#147af0'},true),'');
  Object.assign(s,{ph:3,q,gacha,framework,mau:8000,sat:65,rs:5678});
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  for(const role of ['des','art','eng','eng','cm','tester'])ok(hireBaselineEmployee(s,role));
  s.research.points=s.research.earned=300;
  for(const id of ['events','feature-lab','roster-expansion','signature-weapons','cosmetic-design'])ok(unlockResearch(s,id));
  runtime.S=s=parseGameSave(JSON.stringify(s));
  both(s,g=>{
    if(regular){
      // Matched established titles. Only the requested lead time differs.
      g.mau=50000;
      g.items=Array.from({length:8},(_,i)=>({
        id:i+1,t:i<3?'5c':'4c',r:i<3?5:4,n:'Launch hero '+(i+1),
        role:i%2?'Support':'Damage',type:'Sword',element:'Flame',pw:70,done:1,
        bannerTier:'standard'
      }));
      g.iid=8;
      g.bans=[{id:1,kind:'standard',name:'Launch lineup',item:1,
        pool:g.items.map(i=>i.id),s:week(g),w:null,rate:.8}];
      g.bid=1;
    }
    for(const [dept,role,permission] of [['development','des'],['operations','cm'],['marketing','marketing','campaign'],['hr','hr','resolve-cases'],['finance','finance','allocate-resources']]){
      if(dept==='finance'&&g.gameId===2)continue;
      let employee=g.staff.employees.find(e=>e.role===role);
      if(!employee){const hired=hireBaselineEmployee(g,role);ok(hired);employee=hired.employee;}
      g.organization.assignments[employee.id]=dept;
      ok(appointManager(g,dept,employee.id));
      if(permission)ok(setDepartmentAutomationPolicy(g,dept,{mode:'autonomous',permissions:[permission]}));
    }
  });
  const start=s.d,opening=s.cash;
  let reports=0,results=0,reloads=0,campaigns=0,attempts=0;
  let marketing=0,payroll=0,sales=0,lastEntry=s.finance.id;
  function trackStudio(){
    for(const e of s.finance.entries){
      if(e.id<=lastEntry)continue;
      if(e.category==='Live marketing')marketing-=e.amount;
      if(e.category==='Payroll')payroll-=e.amount;
      if(e.category==='Base game sales'||e.category==='Gacha purchases')sales+=e.amount;
    }
    lastEntry=s.finance.id;
  }
  for(let cycle=1;cycle<=cycles;cycle++){
    let newFourStars=0;
    both(s,g=>{
      const created=createUpdatePlan(g,'Season '+cycle,'major','minor',week(g)+lead);
      ok(created);
      const p=created.plan;
      const targets={features:1,patches:0,characters:1,weapons:1,events:1,improvements:0};
      ok(saveExecutiveDirectives(g,{...p.executive.directives,targets,
        goals:{cosmetics:0,promotions:0,marketing:1,endgame:0,livestream:0,bugfix:0}},p.id));
      ok(approveExecutivePlan(g,p.id));
      assert.ok(releaseReadiness(g,p).scopeReady,JSON.stringify(p.delegatedScope.gaps));
      assert.ok(g.marketingActivities.history.some(a=>a.planId===p.id));
      newFourStars+=g.items.filter(item=>item.t==='4c' && p.contentKeys.includes('r:'+item.id)).length;
      campaigns++;
    });
    while([s,s.otherGame].some(g=>g.pendingResultId||g.releasePlans.some(p=>p.status!=='published'))||s.salesReports.pending.length||runtime.modalOpen){
      assert.ok(++attempts<1900,'studio stalled at '+s.d);
      if(!runtime.modalOpen&&(s.pendingResultId||s.otherGame.pendingResultId||s.salesReports.pending.length)){tick();continue;}
      if(runtime.modalOpen){if(s.pendingResultId)results++;else if(s.salesReports.pending.length)reports++;mc(0);continue;}
      both(s,g=>handle(g,regular));
      let blocked=false;both(s,g=>{if(pendingDecision(g))blocked=true;});
      if(blocked)continue;
      const old=s.d, cash=s.cash, prior=s.finance.id;
      runtime.speed=1;tick();
      assert.equal(s.d,old+1);
      assert.ok(!s.over);
      trackStudio();
      const delta=s.finance.entries.filter(e=>e.id>prior&&e.kind!=='interest').reduce((n,e)=>n+e.amount,0);
      assert.ok(Math.abs(s.cash-cash-delta)<.05,'unreconciled cash at '+s.d);
      if((s.d-start)%28===0){
        assert.ok(validFinanceState(s));
        runtime.S=s=parseGameSave(JSON.stringify(s));reloads++;
        runtime.modalOpen=false;runtime.speed=0;runtime.MB=[];
      }
    }
    both(s,g=>assert.equal(g.releases.filter(r=>r.planId).length,cycle));
    trackStudio();
    t.diagnostic(JSON.stringify({lead,cycle,newFourStars,days:s.d-start,cash:s.cash,marketing,payroll,sales,
      active:[s.mau,s.otherGame.mau],satisfaction:[s.sat,s.otherGame.sat]}));
  }
  if(regular){
    assert.ok(s.d-start>=YEAR_DAYS && s.d-start<=YEAR_DAYS*2);
    both(s,g=>assert.ok(g.releasePlans.every(p=>p.bannerIds.length===2)));
  }else assert.equal(s.d-start,YEAR_DAYS*3);
  assert.equal(reloads,Math.floor((s.d-start)/28));
  assert.equal(reports,(s.d-start)/7);
  assert.equal(results,cycles*2);
  assert.equal(campaigns,cycles*2);
  assert.ok(marketing>0 && marketing<sales,
    'automatic renewals must not consume all studio sales');
  assert.ok(s.cash>0 && payroll>0);
  if(regular)assert.ok(sales>payroll,'paid releases cover payroll before fees and production');
  both(s,g=>{
    if(g.gameId===1)assert.ok(g.departmentAutomation.audit.some(a=>a.action==='allocate-resources'&&a.outcome==='executed'));
    assert.ok(g.releasePlans.every(p=>p.status==='published'&&p.qa.status==='passed'));
  });
  t.diagnostic(JSON.stringify({lead,days:s.d-start,opening,cash:s.cash,results,campaigns,reports,reloads}));
}

for(const mode of ['founder','mixed','delegated'])test('repeat live operations '+mode,t=>{
  t.mock.method(Date,'now',()=>123456789);
  let {state:s}=gameFixture(t);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  runtime.S=s=parseGameSave(JSON.stringify(s));
  ok(hireBaselineEmployee(s,'hr'));
  const hr=s.staff.employees.find(e=>e.role==='hr');
  s.organization.assignments[hr.id]='hr';
  if(mode!=='founder'){
    ok(appointManager(s,'hr',hr.id));
    ok(setDepartmentAutomationPolicy(s,'hr',{mode:'autonomous',permissions:['resolve-cases']}));
  }
  if(mode==='delegated'){
    const qa=s.staff.employees.find(e=>e.role==='eng');
    s.organization.assignments[qa.id]='qa';
    ok(appointManager(s,'qa',qa.id));
    ok(setDepartmentAutomationPolicy(s,'qa',{mode:'autonomous',permissions:['commission-content','start-qa']}));
  }
  const start=s.d;
  let manual=0,forecasts=0;
  for(let i=0;i<2;i++){
    const worker=s.staff.employees.filter(e=>e.role==='eng')[i+2];
    const profile=currentProfile(s,worker);profile.fatigue=95;
    const creation=createUpdatePlan(s,'Service '+i,'hotfix','minor',week(s)+8);ok(creation);
    let p=creation.plan;
    const forecast=makeNegotiation(s,p);
    assert.ok(forecast.payroll>0);forecasts++;
    ok(approveExecutivePlan(s,p.id));
    if(!p.contentKeys.length){
      assert.equal(commissionUpdate('patch'),true,s.ui.updateError);
      const key='u:'+s.updates.at(-1).id;
      ok(saveReleasePlan(s,{name:p.name,notes:'',contentKeys:[key],targetWeek:p.targetWeek,bannerChoice:false,autoPublish:true},p.id));
      if(p.executive.status!=='approved')ok(approveExecutivePlan(s,p.id));
    }
    assert.equal(p.contentKeys.length,1);
    for(let count=0;count<150;count++){
      p=s.releasePlans[i];
      if(runtime.modalOpen){mc(0);continue;}
      if(p.status==='published'&&!s.salesReports.pending.length)break;
      if(pendingDecision(s)){manual++;handle(s);continue;}
      const day=s.d;
      runtime.speed=1;tick();
      if(s.d!==day && s.d%28===0){
        runtime.S=s=parseGameSave(JSON.stringify(s));runtime.modalOpen=false;runtime.speed=0;runtime.MB=[];
      }
    }
    assert.equal(s.releasePlans[i].status,'published');
    assert.equal(s.releasePlans[i].qa.status,'passed');
  }
  const cases=s.employeeWellbeing.cases.filter(c=>c.type==='burnout');
  t.diagnostic(JSON.stringify({mode,days:s.d-start,manual,forecasts,cash:s.cash,cases}));
  assert.ok(cases.length>=2);
  assert.ok(cases.every(c=>c.status==='resolved'));
  assert.equal(s.releases.filter(r=>r.planId).length,2);
});
