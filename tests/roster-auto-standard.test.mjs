import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { V, liveRosterScreen, rosterCtl, autoCommissionRoster } from '../src/ui.js';
import { rosterCompositionCard } from '../src/quality-ui.js';
import { rosterComposition } from '../src/quality.js';
import { chooseAutoRosterType, previewAutoRoster, quoteAutoRoster,
  autoCommissionRosterModel } from '../src/roster-auto.js';
import { RO } from '../src/config.js';
import { availableReleaseContent } from '../src/release-planning.js';
import { qualityJobReady } from '../src/quality.js';
import { load } from '../src/storage.js';

function prepared(t, ph = 1) {
  const fixture = gameFixture(t,ph);
  fixture.state.framework = {
    roles:['Main DPS','Support','Healer'],
    elements:['Flame','Tide','Nature'],
    types:['Sword','Bow','Catalyst'],
    functions:['Damage','Energy','Healing']
  };
  return fixture;
}

test('prelaunch and live use the same rarity-grouped roster creation surface', t => {
  const { state } = prepared(t,1);
  const pre = V.ros();
  assert.match(pre,/class="c development-roster-create roster-creation-shared"/);
  assert.match(pre,/data-roster-rarity="4"/);
  assert.match(pre,/data-roster-rarity="5"/);
  assert.match(pre,/data-roster-choice="4c"/);
  assert.match(pre,/data-roster-choice="5c"/);
  assert.match(pre,/data-roster-choice="4w"/);
  assert.match(pre,/data-roster-choice="5w"/);
  assert.match(pre,/Auto-fill next gap/);
  assert.equal((pre.match(/✦ Auto-create/g)||[]).length,4);
  assert.doesNotMatch(pre,/roster-remove-button|aria-label="Remove one|>−<\/button>/,
    'creation cards no longer expose a minus/remove-one control');
  for (const type of ['4c','5c','4w','5w'])
    assert.match(pre,new RegExp('onclick="addItem\\(\\\''+type+'\\\'\\)"'),
      'the Customize action remains available for ' + type);
  state.ph=3;
  const live = liveRosterScreen();
  assert.match(live,/class="c development-roster-create roster-creation-shared"/);
  for(const type of ['4c','5c','4w','5w']) assert.match(live,new RegExp('data-roster-choice="'+type+'"'));
  assert.match(live,/data-roster-rarity="4"/);
  assert.match(live,/data-roster-rarity="5"/);
  assert.match(live,/data-live-roster-composition="current"/);
  assert.match(live,/live-roster-count-circle/);
  assert.match(live,/Roster composition/);
  assert.doesNotMatch(live,/✦ Auto-create/,'pre-launch-only auto-create does not leak into live releases');
  assert.doesNotMatch(live,/roster-remove-button|aria-label="Remove one|>−<\/button>/,
    'live creation cards no longer show minus/remove-one controls');
  assert.match(live,/Customize · /,'Customize is still available on live creation cards');
  assert.match(live,/Plan an update first/);
  assert.equal(state.items.length,0,'rendering either phase must be read-only');
});

test('one-click Standard commission charges and approves exactly once with no limited hero', t => {
  const {state}=prepared(t,1);
  const funds=state.cash, first = previewAutoRoster(state,'4c');
  assert.equal(first.ok,true,first.error);
  const result=autoCommissionRosterModel(state,'4c',()=>0);
  assert.equal(result.ok,true,result.error);
  assert.equal(result.type,'4c');
  assert.equal(result.item.t,'4c');
  assert.equal(result.item.bannerTier,'standard');
  assert.equal(result.item.characterOrigin,'original');
  assert.equal(result.item.done,0);
  assert.equal(result.job.qualityManaged,true);
  assert.ok(result.job.stages.length>=8);
  assert.ok(result.job.stages.every(stage=>stage.approved === true &&
    stage.design.priorityId==='balanced'));
  assert.equal(qualityJobReady(result.job),false,'production still has QA gates');
  assert.equal(state.cash,funds-result.cost);
  assert.equal(state.items.length,1);
  assert.equal(state.iid,result.item.id);
  assert.deepEqual(result.item.features,[]);
  assert.equal(result.item.complexity,0);
  assert.equal(state.jobs['r:'+result.item.id],result.job);
  assert.equal(state.finance.entries.filter(tx => tx.category==='Roster production').length,1);
  assert.equal(load(JSON.stringify(state)),true,'the generated member is valid in saved games');
});

test('auto-generated characters fill low/zero coverage role, element and weapon categories before repeats', t => {
  const {state}=prepared(t,1);
  const chars=[];
  for(let n=0;n<3;n++) {
    const out=autoCommissionRosterModel(state,'4c',()=>0);
    assert.equal(out.ok,true,out.error);
    chars.push(out.item);
  }
  assert.deepEqual(chars.map(item=>item.role),['Main DPS','Support','Healer']);
  assert.deepEqual(chars.map(item=>item.element),['Flame','Tide','Nature']);
  assert.deepEqual(chars.map(item=>item.type),['Sword','Bow','Catalyst']);
  assert.equal(new Set(chars.map(item=>item.n)).size,3);
  assert.ok(chars.every(item=>item.bannerTier==='standard'));
  // Future clicks count already ordered work, not only fully developed members.
  const fourth=autoCommissionRosterModel(state,'4c',()=>0);
  assert.equal(fourth.ok,true);
  assert.equal(fourth.item.role,'Main DPS');
});

test('auto-fill selects the mandatory missing rarity then builds underrepresented weapons', t => {
  const {state}=prepared(t,1);
  assert.equal(chooseAutoRosterType(state),'4c');
  state.items.push(...Array.from({length:5},(_,i)=>({id:i+1,t:'4c'})));
  assert.equal(chooseAutoRosterType(state),'5c');
  state.items.push(...Array.from({length:3},(_,i)=>({id:i+6,t:'5c'})));
  assert.equal(chooseAutoRosterType(state),'4w');
  state.items.push({id:9,t:'4w'});
  assert.equal(chooseAutoRosterType(state),'5w');
});

test('automatic weapons target missing functions and types and never receive character banner tags', t => {
  const {state}=prepared(t,1);
  const result=autoCommissionRosterModel(state,'5w',()=>0);
  assert.equal(result.ok,true,result.error);
  assert.equal(result.item.t,'5w');
  assert.equal(result.item.role,'Damage');
  assert.equal(result.item.type,'Sword');
  assert.equal(Object.hasOwn(result.item,'bannerTier'),false);
  assert.equal(Object.hasOwn(result.item,'element'),true);
  assert.equal(result.item.element,undefined);
  assert.equal(result.job.stages.length,6);
  assert.ok(result.job.stages.every(stage=>stage.approved));
});

test('no-cost or blocked automatic creation fails without mutating players or finances', t => {
  const {state}=prepared(t,1);
  for(const type of ['bad','5c']) {
    const before=JSON.stringify(state);
    if(type==='5c') state.cash=0;
    const snapshot=JSON.stringify(state);
    const result=autoCommissionRosterModel(state,type,()=>0);
    assert.equal(result.ok,false);
    assert.equal(JSON.stringify(state),snapshot,'failed commission is atomic');
    if(type==='bad') assert.equal(before,snapshot);
  }
  state.cash=10000000;
  state.ph=0;
  const stateBefore=JSON.stringify(state);
  assert.equal(autoCommissionRosterModel(state,'4c',()=>0).ok,false);
  assert.equal(JSON.stringify(state),stateBefore);
  state.ph=3;
  assert.equal(quoteAutoRoster(state,'4c').ok,false);
});

test('composition displays exact missing names in each row, including two missing categories', t => {
  const {state}=prepared(t,1);
  state.items.push({id:1,t:'4c',done:1,role:'Main DPS',element:'Flame',type:'Sword'});
  state.items.push({id:2,t:'5c',done:0,role:'Support',element:'Tide',type:'Bow'});
  const data=rosterComposition(state);
  const roles=data.categories.find(cat=>cat.id==='character-roles');
  assert.equal(roles.missing.length,2);
  assert.deepEqual(roles.missing,['Support','Healer']);
  const html=rosterCompositionCard();
  assert.match(html,/data-coverage-group="character-roles"/);
  const row=html.split('data-coverage-group="character-roles"')[1].split('</section>')[0];
  assert.match(row,/data-live-roster-value="Support" data-coverage-state="planned"/);
  assert.match(row,/\+1 upcoming/);
  assert.doesNotMatch(row,/data-missing-category="Support"/);
  assert.match(row,/data-missing-category="Healer"/);
  assert.ok(row.indexOf('Healer') < row.indexOf('Support') && row.indexOf('Support') < row.indexOf('Main DPS'));
  assert.match(html,/Ready characters and weapons count toward coverage/);
});

test('UI auto action commissions from the shared panel and reports the result', t => {
  const {state}=prepared(t,1);
  assert.equal(autoCommissionRoster('auto'),true);
  const html=V.ros();
  assert.match(html,/Created /);
  assert.match(html,/roster-auto-notice/);
  assert.equal(state.items.length,1);
  assert.equal(state.items[0].bannerTier,'standard');
});
