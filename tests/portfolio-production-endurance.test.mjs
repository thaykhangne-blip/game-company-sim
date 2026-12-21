import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { BSON, MongoClient } from 'mongodb';
import { prepareSave, readHybrid, saveStage, hybridResponse } from '../api/_lib/hybrid-save.js';
import { runCloudCodec } from '../src/cloud-codec.js';
import { decodeAccountSave } from '../src/cloud-transport.js';
import { runtime } from '../src/state.js';
import { startSecondGame } from '../src/game-portfolio.js';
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
import { setReleaseBannerLinked } from '../src/release-planning.js';
import { approveExecutivePlan,saveExecutiveDirectives } from '../src/executive-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
import { pendingCEOEvent, ceoTemplate, resolveCEOEvent } from '../src/ceo-events.js';
import { resolveEmployeeCase } from '../src/employee-wellbeing.js';
import { hireBaselineEmployee, companyStaff } from '../src/studio-staff.js';
import { setReservations } from '../src/company-resources.js';
import { validFinanceState } from '../src/finance-model.js';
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
function handle(s) {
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
        const banner=saveBanner(s,{kind:'weapon',name:weapon.n,pool:[weapon.id],s:date,w:3});
        ok(banner);
        ok(setReleaseBannerLinked(s,plan.id,banner.banner.id,true));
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
  for(const id of ['events','feature-lab','roster-expansion'])ok(unlockResearch(s,id));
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
