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

test('competition escalates over years in otherwise identical market conditions',t=>{
  const {state}=gameFixture(t,3);
  state.releases=[launch];state.bans=[];state.mau=22000;
  const sample = day => ({...state,d:day});
  // Check multiple matched calendar positions to avoid mistaking a single
  // rival campaign spike for structural market maturity.
  for(const offset of [0,21,42]){
    const young=marketCompetition(sample(70+offset));
    const mature=marketCompetition(sample(70+offset+4*336));
    assert.ok(mature.yearsLive>young.yearsLive);
    assert.ok(mature.level>young.level, 'maturity increases underlying rival pressure');
    assert.ok(mature.demandMultiplier<young.demandMultiplier);
    assert.ok(mature.acquisitionMultiplier<young.acquisitionMultiplier);
    assert.ok(mature.churnMultiplier>young.churnMultiplier);
  }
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
