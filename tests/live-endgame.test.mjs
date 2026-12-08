import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateEndgame, validEndgameState, beginEndgameRotation, addEndgameMode,
  tuneEndgameMode, tuneEndgameRewards, skipEndgameRotation, endgameProgress,
  publishPlanEndgame, previewEndgame, advanceEndgameDay, activeEndgame } from '../src/live-endgame.js';
import { RESEARCH, unlockResearch } from '../src/research.js';
import { CATEGORY } from '../src/live-project-readiness.js';
import { LIVE_TAB_IDS } from '../src/navigation.js';
import { LIVE_TABS } from '../src/live-ui.js';

function setup() {
  const state = { ph:3, d:160, cash:250000, mau:100000,
    q:{gameplay:3}, items:[], jobs:{}, releasePlans:[
      {id:1,name:'Version 1.1',status:'draft',updateKind:'major',qa:{status:'idle'},contentKeys:[]}],
    research:{ points:200, earned:200, unlocked:{events:true,'endgame-operations':true} } };
  migrateEndgame(state);
  return state;
}
test('endgame research is an independent RP unlock',()=>{
  const topic=RESEARCH.find(entry=>entry.id==='endgame-operations');
  assert.equal(topic.cost,55);
  assert.deepEqual(topic.requires,['events']);
  const state=setup();
  delete state.research.unlocked['endgame-operations'];
  const result=unlockResearch(state,'endgame-operations');
  assert.equal(result.ok,true);
  assert.equal(state.research.points,145);
});
test('navigation and readiness expose End-game',()=>{
  assert.ok(LIVE_TAB_IDS.includes('endgame'));
  assert.ok(LIVE_TABS.some(([id])=>id==='endgame'));
  assert.ok(CATEGORY.some(row=>row.id==='endgame'));
});
test('rotation starts with a commission and cannot duplicate',()=>{
  const state=setup(),start=beginEndgameRotation(state);
  assert.equal(start.ok,true);
  assert.equal(state.cash,210000);
  assert.equal(start.rotation.planId,1);
  assert.ok(state.jobs['endgame:'+start.rotation.id]);
  assert.equal(beginEndgameRotation(state).ok,false);
});
test('tuning incurs rework when production has begun',()=>{
  const state=setup();beginEndgameRotation(state);
  const rotation=state.endgame.rotations[0],job=state.jobs['endgame:'+rotation.id];
  job.prog=5;
  assert.equal(tuneEndgameMode(state,'gauntlet',{enemyHp:150}).ok,true);
  assert.equal(state.cash,204000);
  assert.ok(job.need>50);
  assert.equal(tuneEndgameMode(state,'gauntlet',{enemyHp:155}).ok,false);
  assert.equal(addEndgameMode(state,'theater').ok,true);
  assert.equal(tuneEndgameRewards(state,'generous').ok,true);
  assert.equal(rotation.modes.length,2);
});
test('hotfix and QA lock challenge changes',()=>{
  const state=setup();state.releasePlans[0].updateKind='hotfix';
  assert.equal(beginEndgameRotation(state).ok,false);
  state.releasePlans[0].updateKind='major';
  beginEndgameRotation(state);
  state.releasePlans[0].qa.status='running';
  assert.equal(tuneEndgameMode(state,'gauntlet',{enemyHp:120}).ok,false);
  assert.equal(skipEndgameRotation(state).ok,false);
});
test('skipping does not erase the previous live rotation',()=>{
  const state=setup();beginEndgameRotation(state);
  state.jobs['endgame:1'].prog=state.jobs['endgame:1'].need;
  assert.equal(endgameProgress(state,state.releasePlans[0]).ready,true);
  publishPlanEndgame(state,state.releasePlans[0],{version:'1.1.0'});
  assert.equal(activeEndgame(state).id,1);
  state.releasePlans.push({id:2,name:'Version 1.2',status:'draft',updateKind:'major',qa:{status:'idle'}});
  state.releasePlans[0].status='published';
  beginEndgameRotation(state);
  assert.equal(skipEndgameRotation(state).ok,true);
  assert.equal(activeEndgame(state).id,1);
});
test('extreme difficulty hurts feedback, modest tuning improves it',()=>{
  const state=setup();beginEndgameRotation(state);
  const mode=state.endgame.rotations[0].modes[0];
  const balanced=previewEndgame(state,state.endgame.rotations[0]);
  Object.assign(mode,{enemyHp:220,stages:12,teams:3,objective:'speed',affix:'enrage',rosterRule:'restricted'});
  const brutal=previewEndgame(state,state.endgame.rotations[0]);
  assert.ok(brutal.averageClearRate<balanced.averageClearRate);
  assert.ok(brutal.satisfactionDelta<balanced.satisfactionDelta);
  assert.match(brutal.modes[0].recommendation,/Nerf|Ease/);
});
test('daily metrics remain bounded and migration accepts old saves',()=>{
  const state=setup();assert.equal(validEndgameState(state),true);
  assert.equal(validEndgameState({...state,endgame:undefined}),true);
  beginEndgameRotation(state);
  const rotation=state.endgame.rotations[0];
  state.jobs['endgame:1'].prog=state.jobs['endgame:1'].need;
  publishPlanEndgame(state,state.releasePlans[0],{version:'1.1.0'});
  for(let i=0;i<70;i++){state.d++;advanceEndgameDay(state);}
  assert.ok(state.endgame.history.length<=24);
  assert.equal(validEndgameState(state),true);
  assert.equal(rotation.status,'live');
});
