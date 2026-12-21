import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateExecutivePlanning,saveExecutiveDirectives,
  validExecutivePlanningState,approveExecutivePlan } from '../src/executive-planning.js';
import { createUpdatePlan, saveReleasePlan, releaseReadiness,
  validReleasePlanningState } from '../src/release-planning.js';
import { managerRosterBlueprint } from '../src/manager-roster-blueprint.js';
import { executiveWorkspace } from '../src/executive-directives-ui.js';
import { checkpointTargetValid } from '../src/release-scope.js';
import { MAX_LIMITED_PAIRS, pairedRelease,validPairTargets,
  limitedRosterStatus } from '../src/release-roster-policy.js';
import { load } from '../src/storage.js';

function newUpdate(t,versionBump='minor'){
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const week=Math.floor(state.d/7)+1;
  const created=createUpdatePlan(state,'Signature pairing test','major',versionBump,week+9);
  assert.equal(created.ok,true,created.error);
  return {state,plan:created.plan};
}
const hero=(id,name,type='Sword')=>({id,n:name,t:'5c',r:5,
  bannerTier:'limited',type,done:0});
const signature=(id,char,type='Sword')=>({id,n:'Signature '+id,t:'5w',r:5,
  weaponTier:'limited',signatureCharacterId:char,type,done:0});

test('new feature and major-series updates cap limited heroes at two with matching signature targets',t=>{
  const {state,plan}=newUpdate(t);
  assert.equal(pairedRelease(plan),true);
  assert.equal(MAX_LIMITED_PAIRS,2);
  assert.equal(plan.executive.directives.targets.characters,1);
  assert.equal(plan.executive.directives.targets.weapons,1);
  const previous=JSON.stringify(plan.executive);
  for(const [characters,weapons] of [[3,3],[2,1],[1,2],[0,0]]){
    const outcome=saveExecutiveDirectives(state,{
      ...plan.executive.directives,
      targets:{...plan.executive.directives.targets,characters,weapons}
    },plan.id);
    assert.equal(outcome.ok,false,characters+' characters and '+weapons+' weapons must be rejected');
    assert.equal(JSON.stringify(plan.executive),previous,
      'invalid edit cannot mutate approvals or targets');
  }
  const valid=saveExecutiveDirectives(state,{
    ...plan.executive.directives,
    targets:{...plan.executive.directives.targets,characters:2,weapons:2}
  },plan.id);
  assert.equal(valid.ok,true,valid.error);
  assert.equal(validPairTargets(plan,plan.executive.directives.targets),true);
  assert.equal(validExecutivePlanningState(state),true);
  assert.equal(validReleasePlanningState(state),true);
  const rendered=executiveWorkspace(state);
  assert.match(rendered,/id="ceo-target-characters"[^>]*max="2"/);
  assert.doesNotMatch(rendered,/id="ceo-target-weapons"/);
  assert.match(rendered,/1 per limited character/);
  assert.equal(load(JSON.stringify(state)),true,'new policy survives save and reload');
});
test('new major-series updates keep their two-pair minimum and checkpoint ceiling',t=>{
  const {state,plan}=newUpdate(t,'major');
  assert.equal(plan.executive.directives.targets.characters,2);
  assert.equal(plan.executive.directives.targets.weapons,2);
  assert.equal(checkpointTargetValid('limitedCharacters',3,plan),false);
  assert.equal(checkpointTargetValid('limitedWeapons',3,plan),false);
  assert.equal(checkpointTargetValid('limitedCharacters',2,plan),true);
  assert.equal(checkpointTargetValid('limitedWeapons',2,plan),true);
  assert.equal(saveExecutiveDirectives(state,{
    ...plan.executive.directives,
    targets:{...plan.executive.directives.targets,characters:1,weapons:1}
  },plan.id).ok,false);
  const legacy={...plan};
  delete legacy.limitedRosterPolicy;
  assert.equal(checkpointTargetValid('limitedCharacters',3,legacy),true,
    'existing checkpoint commitments are not invalidated');
  assert.equal(validPairTargets(legacy,{characters:8,weapons:5}),true);
});
test('manager blueprints create exactly two deterministic compatible pairs without spending or extras',t=>{
  const {state,plan}=newUpdate(t);
  const saved=saveExecutiveDirectives(state,{
    ...plan.executive.directives,
    targets:{...plan.executive.directives.targets,characters:2,weapons:2}
  },plan.id);
  assert.equal(saved.ok,true,saved.error);
  const before=JSON.stringify(state);
  const result=managerRosterBlueprint(state,plan);
  assert.equal(result.valid,true);
  assert.equal(JSON.stringify(state),before,'preview must not create paid work');
  const heroes=result.entries.filter(row=>row.item.t==='5c');
  const weapons=result.entries.filter(row=>row.item.t==='5w');
  assert.equal(heroes.length,2);
  assert.equal(weapons.length,2);
  assert.deepEqual(new Set(weapons.map(row=>row.item.signatureCharacterId)),
    new Set(heroes.map(row=>row.item.id)));
  for(const weapon of weapons){
    const character=heroes.find(row=>row.item.id===weapon.item.signatureCharacterId);
    assert.equal(weapon.item.type,character.item.type);
    assert.equal(weapon.item.weaponTier,'limited');
  }
  assert.deepEqual(managerRosterBlueprint(state,plan),result,
    'repeat previews remain stable');
});
test('package includes matching signature weapons and never more than two limited pairs',()=>{
  const plan={updateKind:'major',versionBump:'minor',limitedRosterPolicy:1,
    flagshipRequired:true};
  const state={items:[hero(1,'Aria'),signature(2,1),hero(3,'Bryn','Bow'),
    signature(4,3,'Bow'),hero(5,'Cleo'),signature(6,5),
    {id:7,t:'4c',r:4,n:'Rare character'},{id:8,t:'4w',r:4,n:'Rare weapon'}]};
  const good=['r:1','r:2','r:3','r:4','r:7','r:8'];
  const accepted=limitedRosterStatus(state,plan,good);
  assert.equal(accepted.ready,true);
  assert.equal(accepted.pairs.length,2);
  assert.equal(accepted.characters,2);
  assert.equal(accepted.weapons,2);
  const third=limitedRosterStatus(state,plan,[...good,'r:5','r:6']);
  assert.equal(third.ready,false);
  assert.match(third.reason,/at most 2/);
  const missing=limitedRosterStatus(state,plan,['r:1']);
  assert.equal(missing.ready,false);
  assert.match(missing.reason,/signature weapon/);
  const orphan=limitedRosterStatus(state,plan,['r:1','r:2','r:4']);
  assert.equal(orphan.ready,false);
  assert.match(orphan.reason,/Every packaged limited/);
  const mismatch=limitedRosterStatus({...state,items:state.items.map(item=>
    item.id===2?{...item,type:'Bow'}:item)},plan,['r:1','r:2']);
  assert.equal(mismatch.ready,false);
  assert.match(mismatch.reason,/compatible/);
  const noHero=limitedRosterStatus(state,plan,[]);
  assert.equal(noHero.ready,false,'feature updates still need at least one 5-star pair');
  const legacy={...plan};
  delete legacy.limitedRosterPolicy;
  assert.equal(limitedRosterStatus(state,legacy,[...good,'r:5','r:6']).ready,true,
    'historic plans keep their commissioned third character');
});
test('Edit package refuses a third limited hero without spending or modifying saved plan',t=>{
  const {state,plan}=newUpdate(t);
  state.items.push(hero(901,'Aria'),signature(902,901),
    hero(903,'Bryn'),signature(904,903),hero(905,'Cleo'));
  const before=JSON.stringify(plan),cash=state.cash;
  const result=saveReleasePlan(state,{name:plan.name,notes:plan.notes,
    contentKeys:['r:901','r:902','r:903','r:904','r:905']},plan.id);
  assert.equal(result.ok,false);
  assert.match(result.error,/at most 2/);
  assert.equal(JSON.stringify(plan),before);
  assert.equal(state.cash,cash);
});
test('QA readiness rejects unpaired new limited roster while grandfathered plans stay unchanged',t=>{
  const {state,plan}=newUpdate(t);
  const character=hero(807,'Orion');
  state.items.push(character);
  plan.contentKeys=['r:807'];
  const pending=releaseReadiness(state,plan);
  assert.equal(pending.scopeReady,false);
  assert.equal(pending.limitedRoster.ready,false);
  assert.match(pending.limitedRoster.reason,/signature weapon/);
  const historic={...plan};
  delete historic.limitedRosterPolicy;
  assert.equal(limitedRosterStatus(state,historic,['r:807']).ready,true);
});

test('finished feature scope pauses the shared studio clock for missing flagship and signature pair',async t=>{
  const {state}=newUpdate(t);
  const {pendingDecision}=await import('../src/pending-decision.js');
  const {completeReleaseContent}=await import('../src/release-planning.js');
  const {tick,setSpeed}=await import('../src/simulation.js');
  const {runtime}=await import('../src/state.js');
  const plan=state.releasePlans[0];
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  state.updates=[{id:1,type:'patch',name:'Quality patch',done:false}];
  const job=state.jobs['u:1']={need:10,prog:0,roles:['eng'],lb:'Quality patch',releaseManaged:true};
  const saved=saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:['u:1']},plan.id);
  assert.equal(saved.ok,true,saved.error);
  if(plan.executive.status!=='approved')assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(pendingDecision(state),null,'actual production may continue');
  job.prog=job.need;
  assert.equal(completeReleaseContent(state,'u:1',job),true);
  const decision=pendingDecision(state);
  assert.equal(decision.kind,'major-scope');
  assert.equal(decision.area,'events');
  assert.match(decision.message,/Flagship event 0\/1/);
  assert.match(decision.message,/signature pairs 0\/1/);
  const day=state.d;
  assert.equal(setSpeed(1),false);
  assert.equal(state.d,day);
  const {startSecondGame,otherDecision}=await import('../src/game-portfolio.js');
  const {swapTitles}=await import('../src/portfolio-state.js');
  assert.equal(startSecondGame(state,{n:'Second office',logo:'🌊',col:'#147af0'},true),'');
  assert.equal(state.gameId,2);
  assert.equal(otherDecision(state)?.kind,'major-scope');
  assert.equal(setSpeed(1),false,'background scope blocks the shared clock');
  runtime.speed=1;tick();
  assert.equal(state.d,day);
  swapTitles(state);
  // A pre-policy saved draft remains eligible for its original QA path.
  delete plan.flagshipRequired;
  delete plan.limitedRosterPolicy;
  assert.equal(pendingDecision(state)?.kind,'release-qa');
});
