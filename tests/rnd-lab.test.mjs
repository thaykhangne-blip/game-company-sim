import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { normalizeNavigation, TRAINING_TABS, selectTab, selectTrainingTab } from '../src/navigation.js';
import { RESEARCH, unlockResearch, researchStatus } from '../src/research.js';
import { researchProductionQuote, validResearchProductionSnapshot, RESEARCH_BRANCHES,
  researchUnlockBudget } from '../src/research-progression.js';
import { researchScreen, setResearchFocus } from '../src/training-ui.js';
import { load } from '../src/storage.js';

test('Launch-a-Game stays a project and R&D Research opens only once live', t=>{
  const {state,fields}=gameFixture(t,2);
  selectTab('dev');
  const nav=fields.get('#nav').innerHTML;
  assert.match(nav,/R&amp;D Lab/);
  assert.match(nav,/department-nav-dropdown/);
  assert.match(nav,/data-project-tab="launch"/);
  assert.match(nav,/Launch-a-Game/);
  assert.match(nav,/Live Operations/);
  selectTab('ceo');
  assert.doesNotMatch(fields.get('#main').innerHTML,/ceo-company-tools|R&amp;D Research/);
  assert.match(fields.get('#main').innerHTML,/Launch-a-Game/);
  selectTab('research');
  assert.equal(state.ui.departmentTab,'metrics');
  assert.doesNotMatch(fields.get('#main').innerHTML,/Technology portfolio|selectDepartmentTab\('research'\)/);
  state.ph=3;
  selectTab('research');
  assert.equal(state.ui.tab,'department');
  assert.equal(state.ui.departmentId,'development');
  assert.equal(state.ui.departmentTab,'research');
  assert.match(fields.get('#main').innerHTML,/Technology portfolio/);
  selectTab('training');
  assert.equal(state.ui.departmentId,'hr');
  assert.equal(state.ui.departmentTab,'recruitment');
  assert.match(fields.get('#main').innerHTML,/Recruitment/);
  assert.doesNotMatch(fields.get('#main').innerHTML,/>Research<\/button>/);
  assert.deepEqual(TRAINING_TABS.map(row=>row[0]),['recruitment','staff','facilities']);
  selectTrainingTab('research');
  assert.equal(state.ui.tab,'department');
  assert.equal(state.ui.departmentId,'development');
  assert.equal(state.ui.departmentTab,'research');
});

test('legacy HR Research saves open R&D Lab Research without losing saved preferences',()=>{
  const state={ph:3,d:100,ui:{tab:'training',trainingTab:'research',devTab:'story',liveTab:'roster',researchFocus:'roster'}};
  const target={tab:'training'};
  const ui=normalizeNavigation(state,target);
  assert.equal(ui.tab,'department');
  assert.equal(target.tab,'department');
  assert.equal(ui.departmentId,'development');
  assert.equal(ui.departmentTab,'research');
  assert.equal(ui.trainingTab,'recruitment');
  assert.equal(ui.devTab,'story');
  assert.equal(ui.liveTab,'roster');
  assert.equal(ui.researchFocus,'roster');
});

test('research portfolio exposes branch choices, future effects and a read-only affordability roadmap',t=>{
  const {state,fields}=gameFixture(t,3);
  state.research.points=state.research.earned=95;
  state.ui.researchFocus='studio';
  const before=structuredClone(state);
  const html=researchScreen();
  for(const name of ['Adaptive build pipeline','Reusable asset library','Event orchestration',
    'Narrative authoring suite','Rapid feature prototyping','Studio technology impact',
    'Remaining path','Research specializations','Technology portfolio']){
    assert.match(html,new RegExp(name));
  }
  assert.equal((html.match(/data-research-topic=/g)||[]).length,RESEARCH.filter(topic=>!topic.track).length);
  assert.doesNotMatch(html, /research-lab-recommendation|NEXT RESEARCH PATH|AVAILABLE NOW|Remaining path total/);
  assert.deepEqual(state,before,'research preview must not touch save state');
  selectTab('research');
  assert.equal(setResearchFocus('roster'),true);
  assert.equal(runtime.S.ui.researchFocus,'roster');
  assert.match(fields.get('#main').innerHTML,/Combat simulation suite/);
  assert.match(fields.get('#main').innerHTML,/data-research-branch="roster"[^>]* open/);
  assert.doesNotMatch(fields.get('#main').innerHTML,/data-research-branch="live-operations"[^>]* open/);
  assert.equal(setResearchFocus('invalid-focus'),false);
  assert.equal(runtime.S.ui.researchFocus,'roster');
  const restored=structuredClone(runtime.S);
  assert.equal(normalizeNavigation(restored,{tab:'research'}).researchFocus,'roster');
});

test('advanced research compounds real work/cost reductions and snapshots remain validated',t=>{
  const {state}=gameFixture(t,3);
  state.research.points=state.research.earned=2000;
  const path=['production-tooling','qa-automation','adaptive-toolchains','qa-observability',
    'roster-expansion','roster-tooling','asset-library','roster-simulation',
    'events','event-operations','event-orchestration','event-forecasting',
    'world-expansion','feature-lab','narrative-toolchain','feature-prototyping'];
  for(const key of path){
    const result=unlockResearch(state,key);
    assert.equal(result.ok,true,key+': '+result.error);
  }
  const units=[
    ['character',83.7,82.156],
    ['event',77.841,85.5],
    ['feature',93,85.5],
    ['chapter',93,85.5],
    ['release-qa',100,82.8]
  ];
  for(const [kind,expectedCost,expectedWork] of units){
    const snapshot=researchProductionQuote(state,kind,100,100);
    assert.ok(snapshot);
    assert.ok(Math.abs(snapshot.cost-expectedCost)<.005,
      kind+' cost '+snapshot.cost+' not '+expectedCost);
    assert.ok(Math.abs(snapshot.need-expectedWork)<.005,
      kind+' work '+snapshot.need+' not '+expectedWork);
    assert.equal(validResearchProductionSnapshot(snapshot),true);
  }
  const published=structuredClone(state);
  const done=unlockResearch(state,'adaptive-toolchains');
  assert.equal(done.ok,false,'research cannot charge twice');
  assert.deepEqual(state,published,'duplicate research leaves state unchanged');
});

test('all R&D research technologies belong to a branch and form acyclic prerequisite paths',t=>{
  const {state}=gameFixture(t,3);
  const keys=new Set(RESEARCH.map(topic=>topic.id));
  assert.equal(keys.size,RESEARCH.length);
  for(const topic of RESEARCH){
    assert.equal(RESEARCH_BRANCHES.filter(branch=>branch.topics.includes(topic.id)).length,1,topic.id);
    assert.ok(topic.requires.every(id=>keys.has(id)),topic.id+' missing prerequisite');
    assert.equal(researchUnlockBudget(state,topic.id,RESEARCH).ok,true,
      topic.id+' prerequisite chain must be acyclic');
  }
});

test('research focus and newly researched production modifiers survive a real save reload',t=>{
  const {state}=gameFixture(t,3);
  state.research.points=state.research.earned=250;
  assert.equal(unlockResearch(state,'production-tooling').ok,true);
  assert.equal(unlockResearch(state,'qa-automation').ok,true);
  assert.equal(unlockResearch(state,'adaptive-toolchains').ok,true);
  state.ui.tab='research';
  state.ui.researchFocus='production';
  const old=researchProductionQuote(state,'feature',100,100);
  const beforePoints=state.research.points;
  assert.equal(load(JSON.stringify(state)),true,'enhanced research saves must validate');
  assert.equal(runtime.S.research.points,beforePoints);
  assert.equal(runtime.S.ui.tab,'department');
  assert.equal(runtime.S.ui.departmentId,'development');
  assert.equal(runtime.S.ui.departmentTab,'research');
  assert.equal(runtime.S.ui.researchFocus,'production');
  assert.deepEqual(researchProductionQuote(runtime.S,'feature',100,100),old);
  assert.equal(unlockResearch(runtime.S,'adaptive-toolchains').ok,false);
  assert.equal(runtime.S.research.points,beforePoints);
});
