import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { marketCompetition, releaseCompetitiveQuality } from '../src/market-competition.js';
import { livePressure } from '../src/live-pressure.js';

const launch = {id:1,key:'launch',type:'launch',day:70,version:'1.0.0'};
const update = (day, patch = {}) => ({
  id:2,key:'plan:2',type:'feature',day,planId:2,version:'1.2.0',
  contentKeys:['u:1','u:2','u:3','u:4','u:5','r:8','e:3'],majorFeatureCount:5,
  polishScore:94,...patch
});
const promo = (presetId='discount') => ({id:1,planId:2,presetId,level:1,startWeek:30,durationWeeks:3,cost:1900});

test('competition escalates across a mature market rather than only during campaign spikes',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[launch];state.bans=[];state.mau=22000;
  const sample = (startDay) => Array.from({length:56},(_,i)=>marketCompetition({...state,d:startDay+i}));
  const young=sample(70), mature=sample(70+4*336);
  const average=(rows,key)=>rows.reduce((sum,row)=>sum+row[key],0)/rows.length;
  assert.ok(average(mature,'maturityPressure')>average(young,'maturityPressure')+2);
  assert.ok(average(mature,'level')>average(young,'level'),
    'multiweek average competitive pressure climbs as the live-service market matures');
  assert.ok(average(mature,'demandMultiplier')<average(young,'demandMultiplier'));
  assert.ok(average(mature,'acquisitionMultiplier')<average(young,'acquisitionMultiplier'));
  assert.ok(average(mature,'churnMultiplier')>average(young,'churnMultiplier'));
});

test('only genuinely polished and substantial releases strongly defend sales',t=>{
  const {state}=gameFixture(t,3);
  state.d=70+3*336;state.mau=16000;state.bans=[];state.releases=[launch];
  const baseline=marketCompetition(state);
  const weak=update(state.d-1,{contentKeys:['u:1'],majorFeatureCount:1,polishScore:52});
  state.releases.push(weak);
  const shallow=marketCompetition(state);
  state.releases[1]=update(state.d-1,{polishScore:49});
  const rushed=marketCompetition(state);
  state.releases[1]=update(state.d-1);
  const excellent=marketCompetition(state);
  assert.ok(shallow.level<=baseline.level);
  assert.ok(excellent.level<shallow.level);
  assert.ok(excellent.level<rushed.level);
  assert.ok(excellent.demandMultiplier>rushed.demandMultiplier);
  assert.ok(excellent.response>shallow.response+.2);
  assert.equal(shallow.releaseQuality.impressive,false);
  assert.equal(rushed.releaseQuality.impressive,false);
  assert.equal(excellent.releaseQuality.impressive,true);
  assert.ok(livePressure(state).marketRevenueMultiplier===excellent.demandMultiplier,
    'actual base-game revenue uses the same market-demand penalty as paid pulls');
});

test('discount pack promotions strengthen a good update, but cannot rescue an unpolished release',t=>{
  const {state}=gameFixture(t,3);
  state.d=70+2*336;state.releases=[launch,update(state.d-1)];state.bans=[];
  const noPromo=marketCompetition(state);
  state.livePromotions=[promo('discount')];
  const discount=marketCompetition(state);
  assert.ok(discount.response>noPromo.response);
  assert.ok(discount.level<noPromo.level);
  assert.equal(discount.releaseQuality.discounts,1);
  state.releases[1]=update(state.d-1,{polishScore:38});
  const bad=marketCompetition(state);
  assert.equal(bad.releaseQuality.impressive,false);
  assert.ok(bad.response<discount.response);
  assert.ok(bad.level>discount.level);
});

test('release defenses fade and previews do not mutate saved data',t=>{
  const {state}=gameFixture(t,3);
  state.d=70+2*336;state.releases=[launch,update(state.d-1)];state.bans=[];state.livePromotions=[promo()];
  const before=structuredClone(state);
  const fresh=marketCompetition(state);
  const late={...state,d:state.d+80};
  const faded=marketCompetition(late);
  assert.ok(faded.response<fresh.response);
  assert.ok(faded.releaseQuality?.protection<fresh.releaseQuality?.protection);
  assert.equal(releaseCompetitiveQuality(state,state.releases[1],state.d).impressive,true);
  assert.deepEqual(state,before);
});
