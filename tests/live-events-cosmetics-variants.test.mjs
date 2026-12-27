import { developmentCost } from '../src/development-costs.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { LIVE_EVENT_PRESETS, LIVE_COSMETIC_PRESETS } from '../src/live-content-catalog.js';
import { runtime } from '../src/state.js';
import { commissionUpdate } from '../src/simulation.js';
import { createUpdatePlan, availableReleaseContent, saveReleasePlan, releaseReadiness, cosmeticTargetAvailable } from '../src/release-planning.js';
import { defaultRosterCommissionPlan } from '../src/roster-commission-plan.js';
import { createRosterJob } from '../src/roster-production.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveScreen, eventCreateContent } from '../src/live-ui.js';
import { stageView } from '../src/ui.js';
import { load } from '../src/storage.js';
import { addItem, commission, releasedBaseCharacters, setCharacterOrigin, chooseCharacterBase } from '../src/roster.js';
import { advisorStatus, recommendUpdate } from '../src/advisor-engine.js';
import { migrateStaffState, hireBaselineEmployee } from '../src/studio-staff.js';
import { askStudioAdvisor } from '../src/advisor-ui.js';

test('event presets offer varied formats, begin with approved stages, and require a release plan', t => {
  const { state } = gameFixture(t, 3);
  assert.ok(LIVE_EVENT_PRESETS.length >= 8);
  assert.equal(commissionUpdate('event','combat'), false);
  assert.equal(state.updates?.length || 0, 0);
  const plan = createUpdatePlan(state, 'Summer festivities', 'major');
  assert.equal(plan.ok, true, plan.error);
  const cash = state.cash;
  assert.equal(commissionUpdate('event','invalid-format'), false);
  assert.equal(state.cash, cash);
  assert.equal(commissionUpdate('event','combat'), true);
  const update = state.updates.at(-1), job = state.jobs['u:' + update.id];
  assert.equal(update.presetId, 'combat');
  assert.equal(update.type, 'event');
  assert.equal(update.name, 'Combat challenge');
  assert.equal(job.autoConfigured, true);
  assert.ok(job.stages.every(stage => stage.approved === true));
  assert.doesNotMatch(stageView(job,'update:' + update.id), /configureStage/);
  assert.equal(state.cash, cash - developmentCost(state, LIVE_EVENT_PRESETS.find(preset => preset.id === 'combat').cost));
  assert.equal(availableReleaseContent(state).some(content => content.updateId === update.id), true);
  state.ui.liveTab = 'events';
  assert.doesNotMatch(liveScreen(),/Combat challenge|Rhythm festival/);
  const html = eventCreateContent(state);
  assert.match(html, /Combat challenge/);
  assert.match(html, /Rhythm festival/);
  assert.match(html, /Double-reward|Bonus reward campaign/);
  assert.equal(load(JSON.stringify(state)), true);
});

test('Cosmetics has its own readiness circle, released target checks and release package entries', t => {
  const { state } = gameFixture(t, 3);
  Object.assign(state.research.unlocked,{'roster-expansion':true,'cosmetic-design':true});
  assert.ok(LIVE_COSMETIC_PRESETS.length >= 5);
  state.items = [{ id: 1, n: 'Nova', t: '5c', r: 5, done: 1 },
    { id: 2, n: 'Solar Sword', t: '5w', r: 5, done: 1 },
    { id: 3, n: 'Unreleased Hero', t: '4c', r: 4, done: 1, releasePending: true }];
  state.iid = 3;
  const plan = createUpdatePlan(state, 'Style update', 'major');
  assert.equal(plan.ok, true);
  assert.equal(commissionUpdate('cosmetic','outfit',3), false, 'pending characters are not published');
  assert.equal(commissionUpdate('cosmetic','outfit',999), false);
  assert.equal(commissionUpdate('cosmetic','outfit',1), true);
  assert.equal(commissionUpdate('cosmetic','weapon-skin',2), true);
  assert.equal(commissionUpdate('cosmetic','profile-card'), true);
  assert.equal(state.updates.length, 3);
  assert.equal(state.updates[0].cosmeticTargetId, 1);
  assert.equal(state.updates[1].cosmeticTargetId, 2);
  assert.equal(state.updates[2].cosmeticTargetId, undefined);
  assert.ok(state.updates.every(update => update.type === 'cosmetic' && update.presetId));
  assert.ok(state.updates.every(update => state.jobs['u:' + update.id].stages.every(stage => stage.approved)));
  const tiles = liveProjectReadiness(state);
  assert.equal(tiles.tiles.find(tile => tile.id === 'cosmetics').count, 3);
  assert.equal(availableReleaseContent(state).filter(content => content.type === 'cosmetic').length, 3);
  state.ui.liveTab = 'releases';
  assert.equal((liveScreen().match(/class="readiness-circle-tile/g) || []).length, 10);
  state.ui.liveTab = 'cosmetics';
  const html = liveScreen();
  assert.match(html, /Cosmetics/);
  assert.match(html, /cosmetic-target-outfit/);
  assert.match(html, /Nova/);
  assert.match(html, /commissionCosmeticPreset/);
  assert.equal(load(JSON.stringify(state)), true, 'cosmetic choices are saved');
});

test('planned character and weapon can receive cosmetics before roster production ends',t=>{
  const {state}=gameFixture(t,3);
  Object.assign(state.research.unlocked,{'roster-expansion':true,'cosmetic-design':true});
  const planResult=createUpdatePlan(state,'New roster and cosmetics','major');
  assert.equal(planResult.ok,true,planResult.error);
  const plan=planResult.plan;
  state.items=[
    {id:11,n:'Future Hero',t:'5c',r:5,done:0,need:24,role:'Damage'},
    {id:12,n:'Future Sword',t:'5w',r:5,done:0,need:20},
    {id:13,n:'No commission',t:'4c',r:4,done:0,need:18}
  ];
  state.iid=13;
  for(const id of [11,12]){
    const item=state.items.find(row=>row.id===id);
    state.jobs['r:'+id]={...createRosterJob(item),releaseManaged:true};
  }
  assert.equal(cosmeticTargetAvailable(state,state.items[0],'character'),true);
  assert.equal(cosmeticTargetAvailable(state,state.items[1],'weapon'),true);
  assert.equal(cosmeticTargetAvailable(state,state.items[2]),false);
  assert.equal(commissionUpdate('cosmetic','outfit',11),true,'outfit may start during character production');
  assert.equal(commissionUpdate('cosmetic','weapon-skin',12),true,'skin may start during weapon production');
  assert.equal(commissionUpdate('cosmetic','outfit',13),false,'uncommissioned draft is not eligible');
  const cosmetics=state.updates.filter(entry=>entry.type==='cosmetic');
  assert.equal(cosmetics.length,2);
  assert.deepEqual(cosmetics.map(entry=>entry.cosmeticTargetId),[11,12]);
  state.ui.liveTab='cosmetics';
  const html=liveScreen();
  assert.match(html,/Future Hero · In production/);
  assert.match(html,/Future Sword · In production/);
  assert.doesNotMatch(html,/No commission · In production/);
  const cosmeticKeys=cosmetics.map(entry=>'u:'+entry.id);
  const cosmeticOnly=saveReleasePlan(state,{name:plan.name,contentKeys:cosmeticKeys},plan.id);
  assert.equal(cosmeticOnly.ok,true,cosmeticOnly.error);
  let readiness=releaseReadiness(state,plan);
  assert.equal(readiness.cosmeticDependencies.length,2,
    'a cosmetic cannot be released without its unpublished base roster item');
  assert.equal(readiness.contentReady,false);
  const linked=saveReleasePlan(state,{name:plan.name,contentKeys:[
    'r:11','r:12',...cosmeticKeys]},plan.id);
  assert.equal(linked.ok,true,linked.error);
  readiness=releaseReadiness(state,plan);
  assert.equal(readiness.cosmeticDependencies.length,0);
  assert.equal(readiness.contentReady,false,'unfinished production remains a release blocker');
  assert.equal(load(JSON.stringify(state)),true,'save remains valid with cosmetics in parallel production');
});

test('character commission chooses original or a released-hero variant with an editable starting profile', t => {
  const { state, fields } = gameFixture(t, 3);
  state.items = [
    { id: 1, n: 'Nova', t: '5c', r: 5, done: 1, element: 'Flame',
      role: 'Damage', type: 'Sword', style: 'Heroic', lore: 'A wandering star.' },
    { id: 2, n: 'Hidden hero', t: '4c', r: 4, done: 1, releasePending: true }
  ];
  state.iid = 2;
  Object.assign(state.research.unlocked,{'roster-expansion':true});
  assert.deepEqual(releasedBaseCharacters(state).map(hero => hero.id), [1]);
  assert.equal(createUpdatePlan(state,'Alternate heroes','major').ok, true);
  addItem('5c');
  const html = fields.get('#md').innerHTML;
  assert.match(html,/Original character/);
  assert.match(html,/Existing hero variant/);
  assert.match(html,/r-variant-base/);
  assert.match(html,/Production setup/);
  assert.match(html,/Generate draft/);
  const token = html.match(/data-roster-session="([^"]+)"/)?.[1];
  assert.ok(token);
  fields.set('#roster-draft',{dataset:{rosterType:'5c',rosterSession:token}});
  for (const [key,value] of Object.entries({
    '#rn':'Original Name','#rs':'Heroic','#rl':'', '#rr':'Damage',
    '#re':'Flame','#rt':'Sword','#rc':'0'})) fields.set(key,{value});
  for (let i = 0; i < 5; i++) fields.set('#rf'+i,{checked:false});
  fields.set('#rq',{innerHTML:'',textContent:''});
  fields.set('#r-character-origin-original',{checked:true});
  fields.set('#r-character-origin-variant',{checked:false});
  fields.set('#r-variant-base',{value:'1'});
  fields.set('#roster-variant-choice',{hidden:true});
  assert.equal(setCharacterOrigin('5c','variant',token),true);
  assert.equal(fields.get('#r-character-origin-variant').checked,true);
  assert.equal(fields.get('#roster-variant-choice').hidden,false);
  assert.match(fields.get('#rn').value,/Nova/);
  assert.equal(fields.get('#rr').value,'Damage');
  assert.equal(fields.get('#rt').value,'Sword');
  assert.equal(chooseCharacterBase('5c',token),true);
  assert.equal(setCharacterOrigin('5c','original',token),true);
  assert.equal(fields.get('#rn').value,'Original Name');
  assert.equal(setCharacterOrigin('5c','variant',token),true);
  assert.equal(commission('5c'),false,'a live five-star variant must also have its signature');
  fields.set('#r-add-signature',{checked:true,disabled:true});
  fields.set('#r-hero-weapon-complexity',{value:'0'});
  fields.set('#r-hero-weapon-function',{value:'Damage'});
  fields.set('#r-hero-weapon-style',{value:'Heroic'});
  fields.set('#roster-paired-plan',{});
  defaultRosterCommissionPlan('weapon').forEach((stage,i)=>{
    fields.set('#roster-paired-plan-option-'+i,{value:stage.optionId});
    fields.set('#roster-paired-plan-priority-'+i,{value:stage.priorityId});
  });
  assert.equal(commission('5c'),true,fields.get('#roster-commission-error')?.textContent);
  const created = state.items.at(-2);
  assert.equal(state.items.at(-1).signatureCharacterId,created.id);
  assert.equal(created.characterOrigin,'variant');
  assert.equal(created.baseCharacterId,1);
  assert.equal(created.baseCharacterName,'Nova');
  assert.equal(created.done,0);
  assert.ok(state.jobs['r:'+created.id], 'variant is a separately commissioned character');
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.items.at(-2).baseCharacterId,1);
  assert.equal(runtime.S.items.at(-1).signatureCharacterId,created.id);
});

test('advisor recommendations identify next actions and link to the correct Live Operations screen', t => {
  const { state, fields } = gameFixture(t,3);
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(state);
  assert.equal(hireBaselineEmployee(state,'advisor').ok,true);
  assert.equal(advisorStatus(state).hired,true);
  const recommendation = recommendUpdate(state);
  assert.ok(recommendation.steps.length >= 3);
  assert.equal(recommendation.nextTab,'overview');
  assert.match(recommendation.steps.join(' '),/Live Operations/);
  assert.doesNotMatch(recommendation.steps.join(' '),/Operations → Projects/);
  fields.set('#advisor-chat-root',{innerHTML:''});
  assert.equal(askStudioAdvisor('updates'),true);
  assert.match(fields.get('#advisor-chat-root').innerHTML,/What to do next/);
  assert.match(fields.get('#advisor-chat-root').innerHTML,/Open Overview/);
  assert.equal(state.advisorChat.messages.at(-1).actionTab,'overview');
  assert.equal(createUpdatePlan(state,'Planned patch','major').ok,true);
  assert.notEqual(recommendUpdate(state).nextTab,'overview');
});
