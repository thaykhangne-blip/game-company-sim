import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { hud } from '../src/ui.js';
import { pendingDecision } from '../src/pending-decision.js';

test('Launch-a-Game notifications use current workspaces, never retired Development routes',t=>{
  const {state,fields}=gameFixture(t,0);
  runtime.speed=0;
  hud();
  const hint=fields.get('#hint').innerHTML;
  assert.doesNotMatch(hint,/Development →/);
  assert.doesNotMatch(hint,/selectLiveTab/);
  assert.match(hint,/Launch-a-Game →|Departments →/);
  const source=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
  assert.doesNotMatch(source,/Choose a world theme in Development/);
  assert.doesNotMatch(source,/Choose your launch campaign in Development/);
  assert.match(source,/'brief':\["selectDevelopmentTab\('brief'\)/);
});

test('post-production campaign action opens Launch-a-Game Marketing instead of Live Operations',t=>{
  const {state,fields}=gameFixture(t,2);
  state.qa=true;
  state.mk=null;
  state.lw=null;
  runtime.speed=0;
  const pending=pendingDecision(state);
  assert.equal(pending.kind,'launch');
  assert.equal(pending.area,'marketing');
  assert.match(pending.message,/Launch-a-Game → Marketing/);
  hud();
  const notice=fields.get('#hint').innerHTML;
  assert.match(notice,/data-time-pause-kind="launch"/);
  assert.match(notice,/selectDevelopmentTab\('marketing'\)/);
  assert.doesNotMatch(notice,/selectLiveTab\('marketing'\)/);
  state.mk=1;
  const next=pendingDecision(state);
  assert.equal(next?.area,'overview');
  assert.match(next.message,/Launch-a-Game → Release Planner/);
  hud();
  assert.match(fields.get('#hint').innerHTML,/selectDevelopmentTab\('overview'\)/);
});

test('manager approvals navigate to HR Managers, not the HR Cases subtab',()=>{
  const source=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
  assert.match(source,/decision\.kind==='manager-approval'\?"selectTrainingTab\('managers'\)"/);
  assert.match(source,/decision\.kind==='manager-approval'\?'Review managers'/);
});

test('completed retained launch QA still pauses for the campaign and release date',t=>{
  const {state}=gameFixture(t,2);
  state.jobs.qa={need:30,prog:30,roles:['eng'],lb:'QA and polish'};
  state.qa=0;
  assert.equal(pendingDecision(state)?.area,'overview','the date is needed to schedule the Standard before QA runs');
  state.qa=1;
  assert.equal(pendingDecision(state)?.area,'marketing','retained completed job does not hide launch handoff');
  state.mk=0;
  assert.equal(pendingDecision(state)?.area,'overview');
});
