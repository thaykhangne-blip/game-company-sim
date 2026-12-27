import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { setLaunchSelection } from '../src/launch-features.js';
import { migrateStaffState, hireBaselineEmployee } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { setDepartmentAutomationPolicy, advanceDepartmentAutomationWeek, reviewManagerRequest,
  pendingManagerRequests, validDepartmentAutomationState } from '../src/department-automation.js';
import { managerApprovalQueue } from '../src/department-automation-ui.js';
import { advisorMessages, unreadTiers } from '../src/advisor-chat.js';
import { renderAdvisorChat, openStudioChat, closeAdvisorChat } from '../src/advisor-chat-view.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { managerFeatureChoices, liveFeatureQuote } from '../src/live-feature-plan.js';
import { technologyTiers, aspectTiers, tierProgress, hasTechnology, tiersFor } from '../src/technology-research.js';
import { researchStatus, unlockResearch } from '../src/research.js';
import { parseGameSave } from '../src/storage.js';

function studio(t){
  const {state:s,fields}=gameFixture(t,0);
  setLaunchSelection(s,['graphics','voices','sound-effects']);
  s.ph=3;
  s.research={unlocked:{events:true,'feature-lab':true},points:20000,earned:20000};
  migrateStaffState(s);
  const advisor=hireBaselineEmployee(s,'advisor').employee;
  migrateOrganizationState(s);
  migrateEmployeeWellbeing(s);
  const manager=s.staff.employees.find(e=>e.role==='des');
  assert.ok(appointManager(s,'development',manager.id).ok);
  migrateExecutivePlanning(s);
  const policy=mode=>setDepartmentAutomationPolicy(s,'development',{mode,permissions:['learn-feature']});
  return {s,policy,advisor,fields};
}

test('every research set requires all siblings, independent of order, and sends exactly one Advisor prompt',t=>{
  const {s,advisor}=studio(t);
  s.research.points=s.research.earned=500000;
  const cash=s.cash;
  let total=0;
  for(const tier of [...technologyTiers,...aspectTiers]){
    const next=tiersFor(tier.track)[tier.tier];
    const studies=[...tier.studies].reverse();
    for(const study of studies){
      assert.equal(advisorMessages(s).length,total);
      if(next)for(const later of next.studies){
        assert.ok(!researchStatus(s,later.id).available);
        assert.ok(!unlockResearch(s,later.id).ok);
      }
      assert.ok(unlockResearch(s,study.id).ok,study.id);
      assert.ok(!unlockResearch(s,study.id).ok);
      assert.ok(hasTechnology(s,study));
    }
    assert.equal(advisorMessages(s).length,++total);
    const message=advisorMessages(s).at(-1);
    assert.equal(message.name,advisor.name);
    assert.ok(message.title.includes(studies[0].groupName));
    assert.equal(message.actionTab,'research');
    if(next)assert.equal(message.researchId,next.studies[0].id);
    assert.ok(hasTechnology(s,tier));
  }
  assert.equal(total,102);
  assert.equal(s.cash,cash);
  assert.equal(s.updates?.length||0,0);
  const saved=parseGameSave(JSON.stringify(s));
  assert.equal(unreadTiers(saved),total);
  assert.equal(advisorMessages(saved).length,total);
});

test('an autonomous Development manager finishes a partial tier and chat tracks the unread message across saves',t=>{
  const {s,policy,fields}=studio(t);
  const [a,b,c]=tiersFor('languages')[0].studies;
  for(const topic of [c,a])assert.ok(unlockResearch(s,topic.id).ok);
  assert.ok(policy('autonomous').ok);
  const before=s.research.points,cost=researchStatus(s,b.id).cost;
  assert.equal(advanceDepartmentAutomationWeek(s).count,1);
  assert.equal(s.research.points,before-cost);
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.equal(tierProgress(s,'languages')[0].count,25);
  assert.equal(unreadTiers(s),1);
  assert.ok(validDepartmentAutomationState(s));
  const saved=parseGameSave(JSON.stringify(s));
  assert.equal(unreadTiers(saved),1);
  assert.ok(!unlockResearch(saved,b.id).ok);
  assert.equal(advisorMessages(saved).length,1);
  fields.set('#advisor-chat-root',{innerHTML:''});
  renderAdvisorChat();
  const html=()=>fields.get('#advisor-chat-root').innerHTML;
  assert.match(html(),/aria-label="Research complete"/);
  openStudioChat();
  assert.match(html(),/Languages · Tier I complete/);
  assert.match(html(),/Tier II is open/);
  assert.match(html(),/advisorChatJump\('research',1\)/);
  closeAdvisorChat();
  assert.equal(unreadTiers(s),0);
  assert.equal(unreadTiers(parseGameSave(JSON.stringify(s))),0);
});

test('supervised research shows its RP price and expires on price changes or revoked authority',t=>{
  const {s,policy}=studio(t);
  assert.ok(policy('supervised').ok);
  const before=s.research.points;
  for(const reason of ['price','permission','approve']){
    s.d+=7;
    assert.equal(advanceDepartmentAutomationWeek(s).count,1);
    const [req]=pendingManagerRequests(s);
    assert.equal(req.action,'learn-feature');
    assert.ok(managerApprovalQueue(s).includes(req.payload.rp+' RP'));
    assert.ok(managerApprovalQueue(s).includes(req.label));
    if(reason==='price')assert.ok(unlockResearch(s,'roster-expansion').ok);
    if(reason==='permission')assert.ok(policy('manual').ok);
    const points=s.research.points;
    assert.equal(reviewManagerRequest(s,req.id,'approve').ok,reason==='approve');
    assert.equal(s.research.points,points-(reason==='approve'?req.payload.rp:0));
    assert.ok(policy('supervised').ok);
  }
  assert.ok(s.research.points<before);
  s.research.points=0;
  s.d+=7;
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.equal(unreadTiers(s),0);
});

test('managers propose and commission learned technology upgrades within the approved feature count',t=>{
  const {s}=studio(t);
  for(const id of ['learn-qhd','learn-fps90','learn-lip-sync','learn-surround'])
    assert.ok(unlockResearch(s,id).ok);
  const {plan}=createUpdatePlan(s,'Technology week','major','minor',21);
  const targets=plan.executive.directives.targets;
  targets.features=3;
  const points=s.research.points;
  const picked=managerFeatureChoices(s,plan,3,200000);
  assert.equal(new Set(picked.map(f=>f.id)).size,3);
  assert.ok(picked.every(item=>item.technologyUpgrade && item.technology.length===1));
  assert.deepEqual(managerFeatureChoices(s,plan,1,1),[]);
  const quote=picked.reduce((total,item)=>total+liveFeatureQuote(s,item).cost,0);
  assert.ok(quote<=200000);
  const result=approveExecutivePlan(s,plan.id);
  assert.ok(result.ok,result.error);
  const orders=s.updates.filter(u=>u.type==='feature');
  assert.deepEqual(orders.map(row=>row.technology),picked.map(row=>row.technology));
  assert.equal(orders.reduce((sum,row)=>sum+row.researchSnapshot.cost,0),quote);
  assert.equal(s.research.points,points);
  assert.doesNotThrow(()=>parseGameSave(JSON.stringify(s)));
});

test('old paid tiers transfer as complete once without spending, price inflation or backfilled messages',t=>{
  const {s}=studio(t);
  Object.assign(s.research.unlocked,{'aspect-gameplay-1-1':true,'graphics-1':true,'sound-1':true,'languages-1':true,'systems-1':true});
  const restored=parseGameSave(JSON.stringify(s));
  for(const track of ['aspect-gameplay-1','graphics','sound','languages','game-systems']){
    assert.ok(tierProgress(restored,track)[0].complete);
    assert.equal(tierProgress(restored,track)[1].count,0);
  }
  assert.equal(restored.research.upgradesCompleted,7);
  assert.equal(restored.research.points,s.research.points);
  assert.equal(advisorMessages(restored).length,0);
  assert.deepEqual(parseGameSave(JSON.stringify(restored)).research,restored.research);
});
