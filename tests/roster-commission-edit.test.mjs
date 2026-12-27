import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { applyCommissionEdit, canEditCommission, commissionDraft, quoteCommissionEdit } from '../src/roster-commission-edit.js';
import { quoteRosterScope, defaultRosterCommissionPlan, quoteRosterCommissionPlan } from '../src/roster-commission-plan.js';
import { rosterCard } from '../src/roster-production-ui.js';
import { completeReleaseContent } from '../src/release-planning.js';
import { validSignatureWeapons } from '../src/signature-weapons.js';
import { parseGameSave } from '../src/storage.js';
import { finishStageTest, qualityJobReady } from '../src/quality.js';
import { FEATURES } from '../src/config.js';

function setup(t,phase) {
  const {state} = gameFixture(t,phase);
  if(phase===3)Object.assign(state.research.unlocked,{'roster-expansion':true,'signature-weapons':true});
  state.cash = 1000000;
  Object.assign(state.framework,{types:['Sword','Bow'],elements:['Flame','Ice'],functions:['Damage','Energy']});
  function add(type,name,fields={}) {
    const weapon = type.endsWith('w'), kind = weapon ? 'weapon' : 'character';
    const item = {id:++state.iid,n:name,t:type,r:Number(type[0]),type:'Sword',role:'Damage',
      style:'Heroic',lore:'The first draft',pw:0,done:0,...quoteRosterScope(state,type),
      ...(weapon ? {weaponTier:'limited'} : {element:'Flame',bannerTier:'limited'}),...fields};
    const {job,extraCost} = quoteRosterCommissionPlan(item,defaultRosterCommissionPlan(kind),state);
    item.productionCost = item.cost + extraCost;
    item.need = job.need;
    state.items.push(item);
    state.jobs['r:' + item.id] = job;
    if (phase === 3) job.releaseManaged = true;
    return item;
  }
  return {state,add};
}
function edit(state,item,changes) {
  return applyCommissionEdit(state,item,{...commissionDraft(item),...changes});
}
function reject(state,item,changes,pattern) {
  const before = structuredClone(state);
  const result = edit(state,item,changes);
  assert.equal(result.ok,false);
  assert.match(result.reason,pattern);
  assert.deepEqual(state,before);
}
for (const phase of [1,3]) {
  test('phase ' + phase + ' links two five-stars, persists one link and protects incoming links',t => {
    const {state,add} = setup(t,phase);
    const hero = add('5c','Mina'), second = add('5c','Sora',{role:'Support'});
    const support = add('4c','Rain'), weapon = add('5w','Echo',{signatureCharacterId:hero.id});
    const cash = state.cash;
    reject(state,hero,{synergyPartnerId:hero.id},/Synergy/);
    reject(state,hero,{synergyPartnerId:weapon.id},/Synergy/);
    reject(state,hero,{synergyPartnerId:9999},/Synergy/);
    assert.equal(edit(state,hero,{synergyPartnerId:second.id}).ok,true);
    assert.equal(second.synergyPartnerId,undefined);
    assert.match(rosterCard(second),/Coordinated strike with Mina/);
    assert.equal(state.cash,cash);
    assert.equal(parseGameSave(JSON.stringify(state)).items[0].synergyPartnerId,second.id);
    assert.equal(edit(state,hero,{r:4}).ok,true);
    reject(state,hero,{synergyPartnerId:support.id},/Synergy/);
    reject(state,second,{r:4},/Synergy/);
  });
  test('phase ' + phase + ' edits a commissioned hero and its weapon in place and survives save migration',t => {
    const {state,add} = setup(t,phase);
    const hero = add('5c','Mina',{managerProfileVersion:3});
    const weapon = add('5w','Stargazer',{signatureCharacterId:hero.id});
    const job = state.jobs['r:' + hero.id], cash = state.cash;
    job.prog = job.stages[0].need / 2;
    const prior = structuredClone(job);
    assert.match(rosterCard(hero),/Edit commission/);
    assert.match(rosterCard(weapon),/Edit commission/);
    const draft = {...commissionDraft(hero),n:' Astra ',role:'Support',element:'Ice',type:'Bow',
      style:'Futuristic',lore:'Revised',tier:'special',art:'space:12'};
    const result = quoteCommissionEdit(state,hero,draft);
    assert.equal(result.ok,true,result.reason);
    assert.equal(result.cost,0);
    assert.equal(hero.n,'Mina');
    assert.equal(weapon.type,'Sword');
    assert.deepEqual(job,prior);
    assert.equal(applyCommissionEdit(state,hero,draft).ok,true);
    assert.equal(hero.n,'Astra');
    assert.equal(hero.portraitId,'space:12');
    assert.equal(hero.element,'Ice');
    assert.equal(hero.lore,'Revised');
    assert.equal(hero.style,'Futuristic');
    assert.equal(hero.bannerTier,'special');
    assert.equal(job.stages[0].characterRole,'Support');
    assert.equal(job.prog,prior.prog);
    assert.equal(job.lb,hero.n);
    assert.equal(weapon.type,'Bow');
    assert.equal(edit(state,weapon,{n:'Night shift',art:'urban:6',role:'Energy',type:'Sword'}).ok,true);
    assert.equal(hero.type,'Sword');
    assert.equal(weapon.role,'Energy');
    assert.equal(state.cash,cash);
    assert.equal(state.iid,2);
    assert.ok(validSignatureWeapons(state));
    const loaded = parseGameSave(JSON.stringify(state));
    assert.deepEqual(loaded.items.map(i => [i.n,i.role,i.portraitId || i.weaponArtId]),
      [['Astra','Support','space:12'],['Night shift','Energy','urban:6']]);
    assert.equal(loaded.jobs['r:' + hero.id].prog,prior.prog);
    assert.equal(loaded.jobs['r:' + weapon.id].lb,'Night shift');
    assert.equal(edit(state,weapon,{art:null}).ok,true);
    assert.ok(!('weaponArtId' in weapon));
    assert.equal(edit(state,hero,{art:null}).ok,true);
    assert.ok(!('portraitId' in hero));
  });
  test('phase ' + phase + ' budget, rarity and extras use the quote once and preserve completed stages',t => {
    const {state,add} = setup(t,phase);
    const item = add('4w','Quill');
    const job = state.jobs['r:' + item.id], cash = state.cash, spent = item.productionCost;
    job.prog = job.stages[0].need + .01;
    const prior = structuredClone(job);
    const draft = {...commissionDraft(item),r:5,complexity:1,extras:[0,2]};
    const result = quoteCommissionEdit(state,item,draft);
    const expected = quoteRosterScope(state,'5w',1,[0,2]);
    assert.equal(result.cost,expected.cost-item.cost);
    assert.equal(result.work,expected.need-quoteRosterScope(state,'4w').need);
    assert.equal(state.cash,cash);
    assert.equal(applyCommissionEdit(state,item,draft).ok,true);
    assert.equal(item.r,5);
    assert.equal(item.t,'5w');
    assert.equal(item.appeal,expected.appeal);
    assert.deepEqual(item.features,[FEATURES[0][0],FEATURES[2][0]]);
    assert.equal(state.cash,cash-result.cost);
    assert.equal(item.productionCost,spent+result.cost);
    assert.equal(state.finance.entries[0].amount,-result.cost);
    assert.equal(state.finance.entries[0].category,'Roster production');
    assert.equal(job.need,prior.need+result.work);
    assert.equal(job.need,item.need);
    assert.deepEqual(job.stages[0],prior.stages[0]);
    assert.equal(job.prog,prior.prog);
    assert.equal(applyCommissionEdit(state,item,draft).cost,0);
    assert.equal(edit(state,item,{extras:[],complexity:0}).cost,0);
    assert.equal(state.cash,cash-result.cost);
    assert.equal(parseGameSave(JSON.stringify(state)).items[0].t,'5w');
  });
}

test('invalid choices, duplicate names, insufficient project cash and stale edits are atomic',t => {
  const {state,add} = setup(t,3);
  const hero = add('5c','Hero'), weapon = add('5w','Weapon',{signatureCharacterId:hero.id});
  reject(state,hero,{n:' weapON '},/unique/);
  reject(state,hero,{art:'space:999'},/artwork/);
  reject(state,hero,{role:'not a role'},/roster settings/);
  reject(state,hero,{extras:[2,2]},/valid rarity/);
  reject(state,weapon,{signatureCharacterId:null},/matching/);
  reject(state,weapon,{signatureCharacterId:1234},/weapon type/);
  reject(state,weapon,{tier:'standard'},/matching/);
  reject(state,weapon,{r:4},/matching/);
  state.gameId = 1;
  state.studioResources = {1:{cash:0},2:{cash:state.cash}};
  reject(state,hero,{n:'Revised',type:'Bow',extras:[2]},/cash/);
  assert.equal(edit(state,hero,{n:'Free rename'}).ok,true);
  const copy = structuredClone(hero);
  reject(state,copy,{n:'Wrong game'},/no longer/);
  state.releasePlans = [{status:'qa'}];
  reject(state,hero,{n:'Late edit'},/no longer/);
  assert.doesNotMatch(rosterCard(hero),/Edit commission/);
  state.releasePlans[0].status = 'ready';
  reject(state,weapon,{role:'Energy'},/no longer/);
  state.ph = 2;
  assert.equal(canEditCommission(state,hero),false);
});

test('updates keep finished release content, QA history and role in sync until the package locks',t => {
  const {state,add} = setup(t,3);
  const hero = add('4c','Nora'), key = 'r:' + hero.id;
  const job = state.jobs[key];
  job.qualityManaged = true;
  for (const [index,stage] of job.stages.entries()) {
    job.prog += stage.need;
    finishStageTest(state,key,index,{roll:.99});
    if (stage.qualityTest.status === 'rework') {
      job.prog += stage.qualityTest.reworkWork;
      finishStageTest(state,key,index,{roll:.99});
    }
    if (index === 0) {
      const tested = structuredClone(stage);
      assert.equal(edit(state,hero,{role:'Support'}).ok,true);
      assert.deepEqual(stage,tested);
    }
  }
  assert.ok(qualityJobReady(job));
  assert.ok(completeReleaseContent(state,key,job));
  const power = hero.pw;
  assert.ok(canEditCommission(state,hero));
  assert.equal(edit(state,hero,{n:'Nora II',role:'Damage',art:'dark-fantasy:9'}).ok,true);
  assert.equal(hero.pw,power);
  assert.equal(hero.production.characterRole,'Damage');
  assert.equal(state.releaseContent[key].name,'Nora II');
  assert.equal(state.releaseContent[key].job.lb,'Nora II');
  reject(state,hero,{extras:[0]},/complete/);
  assert.equal(parseGameSave(JSON.stringify(state)).releaseContent[key].name,'Nora II');
  delete hero.releasePending;
  reject(state,hero,{n:'Already published'},/no longer/);
});

test('variants, synergy, matching rarity, signature assignment and banner pools stay valid',t => {
  const {state,add} = setup(t,3);
  const base = add('5c','Original',{done:1});
  delete state.jobs['r:' + base.id];
  const hero = add('4c','Alt');
  const weapon = add('4w','Branch');
  assert.equal(edit(state,weapon,{signatureCharacterId:hero.id}).ok,true);
  reject(state,hero,{baseCharacterId:hero.id},/released/);
  assert.equal(edit(state,hero,{baseCharacterId:base.id,synergyPartnerId:base.id}).ok,true);
  assert.equal(hero.baseCharacterName,'Original');
  assert.equal(hero.synergyPartnerId,base.id);
  assert.equal(edit(state,hero,{r:5}).ok,true);
  assert.equal(hero.synergyPartnerId,base.id);
  assert.equal(edit(state,hero,{synergyPartnerId:null,baseCharacterId:null}).ok,true);
  assert.ok(!('synergyPartnerId' in hero));
  assert.equal(hero.characterOrigin,'original');
  assert.ok(!('baseCharacterName' in hero));
  assert.equal(weapon.t,'5w');
  assert.equal(validSignatureWeapons(state),true);
  state.ui.bannerDrafts = [{pool:[weapon.id]}];
  reject(state,hero,{tier:'standard'},/banner lineup/);
  state.ui.bannerDrafts = [];
  state.releasePlans = [{status:'draft',limitedRosterPolicy:1,updateKind:'major',flagshipRequired:true,
    contentKeys:['r:' + hero.id,'r:' + weapon.id]}];
  reject(state,hero,{tier:'standard'},/limited/);
  assert.equal(edit(state,hero,{tier:'special'}).ok,true);
});
