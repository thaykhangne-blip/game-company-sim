import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { live,week } from '../src/simulation.js';
import { pay } from '../src/development.js';
import { load } from '../src/storage.js';
import { liveOverview } from '../src/live-ui.js';
import { recordRelease } from '../src/releases.js';
import { validFinanceState } from '../src/finance-model.js';
import { operationsDrivers,releaseDepth,liveOperationsPressure,
  weeklyLiveOperationsCost } from '../src/live-operations-balance.js';

function release(id,day,type='patch',scope=[]) {
  return {id,key:'version:'+id,type,day,version:'1.'+id+'.0',
    ...(scope.length?{planId:id,contentKeys:scope}:{}),name:'Content '+id};
}
test('repeat low-depth updates build fatigue; substantial variety improves demand',t=>{
  const {state}=gameFixture(t,3);
  const launch={id:1,key:'launch',type:'launch',day:70,version:'1.0.0'};
  state.d=295;state.mau=65000;state.sat=87;
  const baseline=structuredClone(state);
  const brief=[release(2,120,'patch'),release(3,150,'patch'),
    release(4,180,'patch'),release(5,210,'patch')];
  const diversified=[
    release(2,120,'feature',['u:1','u:2','u:3']),
    release(3,150,'chapter',['u:4','r:1','u:5']),
    release(4,180,'event',['u:6','u:7','u:8']),
    {...release(5,210,'feature',['u:9','u:10','u:11']),versionBump:'major'}
  ];
  state.releases=[launch,...brief];
  const tired=liveOperationsPressure(state);
  state.releases=[launch,...diversified];
  const fresh=liveOperationsPressure(state);
  assert.equal(tired.releaseCycles,4);
  assert.ok(tired.releaseFatigue>.2,'a few cheap updates cannot permanently secure player loyalty');
  assert.ok(fresh.releaseFatigue<tired.releaseFatigue);
  assert.ok(tired.baseRevenueMultiplier<fresh.baseRevenueMultiplier);
  assert.ok(tired.gachaDemandMultiplier<fresh.gachaDemandMultiplier);
  assert.ok(tired.churnMultiplier>fresh.churnMultiplier);
  assert.ok(tired.acquisitionMultiplier<fresh.acquisitionMultiplier);
  assert.ok(tired.satisfactionDelta<fresh.satisfactionDelta);
  assert.ok(fresh.weeklyOperationsCost>tired.weeklyOperationsCost,
    'content diversity improves loyalty but more live systems need maintenance');
  assert.deepEqual(releaseDepth(diversified[0]),{scope:3,major:false,meaningful:true});
  assert.deepEqual(baseline.releases,[], 'projections do not retroactively mutate older releases');
});
test('audience saturation and operating age stop indefinite exponential growth',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[{id:1,key:'launch',type:'launch',version:'1.0.0',day:70}];
  state.mau=10000;
  const young=liveOperationsPressure(state);
  state.mau=150000;
  const crowded=liveOperationsPressure(state);
  state.d+=336*3;
  const mature=liveOperationsPressure(state);
  assert.ok(young.saturation<crowded.saturation);
  assert.ok(crowded.acquisitionMultiplier<young.acquisitionMultiplier);
  assert.ok(crowded.churnMultiplier>young.churnMultiplier);
  assert.ok(crowded.baseRevenueMultiplier<young.baseRevenueMultiplier);
  assert.ok(mature.gachaDemandMultiplier<crowded.gachaDemandMultiplier);
  assert.ok(mature.weeklyOperationsCost>crowded.weeklyOperationsCost);
  assert.ok(mature.baseRevenueMultiplier>=.37);
  assert.ok(mature.acquisitionMultiplier>=.27);
  assert.ok(mature.churnMultiplier<=3);
  assert.ok(Number.isFinite(mature.addressable)&&mature.addressable>0);
  assert.ok(operationsDrivers(state).yearsLive>=3);
});
test('weekly support and platform burden is charged once, categorized and survives restore',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[{id:1,key:'launch',type:'launch',day:70,version:'1.0.0'}];
  state.mau=60000;state.d=84;
  const quote=weeklyLiveOperationsCost(state);
  const invoice=pay(),opening=state.cash;
  assert.ok(quote>1000,'audience size creates recurring service obligations');
  assert.ok(invoice>quote);
  assert.equal(week(),true);
  assert.ok(Math.abs((opening-state.cash)-invoice)<.02,
    'operating cash equals payroll, hosting, facilities and maintenance exactly');
  assert.equal(week(),false,'the same week cannot charge twice');
  const operations=state.finance.entries.filter(entry=>entry.category==='Live service operations');
  assert.equal(operations.length,1);
  assert.equal(operations[0].amount,-quote);
  assert.equal(operations[0].kind,'expense');
  assert.equal(validFinanceState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.finance.entries.filter(entry=>entry.category==='Live service operations').length,1);
});
test('Live Overview explains sustainability drivers rather than hiding penalties',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[{id:1,key:'launch',type:'launch',day:70,version:'1.0.0'},
    release(2,100,'patch'),release(3,130,'patch'),
    release(4,160,'patch'),release(5,190,'patch')];
  state.d=220;state.mau=90000;
  const before=structuredClone(state);
  const html=liveOverview(state);
  assert.match(html,/Live-service sustainability/);
  assert.match(html,/Market reach/);
  assert.match(html,/Content fatigue/);
  assert.match(html,/Base spending/);
  assert.match(html,/Weekly service cost/);
  assert.match(html,/data-live-operations-health="true"/);
  assert.deepEqual(state,before,'rendering is side-effect free');
});
test('two-year live operation run matures instead of producing unlimited audience and revenue',t=>{
  const {state}=gameFixture(t,3);
  state.d=70;state.st={des:1,art:1,eng:1,cm:1};
  state.cash=2_000_000;state.mau=27000;state.sat=86;
  state.q={gameplay:4,story:4,art:4,audio:4,tech:4,comm:4};
  state.releases=[{id:1,key:'launch',type:'launch',day:70,version:'1.0.0'}];
  const reports=[],launchPlayers=state.mau;
  for(let i=1;i<=672;i++){
    state.d=70+i;
    if(i%70===0){
      const type=i%140===0?'chapter':'patch';
      recordRelease(state,{key:'sustainability:'+i,type,name:'Release '+i});
    }
    live();
    if(state.d%7===0)week();
    if(i%112===0)reports.push({day:state.d,players:state.mau,
      cash:state.cash,sat:state.sat,weekCost:pay(),...liveOperationsPressure(state)});
  }
  assert.equal(reports.length,6);
  assert.equal(state.releases.length,10);
  assert.ok(state.mau>0&&state.mau<launchPlayers*5,
    'growing player counts eventually saturate instead of compounding without a ceiling');
  assert.ok(state.cash>0,'good retention and costs allow survival, not forced collapse');
  const matureCostAtOpeningAudience=weeklyLiveOperationsCost({...state,mau:reports[0].players});
  assert.ok(matureCostAtOpeningAudience>reports[0].weeklyOperationsCost,
    'for the same audience, a mature game must carry higher service obligations');
  assert.ok(reports.at(-1).baseRevenueMultiplier<reports[0].baseRevenueMultiplier,
    'growing success changes revenue-per-player assumptions');
  assert.ok(reports.at(-1).churnMultiplier>reports[0].churnMultiplier);
  assert.ok(reports.every(row=>row.sat>=0&&row.sat<=100&&Number.isFinite(row.cash)));
  assert.ok(validFinanceState(state));
  assert.equal(load(JSON.stringify(state)),true,'long horizon operation state restores cleanly');
  t.diagnostic(JSON.stringify(reports.map(row=>({
    day:row.day,players:Math.round(row.players),cash:Math.round(row.cash),
    revenueRate:Number(row.baseRevenueMultiplier.toFixed(2)),
    serviceCost:row.weeklyOperationsCost,fatigue:Number(row.releaseFatigue.toFixed(2))
  }))));
});
